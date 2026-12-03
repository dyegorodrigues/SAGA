import React, { useRef } from "react";
import { Question } from "../../types";
import { tokens } from "../../styles/tokens";
import { AlternativasQueFalam } from "../gameloop/AlternativasQueFalam";

interface Props {
  q: Question;
  onAnswer: (val: number | string, momentoDaEscolha?: number) => void;
  disabled: boolean;
  escolhida?: number | string | null;
  tentadas?: (number | string)[];
  falar?: (texto: string) => void;
}

export function RapidFire({ q, onAnswer, disabled, escolhida, tentadas = [], falar }: Props) {
  const momentoDaEscolha = useRef<number | undefined>(undefined);
  const alternativas = [...new Map(q.options.map(opt => [opt.value, {
    valor: opt.value, rotulo: opt.label,
  }])).values()];
  const conta = q.expr || q.big || q.prompt;

  return (
    <div className="flex flex-col items-center justify-center gap-1 py-4 sm:py-8">
      <div
        data-dojo-conta
        className="mb-4 text-center text-5xl font-black text-slate-800 sm:text-6xl"
        style={{ fontFamily: "'Fredoka', sans-serif" }}
      >
        {escolhida != null ? conta.replace(/\?$/, String(q.answer)) : conta}
      </div>

      <AlternativasQueFalam
        alternativas={alternativas}
        onEscolher={valor => onAnswer(valor, momentoDaEscolha.current)}
        falar={falar}
        disabled={disabled}
        escolhida={escolhida}
        correta={q.answer}
        className="grid w-full max-w-lg grid-cols-4 gap-2 sm:gap-3"
        trazerConfirmacaoParaVista
        renderAlternativa={(a, estado) => (
          <button
            type="button"
            disabled={estado.disabled || tentadas.includes(a.valor)}
            aria-pressed={estado.armada || estado.escolhida}
            onClick={() => {
              if (!estado.armada) momentoDaEscolha.current = Date.now();
              estado.onToque();
            }}
            className="min-h-14 min-w-0 rounded-2xl px-1 text-2xl font-black active:translate-y-1 disabled:opacity-50 sm:text-4xl"
            style={{
              fontFamily: "'Fredoka', sans-serif",
              color: tokens.cor.texto.inverso,
              backgroundColor: estado.escolhida
                ? (estado.certa ? tokens.cor.feedback.acerto : tokens.cor.feedback.erro_suave)
                : tokens.cor.acao.primaria,
              outline: estado.armada ? `3px solid ${tokens.cor.texto.principal}` : undefined,
              outlineOffset: 2,
            }}
          >
            {a.rotulo}
          </button>
        )}
      />
    </div>
  );
}
