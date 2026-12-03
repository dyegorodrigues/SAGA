import type { EventoManipulacao } from "./curriculum/procedimentos/filtroMotor";
import type { ResolucaoDeclarativa, TutStep } from "./contracts/pedagogySteps";

export interface Kid {
  id: string;
  rt_max_s?: number;
  name: string;
  avatar: string;
  grade: "pre" | "ano1" | "ano2";
  theme: string;
  outfit?: string;
  bgAccessory?: string;
  inventory?: string[];
  age?: number;
  petName?: string;
  /** @deprecated humor agora é calculado do streak; mantido para saves antigos */
  petHunger?: number;
  /** @deprecated humor agora é calculado do streak; mantido para saves antigos */
  petHappiness?: number;
  /** Energia 0-100: alimentar enche (+25), decai 25/dia. SÓ muda animações/frases — nunca bloqueia evolução. */
  petEnergy?: number;
  /** Estoque de rações grátis (1/dia ao completar a primeira missão do dia). */
  petFood?: number;
  /** Último dia (YYYY-MM-DD) em que o decaimento de energia foi aplicado. */
  petDay?: string;
  /** Último dia (YYYY-MM-DD) em que o Desafio Misto 👑 foi completado (1×/dia). */
  lastMixedDay?: string;
}

export interface ThemeConfig {
  nome: string;
  icon: string;
  bg: string[];
  burst: string[];
  emojis: string[];
  praise: string[];
}

export interface Option {
  tag?: string;
  label?: string;
  value: any;
  shape?: string;
  groups?: { n: number; color?: string; }[];
  color?: string;
  /** o que o 🔊 da opção FALA (quando difere do label — ex.: label é emoji 🐴, say é "horse") */
  say?: string;
  /** Tag do sensor de ouro do Radar de Lacunas (ex: "inverte-coluna", "off-by-one") */
  misconception?: string;
}

/** Context from production interactions that do not select a Question option. */
export interface AnswerMeta {
  /** No Sensei, a fluência vai até a escolha do número, antes do botão de confirmar. */
  momentoDaEscolha?: number;
  /** Ajuda pedida dentro do palco, como juntar os grupos na soma. */
  helpUsed?: boolean;
  /**
   * O que a criança fez com as peças no pareamento (N1.01).
   *
   * Ficha de PRODUÇÃO: o diagnóstico vem da ação, não da alternativa escolhida.
   * Sem este campo, o Radar não teria como distinguir "pôs dois no mesmo" de
   * "deixou um sem" — que pedem aulas diferentes.
   */
  /** A leitura do ouvir-e-escolher (F05): o que ouviu e quantas vezes. */
  audiochoice?: unknown;
  /** A leitura da classificação (F51): onde cada peça foi parar. */
  classificacao?: unknown;
  /** A leitura da contagem (F01/F27): quantos marcou, em que arranjo. */
  touchcount?: unknown;
  /** A leitura da produção (F04): quantos colocou, e quantas vezes tentou passar. */
  touchplace?: unknown;
  /** A leitura da posição (F47): onde estava o que ela tocou. */
  posicao?: unknown;
  /** A leitura da forma (F48): o que ela tocou, e se a certa estava girada. */
  forma?: unknown;
  /** A leitura da grandeza (F49): o que ela tocou, e se o chão já existia. */
  grandeza?: unknown;
  /** A leitura da moldura (F02/JD3/JD5): o que a cena mostrava quando ela decidiu. */
  moldura?: unknown;
  /**
   * As condições que ESTA resposta satisfez — a §9 de cada ficha (P13).
   *
   * Ex.: `["sem-andaime"]` quando a criança produziu a quantidade certa sem
   * vaga fantasma na tela. Quem sabe disso é o palco, e só ele: nem o valor da
   * resposta nem o nível bastam.
   */
  evidencias?: string[];
  pareamento?: {
    porReceptor: number[];
    naBandeja: number;
    respostaDaPergunta?: "exato" | "sobra" | "falta";
  };

  misconception?: string;
  source?: "vertical-column" | "array-grid" | "medidas";
  columnIndex?: number;
  /**
   * Assinatura do gesto, quando a resposta veio de manipulação (arrasto, corte,
   * alinhamento, giro, posicionamento). Alimenta o filtro motor do §8.3-bis:
   * sem isto, escorregão de dedo vira tag de misconception.
   */
  manipulacao?: EventoManipulacao;
}

export interface MasteryRule {
  /** Quantos acertos a ficha exige dentro da janela da sessao. */
  acertos: number;
  /** Tamanho da janela de tentativas da sessao. */
  de: number;
  /** Quantas sessoes maduras e espacadas a ficha exige. */
  sessoes: number;
  /**
   * Algumas fichas exigem variedade de processo, não apenas uma condição
   * binária. A família é identificada por prefixo das evidências históricas e
   * só amadurece quando `minimo` valores distintos tiverem sido demonstrados.
   * RT/velocidade não participa desta contagem.
   */
  evidenciasDistintas?: {
    prefixo: string;
    minimo: number;
    descricao?: string;
  };
}

export interface Question {
  rt_max_s?: number;
  /** A fala que introduz o exercício (narração principal) */
  audioPrompt?: string;
  /** Array de falas em estágios, quando o jogo narra passo-a-passo (ex: I-do/We-do) */
  audioSteps?: string[];
  /** Onboarding/coreografia da FICHA; não é solução calculada do item atual. */
  tutorial?: TutStep[];
  /** Solução calculada do item atual, como snapshots declarativos idempotentes. */
  resolucao?: ResolucaoDeclarativa;
  excecaoCPA?: boolean | "perceptual" | "espacial";
  isFallback?: boolean;
  kind: string;
  prompt: string;
  big?: string | null;
  options?: Option[];
  answer: any;
  uiProps?: any;
  evaluate?: (ans: any) => boolean;
  emoji?: string;
  // For NumberLine
  nlStart?: number;
  nlEnd?: number;
  nlTarget?: number;
  nlStartPos?: number;
  dividend?: number;
  divisor?: number;
  nlJumps?: { val: number; delay?: number }[];
  // For Vertical
  vTop?: number;
  vBot?: number;
  vOp?: "+" | "-";
  vSteps?: any[];
  n?: number;
  groups?: { emoji: string; n: number }[];
  shown?: string[];
  expr?: string;
  
  a?: number;
  b?: number;
  t?: number;
  u?: number;
  coins?: number[];
  notes?: number[];
  title?: string;
  rows?: { e: string; n: number }[];
  story?: string;
  items?: { e: string; pos: string }[];
  review?: boolean;
  sig?: string;
  hour?: number;
  minute?: number;
  digitalShow?: boolean;
  /** idioma da fala desta questão (ex.: "en-US" para Inglês); padrão pt-BR */
  lang?: string;
  /** explicação curta do PORQUÊ (falada/mostrada ao errar — o momento de ensino) */
  explain?: string;
  /** instrução extra de COMO fazer, falada junto do enunciado em exercícios novos */
  howto?: string;
  /**
   * A condição da §9 que esta competência exige ter visto ao menos uma vez (P13).
   *
   * Vem de `micro.dominio.exige.evidencia`. Viaja na questão porque é o
   * GameLoop quem monta a tentativa de maestria, e ele não conhece a ficha.
   */
  exigeEvidencia?: string;
  /** Evidência que precisa existir antes de esta micro liberar o próximo nível. */
  gateEvidenceBeforeAdvance?: string;
  /**
   * CLASS-008: qual FAMÍLIA este item exercitou, num nível que integra várias.
   *
   * Emitida ao acertar, junto das outras evidências. É ela que permite à regra
   * de domínio exigir mais de uma família antes de coroar — sem isso, o nível
   * integrador coroa quem demonstrou uma só, e a coroa mente sobre integração.
   */
  evidenciaDeFamilia?: string;
  /** Regra de dominio da micro que gerou esta questao. */
  masteryRule?: MasteryRule;
  /** expressão revelada SÓ ao acertar (ex.: esconde a palavra, mostra "CA + SA = CASA 🏠" depois) */
  bigCompleted?: string;
  /** opções ganham botão 🔊 para a criança OUVIR cada uma e escolher por som (método fônico) */
  audibleOptions?: boolean;
  /** som-alvo FALADO após o enunciado mas NUNCA escrito na tela (ex.: a vogal a achar — não entrega a resposta) */
  sayTarget?: string;
  /** kind `journey` (viagem narrada): as cenas em sequência (casa→bairro→…→Terra), cada
   *  uma com o nome e a narração da composição ("muitas casas formam um bairro"). A
   *  transição entre elas é suave (a nova cena entra em cena). Ver JourneyScene. */
  journey?: { slot: string; label: string; say: string }[];
}

export interface Track {
  id: string;
  rt_max_s?: number;
  name: string;
  icon: string;
  color: string;
  dark: string;
  gen: (lvl: number) => Question;
  /** Origem do gerador em produção; permite observar e reverter canários. */
  generatorSource?: "legacy" | "composer" | "fallback";
  /** questões por missão (padrão 8; Desafio Misto usa 10) */
  totalQ?: number;
  /** habilidade treinada em cada um dos 5 níveis (mostrada no seletor 🎯) */
  lvlSkills?: string[];
  /** trilhas-alicerce (continuum vertical — Constituição regra 7) */
  prereqs?: string[];
  dominio?: string;
  graphId?: string;
  island?: string;
  /** Proveniência executável; a Oficina nunca transforma um placeholder em remediação. */
  contentStatus?: "explicit" | "fallback";
}

export interface BankItem {
  sig: string;
  hits: number;
  q: Question;
}

export interface Progress {
  /** Janela rolante de erros recentes. O Radar avalia isso. */
  misconceptions?: { tag: string; ts: number }[];
  lvl: number;
  streak: number;
  bad: number;
  stars: number;
  ok: number;
  tot: number;
  bank: BankItem[];
  mast: number;
  /** maior nível já alcançado (as bolinhas conquistadas — nunca regridem) */
  maxLvl?: number;
  /** Domínio Absoluto 👑: evidências maduras de compreensão, fluência, retenção e independência. */
  dom?: boolean;
  /** Telemetria: Cliques em botão de ajuda/dica nesta microcompetência */
  helpClicks?: number;
  /** Telemetria: Quantas vezes a criança desistiu/pulou (skips) este exercício */
  skips?: number;
  /** E1 Professor Mágico — dia (YYYY-MM-DD) da última prática desta trilha
   *  (alimenta a agenda de esquecimento: revisão em 2→4→7→12→21→45 dias) */
  lastDay?: string;
  /** E1 Professor Mágico — tempo de reação médio (ms, média móvel 70/30).
   *  Rápido = conceito automatizado; lento = ainda conta nos dedos (Kumon). */
  rt?: number;
  /** Telemetria: Registro de tags de misconception cometidas para o Radar de Lacunas */
  errKind?: string[];
  /** Leitner: Força de revisão espaçada (1..5) mantida separadamente do nível CPA (lvl/mast) */
  reviewForce?: number;
  /** Oficina: missões concluídas no mesmo alvo; após 3, o Radar sonda um pré-requisito anterior. */
  rescueAttempts?: number;
  /** Evidências independentes para a coroa; `legacy` preserva saves já coroados. */
  masteryEvidence?: MasteryEvidence;
}

export interface MasteryEvidence {
  schemaVersion: 1;
  comprehensionStreak: number;
  independenceStreak: number;
  /**
   * Quantas respostas seguidas vieram dentro do `rt_alvo`.
   *
   * ⚠️ **Não coroa mais.** Ela gatilhava a coroa até este commit, e isso é o
   * §5.1-bis violado no coração do motor: *"nenhuma ficha usa tempo como
   * critério de domínio conceitual; o `rt_alvo` existe para alimentar a trilha
   * FD do Dojo — não para reprovar na Jornada."*
   *
   * O efeito era pior que teórico: sem `rt_alvo` declarado, `fluencyStreak`
   * ficava em zero para sempre e a criança **nunca** era coroada. Com ele, uma
   * criança que entende tudo e responde devagar também não era.
   *
   * Continua sendo medida porque é telemetria útil (e é o que a trilha do Dojo
   * consome). Quem coroa agora é `evidenciaDaFicha`.
   */
  fluencyStreak: number;
  retentionPasses: number;
  candidateDay?: string;
  crownedBy?: "legacy" | "multidimensional";
  /**
   * A criança já acertou uma vez **na condição que a ficha diz que prova a
   * competência**? (P13)
   *
   * É a §9 de cada ficha: "um acerto no disperso", "um na primeira audição",
   * "um sem vaga fantasma", "um com a forma girada", "um com diferença
   * pequena". Ausente numa ficha que não declara nada — e aí não bloqueia.
   */
  evidenciaDaFicha?: boolean;
  /** As condições já observadas em acertos desta competência. Histórico, não streak. */
  evidenciasVistas?: string[];
  /** Regra de dominio que governa a sessao de maestria atual. */
  masteryRule?: MasteryRule;
  /** Janela acerto/erro no L5 dentro da sessao corrente. */
  comprehensionWindow?: boolean[];
  /** Dia da sessao de maestria corrente. */
  sessionDay?: string;
  /** Dias em que a sessao cumpriu acertos/de, independencia e evidencia. */
  passedSessionDays?: string[];
}

export interface FactStrength {
  fact_id: string;
  rt_max_s?: number;
  forca: number; // 0-5
  rt_medio: number;
  ultima_vez: string;
  erros_seguidos: number;
}

export interface ProcStrength {
  proc_id: string;
  rt_max_s?: number;
  precisao: number;
  passo_fraco?: string;
  tempo_medio: number;
  forca: number; // 0-5
  ultima_vez: string;
  erros_seguidos: number;
}

export interface DojoTrackState {
  unlocked: boolean;
  mastered: boolean;
  /** Família do pilar de fluência. Ausente em saves legados. */
  family?: "JD" | "FD" | "PD";
  /** Degrau que o próximo treino deve servir. No Jardim: 1–5. */
  currentStep?: number;
  /** Maior degrau já conquistado. Nunca regride. */
  highestStep?: number;
  /** Rounds consecutivos que cumpriram precisão + fluência. */
  goodRounds?: number;
  /** Rounds consecutivos com precisão abaixo de 60%. */
  weakRounds?: number;
  rounds?: number;
  attempts?: number;
  correct?: number;
  /** Média móvel do RT das respostas corretas; cronômetro permanece invisível. */
  avgCorrectRtMs?: number;
  lastDay?: string;
  facts?: Record<string, FactStrength>;
  procs?: Record<string, ProcStrength>;
}

/** Estado completo de uma trilha pré-simbólica do Jardim. */
export interface JardimTrackState extends DojoTrackState {
  family: "JD";
  currentStep: number;
  highestStep: number;
  goodRounds: number;
  weakRounds: number;
  rounds: number;
  attempts: number;
  correct: number;
}

export interface LogEntry {
  d: string;
  ok?: number;
  tot?: number;
  stars?: number;
  t: number;
  /** missões completadas no dia (para o bônus da primeira missão) */
  m?: number;
}

export interface State {
  schemaVersion?: number;
  /**
   * Instante ISO da última gravação. Existe para reconciliar nuvem × local na
   * abertura: sem ele, a nuvem vence sempre e uma sessão gravada só localmente
   * some em silêncio. Ver `lib/reconciliacaoDeSaves.ts`.
   */
  updatedAt?: string;
  kids: Kid[];
  progress: Record<string, Record<string, Progress>>;
  dojoTracks?: Record<string, Record<string, DojoTrackState>>;
  /** 🪙 Moedinhas: moeda GASTÁVEL (álbum, comida, acessórios). ⭐ Estrelas (progress.stars) são XP vitalício e NUNCA se gastam. */
  coins: Record<string, number>;
  /** @deprecated bolsa antiga de "estrelas gastáveis" — migrada para coins. Mantida só para ler saves antigos. */
  wallet?: Record<string, number>;
  album: Record<string, string[]>;
  log: Record<string, LogEntry[]>;
  sound: boolean;
  customTracks?: any[];
}

export interface TelemetryLog {
  kidId: string;
  timestamp: number;
  trackId: string;
  qIndex: number;
  qPrompt: string;
  expectedAnswer: string;
  givenAnswer: string;
  reactionTimeMs: number;
  isCorrect: boolean;
  attemptCount?: number;
  recoveredAfterError?: boolean;
  misconceptionTags?: string[];
  tutState?: string;
  hintsUsed?: number;
}
