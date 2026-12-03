import type { Track } from "../../types";
import { getTrackById } from "./curriculum";

export const PRATICAS_INICIAIS = [
  { id: "pratica-contar", habilidade: "N1.04", nome: "Contar", simbolo: "●●●" },
  { id: "pratica-somar", habilidade: "N3.01", nome: "Somar", simbolo: "+" },
  { id: "pratica-subtrair", habilidade: "N3.02", nome: "Subtrair", simbolo: "−" },
] as const;

/** Reúsa os exercícios autorais, com dificuldade e histórico próprios do treino. */
export function praticaInicial(id: string | undefined): Track | undefined {
  const pratica = PRATICAS_INICIAIS.find(item => item.id === id);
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
    gen: fonte.gen,
  };
}
