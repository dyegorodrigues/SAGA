// @vitest-environment jsdom
import React from "react";
import { act, fireEvent, render, within } from "@testing-library/react";
import { expect, it, vi } from "vitest";
import { GameLoop } from "./GameLoop";
import { construirTouchCountSpec, TEMAS } from "../curriculum/procedimentos/touchCountContract";
import { generateRegisteredFichaQuestion } from "../curriculum/motores/composerCanary";
import type { Kid, Progress, Question, Track } from "../types";

const kid: Kid = { id: "teste", name: "Teste", avatar: "🦊", grade: "ano1", age: 7, theme: "classico" };
const progress: Progress = { lvl: 1, streak: 0, bad: 0, stars: 0, ok: 0, tot: 0, bank: [], mast: 0 };

function abrirMissao(questoes: Question[] | Track["gen"], initialProgress = progress, config?: { practice: true; fixedReviewLevel?: number }) {
  const totalQ = Array.isArray(questoes) ? questoes.length : 4;
  const commit = vi.fn();
  const track: Track = {
    id: "teste-matematica", name: "Matemática", icon: "🔢", color: "#000", dark: "#000", totalQ,
    gen: Array.isArray(questoes) ? () => questoes.shift()! : questoes,
  };
  const view = render(<GameLoop kid={kid} track={track} prog0={initialProgress} sound={false} exactLvl
    stage={0} onToggleSound={() => {}} onCommit={commit} onExit={() => {}} onAlbum={() => {}}
    progressionMode={config?.practice ? "practice" : undefined} fixedReviewLevel={config?.fixedReviewLevel} />);
  return { view, commit };
}

function contagem(total: number, tema: typeof TEMAS[number]): Question {
  const spec = construirTouchCountSpec("toque", 2, () => 0.99);
  return {
    kind: "touchcount",
    prompt: `Conte ${tema.artigo} ${tema.nome}.`,
    explain: "Toque uma vez em cada desenho.",
    answer: total,
    uiProps: { ...spec, ...tema, total, resposta: total, alvos: spec.alvos.slice(0, total) },
  };
}

it("conta todos os objetos em cada questão, inclusive quando duas têm o mesmo tamanho", () => {
  const { view, commit } = abrirMissao([
    contagem(3, TEMAS[5]), contagem(5, TEMAS[1]), contagem(5, TEMAS[3]), contagem(2, TEMAS[4]),
  ]);

  for (const [total, continuar] of [[3, "Avançar"], [5, "Avançar"], [5, "Avançar"], [2, "Ver Resultado"]] as const) {
    expect(view.queryAllByRole("button", { name: /já contei:/ })).toHaveLength(0);
    expect(view.queryByRole("group", { name: "Teclado" })).toBeNull();
    const alvos = view.getAllByRole("button", { name: /ainda não contei/ });
    expect(alvos).toHaveLength(total);
    alvos.reverse().forEach(alvo => fireEvent.click(alvo));
    expect(view.getAllByRole("button", { name: /já contei:/ })).toHaveLength(total);
    const teclado = within(view.getByRole("group", { name: "Teclado" }));
    fireEvent.click(teclado.getByRole("button", { name: String(total) }));
    fireEvent.click(view.getByRole("button", { name: continuar }));
  }

  expect(commit).toHaveBeenCalledTimes(4);
  expect(view.getByText("Aventura Concluída!")).toBeTruthy();
});

it("mantém a contagem durante a dica e preserva o acerto final sem dar evidência de independência", () => {
  const { view, commit } = abrirMissao([contagem(3, TEMAS[5])], { ...progress, lvl: 5 });
  view.getAllByRole("button", { name: /ainda não contei/ }).forEach(alvo => fireEvent.click(alvo));
  const teclado = within(view.getByRole("group", { name: "Teclado" }));
  const um = teclado.getByRole("button", { name: "1" });
  fireEvent.click(um);
  expect((um as HTMLButtonElement).disabled).toBe(true);
  expect(view.getByText("Olha de novo!")).toBeTruthy();
  fireEvent.click(teclado.getByRole("button", { name: "2" }));
  expect(view.getByText("Dica: Toque uma vez em cada desenho.")).toBeTruthy();
  expect(view.getAllByRole("button", { name: /já contei:/ })).toHaveLength(3);
  fireEvent.click(teclado.getByRole("button", { name: "3" }));
  expect(commit).toHaveBeenCalledTimes(1);
  expect(commit.mock.calls[0][0]).toMatchObject({ ok: 1, helpClicks: 1, masteryEvidence: { independenceStreak: 0 } });
  fireEvent.click(view.getByRole("button", { name: "Ver Resultado" }));
  expect(view.getByText("0 de primeira · 1 com ajuda ou nova tentativa")).toBeTruthy();
});

it.each(["N3.01", "N3.02"])("deixa a criança pensar e errar sem o relógio fechar %s", id => {
  vi.useFakeTimers();
  try {
    const q = generateRegisteredFichaQuestion(id, 5);
    const { view, commit } = abrirMissao([q], { ...progress, lvl: 5 });
    act(() => vi.advanceTimersByTime(15_000));
    expect(commit).not.toHaveBeenCalled();
    fireEvent.click(view.getByRole("button", { name: `Responder ${q.answer === 0 ? 1 : 0}` }));
    expect(view.getByText("Olha de novo!")).toBeTruthy();
    fireEvent.click(view.getByRole("button", { name: `Responder ${q.answer}` }));
    expect(commit).toHaveBeenCalledTimes(1);
    expect(commit.mock.calls[0][0]).toMatchObject({ ok: 1, masteryEvidence: { independenceStreak: 0 } });
  } finally {
    vi.useRealTimers();
  }
});

it("mede a fluência do Sensei até a escolha confirmada e permite corrigir um erro", () => {
  vi.useFakeTimers();
  try {
    const { view, commit } = abrirMissao([{
      kind: "rapid-fire",
      prompt: "",
      expr: "2 + 3 = ?",
      answer: 5,
      options: [3, 4, 5, 6].map(value => ({ value, label: String(value) })),
    }]);
    const alternativas = within(view.getByRole("group", { name: "Alternativas" }));
    fireEvent.click(alternativas.getByRole("button", { name: "3" }));
    fireEvent.click(view.getByRole("button", { name: "Confirmar: 3" }));
    expect(view.getByText("Olha de novo!")).toBeTruthy();
    expect(view.queryByText("Resultado: 5")).toBeNull();
    expect((alternativas.getByRole("button", { name: "3" }) as HTMLButtonElement).disabled).toBe(true);

    act(() => vi.advanceTimersByTime(2200));
    fireEvent.click(alternativas.getByRole("button", { name: "5" }));
    act(() => vi.advanceTimersByTime(1500));
    fireEvent.click(alternativas.getByRole("button", { name: "5" }));
    expect(commit).not.toHaveBeenCalled();
    fireEvent.click(view.getByRole("button", { name: "Confirmar: 5" }));
    expect(commit).toHaveBeenCalledTimes(1);
    expect(commit.mock.calls[0][1]).toBe(true);
    expect(commit.mock.calls[0][3]).toBe(2200);
    expect(view.getByText("Resultado: 5")).toBeTruthy();
  } finally {
    vi.useRealTimers();
  }
});

it.each([undefined, 3])("mantém a retomada adaptativa separada da escolha fixa %s", fixedReviewLevel => {
  const { view, commit } = abrirMissao(level => ({
    kind: "rapid-fire",
    prompt: "",
    expr: `${level} + 1 = ?`,
    answer: level + 1,
    options: [level, level + 1, level + 2].map(value => ({ value, label: String(value) })),
  }), { ...progress, lvl: 3, maxLvl: 3, streak: 2, bad: 1 }, { practice: true, fixedReviewLevel });

  const primeiro = fixedReviewLevel ?? 2;
  expect(view.getByText(`${primeiro} + 1 = ?`)).toBeTruthy();
  fireEvent.click(view.getByRole("button", { name: String(primeiro + 1) }));
  fireEvent.click(view.getByRole("button", { name: `Confirmar: ${primeiro + 1}` }));
  expect(commit.mock.calls[0][0]).toMatchObject({ lvl: 3, maxLvl: 3, streak: 2, bad: 1, ok: 1 });
  fireEvent.click(view.getByRole("button", { name: "Avançar" }));
  expect(view.getByText("3 + 1 = ?")).toBeTruthy();

  fireEvent.click(view.getByRole("button", { name: "4" }));
  fireEvent.click(view.getByRole("button", { name: "Confirmar: 4" }));
  expect(commit.mock.calls[1][0].lvl).toBe(fixedReviewLevel === undefined ? 4 : 3);
});
