// @vitest-environment jsdom
import React from "react";
import { describe, expect, it, vi } from "vitest";
import { fireEvent, render } from "@testing-library/react";
import { GameLoopExerciseRenderer } from "./GameLoopExerciseRenderer";
import { JOURNEY_FICHAS } from "../../curriculum/fichas";
import { generateRegisteredFichaQuestion, hasComposerFicha } from "../../curriculum/motores/composerCanary";
import type { Question } from "../../types";

/**
 * CLASS-007 — o portão do palco não pode ter porta dos fundos.
 *
 * Os reparos desta frente fecharam as alternativas DENTRO do palco: o prisma
 * precisa estar construído, a transformação precisa ter acontecido, o
 * experimento precisa ter rodado. Só que a casca desenhava uma segunda barra de
 * alternativas por fora, e essa barra não conhecia portão nenhum: a criança que
 * ignorasse a ação encontrava o mesmo rótulo logo abaixo, habilitado.
 *
 * ### A dívida do D068, e o que dela foi paga aqui
 *
 * A primeira versão deste arquivo media a coisa certa com o instrumento errado:
 * três listas escritas à mão diziam quais palcos desenham, quais têm portão e
 * quais são de produção. Lista positiva decide participação — é exatamente o
 * que o D068 proíbe —, e um palco novo podia nascer com a porta aberta sem
 * nenhum teste ficar vermelho.
 *
 * A lista de portões foi substituída por medição. E a medição cobrou o preço na
 * hora: a lista escrita à mão já estava TRÊS entradas atrás — `AL.03` L3 e
 * `N2.06` L1 e L2 tinham portão e ninguém sabia.
 *
 * O que ainda não é descoberta está dito no fim do arquivo, sem eufemismo.
 */

const casca = {
  status: null, idx: 0, timeLeft: 0, promptDone: true,
  guidedIdx: null, mockTutorialN: null, tutShow: null, journeyDone: false, flashHidden: false,
  sel: null, totalQFor: () => 5, track: { id: "x" }, aulaSuggest: false, guidedNarr: null,
  playAulinha: vi.fn(), setShowClockTutorial: vi.fn(), sound: false, peekAgain: vi.fn(),
  setJourneyDone: vi.fn(), orderTaps: [], handleOrderTap: vi.fn(), orderShake: null,
  hiddenOpts: [], armedOpt: null, setArmedOpt: vi.fn(),
} as unknown as React.ComponentProps<typeof GameLoopExerciseRenderer>;

/**
 * Os `(ficha, nível)` em que o rótulo da resposta ESTÁ na tela e o clique nele,
 * no mount, não vende nada. É a assinatura de um portão: a alternativa existe,
 * a criança a vê, e ela só passa a valer depois da ação que a ficha prescreve.
 *
 * Isto não é lista de inclusão: é o resultado medido, com catraca nos dois
 * sentidos. Portão que sumir reprova nomeando a ficha — que é o defeito da
 * CLASS-007 voltando — e portão novo também, para que ninguém acrescente um
 * sem que o inventário registre.
 */
const PORTOES_MEDIDOS = [
  "AL.03|3",
  // GM.02/F52: o portão é a AUDIÇÃO. As alternativas são palavras — "de manhã",
  // "à noite" — e a criança de quatro a seis anos não lê: o primeiro toque faz
  // o app dizer o rótulo, e só o segundo escolhe. A tela prometia isso por
  // escrito desde sempre ("Toque para OUVIR · toque de novo para escolher") e o
  // código não cumpria — falava e respondia no mesmo gesto. Os cinco níveis
  // entram aqui no instante em que a promessa passou a valer, que é o
  // resultado certo: portão novo aparece porque nasceu, não porque alguém o
  // escreveu na lista.
  "GM.02|1", "GM.02|2", "GM.02|3", "GM.02|4", "GM.02|5",
  "GE.04|3", "GE.04|4",
  "GE.07|1", "GE.07|2", "GE.07|3", "GE.07|4", "GE.07|5",
  "GE.09|1", "GE.09|3", "GE.09|5",
  "GM.11|1", "GM.11|2", "GM.11|3", "GM.11|5",
  "N2.06|1", "N2.06|2",
  // A conta armada: o teclado tem o dígito da resposta, e tocá-lo sozinho não
  // envia nada — a criança ainda precisa montar a coluna. Só apareceu depois de
  // a varredura ganhar sementes fixas; com uma amostra ao acaso por nível, ele
  // entrava e saía do inventário entre execuções.
  "N3.09|4",
  // N4.02/F98: a partir de L2 o arranjo exige o giro antes de responder — é o
  // reparo da CLASS-007 desta ficha, e ele aparece aqui assim que ela entra na
  // varredura. Um portão que nasce junto com a promoção é o resultado certo.
  "N4.02|3",
  // N3.04/F31: do L2 em diante escolher o caminho é a ação probatória — a barra
  // só abre depois da escolha. A ficha declara isso em `acaoProbatoria`, e os
  // quatro portões aparecem aqui no mesmo instante em que ela entra na
  // varredura. Portão que nasce junto com a ficha é o resultado certo.
  "N3.04|2", "N3.04|3", "N3.04|4", "N3.04|5",
  // N3.07/F33: onde as caixas existem, a barra só abre depois que a primeira
  // fecha em dez. Do L4 em diante as molduras somem e o portão some com elas —
  // é por isso que são três, e não cinco.
  "N3.07|1", "N3.07|2", "N3.07|3",
  // N3.08/F34: dois portões diferentes na mesma ficha. Nos L1 e L2 a barra
  // espera a criança tirar os soltos e chegar ao dez; nos L3 e L4 as molduras
  // já saíram e o que ela espera é a escolha do caminho. O L5 é mental e não
  // tem porta — nem promete uma.
  "N3.08|1", "N3.08|2", "N3.08|3", "N3.08|4",
  // N4.05/F99: um portão só, e é o L4. É o nível em que a criança declara qual
  // rosto da divisão a pergunta pede — sem essa declaração, quem trata tudo
  // como partição acerta metade por sorte e o SO_UM_SENTIDO, que é o alvo da
  // ficha, fica invisível.
  "N4.05|4",
  // N3.13/F41: um portão no L5. Num nível de cálculo mental, chutar e acertar é
  // indistinguível do domínio — dizer por onde foi é o que separa quem estimou
  // de quem teve sorte, e a barra espera essa declaração.
  "N3.13|5",

  /*
   * ⚠️ Estas 48 entram de uma vez porque a regra de ouvir-antes-de-escolher
   * chegou ao NUMERAL.
   *
   * Eu tinha aberto exceção, por escrito, em `opcaoQueSeOuve.ts`: "número e
   * símbolo não precisam — é o que o exercício ensina a ler". Raciocínio de
   * quem lê. O pai desfez a exceção no exercício do relance, onde as
   * alternativas são "1" e "2":
   *
   *   "tinha que dar essa opção de ouvir também, né? Um, dois, tu apertar
   *    nos botões e ouvir o som."
   *
   * Para quem tem quatro anos o algarismo 2 é tão ilegível quanto a palavra
   * "dois" — é exatamente isso que essas fichas existem para ensinar. Com o
   * numeral pedindo audição, 48 combinações que antes entregavam a resposta
   * num toque passaram a ter portão.
   */
  "N1.07|1",
  "N1.07|2",
  "N1.07|3",
  "N1.07|4",
  "N1.07|5",
  "N1.09|1",
  "N1.09|2",
  "N1.09|3",
  "N1.09|4",
  "N1.09|5",
  "N1.10|5",
  "N1.11|3",
  "N1.11|4",
  "N1.11|5",
  "N3.10|1",
  "N3.10|2",
  "N3.10|3",
  "N3.10|4",
  "N3.10|5",
  "N4.03|1",
  "N4.03|2",
  "N4.03|3",
  "N4.03|4",
  "N4.03|5",
  "N4.04|1",
  "N4.04|2",
  "N4.04|3",
  "N4.04|4",
  "N4.04|5",
  "N4.06|1",
  "N4.06|2",
  "N4.06|3",
  "N4.06|4",
  "N4.06|5",
  "N4.07|1",
  "N4.07|2",
  "N4.07|3",
  "N4.07|4",
  "N4.07|5",
  "N4.08|1",
  "N4.08|2",
  "N4.08|3",
  "N4.08|4",
  "N4.08|5",
  "N4.09|5",
  "N4.09|1",
  "N4.09|2",
  "N4.09|3",
  "N4.09|4",

  /*
   * ⚠️ Estas entram porque TODA alternativa passou a pedir ouvir+confirmar.
   *
   * A regra existia em dois palcos e faltava em treze — e ninguém via,
   * porque cada palco tem o seu teste e nenhum olhava o conjunto. O pai
   * encontrou o buraco no PRIMEIRO exercício da Jornada, depois de eu dizer
   * que estava resolvido. Ver `escolherExigeConfirmar.test.tsx`.
   */
  "AL.01|5",
  "GM.03|1",
  "GM.03|2",
  "GM.03|3",
  "GM.03|4",
  "GM.03|5",
  "GM.04|1",
  "GM.04|2",
  "GM.04|3",
  "GM.04|4",
  "GM.04|5",
  "N1.01|5",
  "N2.04|1",
  "N2.04|2",
  "N2.04|3",
  "N2.04|4",
  "N2.04|5",
  "N2.05|1",
  "N2.05|2",
  "N2.05|3",
  "N2.05|4",
  "N2.05|5",
  "N3.04|1",
  "N3.05|1",
  "N3.05|2",
  "N3.05|3",
  "N3.05|4",
  "N3.05|5",
  "N3.06|1",
  "N3.06|2",
  "N3.06|3",
  "N3.06|4",
  "N3.06|5",
  "N3.07|4",
  "N3.07|5",
  "N3.08|5",
  "N3.12|1",
  "N3.12|2",
  "N3.12|3",
  "N3.12|4",
  "N3.12|5",
  "N3.13|1",
  "N3.13|2",
  "N3.13|3",
  "N3.13|4",
  "N4.05|1",
  "N4.05|2",
  "N4.05|3",
  "N4.05|5",
  "PE.01|1",
  "PE.01|2",
  "PE.01|3",
  "PE.01|4",
  "PE.01|5",
];

/**
 * Palcos de PRODUÇÃO: a criança fabrica a resposta, e nenhum botão a carrega.
 *
 * Os `options` destas questões existem para o Radar — são nomes de erro, não
 * alternativas. A barra da casca os desenhava assim mesmo, e o rótulo certo era
 * clicável: em `N4.12` bastava tocar em "quociente ajustado" para vencer os
 * cinco níveis sem estimar nada.
 *
 * A prova aqui é pela ausência, e ausência é fácil de conseguir quebrando o
 * palco — então o teste também cobra que o botão de confirmar exista.
 */
const PALCOS_DE_PRODUCAO: Array<[string, number[], string]> = [
  ["N4.12", [1, 2, 3, 4, 5], "Confirmar esta estimativa"],
  ["GE.10", [3], "Conferir reconstrução"],
  ["GE.10", [5], "Conferir três vistas"],
];

/**
 * Sementes fixas para o inventário.
 *
 * Sem elas a varredura media uma amostra ao acaso por nível, e um palco como o
 * `vertical` de `N3.09` ora desenhava o rótulo da resposta num botão, ora não —
 * o inventário aparecia e sumia entre execuções. Inventário que muda sozinho
 * não é catraca, é ruído.
 */
const SEMENTES = [0x2f6e2b1, 0x5bd1e99, 0x1a2b3c4];
const originalRandom = Math.random;
function semear(semente: number): void {
  let estado = semente >>> 0;
  Math.random = () => { estado = (estado * 1664525 + 1013904223) >>> 0; return estado / 0x100000000; };
}

const rotuloDaResposta = (q: Question): string => {
  const opcoes = q.options ?? [];
  const certa = opcoes.find(option => q.evaluate?.(option.value)) ?? opcoes.find(option => option.value === q.answer);
  return String(certa?.label ?? certa?.value ?? q.answer);
};

/**
 * O rótulo está na tela? Algum clique nele, sozinho e no mount, vende o acerto?
 *
 * Cada candidato é clicado num render limpo: o primeiro clique pode desabilitar
 * a tela inteira, e reaproveitar o render diria que a porta está fechada
 * justamente onde ela acabou de ser usada.
 */
function medirPorta(q: Question): { naTela: number; vende: boolean } {
  const rotulo = rotuloDaResposta(q);
  const retaInterativa = q.kind === "numberline" && q.uiProps?.interactive === true;
  const primeiro = render(<GameLoopExerciseRenderer {...casca} q={q} handlePick={vi.fn()} />);
  const indices = [...primeiro.container.querySelectorAll("button")]
    .map((botao, indice) => ({ botao, indice }))
    .filter(({ botao }) => (botao.textContent ?? "").trim() === rotulo
      || (retaInterativa && botao.getAttribute("aria-label") === `posição ${rotulo}`))
    .map(({ indice }) => indice);
  primeiro.unmount();
  if (retaInterativa) expect(indices, "A mesma resposta deve aparecer só na marca da reta").toHaveLength(1);

  let vende = false;
  for (const indice of indices) {
    const handlePick = vi.fn();
    const { container, unmount } = render(<GameLoopExerciseRenderer {...casca} q={q} handlePick={handlePick} />);
    const botao = container.querySelectorAll("button")[indice] as HTMLButtonElement | undefined;
    if (botao && !botao.disabled) {
      fireEvent.click(botao);
      if (handlePick.mock.calls.some(chamada => (q.evaluate ? q.evaluate(chamada[0]) : chamada[0] === q.answer))) vende = true;
    }
    unmount();
  }
  return { naTela: indices.length, vende };
}

function montar(id: string, nivel: number) {
  const q = generateRegisteredFichaQuestion(id, nivel) as Question;
  const view = render(<GameLoopExerciseRenderer {...casca} q={q} handlePick={vi.fn()} />);
  return { q, view };
}

describe("CLASS-007 na casca — o portão do palco não pode ter porta dos fundos", () => {
  it("o inventário de portões é o medido, e nenhum portão some", { timeout: 600000 }, () => {
    const medidos: string[] = [];
    let comRotuloNaTela = 0;
    for (const ficha of JOURNEY_FICHAS.filter(item => hasComposerFicha(item.id))) {
      for (let nivel = 1; nivel <= 5; nivel += 1) {
        // Um portão só conta como portão se estiver fechado em TODA semente em
        // que o rótulo apareceu. Vender numa delas já é porta aberta.
        let apareceu = false;
        let vendeuAlguma = false;
        for (const semente of SEMENTES) {
          semear(semente);
          const q = generateRegisteredFichaQuestion(ficha.id, nivel) as Question;
          Math.random = originalRandom;
          const { naTela, vende } = medirPorta(q);
          if (!naTela) continue;
          apareceu = true;
          if (vende) vendeuAlguma = true;
        }
        if (!apareceu) continue;
        comRotuloNaTela += 1;
        if (!vendeuAlguma) medidos.push(`${ficha.id}|${nivel}`);
      }
    }

    const sumiram = PORTOES_MEDIDOS.filter(chave => !medidos.includes(chave)).sort();
    const novos = medidos.filter(chave => !PORTOES_MEDIDOS.includes(chave)).sort();

    expect(sumiram, `portões que desapareceram — a ação voltou a ser contornável:\n${sumiram.join("\n")}`).toEqual([]);
    expect(novos, `portões novos, não inventariados — registre-os:\n${novos.join("\n")}`).toEqual([]);

    // Prova de vida: se a medição parasse de ver rótulo na tela, "nenhum portão
    // sumiu" passaria a significar "não olhei", e o gate ficaria verde calado.
    expect(comRotuloNaTela, "a varredura parou de enxergar o rótulo da resposta na tela").toBeGreaterThan(200);
  });

  it("onde a criança produz a resposta, nenhum botão a entrega — e o caminho existe", () => {
    for (const [id, niveis, confirmar] of PALCOS_DE_PRODUCAO) {
      for (const nivel of niveis) {
        const { q, view } = montar(id, nivel);
        const comORotulo = [...view.container.querySelectorAll("button")]
          .filter(botao => botao.textContent?.trim() === rotuloDaResposta(q));
        expect(comORotulo.length, `${id} L${nivel}: o rótulo da resposta está clicável`).toBe(0);
        const caminho = [...view.container.querySelectorAll("button")]
          .filter(botao => botao.textContent?.trim() === confirmar);
        expect(caminho.length, `${id} L${nivel} ficou sem "${confirmar}"`).toBeGreaterThan(0);
        view.unmount();
      }
    }
  });

  it("quem só ilustra continua recebendo a barra: suprimir ali deixaria a questão sem resposta", () => {
    // A direção perigosa do mesmo ajuste. `tabuada`, `area` e `deslocamento`
    // mostram o material e não desenham alternativa nenhuma; sem a barra da
    // casca a criança ficaria olhando uma cena sem ter onde responder.
    for (const id of ["N4.03", "N4.08", "N4.09"]) {
      const { q, view } = montar(id, 1);
      const habilitados = [...view.container.querySelectorAll("button")]
        .filter(botao => !botao.disabled && (q.options ?? []).some(o => String(o.label ?? o.value) === botao.textContent?.trim()));
      expect(habilitados.length, `${id} ficou sem caminho para responder`).toBeGreaterThan(0);
      view.unmount();
    }
  });
});

/**
 * ### O que ainda NÃO é descoberta, dito sem eufemismo
 *
 * O inventário acima descobre onde EXISTE portão. Ele não descobre onde
 * DEVERIA existir: para isso seria preciso a ficha declarar, de forma legível
 * por máquina, qual interação ela trata como probatória. Hoje o que mais se
 * aproxima é `micro.dominio.exige.evidencia`, e ele significa outra coisa — a
 * medição em `evidenciaExigidaNaoSeCompra.test.tsx` mostra que, nas 88 fichas
 * que o declaram, a evidência acompanha TODA resposta certa do nível: é uma
 * condição do item, não uma ação a executar.
 *
 * Declarar a ação probatória é decisão de cânone e não se toma por conta
 * própria. Até lá, a catraca acima é o que impede um portão de sumir sem que
 * alguém seja avisado.
 */
