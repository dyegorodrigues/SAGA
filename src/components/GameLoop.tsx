import { Icone } from "./icones/Icone";
import { OuvirDeNovo } from "./gameloop/OuvirDeNovo";
import React, { useState, useEffect, useRef } from "react";
import { AnswerMeta, Kid, Track, Question, Progress, JardimTrackState } from "../types";
import { applyJourneyAnswer } from "../curriculum/motores/progressEngine";
import { applyJardimRound, type JardimAttempt, type JardimRoundResult } from "../curriculum/motores/jardimEngine";
import { tentativaJardimDoTerminal, type JardimMissionSummary } from "../curriculum/motores/jardimSession";
import { auth, logTelemetryToCloud } from "../lib/firebase";
import { missionCoins, perfectMissionXpBonus, rewardForTerminalAnswer } from "../lib/rewardPolicy";
import {
  C, FONT, BODY, Mascote, StarChip, ProgressBar, SoundBtn, Burst, sfx, speak, stopSpeak, pickVoice, applyTheme,
} from "./Mascot";
import { hasTutorial, tutorialSteps, hasAulinha, aulaSeen, markAulaSeen } from "../utils/tutorials";
import { GameLoopExerciseRenderer } from "./gameloop/GameLoopExerciseRenderer";
import { QuestionPrompt } from "./gameloop/QuestionPrompt";
import { nivelDeRetomada } from "../curriculum/motores/praticaCatalogo";
import { TETO_DA_FALA_MS, podeSeguir, tempoMinimoDoPasso } from "./gameloop/ritmoDaAulinha";
import {
  authorialFeedbackHoldMs,
  evidenciasDaResposta,
  isMotorSlip,
  isRetryableAnswer,
  misconceptionForAnswer,
  ownsAuthorialFeedback,
  ownsAuthorialRetry,
} from "./gameloop/answerPolicy";
import {
  createQuestionDiagnostics,
  recordQuestionAttempt,
  summarizeQuestionDiagnostics,
} from "./gameloop/questionDiagnostics";

interface GameProps {
  kid: Kid;
  track: Track;
  prog0: Progress;
  sound: boolean;
  onToggleSound: () => void;
  onCommit: (p: Progress, right: boolean, stars: number, ms: number, missionDone?: boolean) => void;
  firstMissionToday?: boolean;
  onExit: () => void;
  onAlbum: () => void;
  stage: number;
  /** missão de nível escolhido no seletor 🎯: sem aquecimento e sem revisão do banco */
  exactLvl?: boolean;
  rescue?: { requiredLevel: number; questionBudget: number };
  /** Jornada é o default; Jardim compartilha a casca, nunca o motor conceitual. */
  progressionMode?: "journey" | "garden" | "practice";
  fixedReviewLevel?: number;
  senseiAutoLevel?: number;
  gardenState?: JardimTrackState;
  onGardenRound?: (result: JardimRoundResult, summary: JardimMissionSummary) => void;
}


const qSig = (q: Question) =>
  [
    q.kind,
    q.prompt,
    q.answer,
    q.expr || q.big || "",
    q.a ?? "",
    q.b ?? "",
    q.n ?? "",
    q.t ?? "",
    q.u ?? "",
    q.story || "",
    (q.coins || []).join("."),
    (q.notes || []).join("."),
    (q.rows || []).map((r) => r.e + r.n).join("."),
    (q.items || []).map((i) => i.e + i.pos).join("."),
  ].join("|");

const qSpeech = (q: Question, withHowto = true) => {
  if (q.kind === "rapid-fire" && q.expr) {
    const conta = q.expr
      .replace(/\s*=\s*\?$/, "")
      .replace(" + ", " mais ").replace(" - ", " menos ")
      .replace(" × ", " vezes ").replace(" ÷ ", " dividido por ");
    return `Quanto é ${conta}?`;
  }
  // Na soma concreta, a instrução gravada acompanha os objetos. Sem objetos, a voz diz as parcelas.
  const usaFalaDaFicha = q.kind === "emojirow-riscar-f15"
    || (q.kind === "visual-addition-f13" && q.uiProps?.representacao !== "objetos");
  const base = q.kind === "story" ? q.story || ""
    : (usaFalaDaFicha && q.audioPrompt) || q.prompt + (q.kind === "math" ? " ... " + q.expr : "");
  // sayTarget = o som-alvo falado mas nunca escrito (não entrega a resposta na tela)
  const alvo = q.sayTarget ? " ... " + q.sayTarget : "";
  // howto = instrução de COMO fazer; falada só na 1ª questão (evita repetição robótica)
  // Estas fichas já dizem o gesto junto com a pergunta. Concatenar outra
  // instrução repetia a mesma ação e impedia usar a gravação curta.
  const enunciadoCompleto = q.kind === "touchcount" || q.kind === "visual-addition-f13" || q.kind === "emojirow-riscar-f15" || q.kind === "touchplace" || q.uiProps?.vizinho === true;
  return base + alvo + (withHowto && !enunciadoCompleto && q.howto ? " ... " + q.howto : "");
};

function sanitizeQ(q: Question) {
  const { review, sig, ...rest } = q;
  return JSON.parse(JSON.stringify(rest));
}

// nomes falados dos números nas aulinhas (a mãozinha conta em PALAVRAS, não dígitos)
const NUM_PT = [
  "Um", "Dois", "Três", "Quatro", "Cinco", "Seis", "Sete", "Oito", "Nove", "Dez",
  "Onze", "Doze", "Treze", "Catorze", "Quinze", "Dezesseis", "Dezessete", "Dezoito", "Dezenove", "Vinte",
];
const numPt = (n: number) => NUM_PT[n - 1] || String(n);

function drawQuestion(track: Track, p: Progress, lvlOverride?: number, pure = false) {
  // pure = missão de nível escolhido a dedo (seletor 🎯): sem revisão do banco,
  // só questões DAQUELE nível — é o que o pai/criança pediu para ver/treinar
  const bank = p.bank || [];
  if (!pure && bank.length && Math.random() < 0.35) {
    const item = bank[Math.floor(Math.random() * bank.length)];
    const q = JSON.parse(JSON.stringify(item.q));
    if (q.kind !== "groups" && Array.isArray(q.options)) {
      q.options = fisherYates(q.options);
    }
    return { ...q, review: true, sig: item.sig };
  }
  return track.gen(lvlOverride ?? p.lvl);
}

function praticaSignature(q: Question): string {
  if (q.kind === "visual-addition-f13") return `${q.uiProps?.a}+${q.uiProps?.b}`;
  if (q.kind === "emojirow-riscar-f15") return `${q.uiProps?.total}-${q.uiProps?.remover}`;
  return qSig(q);
}


/* O tamanho da missão mora fora daqui porque não é decisão de UI: ele decide o
   que a coroa consegue observar, e quem audita essa invariante não pode ser
   obrigado a carregar a árvore de componentes para lê-lo. */
import { TOTAL_Q, WARMUP_QUESTIONS, totalQFor, warmupLvl } from "./gameloop/tamanhoDaMissao";
import { evaluateSpacedRepetition, trackMisconception } from "../curriculum/motores/radarEngine";
import { fisherYates } from "../utils/shuffle";

export function GameLoop({
  kid,
  track,
  prog0,
  sound,
  onToggleSound,
  onCommit,
  onExit,
  onAlbum,
  stage,
  firstMissionToday = false,
  exactLvl = false,
  rescue,
  progressionMode = "journey",
  fixedReviewLevel,
  senseiAutoLevel,
  gardenState,
  onGardenRound,
}: GameProps) {
  const gardenMode = progressionMode === "garden";
  const practiceMode = progressionMode === "practice";
  const practiceAuto = practiceMode && fixedReviewLevel === undefined;
  const [retomada, setRetomada] = useState(() => practiceAuto ? nivelDeRetomada(prog0) : undefined);
  const [idx, setIdx] = useState(0);
  const [t0, setT0] = useState(() => Date.now());
  const [prog, setProg] = useState<Progress>(() => ({ ...prog0 }));
  const [q, setQ] = useState<Question>(() => drawQuestion(
    track,
    prog0,
    fixedReviewLevel ?? retomada ?? ((gardenMode || exactLvl) ? prog0.lvl : warmupLvl(prog0.lvl)),
    gardenMode || exactLvl,
  ));
  const [status, setStatus] = useState<"right" | "wrong" | null>(null);
  const [sel, setSel] = useState<any>(null);
  const [stars, setStars] = useState(0);
  const [ok, setOk] = useState(0);
  const [independentOk, setIndependentOk] = useState(0);
  const [timeLeft, setTimeLeft] = useState<number | null>(null);
  const [isTimeout, setIsTimeout] = useState(false);
  const [toast, setToast] = useState<string | null>(null);
  const [msg, setMsg] = useState<string | null>(null);

  const [done, setDone] = useState(false);
  const [bonus, setBonus] = useState(0);
  const [replays, setReplays] = useState(0);
  // A condição de "primeira missão" pertence ao início da sessão. O commit final
  // atualiza o log e pode mudar a prop antes da tela de resultado renderizar.
  const firstMissionRewardRef = useRef(firstMissionToday);
  // Fluidez: guarda a transição pendente para a criança PULAR com um toque
  const advanceRef = useRef<null | (() => void)>(null);
  const lastSpokenPromptRef = useRef<string | null>(null);
  const lastSpokenKindRef = useRef<string | null>(null);

  // Pula na hora: corta a voz e vai para a próxima (criança no comando do ritmo)
  const advanceNow = () => {
    if (!advanceRef.current) return;
    stopSpeak();
    const go = advanceRef.current;
    advanceRef.current = null;
    go();
  };

  // Sair da tela = voz morre NA HORA (o app não pode continuar falando fora dele)
  useEffect(() => () => stopSpeak(), []);

  // AI Tutor states
  const [guidedIdx, setGuidedIdx] = useState<number | null>(null);
  const [mockTutorialN, setMockTutorialN] = useState<number | null>(null);

  useEffect(() => {
    if (guidedIdx === null) setMockTutorialN(null);
  }, [guidedIdx]);
  const [qErrors, setQErrors] = useState(0);
  const [hiddenOpts, setHiddenOpts] = useState<any[]>([]);
  const [showClockTutorial, setShowClockTutorial] = useState(false);
  // kind `order` (ordenar/sequenciar): a criança toca as cenas na ordem certa
  const [orderTaps, setOrderTaps] = useState<any[]>([]);
  const [orderShake, setOrderShake] = useState<any>(null);
  // kind `flash` (subitização): o grupo aparece por ~2s e some — "quantos eram?"
  const [flashHidden, setFlashHidden] = useState(false);
  const [hintsUsed, setHintsUsed] = useState(0);
  const helpUsedRef = useRef(false);
  // tutorial guiado 👉 generalizado: legenda do passo atual (null = parado)
  const [guidedNarr, setGuidedNarr] = useState<string | null>(null);
  // aula com IMAGENS: cena que o passo atual do tutorial manda mostrar (null = a da questão)
  const [tutShow, setTutShow] = useState<Record<string, any> | string | number | null>(null);
  // kind `journey` (viagem narrada): true quando a viagem terminou e a pergunta aparece
  const [journeyDone, setJourneyDone] = useState(false);
  // TOQUE DUPLO inteligente (auditoria HCI-Kids): em questões audíveis, o 1º toque
  // numa opção só OUVE e arma (borda amarela); o 2º toque na MESMA opção confirma.
  // Mata o 🔊 microscópico: a criança nunca mais é penalizada por pontaria.
  const [armedOpt, setArmedOpt] = useState<any>(null);
  // AULINHA 🎬: banner de re-oferta (após 2 erros seguidos) + fim-de-aula + 1ª visita
  const [aulaSuggest, setAulaSuggest] = useState(false);
  const wrongStreakRef = useRef(0);
  const aulaEndRef = useRef<null | (() => void)>(null);
  const qRef = useRef<Question>(q);
  const questionDiagnosticsRef = useRef(createQuestionDiagnostics());
  const gardenAttemptsRef = useRef<JardimAttempt[]>([]);
  const gardenDurationRef = useRef(0);

  useEffect(() => {
    // O Jardim mede RT em silêncio. `rt_alvo` nunca vira cronômetro visível.
    // F13 e F15 também usam o tempo só como referência de fluência.
    const medeSemLimitar = gardenMode || practiceMode || q.kind === "visual-addition-f13" || q.kind === "emojirow-riscar-f15";
    if (!medeSemLimitar && q.rt_max_s && !status && !done && (q.kind !== 'journey' || journeyDone)) {
      setTimeLeft(q.rt_max_s);
      const iv = setInterval(() => {
        setTimeLeft((v) => {
          if (v && v > 1) return v - 1;
          clearInterval(iv);
          return 0;
        });
      }, 1000);
      return () => clearInterval(iv);
    } else {
      setTimeLeft(null);
    }
  }, [q, status, done, journeyDone, gardenMode, practiceMode]);

  qRef.current = q;
  // timers das aulinhas: registrados aqui e LIMPOS ao trocar de questão (aula nunca
  // "vaza" para a questão seguinte falando números da anterior)
  const aulaTimersRef = useRef<{ t: number[]; i: number[] }>({ t: [], i: [] });
  const aulaT = (f: () => void, ms: number) => { aulaTimersRef.current.t.push(window.setTimeout(f, ms)); };
  const aulaI = (f: () => void, ms: number) => { const id = window.setInterval(f, ms); aulaTimersRef.current.i.push(id); return id; };
  const stopAulaTimers = () => {
    aulaTimersRef.current.t.forEach((id) => clearTimeout(id));
    aulaTimersRef.current.i.forEach((id) => clearInterval(id));
    aulaTimersRef.current = { t: [], i: [] };
  };
  // decidida UMA vez na montagem: a 1ª questão da missão ganha aula automática se a
  // criança nunca viu a aulinha deste kind (depois disso, só botão/algoritmo)
  const palcoNarraPergunta = q.kind === "moldura" || q.kind === "fileira";
  const palcoRepetePergunta = q.kind === "touchplace";
  const chaveDaAula = palcoNarraPergunta ? `${q.kind}:${q.uiProps?.modo ?? ""}` : q.kind;
  const [autoAula, setAutoAula] = useState(() => hasAulinha(q) && !aulaSeen(kid.id, chaveDaAula));
  // Entre o início da questão e o primeiro passo, a demonstração já é dona
  // do palco. Nesse intervalo, os relógios e os toques da questão aguardam.
  const demonstrando = autoAula || guidedNarr !== null || guidedIdx !== null;
  const [promptDone, setPromptDone] = useState(!sound);
  const [audioChoicePromptVisible, setAudioChoicePromptVisible] = useState(false);

  // Update autoAula state on question change
  useEffect(() => {
    setAutoAula(idx === 0 && hasAulinha(q) && !aulaSeen(kid.id, chaveDaAula));
    setPromptDone(!sound);
  }, [q, idx, kid.id]);

  useEffect(() => {
    applyTheme(kid.theme);
    pickVoice();
  }, [kid.theme]);

  // reset do sequenciamento a cada questão nova (+ mata timers de aulinha em curso)
  useEffect(() => {
    setOrderTaps([]);
    setOrderShake(null);
    setGuidedNarr(null);
    setTutShow(null);
    setJourneyDone(false);
    setAudioChoicePromptVisible(false);
    stopAulaTimers();
    setGuidedIdx(null);
    setQErrors(0);
    setHiddenOpts([]);
    helpUsedRef.current = false;
    answeredRef.current = false;
    questionDiagnosticsRef.current = createQuestionDiagnostics();
    setArmedOpt(null);
  }, [q]); // eslint-disable-line react-hooks/exhaustive-deps

  // Tutorial guiado 👉 (generalizado): toca os passos narrados do kind, um a um,
  // com a cena visível. A mãozinha do Contar, agora para qualquer cena nova.
  const startGuidedTutorial = (isAuto: boolean = true) => {
    if (guidedNarr !== null || status) return;
    const steps = tutorialSteps(q);
    if (!steps.length) {
      fireAulaEnd();
      return;
    }
    sfx.level();
    const q0 = qRef.current;
    let i = 0;
    const play = () => {
      if (qRef.current !== q0) return; // a questão mudou no meio: aula morta
      if (i >= steps.length) {
        setGuidedNarr(null);
        setTutShow(null);
        fireAulaEnd();
        return;
      }
      const st = steps[i++];
      setGuidedNarr(st.say);
      setTutShow(st.show ?? null);

      /*
       * O passo dura o MAIOR entre a fala e o tempo mínimo da cena.
       *
       * Antes o ritmo vinha só do `onEnd` da fala. Num aparelho sem voz pt-BR
       * instalada — e são muitos: medido aqui, `speechSynthesis.getVoices()`
       * devolve ZERO — a fala termina em erro no mesmo quadro em que começa.
       * Os quatro passos da aulinha da N1.01 passavam em menos de um segundo:
       * a criança não via o ovo ir para o dino, via um piscar. O pai relatou
       * exatamente isso — "não aparece indo a banana pro macaco".
       *
       * A regra e o porquê de cada número estão em `ritmoDaAulinha`.
       */
      const minimo = tempoMinimoDoPasso(st);
      if (!sound) { aulaT(play, minimo); return; }

      let falaAcabou = false;
      let tempoAcabou = false;
      let seguiu = false;
      const seguir = () => {
        if (seguiu || qRef.current !== q0) return;
        seguiu = true;
        aulaT(play, 550);
      };
      const talvezSeguir = () => { if (podeSeguir(falaAcabou, tempoAcabou)) seguir(); };
      aulaT(() => { tempoAcabou = true; talvezSeguir(); }, minimo);
      aulaT(seguir, minimo + TETO_DA_FALA_MS);
      speak(st.say, { ...(q.lang ? { lang: q.lang } : {}), onEnd: () => { falaAcabou = true; talvezSeguir(); } });
    };
    play();
  };

  /* ---------------- AULINHA 🎬 (orquestração do momento 0) ----------------
     Uma porta única para TODA mini-aula (mãozinha animada dos kinds antigos ou
     passos narrados dos novos). Regras (pedido do Zeus): automática na 1ª visita
     ao kind; botão "ver de novo" sempre; re-oferta após 2 erros seguidos. */

  // avisa quem estiver esperando o fim da aula (ex.: falar o enunciado depois dela)
  const fireAulaEnd = () => {
    const f = aulaEndRef.current;
    aulaEndRef.current = null;
    if (f) f();
    else setPromptDone(true);
  };

  const playAulinha = (isAuto: boolean = false) => {
    if (status) return;
    helpUsedRef.current = true;
    setAulaSuggest(false);
    markAulaSeen(kid.id, chaveDaAula);
    if (q.kind === "count") startGuidedCount(isAuto);
    else if (q.kind === "sum") startGuidedSum(isAuto);
    else if (q.kind === "subvis") startGuidedSubvis(isAuto);
    else if (q.kind === "tens") startGuidedTens(isAuto);
    else startGuidedTutorial(isAuto);
  };

  // A primeira demonstração toma a vez da cena. Ao liberar a questão,
  // só o dono do enunciado fala: a moldura e a fileira aguardam as alternativas.
  useEffect(() => {
    if (!autoAula) return;
    aulaEndRef.current = () => setAutoAula(false);
    const t = setTimeout(() => {
      playAulinha(true);
    }, 120);
    return () => clearTimeout(t);
  }, [autoAula, q]); // eslint-disable-line react-hooks/exhaustive-deps

  const tentarAgora = () => {
    // Uma demonstração interrompida ainda conta como apoio nesta questão.
    // A próxima questão começa com seu próprio enunciado e evidência.
    stopAulaTimers();
    stopSpeak();
    setGuidedIdx(null);
    setGuidedNarr(null);
    setTutShow(null);
    fireAulaEnd();
  };

  // gancho de verificação (?e2e=1): expõe a questão atual pro harness dirigir os
  // cliques (respostas certas/erradas de propósito). Inócuo em produção.
  useEffect(() => {
    try {
      if (typeof window !== "undefined" && window.location.search.includes("e2e=1")) { (window as any).__q = q; (window as any).__idx = idx; }
    } catch (e) {}
  }, [q]);

  // flash (subitização): mostra o grupo por um relance, depois esconde.
  // Tempo curto (e menor em níveis altos) para treinar reconhecer SEM contar.
  const peekMs = q.uiProps?.flashDurationMs || ((q.n ?? 0) <= 3 ? 2000 : (q.n ?? 0) <= 5 ? 1700 : 1400);
  useEffect(() => {
    if (q.kind !== "flash" && !q.uiProps?.flashDurationMs) return;
    setHintsUsed(0);
    setFlashHidden(false);
    const t = setTimeout(() => setFlashHidden(true), peekMs);
    return () => clearTimeout(t);
  }, [q, idx, peekMs]);

  // "Ver de novo": re-mostra o grupo por um instante (gentil — a faixa é pequena
  // de propósito, então reolhar não vira contagem lenta).
  const peekAgain = () => {
    if (status) return;
    helpUsedRef.current = true;
    if (sound) sfx.tick();
    setHintsUsed(h => h + 1);
    setFlashHidden(false);
    setTimeout(() => setFlashHidden(true), 1200);
  };

  const handleOrderTap = (value: any) => {
    if (status) return;
    const seq = q.answer as any[];
    const expected = seq[orderTaps.length];
    if (value === expected) {
      const nt = [...orderTaps, value];
      setOrderTaps(nt);
      if (sound) sfx.tick();
      if (nt.length === seq.length) handlePick(value, true); // completou → resolve
    } else {
      // toque fora de ordem: sacode, marca erro (conta como bad) e recomeça — nunca trava
      setOrderShake(value);
      if (sound) sfx.wrong();
      setTimeout(() => {
        setOrderTaps([]);
        setOrderShake(null);
      }, 450);
    }
  };

  useEffect(() => {
    // journey narra sozinho; na 1ª visita com aulinha automática, a AULA vem primeiro
    // e o enunciado é falado ao fim dela (ver efeito da aulinha)
    if (sound && !done && !status && q.kind !== "journey" && q.kind !== "audiochoice" && q.kind !== "rapid-fire" && !palcoNarraPergunta && !autoAula) {
      const isFirstQ = idx === 0;
      const isNewKind = lastSpokenKindRef.current !== q.kind;
      const spokenPrompt = qSpeech(q, false);
      const isNewPrompt = lastSpokenPromptRef.current !== spokenPrompt;

      // Estratégia Inteligente de Áudio:
      // Fala a pergunta em voz alta se for a 1ª questão da missão (isFirstQ)
      // OU se mudou o tipo/formato de ficha (isNewKind)
      // OU se a pergunta em si mudou (isNewPrompt)
      if (isFirstQ || isNewKind || isNewPrompt || q.uiProps?.vizinho === true) {
        lastSpokenPromptRef.current = spokenPrompt;
        lastSpokenKindRef.current = q.kind;

        let ativa = true;
        const timer = setTimeout(() => setPromptDone(true), 2500);

        speak(qSpeech(q, isFirstQ), {
          ...(q.lang ? { lang: q.lang } : {}),
          onEnd: () => {
            clearTimeout(timer);
            if (ativa) setPromptDone(true);
          }
        });
        return () => { ativa = false; clearTimeout(timer); };
      } else {
        // Para questões subsequentes do MESMO tipo E com a MESMA pergunta:
        // Evita voz robótica repetitiva. A criança visualiza a questão diretamente e pode clicar no Mascote para ouvir se quiser.
        lastSpokenKindRef.current = q.kind;
        setPromptDone(true);
      }
    } else if (!sound || palcoNarraPergunta) {
      setPromptDone(true);
    }
  }, [q, idx, sound, done, status, autoAula]); // eslint-disable-line react-hooks/exhaustive-deps

  // journey: ao terminar a viagem, faz a pergunta de reconhecimento
  useEffect(() => {
    if (journeyDone && sound && !status) speak(q.prompt);
  }, [journeyDone]); // eslint-disable-line react-hooks/exhaustive-deps

  // UI e persistência usam a mesma política. No replay o bônus da primeira missão
  // não se repete; no Misto a tela mostra o mesmo 2× que o App credita.
  const completionRewardMode = track.id === "mista" || track.id === "mixed"
    ? "mixed"
    : gardenMode
      ? "garden"
      : "journey";
  const firstMissionReward = firstMissionRewardRef.current && replays === 0;
  const coinsEarned = track.contentStatus === "fallback"
    ? 0
    : missionCoins(ok, completionRewardMode, firstMissionReward);

  useEffect(() => {
    if (sound && done) {
      sfx.fanfare();
    }
  }, [done]); // eslint-disable-line react-hooks/exhaustive-deps

  // trava SÍNCRONA anti-spam de toque (auditoria: 2 toques no mesmo tick passavam
  // pelo `status` ainda nulo e gravavam progresso em dobro / pulavam questões)
  const answeredRef = useRef(false);

  const handlePick = (val: any, forcedRight?: boolean, answerMeta?: AnswerMeta) => {
    if (val === "__timeout__") setIsTimeout(true);
    if (status || answeredRef.current) return;
    if (demonstrando) return;

    // forcedRight: usado por interações que decidem o acerto por conta própria (ex.: `order`)
    const right = forcedRight !== undefined ? forcedRight : val === q.answer;

    // FILTRO MOTOR (§8.3-bis): erro de dedo não é erro de cabeça. Não pontua,
    // não gasta tentativa, não vira tag, não alimenta o Radar, não aparece no
    // painel dos pais. Nem som de erro — a criança não errou nada.
    if (!right && isMotorSlip(answerMeta)) {
      speak("Quase! Põe de novo com calma.");
      setToast("Quase! Tenta de novo");
      setTimeout(() => setToast(null), 2000);
      return;
    }

    const attemptMisconception = misconceptionForAnswer(q, val, answerMeta);
    recordQuestionAttempt(questionDiagnosticsRef.current, right, attemptMisconception);
    const feedbackAutoral = ownsAuthorialFeedback(q, answerMeta);

    // Palco autoral: registra a tentativa no Radar, mas mantém o ciclo de erro
    // dentro da própria primitiva. F05 exige repetições ilimitadas (§4).
    if (!right && ownsAuthorialRetry(q, answerMeta)) return;

    // --- CAMADA 1 (Erro Suave) ---
    // Apenas se errou E for uma questão com opções simples (ou grupos)
    if (!right && isRetryableAnswer(q, val, answerMeta)) {
      if (qErrors === 0) {
        setQErrors(1);
        setHiddenOpts((prev) => [...prev, val]);
        if (sound) sfx.wrong();
        if (sound) speak("Ops, não é esse. Olha de novo!");
        setToast("Olha de novo!");
        setTimeout(() => setToast(null), 2500);
        return; // não avança, não marca answeredRef
      }
      if (qErrors === 1) {
        setQErrors(2);
        setHiddenOpts((prev) => [...prev, val]);
        helpUsedRef.current = true;
        if (sound) sfx.wrong();
        const dica = q.explain || "Tente com cuidado!";
        if (sound) speak(dica);
        setToast("Dica: " + dica);
        setTimeout(() => setToast(null), 4000);
        return; // não avança, não marca answeredRef
      }
      // Se errou a 3ª vez, segue pro erro terminal e avança
      // O resumo terminal abaixo publica as hipóteses deduplicadas no Radar.
    }

    answeredRef.current = true;
    const momentoDaResposta = q.kind === "rapid-fire" ? answerMeta?.momentoDaEscolha ?? Date.now() : Date.now();
    const durationMs = Math.min(30000, Math.max(0, momentoDaResposta - t0));
    const targetRtSeconds = q.rt_max_s ?? track.rt_max_s;
    const diagnostics = summarizeQuestionDiagnostics(questionDiagnosticsRef.current, right);
    const helpUsed = helpUsedRef.current || answerMeta?.helpUsed === true;
    const independent = right && !helpUsed && !diagnostics.recoveredAfterError;
    let p: Progress;
    let currentToast: string | null = null;

    if (gardenMode) {
      if (!gardenState || !onGardenRound) {
        throw new Error(`Sessao do Jardim ${track.id} sem gardenState/onGardenRound.`);
      }
      const targetRtMs = targetRtSeconds !== undefined ? targetRtSeconds * 1000 : NaN;
      if (!Number.isFinite(targetRtMs) || targetRtMs <= 0) {
        throw new Error(`Questao ${track.id} sem rt_alvo valido no Jardim.`);
      }
      gardenAttemptsRef.current.push(tentativaJardimDoTerminal({
        terminalRight: right,
        attemptCount: diagnostics.attemptCount,
        helpUsed,
        durationMs,
        targetRtMs,
        misconceptionTags: diagnostics.misconceptionTags,
      }));
      gardenDurationRef.current += durationMs;
      p = {
        ...prog,
        lvl: gardenState.currentStep,
        maxLvl: gardenState.highestStep,
        streak: 0,
        bad: 0,
        bank: [],
      };
    } else {
      const revendo = fixedReviewLevel !== undefined || (idx === 0 && retomada !== undefined);
      const progressResult = applyJourneyAnswer(prog, right, !practiceMode && idx < WARMUP_QUESTIONS, {
        durationMs,
        targetRtMs: targetRtSeconds !== undefined ? targetRtSeconds * 1000 : undefined,
        helpUsed,
        recoveredAfterError: diagnostics.recoveredAfterError,
        evidencias: right ? evidenciasDaResposta(answerMeta, q) : undefined,
        exigeEvidencia: q.exigeEvidencia,
        gateEvidenceBeforeAdvance: q.gateEvidenceBeforeAdvance,
        masteryRule: q.masteryRule,
        isReview: q.review === true,
        practiceDay: new Date().toISOString().slice(0, 10),
        previousPracticeDay: prog.lastDay,
      }, revendo ? { kind: "practice-review" }
        : practiceMode ? { kind: "practice" }
        : rescue ? { kind: "rescue", requiredLevel: rescue.requiredLevel } : undefined);
      p = progressResult.progress;
      diagnostics.misconceptionTags.forEach(tag => trackMisconception(p, tag));
      currentToast = progressResult.transition?.type === "level-up"
        ? `Subiu para o nível ${progressResult.transition.level}!`
        : progressResult.transition?.type === "level-down"
          ? "Vamos voltar um passinho para treinar!"
          : progressResult.transition?.type === "multidimensional-crown"
            ? "Você dominou esta competência!"
            : null;
    }

    // AULINHA 🎬: 2 erros seguidos na missão → o algoritmo re-oferece a mini-aula
    if (right) {
      wrongStreakRef.current = 0;
      setAulaSuggest(false);
    } else {
      wrongStreakRef.current++;
      if (wrongStreakRef.current >= 2 && hasAulinha(q)) setAulaSuggest(true);
    }

    if (!gardenMode) {
      // AI smart review: mastering a missed question after 2 hits
      if (q.review) {
        const bi = p.bank.findIndex((b) => b.sig === q.sig);
        if (bi >= 0) {
          if (right) {
            const hits = (p.bank[bi].hits || 0) + 1;
            if (hits >= 2) {
              p.bank.splice(bi, 1);
              p.mast = (p.mast || 0) + 1;
              if (!currentToast) currentToast = "Você dominou essa!";
            } else {
              p.bank[bi] = { ...p.bank[bi], hits };
            }
          } else {
            p.bank[bi] = { ...p.bank[bi], hits: 0 };
          }
        }
      } else if (!right) {
        const sig = qSig(q);
        if (!p.bank.some((b) => b.sig === sig)) {
          p.bank.push({ sig, hits: 0, q: sanitizeQ(q) });
          if (p.bank.length > 10) p.bank.shift();
        }
      }

      if (q.review) {
        evaluateSpacedRepetition(
          kid.id,
          track.id,
          right,
          durationMs,
          { [track.id]: p },
          targetRtSeconds !== undefined ? targetRtSeconds * 1000 : 10000,
        );
      }
    }

    /**
     * ⭐ XP de perfil: todo acerto terminal válido vale 1. Velocidade continua
     * medindo automaticidade no Dojo, mas não compra nível SAGA nem autoridade
     * conceitual. Fallback não é conteúdo real e portanto não paga meta-jogo.
     */
    const rewardMode = gardenMode
      ? "garden"
      : track.id === "mista" || track.id === "mixed"
        ? "mixed"
        : (q.kind === "rapid-fire" || track.id.startsWith("dojo"))
          ? "dojo"
          : rescue
            ? "rescue"
            : track.id === "matricula"
              ? "placement"
              : "journey";
    const starGain = q.isFallback ? 0 : rewardForTerminalAnswer(right, rewardMode).xp;

    // Lentidão no Dojo continua sendo sinal de automaticidade, não desconto de XP.
    if (
      right &&
      !gardenMode &&
      (q.kind === "rapid-fire" || track.id.startsWith("dojo")) &&
      durationMs > 10000
    ) {
      trackMisconception(p, "LENTO_DEDOS");
    }

    const nextStars = stars + starGain;
    const nextOk = ok + (right ? 1 : 0);
    const rescueRecovered = !gardenMode && !!rescue && (
      p.lvl >= rescue.requiredLevel ||
      (rescue.requiredLevel === 5 && prog0.lvl === 5 && p.streak >= 2)
    );
    const isLast = idx === totalQFor(track) - 1 || rescueRecovered;
    const rewardEligible = !q.isFallback && track.contentStatus !== "fallback";
    const nextBonus = isLast && rewardEligible ? perfectMissionXpBonus(nextOk, totalQFor(track)) : 0;

    p.stars = (p.stars || 0) + starGain + nextBonus;

    // E1 (Professor Mágico): telemetria da habilidade — quando praticou + fluência real.
    // O rt é média móvel (70% história, 30% agora): rápido = automatizado; lento = dedos.
    if (!gardenMode) {
      p.lastDay = new Date().toISOString().slice(0, 10);
      p.rt = Math.round(p.rt ? p.rt * 0.7 + durationMs * 0.3 : durationMs);
    }

    // FIREBASE ATOMIC TELEMETRY
    try {
      const qPromptText = q.kind === "story" ? String(q.story) : String(q.prompt || "") + (q.kind === "math" ? " " + String(q.expr) : "");
      logTelemetryToCloud({
        kidId: kid.id,
        timestamp: Date.now(),
        trackId: track.id,
        qIndex: idx,
        qPrompt: qPromptText.substring(0, 200),
        expectedAnswer: String(q.answer),
        givenAnswer: String(val),
        reactionTimeMs: durationMs,
        isCorrect: right,
        attemptCount: diagnostics.attemptCount,
        recoveredAfterError: diagnostics.recoveredAfterError,
        misconceptionTags: diagnostics.misconceptionTags,
        tutState: tutShow !== null ? "guided" : "hide",
        hintsUsed
      });
    } catch(e) {
      console.warn("Failed to dispatch telemetry", e);
    }

    if (isLast && rescue) {
      p.rescueAttempts = rescueRecovered ? 0 : (p.rescueAttempts || 0) + 1;
    }
    if (gardenMode && isLast) {
      if (!gardenState || !onGardenRound) throw new Error(`Sessao do Jardim ${track.id} terminou sem callback.`);
      const result = applyJardimRound(
        gardenState, gardenAttemptsRef.current, new Date().toISOString().slice(0, 10), fixedReviewLevel === undefined,
      );
      onGardenRound(result, {
        rewardedCorrect: nextOk,
        measuredCorrect: gardenAttemptsRef.current.filter(a => a.right).length,
        total: gardenAttemptsRef.current.length,
        stars: nextStars + nextBonus,
        durationMs: gardenDurationRef.current,
      });
    } else if (!gardenMode && !q.isFallback) {
      onCommit(p, right, starGain + nextBonus, durationMs, isLast);
    }

    if (sound && !feedbackAutoral) {
      if (right) sfx.right();
      else sfx.wrong();
      if (currentToast && currentToast.startsWith("Subiu")) sfx.level();
    }

    // Na reta e no treino de fluência, a própria resposta fecha a ação da criança.
    const falaResultado = (q.kind === "rapid-fire" || q.uiProps?.vizinho === true) && typeof q.answer === "number"
      ? String(q.answer) : null;
    const fb = falaResultado ? `Resultado: ${falaResultado}` : right ? "Acertou!" : (q.explain || "Tente de novo.");

    setProg(p);
    setStatus(right ? "right" : "wrong");
    setSel(val);
    setToast(currentToast);
    setMsg(feedbackAutoral ? null : fb);
    setOk(nextOk);
    if (independent) setIndependentOk(count => count + 1);
    setStars(nextStars);

    let transitioned = false;
    const doTransition = () => {
      if (transitioned) return; // não roda duas vezes (voz terminou E/OU criança pulou)
      transitioned = true;
      stopSpeak();
      advanceRef.current = null;
      setGuidedIdx(null);
      if (isLast) {
        setDone(true);
        setStars(nextStars + nextBonus);
        setBonus(nextBonus);
        setToast(null);
      } else {
        const nextIdx = idx + 1;
        setIdx(nextIdx);
        setT0(Date.now());
        const nextLevel = gardenMode
          ? (gardenState?.currentStep ?? p.lvl)
          : exactLvl
            ? p.lvl
            : nextIdx < WARMUP_QUESTIONS ? warmupLvl(p.lvl) : p.lvl;
        const servedLevel = fixedReviewLevel ?? nextLevel;
        let next = drawQuestion(track, p, servedLevel, gardenMode || exactLvl);
        if (practiceMode) {
          const anterior = praticaSignature(q);
          // Alguns degraus têm poucas combinações. Sorteie de novo sem
          // travar a sessão caso todas as cenas sejam equivalentes.
          for (let i = 0; i < 6 && praticaSignature(next) === anterior; i += 1) {
            next = drawQuestion(track, p, servedLevel, true);
          }
        }
        setQ(next);
        setStatus(null);
        setSel(null);
        setIsTimeout(false);
        setToast(null);
        setMsg(null);
      }
    };

    // A criança pode PULAR a qualquer momento clicando no botão 'Avançar' ou tocando na tela
    advanceRef.current = doTransition;

    const avancarSePendente = () => { if (advanceRef.current === doTransition) doTransition(); };
    if (sound && !feedbackAutoral && falaResultado && val !== "__timeout__") {
      // Cadu termina primeiro. O teto evita prender a rodada se o áudio falhar.
      speak(falaResultado, { onEnd: () => setTimeout(avancarSePendente, 650) });
      setTimeout(avancarSePendente, 3400);
      return;
    }
    if (sound && !feedbackAutoral && !right) speak(fb);
    if (val !== "__timeout__") {
      // Palcos com retorno próprio mantêm o tempo pedagógico da ficha.
      const espera = feedbackAutoral ? authorialFeedbackHoldMs(q, answerMeta) : right ? 1600 : 7000;
      setTimeout(avancarSePendente, espera);
    }
  };

  /* Corpo comum das mãozinhas que CONTAM (contar/somar/tirar): a intro NARRADA
     explica o conceito com o dedo já no 1º item; a contagem só começa quando a
     intro TERMINA de verdade (onEnd — nunca timer fixo cortando fala); a frase
     final fecha com a cardinalidade (o último número é o total). */
  const runCountAula = (total: number, intro: string, finale: string, isAuto: boolean, isMock: boolean = false) => {
    if (guidedIdx !== null || total <= 0) return;
    sfx.level();
    const q0 = qRef.current;
    setGuidedIdx(0);
    let current = 0;

    // Se for um pedido de ajuda (não automático) E tiver mais de 2 itens,
    // o mascote só conta os dois primeiros (Scaffold) e encoraja a criança a continuar.
    const shouldScaffold = !isAuto && total > 2 && !isMock;
    const limit = (shouldScaffold && !isMock) ? 2 : total;

    speak(`${intro} ... Um!`, {
      onEnd: () => {
        if (qRef.current !== q0) return; // a questão mudou no meio: aula morta
        const id = aulaI(() => {
          current++;
          if (current < limit) {
            setGuidedIdx(current);
            speak(numPt(current + 1) + "!");
            sfx.tick();
          } else {
            clearInterval(id);
            setGuidedIdx(null);
            if (shouldScaffold) {
              aulaT(() => speak("Agora continue você!", { onEnd: fireAulaEnd }), 400);
            } else {
              aulaT(() => speak(finale, { onEnd: fireAulaEnd }), 700);
            }
          }
        }, 1150);
      },
    });
  };

  const startGuidedCount = (isAuto: boolean = true) => {
    const realN = q.n || 3;
    const mockN = realN === 3 ? 4 : 3;
    setMockTutorialN(mockN);
    runCountAula(
      mockN,
      "Veja como a gente conta! Aponte um por um:",
      `... então são ${numPt(mockN).toLowerCase()}! O último número é o total! Agora é sua vez!`,
      isAuto,
      true
    );
  };
  const startGuidedSum = (isAuto: boolean = true) => {
    const total = (q.a || 0) + (q.b || 0);
    runCountAula(
      total,
      "Somar é JUNTAR os dois grupos! Vamos contar tudo, um por um:",
      `${q.a} mais ${q.b}... contamos tudo junto: ${total}!`,
      isAuto
    );
  };

  const startGuidedSubvis = (isAuto: boolean = true) => {
    const remains = (q.a || 0) - (q.b || 0);
    runCountAula(
      remains,
      "Tirar é ver o que SOBRA! Os riscados foram embora. Vamos contar só o que ficou:",
      `Tiramos ${q.b} e sobraram ${remains}!`,
      isAuto
    );
  };

  const startGuidedTens = (isAuto: boolean = true) => {
    if (guidedIdx !== null) return;
    sfx.level();
    const q0 = qRef.current;
    setGuidedIdx(0); // 0 = destaca as dezenas
    const numTens = q.t || 0;
    const numUnits = q.u || 0;
    speak(`Aqui temos ${numTens} ${numTens > 1 ? "dezenas" : "dezena"}, que vale ${numTens * 10}!`, {
      onEnd: () => {
        if (qRef.current !== q0) return;
        aulaT(() => {
          setGuidedIdx(1); // 1 = destaca as unidades
          speak(`E mais ${numUnits} ${numUnits !== 1 ? "unidades" : "unidade"}.`, {
            onEnd: () => {
              if (qRef.current !== q0) return;
              aulaT(() => {
                setGuidedIdx(null);
                speak(`Tudo junto forma o número ${numTens * 10 + numUnits}!`, { onEnd: fireAulaEnd });
              }, 600);
            },
          });
        }, 600);
      },
    });
  };

  const restart = () => {
    gardenAttemptsRef.current = [];
    gardenDurationRef.current = 0;
    setReplays((r) => r + 1);
    setIdx(0);
    setT0(Date.now());
    const restartLevel = senseiAutoLevel ?? (gardenMode
      ? (gardenState?.currentStep ?? prog.lvl)
      : exactLvl ? prog.lvl : warmupLvl(prog.lvl));
    const retomar = practiceAuto ? nivelDeRetomada(prog) : undefined;
    setRetomada(retomar);
    if (senseiAutoLevel !== undefined) setProg({ ...prog, lvl: senseiAutoLevel });
    setQ(drawQuestion(track, prog, fixedReviewLevel ?? retomar ?? restartLevel, gardenMode || exactLvl));
    setStatus(null);
    setSel(null);
    setStars(0);
    setOk(0);
    setIndependentOk(0);
    setToast(null);
    setMsg(null);
    setDone(false);
    setBonus(0);
  };

  if (done) {
    return (
      <div className="mk-pop mx-auto h-full w-full max-w-md overflow-y-auto px-4 pb-6 pt-8 text-center">
        <Burst />
        <div className="mk-bounce mb-3 flex justify-center">
          <Mascote theme={kid.theme} size={practiceMode ? 72 : 112} />
        </div>
        <div style={{ fontFamily: FONT, fontSize: 30, fontWeight: 700, color: C.ink }}>
          Aventura Concluída!
        </div>
        <div style={{ fontFamily: FONT, fontSize: 26, fontWeight: 700, color: C.sunDark, marginTop: 10 }}>
          <span className="inline-flex items-center justify-center gap-1.5">
            +{stars} <Icone nome="estrela" tamanho={26} />
          </span>{bonus > 0 && <span style={{ fontSize: 16, color: C.mintDark }}> (bônus especial!)</span>}
        </div>
        <div style={{ fontFamily: FONT, fontSize: 22, fontWeight: 700, color: "#9A3412", marginTop: 4 }}>
          <span className="inline-flex items-center justify-center gap-1.5">
            +{coinsEarned} <Icone nome="moeda" tamanho={22} />
          </span>{firstMissionReward && <span style={{ fontSize: 14, color: C.mintDark }}> (bônus da primeira missão do dia!)</span>}
        </div>
        <div style={{ color: C.sub, fontWeight: 800, fontSize: 16, marginTop: 6 }}>
          {ok} de {totalQFor(track)} acertos!
          {ok > independentOk && <div className="mt-1 text-sm">{independentOk} de primeira · {ok - independentOk} com ajuda ou nova tentativa</div>}
          {(practiceMode || fixedReviewLevel !== undefined || senseiAutoLevel !== undefined) && <div className="mt-2 text-sm">
            {fixedReviewLevel !== undefined
              ? `Revisão do ${gardenMode ? "degrau" : "nível"} ${fixedReviewLevel}`
              : senseiAutoLevel !== undefined
                ? `Treino automático · Nível ${senseiAutoLevel}`
                : `${track.name} · Nível ${prog.lvl} de 5`}
          </div>}
        </div>

        <div className={`flex flex-col gap-3.5 ${practiceMode ? "mt-5" : "mt-8"}`}>
          {track.id !== "matricula" && (
            <button
              onClick={() => {
                sfx.tick();
                if (track.id === "aula") onExit();
                else restart();
              }}
              className="w-full relative overflow-hidden select-none transition-all cursor-pointer active:translate-y-1 py-4 text-xl text-white font-bold"
              style={{
                fontFamily: FONT,
                background: C.mint,
                boxShadow: `0 6px 0 ${C.mintDark}`,
                border: "none",
                borderRadius: 8,
              }}
            >
              {track.id === "aula" ? "Ver meu próximo passo" : practiceMode ? "Mais 4 exercícios" : "Jogar de novo"}
            </button>
          )}

          {!practiceMode && <button
            onClick={() => {
              sfx.tick();
              onAlbum();
            }}
            className="w-full relative overflow-hidden select-none transition-all cursor-pointer active:translate-y-1 py-3.5 text-lg text-white font-bold"
            style={{
              fontFamily: FONT,
              background: C.pink,
              boxShadow: `0 5px 0 ${C.pinkDark}`,
              border: "none",
              borderRadius: 8,
            }}
          >
            Trocar por Amiguinhos
          </button>}

          {track.id !== "aula" && <button
            onClick={() => {
              sfx.tick();
              onExit();
            }}
            className="w-full py-3.5 text-lg font-bold select-none cursor-pointer border-2 transition-all active:translate-y-0.5"
            style={{
              fontFamily: FONT,
              background: C.card,
              color: C.ink,
              borderColor: C.line,
              boxShadow: `0 4px 0 ${C.line}`,
              borderRadius: 8,
            }}
          >
            Ver Outros Jogos
          </button>}
        </div>
      </div>
    );
  }

  return (
    /*
     * A folga lateral existe porque a tela da criança é um celular.
     *
     * Medido em 390 px: o × da saída, a caixa do mascote e o cartão do
     * exercício começavam todos em x=0, colados na borda, enquanto a direita
     * tinha respiro. O pai descreveu exatamente isso — "a organização visual
     * tá tudo pra esquerda, não tá alinhado". Não era ilusão: era assimetria
     * de verdade, 0 px de um lado e 8 do outro.
     */
    <div className="mk-pop flex h-full min-h-0 flex-col overflow-y-auto overscroll-contain px-3 pb-[max(12px,env(safe-area-inset-bottom))] pt-[env(safe-area-inset-top)] text-left">
      {/* Game navigation header */}
      <div className="mb-2 flex shrink-0 items-center justify-between gap-3 sm:mb-4">
        <button
          aria-label="Sair da missão"
          onClick={() => {
            sfx.tick();
            onExit();
          }}
          className="w-11 h-11 flex items-center justify-center font-bold text-lg select-none cursor-pointer border-2 active:translate-y-0.5 rounded-md"
          style={{
            background: C.card,
            color: C.ink,
            borderColor: C.line,
            boxShadow: `0 4px 0 ${C.line}`,
          }}
        >
          ×
        </button>
        <ProgressBar idx={idx} total={totalQFor(track)} />
        <SoundBtn on={sound} onToggle={() => {
          if (sound) stopSpeak();
          onToggleSound();
        }} />
        <StarChip n={stars} />
      </div>

      {/* Narrative Mascot Header Row */}
      <div
        className="mb-2 flex shrink-0 items-start gap-2 sm:mb-4 sm:gap-3"
        style={q.kind === "audiochoice" ? { display: "none" } : undefined}
      >
        <div className={`w-14 flex-shrink-0 cursor-pointer ${status === "right" ? "mk-bounce" : ""}`}>
          <Mascote
            theme={kid.theme}
            stage={stage}
            size={54}
            kid={kid}
            animation={status === "right" ? "happy" : status === "wrong" ? "idle" : "walk"}
            className="hover:scale-105 active:scale-95 transition-all"
          />
        </div>
        <div
          onClick={() => {
            if (status) advanceNow(); // já respondeu → tocar no balão pula para a próxima
            else if (sound && !demonstrando && !palcoRepetePergunta) speak(qSpeech(q, false), q.lang ? { lang: q.lang } : {}); // ainda não → repete o enunciado (no idioma certo!)
          }}
          className="flex-1 cursor-pointer transition-all active:scale-[0.99]"
          style={{
            background: status === "right" ? "#E9FBF0" : status === "wrong" ? "#FFF4F4" : C.card,
            border: `3px solid ${
              status === "right" ? C.mint : status === "wrong" ? C.melon : C.line
            }`,
            borderRadius: 18,
            padding: "10px 14px",
            fontFamily: FONT,
            fontWeight: 700,
            fontSize: 17,
            color: status === "right" ? C.mintDark : status === "wrong" ? C.melonDark : C.ink,
          }}
        >
          {status ? msg : <QuestionPrompt q={q} />}
        </div>
        {/* A criança de 1º ano não lê. Sem este botão, o único jeito de repetir
            o enunciado era tocar no balão — uma `div` sem nome, sem borda e sem
            nenhuma pista de que é tocável. */}
        {!status && !demonstrando && !palcoRepetePergunta && (
          <OuvirDeNovo
            mudo={!sound}
            onOuvir={() => {
              sfx.tick();
              if (sound) speak(qSpeech(q, false), q.lang ? { lang: q.lang } : {});
            }}
          />
        )}
      </div>

      {q.kind === "audiochoice" && audioChoicePromptVisible && !status && (
        <div
          data-audiochoice-prompt
          className="mb-3 flex-shrink-0 rounded-2xl border-3 px-3.5 py-2.5 text-center text-[17px] font-bold"
          style={{ borderColor: C.line, color: C.ink, background: C.card, fontFamily: FONT }}
        >
          {q.prompt}
        </div>
      )}

      {q.kind !== "audiochoice" && q.review && !status && (
        <div className="inline-block bg-indigo-50 text-indigo-700 border border-indigo-100 px-3 py-1 rounded-md text-xs font-bold mb-3">
          Isto você já viu — vamos lembrar
        </div>
      )}

      <div className="flex shrink-0 grow flex-col">
        <GameLoopExerciseRenderer
          // O estado dos palcos pertence à questão, inclusive quando o kind ou o total se repete.
          key={`${replays}:${idx}`}
          q={q} status={status} idx={idx} handlePick={handlePick}
          timeLeft={timeLeft} promptDone={promptDone} guidedIdx={guidedIdx}
          mockTutorialN={mockTutorialN} tutShow={tutShow} journeyDone={journeyDone}
          flashHidden={flashHidden} sel={sel} totalQFor={totalQFor} track={track} aulaSuggest={aulaSuggest} guidedNarr={guidedNarr} playAulinha={playAulinha} setShowClockTutorial={setShowClockTutorial} sound={sound} peekAgain={peekAgain} setJourneyDone={setJourneyDone} orderTaps={orderTaps} handleOrderTap={handleOrderTap} orderShake={orderShake} hiddenOpts={hiddenOpts} armedOpt={armedOpt} setArmedOpt={setArmedOpt}
          onFirstAuditionComplete={() => setAudioChoicePromptVisible(true)}
          onStageHelp={() => { helpUsedRef.current = true; }}
          confirmarNumeral={practiceMode}
          demonstrando={demonstrando}
        />
      </div>
      {demonstrando && !status && (
        <button type="button" onClick={tentarAgora}
          className="mt-2 min-h-11 shrink-0 rounded-xl border-2 border-indigo-200 bg-white px-4 font-bold text-indigo-950">
          Agora eu tento
        </button>
      )}
      {toast && (
        <p role="status" className="mt-2 flex-shrink-0 rounded-xl border border-indigo-200 bg-indigo-50 px-4 py-2 text-center text-sm font-bold text-indigo-950">
          {toast}
        </p>
      )}
      {/* Botão AVANÇAR — surge ao responder; deixa a criança seguir no ritmo dela */}
      {status && (
        <button
          onClick={advanceNow}
          className="mt-4 flex-shrink-0 w-full py-3 text-lg font-black text-white select-none cursor-pointer border-none rounded-2xl transition-all active:translate-y-1 mk-optin flex items-center justify-center gap-2"
          style={{
            fontFamily: FONT,
            background: status === "right" ? C.mint : C.ocean,
            boxShadow: `0 5px 0 ${status === "right" ? C.mintDark : C.oceanDark}`,
          }}
        >
          <span>{idx >= totalQFor(track) - 1 ? "Ver Resultado" : "Avançar"}</span>
        </button>
      )}

      {showClockTutorial && (
        <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-sm z-50 flex items-center justify-center p-4">
          <div className="bg-white card-block border-4 border-indigo-400 p-6 max-w-sm w-full shadow-2xl relative mk-pop select-none text-center">
            <button
              aria-label="Fechar"
              onClick={() => {
                sfx.tick();
                setShowClockTutorial(false);
              }}
              className="absolute top-3 right-3 w-8 h-8 rounded-md border-2 border-slate-300 flex items-center justify-center font-bold text-slate-500 hover:bg-slate-50"
            >
              ×
            </button>
            <div className="mb-2 flex justify-center animate-bounce"><Icone nome="regua" tamanho={44} /></div>
            <h3 className="text-xl font-black text-indigo-900" style={{ fontFamily: FONT }}>
              Segredos do Reloginho!
            </h3>
            <p className="text-xs text-slate-500 font-bold mb-4">
              Dois ponteiros, duas coisas diferentes. É só isso.
            </p>

            <div className="space-y-4 text-left text-sm font-extrabold text-slate-700 leading-snug">
              <div className="flex items-start gap-3 bg-slate-50 p-2.5 rounded-xl border border-slate-100">
                {/* O ponteiro, e não um coração: curto e preto, como na tela. */}
                <span className="w-4 h-1.5 rounded-full bg-slate-900 shrink-0 mt-1.5" />
                <div>
                  <span className="text-indigo-950 font-bold">Ponteiro Curto (Preto):</span>
                  <p className="text-xs text-slate-500 font-bold mt-0.5">Ele aponta para as HORAS! Se apontar para o 3, são 3 horas.</p>
                </div>
              </div>

              <div className="flex items-start gap-3 bg-indigo-50 p-2.5 rounded-xl border border-indigo-100">
                {/* Longo e azul, como na tela — a diferença de comprimento é a lição. */}
                <span className="w-7 h-1.5 rounded-full bg-blue-500 shrink-0 mt-1.5" />
                <div>
                  <span className="text-indigo-600 font-bold">Ponteiro Longo (Azul):</span>
                  <p className="text-xs text-slate-500 font-bold mt-0.5">Ele aponta para os MINUTOS! Ele anda mais rápido.</p>
                </div>
              </div>

              <div className="flex items-start gap-3 bg-amber-50 p-2.5 rounded-xl border border-amber-100">
                <Icone nome="estrela" tamanho={20} />
                <div>
                  <span className="text-amber-800 font-bold">Se o Azul apontar para o 12:</span>
                  <p className="text-xs text-slate-500 font-bold mt-0.5">Significa hora exata! Minutos valem <span className="text-amber-600">00</span>.</p>
                </div>
              </div>

              <div className="flex items-start gap-3 bg-emerald-50 p-2.5 rounded-xl border border-emerald-100">
                {/* O círculo com a metade preenchida: é a própria meia hora. */}
                <Icone nome="fracao" tamanho={20} />
                <div>
                  <span className="text-emerald-800 font-bold">Se o Azul apontar para o 6:</span>
                  <p className="text-xs text-slate-500 font-bold mt-0.5">Significa "meia hora", ou seja, <span className="text-emerald-600">30 minutos</span>!</p>
                </div>
              </div>
            </div>

            <button
              onClick={() => {
                sfx.level();
                setShowClockTutorial(false);
              }}
              className="mt-5 w-full bg-indigo-600 text-white font-bold py-3 px-5 rounded-2xl shadow-md border-b-4 border-indigo-800 active:translate-y-0.5 active:border-b-2 transition-all text-sm"
              style={{ fontFamily: FONT }}
            >
              Entendi! Vamos jogar
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
