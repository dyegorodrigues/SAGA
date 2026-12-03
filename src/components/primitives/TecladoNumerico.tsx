import { porExtenso } from "../../curriculum/procedimentos/audioChoiceProcedure";
import { AlternativasQueFalam } from "../gameloop/AlternativasQueFalam";

const formatos = {
  contar: {
    grade: "flex flex-wrap justify-center gap-2",
    tecla: "h-12 w-12 rounded-2xl bg-white text-xl font-black text-slate-800 shadow ring-2 ring-slate-200",
    grupo: "Teclado",
  },
  somar: {
    grade: "grid grid-cols-5 gap-1.5 min-[360px]:grid-cols-6 sm:gap-2",
    tecla: "min-h-16 rounded-xl border-2 border-slate-300 bg-white text-xl font-black text-slate-900 shadow-sm active:scale-95 focus-visible:outline focus-visible:outline-4 focus-visible:outline-blue-600 sm:text-2xl",
    grupo: undefined,
  },
  subtrair: {
    grade: "grid grid-cols-5 gap-1.5 sm:grid-cols-6",
    tecla: "min-h-11 rounded-xl border-2 border-slate-300 bg-white text-xl font-black text-slate-900 sm:min-h-14",
    grupo: "Teclado de resposta",
  },
} as const;

export function TecladoNumerico({
  inicio = 0, fim, formato, disabled, confirmar, falar, tentadas, onResponder,
}: {
  inicio?: number;
  fim: number;
  formato: keyof typeof formatos;
  disabled?: boolean;
  confirmar?: boolean;
  falar?: (texto: string) => void;
  tentadas?: readonly unknown[];
  onResponder: (valor: number) => void;
}) {
  const apresentacao = formatos[formato];
  const numeros = Array.from({ length: fim - inicio + 1 }, (_, indice) => inicio + indice);
  const tecla = (valor: number, onToque: () => void, armada?: boolean) => (
    <button
      key={valor}
      type="button"
      aria-label={formato === "contar" ? undefined : `Responder ${valor}`}
      data-resposta={formato === "somar" ? valor : undefined}
      aria-pressed={armada}
      disabled={disabled || tentadas?.includes(valor)}
      onClick={onToque}
      className={`${apresentacao.tecla} disabled:opacity-60 ${armada ? "ring-4 ring-amber-400" : ""}`}
    >
      {valor}
    </button>
  );

  if (!confirmar) {
    return (
      <div role={apresentacao.grupo ? "group" : undefined} aria-label={apresentacao.grupo} className={apresentacao.grade}>
        {numeros.map(valor => tecla(valor, () => onResponder(valor)))}
      </div>
    );
  }

  return (
    <>
      {falar ? (
        <button type="button" disabled={disabled} aria-label="Ouvir como responder"
          onClick={() => falar("Toque num número para ouvir. Depois, confirme.")}
          className="mx-auto flex min-h-11 items-center gap-1 px-2 text-xs font-bold text-slate-700 disabled:opacity-60">
          <span aria-hidden="true">🔊</span> Toque para ouvir. Depois, confirme.
        </button>
      ) : <p className="mb-1 text-center text-xs font-bold text-slate-600">Escolha um número. Depois, confirme.</p>}
      <AlternativasQueFalam
        alternativas={numeros.map(valor => ({ valor, rotulo: String(valor), dito: porExtenso(valor) }))}
        rotuloDoGrupo={apresentacao.grupo ?? "Teclado de resposta"}
        className={apresentacao.grade}
        disabled={disabled}
        falar={falar}
        onEscolher={valor => onResponder(Number(valor))}
        renderAlternativa={(a, estado) => tecla(Number(a.valor), estado.onToque, estado.armada)}
        trazerConfirmacaoParaVista
      />
    </>
  );
}
