import type { Progress, Track } from "../../types";
import { PRATICAS_INICIAIS, praticaInicial } from "../../curriculum/motores/praticaInicial";

export function PraticasIniciais({ prog, onStart }: {
  prog: Record<string, Progress>;
  onStart: (track: Track, level: number) => void;
}) {
  return (
    <section aria-label="Praticar matemática" className="my-4">
      <h3 className="mb-2 text-lg font-black text-slate-800">Escolha o que praticar</h3>
      <div className="grid grid-cols-3 gap-2">
        {PRATICAS_INICIAIS.map(({ id, nome, simbolo }) => (
          <button
            key={id}
            type="button"
            className="min-h-20 rounded-2xl border-2 border-indigo-200 bg-indigo-50 px-1 py-2 text-sm font-black text-indigo-950 focus-visible:ring-4 focus-visible:ring-indigo-300 active:bg-indigo-100"
            onClick={() => {
              const track = praticaInicial(id);
              if (track) onStart(track, prog[id]?.lvl || 1);
            }}
          >
            <span aria-hidden="true" className="block text-2xl leading-none">{simbolo}</span>
            <span>{nome}</span>
          </button>
        ))}
      </div>
    </section>
  );
}
