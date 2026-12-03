import React, { useMemo, useState } from "react";
import type { VisualAdditionSpec } from "../../curriculum/procedimentos/visualAdditionContract";
import type { AcaoVisualAddition } from "../../curriculum/procedimentos/visualAdditionProcedure";
import { VisualAddition } from "./VisualAddition";

export interface VisualAdditionStageProps {
  spec: VisualAdditionSpec;
  mostrar?: unknown;
  disabled?: boolean;
  falar?: (texto: string) => void;
  onAnswer: (value: number, action: AcaoVisualAddition) => void;
}

type TutorialShow = {
  destacarGrupo?: "A" | "B";
  fundirGrupos?: boolean;
};

function asTutorialShow(value: unknown): TutorialShow {
  if (!value || typeof value !== "object") return {};
  return value as TutorialShow;
}

/**
 * Palco F13. A superfície compartilhada continua sendo `VisualAddition`; este
 * componente adiciona apenas a sequência autoral e a observação de processo.
 */
export function VisualAdditionStage({ spec, mostrar, disabled, falar, onAnswer }: VisualAdditionStageProps) {
  const [juntou, setJuntou] = useState(false);
  const [usouAjuda, setUsouAjuda] = useState(false);
  const [ultimaResposta, setUltimaResposta] = useState<number | null>(null);
  const [revisoes, setRevisoes] = useState(0);
  const [invertido, setInvertido] = useState(false);
  const [trocou, setTrocou] = useState(false);
  const [extrasContados, setExtrasContados] = useState<number | null>(null);
  const tutorial = asTutorialShow(mostrar);
  const fundidoVisualmente = juntou || tutorial.fundirGrupos === true;
  const modo = spec.representacao === "numerais" && extrasContados === null ? "numerals" : "objects";
  const teclado = useMemo(() => Array.from({ length: spec.tecladoAte }, (_, value) => value), [spec.tecladoAte]);
  const grupoMaior = spec.a > spec.b ? "A" : "B";
  const maior = Math.max(spec.a, spec.b);
  const menor = Math.min(spec.a, spec.b);
  const [esquerda, direita] = invertido ? [spec.b, spec.a] : [spec.a, spec.b];

  const juntarComAjuda = () => {
    if (disabled || (spec.troca && !trocou)) return;
    setUsouAjuda(true);
    setJuntou(true);
  };

  const responder = (value: number) => {
    if (disabled || (spec.troca && !trocou)) return;
    const novaRevisao = ultimaResposta !== null && ultimaResposta !== value
      ? revisoes + 1
      : revisoes;
    const correta = value === spec.total;
    setUltimaResposta(value);
    setRevisoes(novaRevisao);
    if (correta && spec.representacao !== "simbolo" && !spec.troca) setJuntou(true);
    onAnswer(value, {
      nivel: spec.nivel,
      resposta: value,
      correta,
      juntou: correta ? true : juntou,
      usouAjuda,
      revisoes: novaRevisao,
    });
  };

  return (
    <section
      aria-label="Juntar dois grupos"
      data-testid="visual-addition-f13"
      data-nivel={spec.nivel}
      data-representacao={spec.representacao}
      className="mx-auto flex w-full max-w-3xl flex-col items-center gap-2 px-1 py-1 sm:gap-4 sm:px-3"
    >
      {spec.representacao === "simbolo" && extrasContados === null ? (
        <div
          className="rounded-3xl border-2 border-slate-200 bg-white px-6 py-7 text-center text-5xl font-black text-slate-900 shadow-sm sm:text-6xl"
          data-simbolo-puro
        >
          {esquerda} + {direita} = ?
        </div>
      ) : (
        <VisualAddition
          a={spec.a}
          b={spec.b}
          emojiA={spec.emoji}
          emojiB={spec.troca ? (spec.emoji === "⭐" ? "🍎" : "⭐") : spec.emoji}
          mode={modo}
          showNumbers={modo === "objects"}
          showResultBox={false}
          merged={fundidoVisualmente}
          reversed={invertido}
          highlightGroup={extrasContados === null ? tutorial.destacarGrupo : grupoMaior}
          counted={extrasContados === null ? undefined : {
            group: grupoMaior === "A" ? "B" : "A", items: extrasContados,
          }}
        />
      )}

      {spec.troca && (
        <div className="flex flex-wrap items-center justify-center gap-2">
          <button type="button" disabled={disabled}
            onClick={() => {
              setInvertido(value => !value);
              if (!trocou) falar?.("Os grupos trocaram de lugar. Quantos ficam?");
              setTrocou(true);
            }}
            className="min-h-11 rounded-xl border-2 border-indigo-300 bg-indigo-50 px-3 font-black text-indigo-900"
          >
            <span aria-hidden="true">↔ </span>Trocar os grupos
          </button>
          {trocou && extrasContados === null && (
            <button type="button" disabled={disabled}
              onClick={() => {
                setUsouAjuda(true);
                setExtrasContados(0);
                falar?.(`Comece pelo maior. ... ${maior}`);
              }}
              className="min-h-11 rounded-xl px-3 text-sm font-bold text-indigo-900"
            >
              Contar do maior
            </button>
          )}
          {extrasContados !== null && (
            <>
              <output aria-label="Número contado" className="rounded-xl bg-emerald-100 px-3 py-1 text-xl font-black text-emerald-900">
                {maior + extrasContados}
              </output>
              <button type="button" aria-label="Contar mais um"
                disabled={disabled || extrasContados >= menor}
                onClick={() => {
                  setExtrasContados(extrasContados + 1);
                  falar?.(String(maior + extrasContados + 1));
                }}
                className="min-h-11 rounded-xl border border-emerald-300 bg-emerald-50 px-3 font-black text-emerald-900 disabled:opacity-50"
              >+1</button>
            </>
          )}
          {disabled && trocou && ultimaResposta === spec.total && (
            <p className="w-full text-center text-sm font-black text-slate-800" aria-live="polite">
              {spec.a} + {spec.b} = {spec.b} + {spec.a} = {spec.total}
            </p>
          )}
        </div>
      )}

      {spec.mostrarBotaoJuntar && !fundidoVisualmente && (
        <button
          type="button"
          disabled={disabled}
          onClick={juntarComAjuda}
          className="min-h-11 rounded-2xl border-2 border-blue-300 bg-blue-50 px-5 py-1 text-base font-black text-blue-900 shadow-sm focus-visible:outline focus-visible:outline-4 focus-visible:outline-blue-600 disabled:opacity-60"
          data-juntar-ajuda
        >
          Quer juntar?
        </button>
      )}

      {spec.maoFantasma && (
        <p className="sr-only" data-mao-fantasma>Na primeira demonstração, a mão fantasma mostra uma única vez como os grupos se juntam.</p>
      )}

      {(!spec.troca || trocou) && <fieldset className="w-full max-w-md" disabled={disabled}>
        <legend className="mb-2 text-center text-sm font-bold text-slate-600">Quantos ficam ao todo?</legend>
        <div className="grid grid-cols-5 gap-1.5 min-[360px]:grid-cols-6 sm:gap-2">
          {teclado.map(value => (
            <button
              key={value}
              type="button"
              onClick={() => responder(value)}
              aria-label={`Responder ${value}`}
              data-resposta={value}
              className="min-h-16 rounded-xl border-2 border-slate-300 bg-white text-xl font-black text-slate-900 shadow-sm active:scale-95 focus-visible:outline focus-visible:outline-4 focus-visible:outline-blue-600 disabled:opacity-60 sm:text-2xl"
            >
              {value}
            </button>
          ))}
        </div>
      </fieldset>}
    </section>
  );
}
