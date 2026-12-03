import type { Track } from "../../types";
import { getTrackById } from "./curriculum";

import { PRATICAS } from "./praticaCatalogo";
import { construirVisualAdditionQuestion } from "../procedimentos/visualAdditionContract";
import { N3_01 } from "../fichas/jornada/N3.01";

/** Reúsa os exercícios autorais, com dificuldade e histórico próprios do treino. */
export function praticaInicial(id: string | undefined): Track | undefined {
  const pratica = PRATICAS.find(item => item.id === id);
  if (!pratica) return undefined;
  const fonte = getTrackById(pratica.habilidade);
  if (!fonte) return undefined;
  return {
    id: pratica.id,
    name: pratica.nome,
    icon: pratica.simbolo,
    color: fonte.color,
    dark: fonte.dark,
    contentStatus: fonte.contentStatus,
    totalQ: 4,
    gen: pratica.id === "pratica-trocar"
      ? level => construirVisualAdditionQuestion(N3_01, level, true)
      : fonte.gen,
  };
}
