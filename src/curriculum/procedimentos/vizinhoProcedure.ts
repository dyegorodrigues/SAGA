export function perguntaDoVizinho(numero: number, salto: number): string {
  return `Qual número vem ${salto < 0 ? "antes" : "depois"} de ${numero}?`;
}
