import type { Progress, Track } from "../../types";
import { baseDaFluencia, nivelDaPratica, PRATICA_MONTAR, PRATICAS_COMPARAR, PRATICAS_INICIAIS } from "../../curriculum/motores/praticaCatalogo";
import { praticaInicial } from "../../curriculum/motores/praticaInicial";

type Start = (track: Track, level: number, modo?: "review") => void;

export function NivelDaPratica({ nome, atual, melhor, unidade = "nível", onStart, onContinue }: {
  nome: string;
  atual: number;
  melhor: number;
  unidade?: "nível" | "degrau";
  onStart: (level: number) => void;
  onContinue: () => void;
}) {
  return (
    <details className="text-center">
      <summary className="flex min-h-11 cursor-pointer items-center justify-center gap-1 rounded-lg border-t border-indigo-200 px-1 text-xs font-black text-indigo-900 focus-visible:ring-2 focus-visible:ring-indigo-500" aria-label={`Escolher ${unidade} de ${nome}`}>
        {unidade === "degrau" ? "Degraus" : "Níveis"} <span aria-hidden="true">▾</span>
      </summary>
      <div className="flex flex-wrap justify-center gap-1 pb-2">
        <button type="button" aria-label={`Continuar no automático em ${nome}${unidade === "degrau" ? " · desafio" : ""}`}
          onClick={onContinue} className="min-h-11 min-w-11 rounded-lg bg-indigo-100 px-2 text-xs font-black text-indigo-950">
          Auto
        </button>
        {Array.from({ length: melhor }, (_, i) => i + 1).map(level => (
          <button
            key={level}
            type="button"
            aria-current={level === atual ? "step" : undefined}
            aria-label={`${nome}, ${unidade} ${level}`}
            onClick={() => onStart(level)}
            className="min-h-11 min-w-11 rounded-lg border border-indigo-200 bg-white px-2 font-bold text-indigo-900"
          >
            {level}
          </button>
        ))}
      </div>
    </details>
  );
}

export function PraticasIniciais({ prog, onStart, compacto = false }: {
  prog: Record<string, Progress>;
  onStart: Start;
  compacto?: boolean;
}) {
  const contagem = baseDaFluencia(prog, "N1.04");
  const contagemFirme = contagem?.dom || Math.max(contagem?.lvl ?? 0, contagem?.maxLvl ?? 0) >= 3;
  const montar = prog[PRATICA_MONTAR.id];
  const nivelMontar = nivelDaPratica(montar?.lvl);
  const iniciar = (id: string, level: number, modo?: "review") => {
    const track = praticaInicial(id);
    if (track) onStart(track, level, modo);
  };
  const cartao = ({ id, nome, simbolo }: { id: string; nome: string; simbolo: string }, bloqueado = false) => {
    const atual = nivelDaPratica(prog[id]?.lvl);
    const melhor = Math.max(atual, nivelDaPratica(prog[id]?.maxLvl));
    const acertos = Math.min(3, Math.max(0, prog[id]?.streak ?? 0));
    const descricao = bloqueado
      ? "Abre no nível 3 de Contar."
      : `Nível ${atual} de 5. ${atual === 5 ? "Nível final." : `${acertos} de 3 acertos seguidos para o próximo nível.`}`;
    return (
      <div key={id} className="rounded-2xl border-2 border-indigo-200 bg-indigo-50">
        <button
          type="button"
          aria-label={nome}
          aria-description={descricao}
          disabled={bloqueado}
          onClick={() => iniciar(id, atual)}
          className="min-h-24 w-full rounded-xl px-0.5 py-1.5 text-xs font-black text-indigo-950 focus-visible:ring-4 focus-visible:ring-indigo-300 active:bg-indigo-100 disabled:opacity-70 sm:text-sm"
        >
          <span aria-hidden="true" className="block text-2xl leading-none">{simbolo}</span>
          <span className="block">{nome}</span>
          {bloqueado ? (
            <span className="text-[11px] font-bold text-indigo-700">{descricao}</span>
          ) : (
            <>
              <span className="text-[11px] font-bold text-indigo-700">Nível {atual}</span>
              <span className="mx-auto mt-1 flex w-9 gap-0.5" aria-hidden="true">
                {[1, 2, 3].map(n => (
                  <span key={n} className={`h-1 flex-1 rounded-full ${atual === 5 || n <= acertos ? "bg-indigo-700" : "bg-indigo-200"}`} />
                ))}
              </span>
            </>
          )}
        </button>
        {!bloqueado && <NivelDaPratica nome={nome} atual={atual} melhor={melhor}
          onStart={nivel => iniciar(id, nivel, "review")} onContinue={() => iniciar(id, atual)} />}
      </div>
    );
  };
  return (
    <section aria-label="Praticar matemática" className={compacto ? "mb-3" : "my-4"}>
      {!compacto && <h3 className="mb-2 text-lg font-black text-slate-800">Escolha o que praticar</h3>}
      <div className="grid grid-cols-4 items-start gap-1.5">
        {PRATICAS_INICIAIS.map(pratica => cartao(pratica))}
      </div>
      {!compacto && (
        <section aria-labelledby="pratica-comparar-titulo" className="mt-3">
          <h4 id="pratica-comparar-titulo" className="mb-2 text-sm font-black text-slate-800">Comparar</h4>
          <div className="grid grid-cols-2 items-start gap-1.5">
            {PRATICAS_COMPARAR.map(pratica => cartao(pratica, pratica.habilidade === "N1.05" && !contagemFirme))}
          </div>
        </section>
      )}
      {contagemFirme && (
        <div className="mt-2 rounded-2xl border-2 border-emerald-200 bg-emerald-50">
          <button type="button" aria-label={PRATICA_MONTAR.nome}
            onClick={() => iniciar(PRATICA_MONTAR.id, nivelMontar)}
            className="flex min-h-[56px] w-full items-center justify-between gap-2 rounded-xl px-3 text-left font-black text-emerald-950">
            <span><span aria-hidden="true">⭐ </span>{PRATICA_MONTAR.nome}</span>
            <span className="shrink-0 text-xs font-bold">Nível {nivelMontar}</span>
          </button>
          <NivelDaPratica nome={PRATICA_MONTAR.nome} atual={nivelMontar} melhor={Math.max(nivelMontar, nivelDaPratica(montar?.maxLvl))}
            onStart={nivel => iniciar(PRATICA_MONTAR.id, nivel, "review")}
            onContinue={() => iniciar(PRATICA_MONTAR.id, nivelMontar)} />
        </div>
      )}
    </section>
  );
}
