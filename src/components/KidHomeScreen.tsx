import React, { useMemo, useState } from "react";
import { Icone } from "./icones/Icone";
import { State, Kid, Track } from "../types";
import { computeUnlockStatus } from "../curriculum/motores/unlockEngine";
import { C, FONT, CoinChip, sfx, THEMES } from "./Mascot";
import { getKidLifetimeStars, getMascotStage } from "./MascotEvolution";

import { SenseiTab } from "./home/SenseiTab";
import { JourneyTab } from "./home/JourneyTab";
import { DojoTab } from "./home/DojoTab";
import { OficinaTab } from "./home/OficinaTab";
import { PerfilTab } from "./home/PerfilTab";
import { PraticasIniciais } from "./home/PraticasIniciais";
import { praticaInicial } from "../curriculum/motores/praticaInicial";
import { LevelPickerModal } from "./home/LevelPickerModal";
import { WardrobeModal } from "./home/WardrobeModal";

import { canonicalSenseiTracks, planAula, RescuePlanItem } from "../curriculum/motores/composer";
import { prescribeCausalJardim } from "../curriculum/motores/jardimCausalPrescription";
import { chooseSenseiEntry } from "../curriculum/motores/senseiOrchestrator";
import { prescribeSenseiDojo } from "../curriculum/motores/senseiDojoPrescription";
import { canBuildMixedChallenge } from "../curriculum/motores/mixedChallenge";
import { resolveSenseiDojoState, senseiDojoTempleById } from "../curriculum/motores/senseiDojoSession";
import { localDay } from "../utils/migrator";

interface KidHomeProps {
  state: State;
  kid: Kid;
  coins: number;
  streak: number;
  albumCount: number;
  openTutor?: boolean;
  todayMissions?: number;
  /** Abre a trilha pelo automático ou mantém o nível escolhido durante a rodada. */
  onTrackLvl: (t: Track, lvl?: number, modo?: "prescribed" | "review") => void;
  onMixed: () => void;
  /** ▶️ AULA DO DIA 📚: a missão prescrita pelo Sensei */
  onAula: () => void;
  onRescue: (rescue: RescuePlanItem) => void;
  /** 🎒 MATRÍCULA (E3): o placement disfarçado da primeira visita */
  onMatricula: () => void;
  onAlbum: () => void;
  onBack: () => void;
  tracks: Track[];
  onUpdateKid: (kid: Kid, coinsToSpend?: number) => void;
  onSpendCoins: (amount: number) => void;
}

export function KidHomeScreen({
  state,
  kid,
  coins,
  streak,
  albumCount,
  openTutor = false,
  todayMissions = 0,
  onTrackLvl,
  onMixed,
  onAula,
  onRescue,
  onMatricula,
  onAlbum,
  onBack,
  tracks,
  onUpdateKid,
  onSpendCoins,
}: KidHomeProps) {
  const prog = state.progress[kid.id] || {};
  const kidDojoTracks = (state.dojoTracks || {})[kid.id] || {};
  const unlockStatus = useMemo(() => computeUnlockStatus(prog), [prog]);
  const themeObj = THEMES[kid.theme] || THEMES.classico;

  // ▶️ AULA DO DIA 📚: o plano do dia pro card (barato — escolhe trilhas, não gera questão)
  const aulaPlan = useMemo(() => {
    const progOf = (tid: string) =>
      prog[tid] || { lvl: 1, streak: 0, bad: 0, stars: 0, ok: 0, tot: 0, bank: [], mast: 0 };
    return planAula(canonicalSenseiTracks(tracks), progOf);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tracks, prog]);

  // Jardim só substitui uma Oficina quando o DAG liga a dificuldade a uma base
  // perceptual e o próprio estado JD já provou fraqueza real. Sem essa evidência,
  // o Tutor continua na remediação conceitual normal.
  const causalJardim = useMemo(
    () => prescribeCausalJardim(aulaPlan, prog, kidDojoTracks),
    [aulaPlan, prog, kidDojoTracks],
  );

  // A criança toca UMA porta. Pré-requisito conceitual > Jardim causal provado >
  // misconception no alvo > Aula normal. Fluência prescrita continua em missão
  // separada, abaixo, para não transformar a Aula do Dia em mistureba.
  const senseiEntry = chooseSenseiEntry(aulaPlan, causalJardim);
  const startSenseiMission = () => {
    if (senseiEntry.kind === "rescue") onRescue(senseiEntry.rescue);
    else if (senseiEntry.kind === "garden") onTrackLvl(senseiEntry.prescription.track, senseiEntry.prescription.step);
    else onAula();
  };

  const dojoPrescription = useMemo(() => prescribeSenseiDojo(
    prog,
    kidDojoTracks,
    localDay(),
  ), [prog, kidDojoTracks]);

  const startSenseiDojoMission = () => {
    if (!dojoPrescription) return;
    onTrackLvl(dojoPrescription.track, dojoPrescription.step, "prescribed");
  };

  /**
   * Misto = prova de repertório conquistado, não um atalho de série/idade.
   * O motor expande qualquer slice legado para o currículo canônico e exige ao
   * menos duas competências praticadas + `dom=true` com conteúdo real.
   */
  const mixedAvailable = useMemo(() => {
    const progOf = (tid: string) =>
      prog[tid] || { lvl: 1, streak: 0, bad: 0, stars: 0, ok: 0, tot: 0, bank: [], mast: 0 };
    return canBuildMixedChallenge(tracks, progOf);
  }, [tracks, prog]);

  // Seletor de nível 🎯 (pedido do Zeus: ver e escolher os exercícios de cada nível)
  const [activeShellTab, setActiveShellTab] = useState<"sensei" | "jornada" | "dojo" | "oficina" | "perfil">(
    () => openTutor ? "sensei" : (window.localStorage.getItem("mk-active-tab") || "sensei") as any,
  );
  React.useEffect(() => { window.localStorage.setItem("mk-active-tab", activeShellTab); }, [activeShellTab]);
  const [pickerTrack, setPickerTrack] = useState<Track | null>(null);
  const pickerTemple = senseiDojoTempleById(pickerTrack?.id);
  const pickerTempleState = pickerTemple
    ? resolveSenseiDojoState(pickerTemple, prog, kidDojoTracks[pickerTemple.id]).state
    : undefined;

  // Wardrobe states
  const [showWardrobe, setShowWardrobe] = useState(false);
  const [tempBg, setTempBg] = useState(kid.bgAccessory || "none");

  // Local transaction cart states for wardrobe
  const [tempInventory, setTempInventory] = useState<string[]>(kid.inventory || []);
  const [tempCoins, setTempCoins] = useState(coins);
  const [coinsSpent, setCoinsSpent] = useState(0);

  // Compute mascot stage
  const totalStars = getKidLifetimeStars(kid.id, state);
  const stageNum = getMascotStage(totalStars).stage;

  /**
   * Não existe recomendador curricular secundário por estrelas nesta tela.
   * Banco/revisão entram pela inteligência do Composer/Radar; automaticidade
   * prescrita entra pelo Sensei Dojo. Exploração livre continua disponível nas
   * abas Jornada/Dojo sem fingir ser recomendação pedagógica do Tutor.
   */

  return (
    <div className="mk-pop flex h-[100dvh] flex-col overflow-hidden bg-slate-50">
      {/* HEADER GLOBALS (Coin & Name) */}
      <div className="px-4 pt-4 pb-2 flex items-center justify-between gap-2.5 bg-white border-b-2 border-slate-100 shrink-0">
        <div className="flex-1 text-left px-1">
          <button onClick={() => { sfx.tick(); setActiveShellTab('perfil'); }} className="active:scale-95 transition-transform text-left">
            <div style={{ fontFamily: FONT, fontSize: 20, fontWeight: 700, color: C.ink }}>
              Oi, {kid.name}! {kid.avatar}
            </div>
            <div className="text-xs text-slate-500 font-bold underline decoration-slate-300 underline-offset-2">
              Ver Meu Perfil
            </div>
          </button>
        </div>
        <div className="flex items-center gap-1.5">
          {streak >= 2 && (
            <span
              className="inline-flex items-center gap-1 font-bold animate-bounce"
              style={{
                fontFamily: FONT,
                background: "#FFE9E0",
                color: "#B5471D",
                border: "2px solid #FF9A62",
                borderRadius: 999,
                padding: "4px 10px",
                fontSize: 13,
                whiteSpace: "nowrap",
              }}
            >
              <Icone nome="fronteira" tamanho={14} /> {streak} {streak === 1 ? "dia" : "dias"}
            </span>
          )}
          <CoinChip n={coins} />
        </div>
      </div>

      <div className="flex-1 overflow-y-auto px-4 pt-4 pb-24 scrollbar-hide">
        {activeShellTab === "sensei" && (
          <SenseiTab
            kid={kid} prog={prog} aulaPlan={aulaPlan} tracks={tracks} unlockStatus={unlockStatus}
            senseiEntry={senseiEntry} dojoPrescription={dojoPrescription}
            todayMissions={todayMissions}
            mixedAvailable={mixedAvailable}
            onMatricula={onMatricula} onAula={startSenseiMission} onSenseiDojo={startSenseiDojoMission}
            onTrack={setPickerTrack} onMixed={onMixed} setActiveShellTab={(t: any) => setActiveShellTab(t)}
            praticas={<PraticasIniciais prog={prog} onStart={onTrackLvl} />}
          />
        )}
        {activeShellTab === "jornada" && (
          <JourneyTab kid={kid} prog={prog} tracks={tracks} unlockStatus={unlockStatus} onTrack={setPickerTrack} />
        )}
        {activeShellTab === "dojo" && (
          <DojoTab
            kidId={kid.id}
            praticas={<PraticasIniciais prog={prog} onStart={onTrackLvl} compacto />}
            prog={prog}
            dojoTracks={kidDojoTracks}
            mixedAvailable={mixedAvailable}
            onGardenTrack={onTrackLvl}
            onSenseiAuto={(track, step) => onTrackLvl(track, step, "prescribed")}
            onPractice={(id, level, modo) => {
              const track = praticaInicial(id);
              if (track) onTrackLvl(track, level, modo);
            }}
            onMixed={onMixed}
            onOpenPicker={setPickerTrack}
          />
        )}
        {activeShellTab === "oficina" && (
          <OficinaTab aulaPlan={aulaPlan} onTrack={onRescue} />
        )}
        {activeShellTab === "perfil" && (
          <PerfilTab
            kid={kid} state={state} coins={coins} albumCount={albumCount}
            onUpdateKid={onUpdateKid} onAlbum={onAlbum} onBack={onBack}
            setShowWardrobe={setShowWardrobe} setTempBg={setTempBg} setTempInventory={setTempInventory}
            setTempCoins={setTempCoins} setCoinsSpent={setCoinsSpent}
          />
        )}
      </div>
      <div className="bg-white border-t-2 border-slate-100 flex p-2 pb-5 shrink-0 z-10 shadow-[0_-4px_10px_rgba(0,0,0,0.02)]">
        {[
          // Arte hospedada, não emoji do sistema: a mesma raposa em todo
          // aparelho, tamanho previsível (o emoji tinha métrica própria por
          // família e desalinhava a barra), e nada de o leitor de tela anunciar
          // "quimono" onde a aba se chama Dojo. Ver `icones/Icone.tsx`.
          { id: "sensei", label: "Tutor", icone: "tutor" as const, color: "text-blue-600", activeBg: "bg-blue-50" },
          { id: "jornada", label: "Jornada", icone: "jornada" as const, color: "text-indigo-600", activeBg: "bg-indigo-50" },
          { id: "dojo", label: "Dojo", icone: "dojo" as const, color: "text-purple-600", activeBg: "bg-purple-50" },
          { id: "oficina", label: "Oficina", icone: "oficina" as const, color: "text-emerald-600", activeBg: "bg-emerald-50" },
        ].map(tab => {
          const isActive = activeShellTab === tab.id;
          return (
            <button
              key={tab.id}
              onClick={() => { sfx.tick(); setActiveShellTab(tab.id as any); }}
              className={`flex-1 flex flex-col items-center justify-center py-2 transition-all rounded-xl ${isActive ? tab.activeBg : "opacity-55 saturate-50"}`}
            >
              <span className={`mb-1 ${isActive ? "animate-bounce" : ""}`}>
                <Icone nome={tab.icone} tamanho={28} />
              </span>
              <span className={`text-[10px] font-black uppercase ${isActive ? tab.color : "text-slate-500"}`}>{tab.label}</span>
            </button>
          )
        })}
      </div>

      {/* Trazemos o Picker modal e Wardrobe modal */}
      {pickerTrack && (
        <LevelPickerModal
          pickerTrack={pickerTrack}
          prog={prog}
          currentLevel={pickerTempleState?.currentStep}
          onClose={() => setPickerTrack(null)}
          onTrackLvl={(track, level) => onTrackLvl(track, level, "review")}
          onTrack={track => pickerTempleState
            ? onTrackLvl(track, pickerTempleState.currentStep, "prescribed")
            : onTrackLvl(track)}
        />
      )}

      {showWardrobe && (
        <WardrobeModal
          kid={kid}
          stageNum={stageNum}
          onClose={() => setShowWardrobe(false)}
          onUpdateKid={onUpdateKid}
          tempBg={tempBg}
          setTempBg={setTempBg}
          tempInventory={tempInventory}
          setTempInventory={setTempInventory}
          tempCoins={tempCoins}
          setTempCoins={setTempCoins}
          coinsSpent={coinsSpent}
          setCoinsSpent={setCoinsSpent}
        />
      )}
    </div>
  );
}
