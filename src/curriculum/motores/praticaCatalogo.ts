import type { Progress } from "../../types";

export const PRATICAS_INICIAIS = [
  { id: "pratica-contar", habilidade: "N1.04", nome: "Contar", simbolo: "●●●" },
  { id: "pratica-somar", habilidade: "N3.01", nome: "Somar", simbolo: "+" },
  { id: "pratica-subtrair", habilidade: "N3.02", nome: "Subtrair", simbolo: "−" },
  { id: "pratica-trocar", habilidade: "N3.01", nome: "Trocar grupos", simbolo: "↔" },
] as const;

export const PRATICAS_COMPARAR = [
  { id: "pratica-comparar-quantidades", habilidade: "N1.05", nome: "Comparar quantidades", simbolo: "●·●●" },
  { id: "pratica-comparar-tamanhos", habilidade: "GM.01", nome: "Comparar tamanhos", simbolo: "▂▆" },
] as const;

export const PRATICAS_DO_JARDIM = [
  { id: "pratica-olhometro", habilidade: "N1.03", nome: "Olhômetro", simbolo: "👀" },
  { id: "pratica-maos", habilidade: "N1.08", nome: "Mãos e molduras", simbolo: "✋" },
  { id: "pratica-amigos-de-dez", habilidade: "N1.11", nome: "Amigos do 10", simbolo: "🔟" },
  { id: "pratica-vizinhos", habilidade: "N1.07", nome: "Antes e depois", simbolo: "👣" },
  { id: "pratica-escondidos", habilidade: "N1.10", nome: "O que se escondeu?", simbolo: "🧊" },
] as const;

export const PRATICA_MONTAR = {
  id: "pratica-montar", habilidade: "N1.13", nome: "Montar quantidades", simbolo: "⭐",
} as const;

export const PRATICAS = [...PRATICAS_INICIAIS, ...PRATICAS_COMPARAR, ...PRATICAS_DO_JARDIM, PRATICA_MONTAR];
const equivalencias = new Map(PRATICAS
  .filter(item => item.id !== "pratica-trocar")
  .map(item => [item.habilidade as string, item.id]));

/** A mesma ficha pode demonstrar a base para a fluência pela Jornada ou pela prática. */
export function baseDaFluencia(prog: Record<string, Progress>, habilidade: string): Progress | undefined {
  const jornada = prog[habilidade];
  const id = equivalencias.get(habilidade);
  const pratica = id ? prog[id] : undefined;
  const nivelNaJornada = Math.max(jornada?.maxLvl ?? 0, jornada?.lvl ?? 0);
  // Na prática, o maior nível é ganho pelo motor após acertos independentes.
  return jornada?.dom || (pratica?.maxLvl ?? 0) <= nivelNaJornada ? jornada : pratica;
}

export function nivelDaPratica(level?: number): number {
  return typeof level === "number" && Number.isFinite(level)
    ? Math.max(1, Math.min(5, Math.round(level))) : 1;
}

export function nivelDeRetomada(prog: Pick<Progress, "lvl" | "bad">): number | undefined {
  return prog.lvl > 1 && prog.bad > 0 ? prog.lvl - 1 : undefined;
}
