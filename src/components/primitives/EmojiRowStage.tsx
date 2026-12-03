import React from "react";
import { PalcoEscalado } from "./PalcoEscalado";
import { motion, useReducedMotion } from "motion/react";
import { EmojiRow } from "./EmojiRow";
import { MaoDeDedos } from "./MaoDeDedos";
import { porExtenso } from "../../curriculum/procedimentos/audioChoiceProcedure";
import { tokens } from "../../styles/tokens";
import { ConfirmarEscolha } from "../gameloop/ConfirmarEscolha";
import {
  EmojiRowSpec,
  PecaDoPadrao,
  chaveDaPeca,
  falaDaRevelacao,
  maoCanonica,
  posicionarFileira,
} from "../../curriculum/procedimentos/emojiRowContract";

/**
 * `EmojiRowStage` — a tela das três fichas da fileira.
 *
 * | Ficha | Competência | Modo | O que a criança faz |
 * |---|---|---|---|
 * | JD1 | N1.03 | `flash` | vê objetos piscarem e diz quantos eram |
 * | JD2 | N1.08 | `flash-mao` | vê uma ou duas mãos piscarem e diz quantos dedos |
 * | F52 | AL.02 | `padrao` | vê a sequência e escolhe a peça da lacuna |
 *
 * ---
 *
 * ### O palco compõe a primitiva, não a substitui
 *
 * Os objetos são desenhados pelo **próprio `EmojiRow`** nos três arranjos —
 * fila, padrão de dado e disperso —, mudando só as posições. Desenhar o dado
 * num componente novo seria o defeito §6.31-bis: a criança veria dois desenhos
 * para a mesma coisa e leria o nível 3 como assunto novo.
 *
 * ### A fase é a guarda, não a boa vontade
 *
 * As alternativas **não existem no DOM** enquanto os objetos estão na tela, e os
 * objetos **não existem no DOM** enquanto as alternativas estão. Não é opacidade
 * nem `visibility`: é a fase que monta um ou outro. O relance da JD1 (§2) só
 * funciona se os objetos realmente saírem — deixá-los escondidos por CSS
 * devolveria a contagem a quem inspeciona, e devolveria o vazamento a qualquer
 * bug de transição.
 *
 * ### A escada da P1 mora aqui
 *
 * `revelando` é o degrau *plain* — a fileira **parada**, com o numeral escrito.
 * A §4 manda revelar no acerto E no erro, e a §8 manda revelar na micro-aula.
 * É a única forma de a criança ver o desenho em repouso sem que isso destrua o
 * relance (que exige o sumiço). Ver `emojiRowProcedure` para a decisão inteira.
 */

interface Props {
  spec: EmojiRowSpec;
  onAnswer?: (valor: number | string) => void;
  disabled?: boolean;
  /**
   * A voz do app. §4 das três fichas manda falar na revelação — e na JD2 a fala
   * É a aula ("uma mão cheia e dois — sete!"). Injetada, não importada, para o
   * palco continuar testável sem áudio.
   */
  falar?: (texto: string) => void;
  /**
   * Prende a fase.
   *
   * Existe para a **sonda de layout** e para os testes. A cena passa por cinco
   * fases em poucos segundos; uma sonda que mede o estado inicial nunca veria
   * as alternativas, e uma que mede tarde nunca veria os objetos. Medir tela em
   * movimento não é medir (§6.31).
   *
   * A criança nunca recebe isto: o GameLoop não passa a prop.
   */
  fase?: Fase;
  pausada?: boolean;
  /** O passo atual da micro-aula, vindo do `tutShow` do GameLoop. */
  mostrar?: {
    /** §8: "Prepare o olho!" — o ponto que fixa o olhar. */
    fixarOlhar?: boolean;
    /** §8: o relance de DEMONSTRAÇÃO. `n` para objetos, `mao` para dedos. */
    flash?: { n?: number; mao?: number; ms?: number };
    /** §8: a fileira PARADA, com o numeral. É o degrau *plain* da escada. */
    revelar?: number | { mao: number };
    /** F52 §8: a sequência inteira acesa. */
    destacarSequencia?: boolean;
    /** F52 §8: a moldura sobre o pedaço que se repete. */
    molduraUnidade?: number[];
    /** F52 §8: a lacuna pulsando — "o que vem agora?". */
    pulsarLacuna?: boolean;
  } | null;
}

export type Fase =
  /** O ponto pisca no centro: "prepare o olho…" (§4). */
  | "preparando"
  /** Três pulsos, 3… 2… 1. Só visual, sem número escrito (§4). */
  | "regressiva"
  /** Os objetos aparecem instantaneamente (§4). */
  | "flash"
  /** 400ms de silêncio: a área fica limpa e a imagem assenta (§4). */
  | "silencio"
  /** As alternativas sobem da base (§4). */
  | "perguntando"
  /** Os objetos reaparecem confirmando o que ela viu (§4). */
  | "revelando"
  /** F52 §4: a sequência entra elemento a elemento, com ritmo constante. */
  | "entrando";

/** A área de relance. §3: "retângulo neutro, fundo branco, centralizado". */
const ALTURA_DA_AREA = 176;

/**
 * A largura útil dentro do cartão do app, a 390px.
 *
 * 390 − 28 (padrão do cartão) − 24 (o `px-3` deste palco) − 4 (a borda da área)
 * − 8 (a folga do `px-1` da fila). Medida, não chutada: é o §6.16, e foi uma
 * largura chutada que fez a reta numérica rolar na horizontal.
 *
 * ⚠️ Ela é a largura DE PROJETO, não a do aparelho. Num celular de 320px a
 * caixa útil cai para 260 e esta fila de 326 vazava — a sonda não via porque
 * media um viewport só, justamente o de 390. Quem resolve é o `PalcoEscalado`,
 * que escala o desenho inteiro por semelhança: a fila continua com 326 no
 * sistema de coordenadas dela, e cabe em qualquer tela.
 */
const LARGURA_UTIL = 326;

/** O desenho inteiro deste palco, no aparelho do projeto. */
const LARGURA_DE_PROJETO = 390;

/** O vão entre as casas do padrão. */
const VAO = 4;

/** A área do padrão: a sequência é uma linha, e uma linha não pede 176px. */
const ALTURA_DO_PADRAO = 96;

/**
 * A faixa do numeral da revelação, dentro da área.
 *
 * Reservada SEMPRE, mesmo antes de haver o que escrever nela: se ela só
 * existisse na revelação, o campo mudaria de tamanho no meio da cena e o
 * desenho pularia justamente no instante em que a criança volta a olhar.
 */
const FAIXA_DO_NUMERAL = 30;

/** O ritmo de entrada da sequência do padrão (F52 §4: 200ms cada). */
const RITMO_DO_PADRAO = 200;

export function EmojiRowStage({ spec, onAnswer, disabled, falar, fase: faseFixa, pausada, mostrar }: Props) {
  const semMovimento = useReducedMotion();
  const [faseInterna, setFaseInterna] = React.useState<Fase>(
    spec.modo === "padrao" ? "entrando" : "preparando",
  );
  const [escolha, setEscolha] = React.useState<number | string | null>(null);
  /**
   * Quantas vezes a criança pediu para ver de novo.
   *
   * O relance é curto de propósito — é o que treina reconhecer sem contar. Mas
   * "curto de propósito" e "sem saída" são coisas diferentes: 1,5 s no nível 1
   * e 600 ms no nível 5, e se ela piscar, olhou para o lado ou o adulto falou
   * com ela, acabou. A tela ficava com "Sumiram!" e duas alternativas, e a
   * única coisa que restava era chutar.
   *
   * O pai descreveu assim: "ele tampa, mas não mostra o que tinha antes, é
   * muito rápido". Estava certo, e o app JÁ tinha essa ideia — o `peekAgain`
   * do GameLoop —, só que ela nunca alcançou este palco, que é o que serve as
   * fichas autorais.
   */
  const [espiadas, setEspiadas] = React.useState(0);

  const emAula = mostrar != null && Object.keys(mostrar).length > 0;
  // A fase presa vale até a criança responder: depois disso quem manda é a
  // resposta. Sem esta ressalva, a sonda (que prende a fase) e os testes
  // veriam o clique não produzir revelação nenhuma.
  const fase: Fase = escolha !== null ? faseInterna : (faseFixa ?? faseInterna);
  const acertou = escolha !== null && escolha === spec.resposta;

  /* A máquina do roteiro (§4). Cada tempo vem do contrato, não de um número
     digitado aqui: mexer no ritmo é mexer na ficha. */
  React.useEffect(() => {
    if (faseFixa || emAula || pausada) return;
    const r = spec.roteiro;
    const passos: [Fase, number][] = spec.modo === "padrao"
      ? [["entrando", (spec.sequencia?.casas.length ?? 0) * RITMO_DO_PADRAO + 400]]
      : [
        ["preparando", r.preparacao],
        ["regressiva", r.regressiva],
        ["flash", r.flash],
        ["silencio", r.silencio],
      ];

    let vivo = true;
    const timers: number[] = [];
    let acumulado = 0;
    for (let i = 1; i < passos.length; i += 1) {
      acumulado += passos[i - 1][1];
      const destino = passos[i][0];
      timers.push(window.setTimeout(() => { if (vivo) setFaseInterna(destino); }, acumulado));
    }
    acumulado += passos[passos.length - 1][1];
    timers.push(window.setTimeout(() => { if (vivo) setFaseInterna("perguntando"); }, acumulado));

    return () => { vivo = false; timers.forEach(window.clearTimeout); };
  }, [spec, faseFixa, emAula, pausada]);

  /**
   * ⚠️ A pergunta volta ao ar quando passa a ser respondível.
   *
   * Medido no navegador, neste exercício, com o `Audio` instrumentado:
   *
   *     +0,8s  "Prepare o olho!"          (demonstração)
   *     +3,3s  "Já!"                      (demonstração)
   *     +5,9s  "Viu? Eram dois."          (demonstração)
   *     +8,8s  "Quantos você viu?"        ← a pergunta
   *     +10,3s "Olhe o desenho todo..."   (a dica)
   *     +12,5s                            ← as alternativas aparecem
   *
   * A pergunta era falada 3,7 segundos ANTES de existir o que tocar, e no meio
   * desse intervalo a criança via um relance e um macaco tapando os olhos.
   * Quando podia agir, encarava dois símbolos que não lê, em silêncio.
   *
   * O pai: *"não sai o som antes, quando a criança que não sabe ler e escrever
   * aperta"*. Para quem não lê, o enunciado escrito acima do palco não existe:
   * a pergunta só está no ar enquanto a voz a está dizendo.
   *
   * Não fala durante a aula — ali quem conduz é a coreografia — nem depois de
   * respondida, que é hora da revelação.
   */
  const jaPerguntou = React.useRef(false);
  React.useEffect(() => { jaPerguntou.current = false; }, [spec]);
  React.useEffect(() => {
    if (emAula || pausada || escolha !== null || fase !== "perguntando") return;
    if (jaPerguntou.current) return;
    jaPerguntou.current = true;
    if (spec.enunciado) falar?.(spec.enunciado);
  }, [fase, emAula, pausada, escolha, spec, falar]);

  /** Mostra o desenho de novo, pelo mesmo tempo do relance daquele nível. */
  function verDeNovo() {
    if (disabled || escolha !== null || emAula || faseFixa) return;
    setEspiadas(n => n + 1);
    setFaseInterna("flash");
    window.setTimeout(() => {
      setFaseInterna(atual => (atual === "flash" ? "perguntando" : atual));
    }, spec.roteiro.flash);
  }

  /**
   * ⚠️ As alternativas deste palco eram numerais MUDOS.
   *
   * O pai, sobre exatamente este exercício:
   *
   * > *"Aquele lá do macaquinho também, de quantos tem, some, aparece (...)
   * > tinha que dar essa opção de ouvir também, né? Um, dois, tu apertar nos
   * > botões e ouvir o som."*
   *
   * A regra de ouvir-antes-de-escolher existia no app, mas morava no
   * renderizador genérico — e este palco desenha as PRÓPRIAS alternativas,
   * então nunca passou por lá. Resultado: na ficha que ensina a reconhecer o
   * numeral, a criança de quatro anos escolhia entre "1" e "2" sem poder ouvir
   * nenhum dos dois. Cara ou coroa anotado como erro de matemática.
   *
   * Agora o primeiro toque FALA e arma; quem responde é o botão de confirmar,
   * o mesmo do resto do app — porque um gesto diferente por palco é uma regra
   * nova para a criança decorar em cada exercício.
   */
  const [armada, setArmada] = React.useState<number | string | null>(null);
  React.useEffect(() => { setArmada(null); }, [spec]);

  const rotuloDe = (valor: number | string) =>
    String(spec.alternativas.find(a => a.valor === valor)?.rotulo ?? valor);

  /** O que a voz diz de uma alternativa: o número por extenso, não o símbolo. */
  const ditoDe = (valor: number | string) => {
    const n = Number(valor);
    return Number.isFinite(n) ? porExtenso(n) : String(valor).toLowerCase();
  };

  function armar(valor: number | string) {
    if (disabled || escolha !== null) return;
    setArmada(valor);
    falar?.(ditoDe(valor));
  }

  function escolher(valor: number | string) {
    if (disabled || escolha !== null) return;
    setEscolha(valor);
    setFaseInterna("revelando");
    const fala = falaDaRevelacao(spec, valor === spec.resposta);
    if (fala) falar?.(fala);
    onAnswer?.(valor);
  }

  const mostrandoObjetos = fase === "flash" || fase === "revelando";
  const revelando = fase === "revelando";

  /** A altura do campo do desenho: a área menos a faixa reservada do numeral. */
  const alturaDoCampo = spec.modo === "padrao"
    ? ALTURA_DO_PADRAO
    : ALTURA_DA_AREA - FAIXA_DO_NUMERAL;

  /** A peça do banco por trás de uma alternativa. `null` fora do modo padrão. */
  const pecaDoBanco = (valor: number | string) =>
    spec.sequencia?.banco.find(p => chaveDaPeca(p) === valor) ?? null;

  /* ---------------------------------------------------------------- *
   *  A cena
   * ---------------------------------------------------------------- */

  /**
   * A quantidade que a cena desenha AGORA.
   *
   * Na micro-aula é a quantidade de **demonstração** da §8 (`flash: { n: 2 }`),
   * nunca a da pergunta. É isso que torna a coreografia uma aula: a criança vê
   * o desenho, ouve quanto era e não é cobrada de nada. Usar `spec.total` aqui
   * transformaria a aula em gabarito.
   */
  const demo = mostrar?.flash?.n
    ?? (typeof mostrar?.revelar === "number" ? mostrar.revelar : undefined);
  const demoMao = mostrar?.flash?.mao
    ?? (typeof mostrar?.revelar === "object" ? mostrar.revelar.mao : undefined);

  const quantosObjetos = demo ?? spec.total ?? 0;
  const pontos = demo !== undefined
    // A cena de demonstração tem outra quantidade e por isso outras posições:
    // reaproveitar as da pergunta deixaria objetos sobrando ou faltando lugar.
    ? posicionarFileira(demo, "fila", () => 0.5)
    : (revelando && !acertou ? spec.pontosDaRevelacao : spec.pontos);

  const maosDaCena = demoMao !== undefined ? [maoCanonica(demoMao)] : (spec.maos ?? []);

  const objetosVisiveis = emAula
    ? (mostrar?.flash !== undefined || mostrar?.revelar !== undefined)
    : mostrandoObjetos;
  const paradoNaAula = emAula && mostrar?.revelar !== undefined;

  function areaDoRelance() {
    if (!objetosVisiveis) {
      if (emAula && mostrar?.fixarOlhar) return <PontoDeFixacao semMovimento={semMovimento} />;
      if (fase === "preparando") return <PontoDeFixacao semMovimento={semMovimento} />;
      if (fase === "regressiva") return <Regressiva semMovimento={semMovimento} />;
      // "O sumiço: desaparecem instantaneamente. A área fica limpa" (§4) — e o
      // print mostrou o que "limpa" virava: um retângulo branco vazio, que é
      // exatamente a moldura vazia lida como bug do Padrão Ouro §6.6.
      //
      // A área continua **sem objeto nenhum** (é isso que o relance exige), e
      // ganha uma marca ÚNICA e não contável dizendo que eles sumiram. Uma marca
      // só: qualquer coisa repetida ali seria contável, e a criança contaria a
      // marca em vez de lembrar do desenho.
      return <AreaVazia />;
    }

    if (spec.modo === "flash-mao") {
      return (
        <div
          role="group"
          aria-label={revelando || paradoNaAula ? "as mãos que apareceram" : "a área do relance"}
          className="flex h-full items-center justify-center gap-3"
        >
          {maosDaCena.map((m, i) => (
            <MaoDeDedos
              key={i}
              mao={m}
              revelando={revelando || paradoNaAula}
              // O erro suave mostra a mão cheia em bloco (§4): é a âncora do 5
              // aparecendo, e é ela que a criança precisa aprender a ver.
              destacarCheia={revelando && !acertou}
            />
          ))}
        </div>
      );
    }

    // O padrão de dado precisa de campo QUADRADO.
    //
    // As posições são percentuais, e a área é 330×176: a diagonal do dois saía
    // com 145px na horizontal contra 78px na vertical — dois objetos distantes,
    // não a figura ⚄. O andaime do nível 3 é justamente a figura ser
    // reconhecível como um todo (§5), e esticada ela não é. Mesma família do
    // §6.33: quando N peças compõem UMA figura, a geometria é decidida pela
    // figura, nunca herdada da caixa que calhou de existir.
    const arranjoAgora = revelando && !acertou ? "dado" : spec.arranjo;
    const quadrado = arranjoAgora === "dado" && demo === undefined;

    const fileira = (
      <EmojiRow
        emoji={spec.emoji ?? "⭐"}
        n={quantosObjetos}
        pontos={pontos}
        startIndex={1}
      />
    );

    return (
      <div
        role="group"
        // O rótulo não conta os objetos antes da resposta: contar aqui daria o
        // gabarito a quem ouve a tela. Na revelação, conta — o olho já viu.
        aria-label={revelando || paradoNaAula
          ? `${quantosObjetos} ${quantosObjetos === 1 ? "objeto" : "objetos"}`
          : "a área do relance"}
        className="flex h-full w-full items-center justify-center"
      >
        {/* Sem `state`: a §4 diz que quem brilha é o BOTÃO escolhido, e que os
            objetos apenas "reaparecem". Pintar a fileira de verde ou laranja
            acrescentaria ao cânone — e o `acerto` do token ainda aplica
            `scale-110` na caixa inteira, que a área recorta. */}
        {quadrado
          ? <div className="relative" style={{ width: alturaDoCampo, height: alturaDoCampo }}>{fileira}</div>
          : <div className="relative h-full w-full">{fileira}</div>}
      </div>
    );
  }

  /* ---------------------------------------------------------------- *
   *  O padrão — F52
   * ---------------------------------------------------------------- */

  function areaDoPadrao() {
    const seq = spec.sequencia;
    if (!seq) return null;
    const molduraAtiva = emAula ? mostrar?.molduraUnidade : undefined;
    const aceso = emAula && mostrar?.destacarSequencia === true;
    const pulsaLacuna = emAula
      ? mostrar?.pulsarLacuna === true
      : fase === "perguntando";
    /** A entrada elemento a elemento do §4. Fora dela, tudo já está na tela. */
    const entrando = fase === "entrando" && !emAula && !semMovimento;

    // A sequência cabe em UMA linha, sempre.
    //
    // Com casa fixa de 44px, as dez casas do ABC quebravam em duas linhas e a
    // segunda recentralizava: o padrão virava dois pedaços soltos. Padrão é
    // ritmo, e ritmo quebrado não se lê — a criança não tem como ver a
    // repetição que a ficha inteira existe para ensinar.
    //
    // O lado sai da figura inteira e é imposto a cada casa (§6.33), e a largura
    // é medida, não chutada (§6.16): nada rola na horizontal.
    const lado = Math.min(46, Math.floor((LARGURA_UTIL - VAO * (seq.casas.length - 1)) / seq.casas.length));

    return (
      <div
        role="group"
        aria-label="a sequência"
        className="flex h-full flex-nowrap items-center justify-center px-1"
        style={{ gap: VAO }}
      >
        {seq.casas.map((peca, i) => {
          const naMoldura = molduraAtiva?.includes(i) === true;
          const eLacuna = peca === null;
          const preenchida = eLacuna && escolha !== null;
          return (
            <motion.div
              key={i}
              className="flex shrink-0 items-center justify-center rounded-xl"
              style={{
                width: lado,
                height: lado,
                border: eLacuna
                  ? "3px dashed #6D28D9"
                  : naMoldura ? "3px solid #B45309" : "3px solid transparent",
                background: naMoldura ? "#FEF3C7" : aceso ? "#EEF2FF" : "#F8FAFC",
                lineHeight: 1,
              }}
              // A entrada elemento a elemento, no ritmo do §4 — é o ritmo que
              // faz a criança perceber a repetição antes de raciocinar sobre
              // ela. O atraso vem do índice, então a ordem é a da sequência.
              initial={entrando ? { opacity: 0, scale: 0.6 } : false}
              animate={semMovimento ? undefined : {
                opacity: 1,
                scale: (eLacuna && pulsaLacuna) ? [1, 1.12, 1] : 1,
              }}
              transition={(eLacuna && pulsaLacuna)
                ? { duration: 0.7, repeat: Infinity }
                : { duration: 0.22, delay: entrando ? (i * RITMO_DO_PADRAO) / 1000 : 0 }}
            >
              {peca
                ? <Peca peca={peca} lado={lado} />
                : preenchida
                  ? <Peca peca={seq.correta} lado={lado} />
                  : <span aria-hidden style={{ color: "#6D28D9", fontWeight: 900, fontSize: lado * 0.6 }}>?</span>}
            </motion.div>
          );
        })}
      </div>
    );
  }

  /* ---------------------------------------------------------------- *
   *  A tela
   * ---------------------------------------------------------------- */

  const perguntando = fase === "perguntando" || fase === "revelando";

  return (
    <PalcoEscalado>
    <div className="px-3 py-2" style={{ width: LARGURA_DE_PROJETO }}>
      {/* O enunciado NÃO sai aqui: o app já o desenha na caixa acima do palco
          (`GameLoop.tsx` → `q.prompt`). Imprimir de novo punha a pergunta duas
          vezes na tela — o §6.32, escondido porque a sonda montava o palco sem
          o enquadramento do app (RETOMADA §7.4). */}

      <div
        className="flex w-full flex-col overflow-hidden rounded-2xl border-2 border-slate-200 bg-white"
        // O relance precisa da altura: é nela que o padrão de dado ganha campo
        // quadrado. O padrão não — a sequência é uma linha, e uma moldura três
        // vezes mais alta que o conteúdo é vazio que a criança tenta interpretar.
        style={{ height: spec.modo === "padrao" ? ALTURA_DO_PADRAO : ALTURA_DA_AREA }}
      >
        <div className="relative w-full" style={{ height: alturaDoCampo }}>
          {spec.modo === "padrao" ? areaDoPadrao() : areaDoRelance()}
        </div>

        {/* O numeral da revelação vive DENTRO da área, colado à figura — solto
            embaixo dela ele encostava na barra de alternativas e lia como um
            quarto botão (número órfão, §6.34).
            E vive numa FAIXA PRÓPRIA, sempre reservada: sobreposto ao campo,
            ele imprimia por cima do objeto de baixo do padrão de dado. Colisão
            se resolve por construção, nunca por ajuste de pixel (§6.29) — com a
            faixa reservada não existe posição em que os dois se encontrem. */}
        {spec.modo !== "padrao" && (
          <p
            className="flex shrink-0 items-center justify-center text-lg font-black"
            style={{ height: FAIXA_DO_NUMERAL, color: "#22315C" }}
          >
            {(revelando || paradoNaAula) ? (() => {
              const n = paradoNaAula ? (demo ?? demoMao ?? 0) : (spec.total ?? 0);
              const coisa = spec.modo === "flash-mao" ? (n === 1 ? "dedo" : "dedos") : "";
              return `${n === 1 ? "Era" : "Eram"} ${n}${coisa ? " " + coisa : ""}`;
            })() : ""}
          </p>
        )}
      </div>

      {/* As alternativas SOBEM DA BASE, e só depois do silêncio (§4). Enquanto
          os objetos estão na tela elas não existem: o convite é a OLHAR. */}
      {!emAula && !perguntando && (
        <p
          className="py-5 text-center text-base font-black"
          // O roxo da marca dá 4.35:1 neste tamanho — um fio abaixo do mínimo.
          // Um passo mais escuro passa sem mudar a identidade (§6.30).
          style={{ color: "#5B3FD9" }}
        >
          👀 Olhe rápido…
        </p>
      )}

      {/*
        Ver de novo.
        Fica ACIMA das alternativas de propósito: quem não viu precisa
        encontrá-lo antes de chutar, e não depois. A fase presa pela sonda não
        tira o botão da tela — presa é a máquina do roteiro, não a saída da
        criança; quem não pode reexibir é o `verDeNovo`, e ele se protege.
      */}
      {!emAula && fase === "perguntando" && escolha === null && !disabled && (
        <div className="mt-3 flex justify-center">
          <button
            type="button"
            onClick={verDeNovo}
            aria-label="Ver de novo"
            className="flex min-h-11 items-center gap-2 rounded-2xl border-2 px-4 text-sm font-black"
            style={{ borderColor: "#C7D7F0", background: "#F8FAFC", color: "#22315C" }}
          >
            <span aria-hidden>👀</span>
            <span>Ver de novo</span>
          </button>
        </div>
      )}

      {!emAula && perguntando && (
        <div
          role="group"
          aria-label="Alternativas"
          className="mt-3 flex flex-wrap justify-center gap-3"
        >
          {spec.alternativas.map(a => {
            const escolhida = escolha === a.valor;
            const certa = a.valor === spec.resposta;
            return (
              <motion.button
                key={String(a.valor)}
                type="button"
                onClick={() => armar(a.valor)}
                disabled={disabled || escolha !== null}
                // O idioma do botão é o do app: mesma altura, mesmo raio, e a
                // sombra sólida de 5px que a criança já viu em todas as outras
                // competências. Com anel fino e sombra difusa, os botões liam
                // como desabilitados — desenho novo onde nada mudou (§6.36).
                className="flex min-h-[74px] min-w-[84px] items-center justify-center rounded-2xl px-4 transition-all active:translate-y-1"
                style={{
                  fontFamily: "inherit",
                  fontWeight: 800,
                  color: "#22315C",
                  // Branco sobre o cartão branco, o botão sumia: sobrava a
                  // sombra de baixo e os numerais pareciam soltos no ar. Só o
                  // print mostrou — no jsdom nada tem cor computada, e o axe
                  // também não vê (§6.30). A superfície precisa existir.
                  border: "2px solid #C7D7F0",
                  boxShadow: `0 4px 0 ${escolha !== null && certa ? "#2FB98C" : "#C7D7F0"}`,
                  fontSize: a.rotulo.length > 2 ? 22 : 30,
                  // §4: "o botão escolhido BRILHA". O verde do acerto e o âmbar
                  // do erro suave — sem X, sem penalidade, é a ficha inteira.
                  background: escolha !== null
                    ? (certa ? "#D1FAE5" : escolhida ? "#FEF3C7" : "#F8FAFC")
                    : armada === a.valor
                      ? `color-mix(in srgb, ${tokens.cor.elementos.marcador} 26%, white)`
                      : "#F8FAFC",
                }}
                animate={semMovimento || (!escolhida && armada !== a.valor)
                  ? undefined
                  : { scale: [1, 1.12, 1] }}
                transition={{ duration: 0.35 }}
              >
                {/* No padrão, a peça do banco é desenhada pelo MESMO componente
                    da casa. Com o rótulo em texto, três bolas saíam em fila no
                    banco e em cacho na sequência: duas figuras para a mesma
                    peça, e a criança tendo de deduzir que eram a mesma (§6.33). */}
                {pecaDoBanco(a.valor)
                  ? <Peca peca={pecaDoBanco(a.valor)!} lado={54} />
                  : a.rotulo}
              </motion.button>
            );
          })}
        </div>
      )}

      {/* O confirmar. Mesmo gesto do resto do app: um gesto diferente por
          palco seria uma regra nova para a criança decorar em cada
          exercício. */}
      {!emAula && perguntando && escolha === null && armada !== null && !disabled && (
        <ConfirmarEscolha
          rotulo={rotuloDe(armada)}
          onOuvirDeNovo={() => falar?.(ditoDe(armada))}
          onConfirmar={() => { const v = armada; setArmada(null); escolher(v); }}
          onCancelar={() => setArmada(null)}
        />
      )}
    </div>
    </PalcoEscalado>
  );
}

/**
 * Uma peça do padrão. No nível crescente ela é um GRUPO, não um item.
 *
 * **O mesmo desenho na casa e no banco.** O print mostrou três maçãs em cacho
 * dentro da casa e três maçãs em fila no banco: a criança via duas figuras e
 * tinha de deduzir que eram a mesma peça. É o §6.33 — quando a peça aparece em
 * dois lugares, a forma é decidida uma vez e imposta nos dois; só o `lado` muda.
 */
function Peca({ peca, lado }: { peca: PecaDoPadrao; lado: number }) {
  if (peca.quantidade <= 1) {
    return (
      <span aria-label={chaveDaPeca(peca)} style={{ fontSize: lado * 0.62, lineHeight: 1 }}>
        {peca.emoji}
      </span>
    );
  }
  // Duas colunas: um cacho compacto, que cabe na casa e no botão sem mudar de
  // proporção. Uma fila cresceria com a quantidade e estouraria a casa no 4.
  const colunas = Math.min(2, peca.quantidade);
  const corpo = lado / (colunas + 0.6);
  return (
    <span
      aria-label={`${peca.quantidade} peças`}
      className="grid place-items-center"
      style={{
        gridTemplateColumns: `repeat(${colunas}, 1fr)`,
        fontSize: corpo,
        lineHeight: 1,
      }}
    >
      {Array.from({ length: peca.quantidade }).map((_, i) => (
        <span key={i}>{peca.emoji}</span>
      ))}
    </span>
  );
}

/**
 * A área depois do sumiço.
 *
 * §3 e §4 mandam a área ficar **vazia** enquanto a criança responde — e o print
 * mostrou o que "vazia" virou: um retângulo branco de 176px sem nada, que é a
 * moldura vazia lida como bug do §6.6 ("uma pessoa que conhece o projeto leu
 * como defeito — logo uma criança lê também").
 *
 * A saída não é devolver objetos: é **uma** marca, não contável, dizendo que
 * eles sumiram. Duas marcas já seriam uma quantidade na tela de uma ficha cuja
 * pergunta é uma quantidade.
 */
function AreaVazia() {
  return (
    <div className="flex h-full flex-col items-center justify-center gap-1">
      <span aria-hidden style={{ fontSize: 52, lineHeight: 1 }}>🙈</span>
      {/* `C.sub` (#6B7AA8) dá 4.22:1 sobre o branco — um fio abaixo do mínimo
          de 4.5:1, e a sonda mediu. Um passo mais escuro passa sem mudar a
          identidade da paleta. Mesma correção do §6.30. */}
      <span className="text-sm font-bold" style={{ color: "#4A5680" }}>
        Sumiram!
      </span>
    </div>
  );
}

/** §4 Preparação: "um ponto pisca no centro da área (fixa o olhar)". */
function PontoDeFixacao({ semMovimento }: { semMovimento: boolean | null }) {
  return (
    <div className="flex h-full items-center justify-center">
      <motion.span
        aria-hidden
        className="block rounded-full bg-indigo-600"
        style={{ width: 18, height: 18 }}
        animate={semMovimento ? undefined : { scale: [1, 0.6, 1], opacity: [1, 0.5, 1] }}
        transition={{ duration: 0.6, repeat: Infinity }}
      />
    </div>
  );
}

/**
 * §4 Contagem regressiva: "três pulsos suaves: 3… 2… 1 (**só visual, sem número
 * escrito**)".
 *
 * O parêntese da ficha é a especificação inteira desta função. Escrever "3 2 1"
 * na tela numa competência de 4 anos, cuja pergunta é um número, poria três
 * numerais no ar imediatamente antes das alternativas — e a criança que ainda
 * não lê número veria só piscos, enquanto a que lê veria uma dica falsa.
 *
 * ⚠️ E **três pulsos não são três pontos.**
 *
 * Isto desenhava três bolinhas lado a lado, as três na tela ao mesmo tempo,
 * oscilando com `repeat: Infinity`. O pai viu e disse: *"ele fica os três
 * pontinhos oscilando, ok, mas aí ele muda, pisca, muda"*.
 *
 * Ele estava descrevendo o pior desenho possível para esta ficha. A pergunta
 * da subitização é *quantos você viu* — e o app punha TRÊS OBJETOS EM FILA no
 * segundo anterior ao relance, no mesmo lugar onde o relance ia acontecer. A
 * criança que responde "3" leu a tela corretamente; quem errou fui eu.
 *
 * Pulso é evento no TEMPO. Ponto é objeto no ESPAÇO. A §4 pediu pulsos.
 *
 * Agora é **o mesmo ponto** da preparação — mesma cor, mesmo tamanho, mesmo
 * lugar — pulsando três vezes e encolhendo a cada uma, de modo que a contagem
 * tenha direção e ACABE. Nada aparece, nada se multiplica, e a quantidade na
 * tela antes do relance é sempre zero ou um.
 */
const PULSOS = 3;

function Regressiva({ semMovimento }: { semMovimento: boolean | null }) {
  return (
    <div role="presentation" className="flex h-full items-center justify-center">
      <motion.span
        aria-hidden
        className="block rounded-full bg-indigo-600"
        style={{ width: 18, height: 18 }}
        /* Três picos, cada um menor que o anterior: 3… 2… 1. O último vale
           quase nada, e é dele que o relance nasce. Sem `repeat` — uma
           regressiva que recomeça para sempre não está contando nada. */
        animate={semMovimento ? undefined : { scale: [1, 0.3, 0.78, 0.3, 0.56, 0.24] }}
        transition={{
          duration: (PULSOS * 300) / 1000,
          times: [0, 1 / 6, 2 / 6, 3 / 6, 4 / 6, 1],
          ease: "easeInOut",
        }}
      />
    </div>
  );
}
