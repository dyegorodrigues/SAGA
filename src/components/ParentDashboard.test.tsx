// @vitest-environment jsdom
import "@testing-library/jest-dom/vitest";
import React from "react";
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { ParentDashboard } from "./ParentDashboard";
import type { State } from "../types";
import { localDay } from "../utils/calendarDay";

vi.mock("../lib/firebase", () => ({
  auth: { currentUser: null },
  linkAnonymousWithGoogle: vi.fn(),
}));

afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

const rodadaJardim = { unlocked: true, mastered: false, rounds: 1, attempts: 8, correct: 5, xpStars: 5 };
const state: State = {
  schemaVersion: 1,
  kids: [
    { id: "ana", name: "Ana", grade: "ano1", theme: "classico", avatar: "🦊" },
    { id: "beto", name: "Beto", grade: "pre", theme: "classico", avatar: "🦉" },
  ],
  sound: false,
  progress: {
    ana: { "N1.04": { lvl: 2, streak: 0, bad: 0, stars: 4, ok: 2, tot: 3, bank: [], mast: 0 } },
    beto: {},
  },
  dojoTracks: {
    ana: { JD1: rodadaJardim },
  },
  coins: { ana: 12, beto: 0 },
  album: {},
  log: { ana: [{ d: localDay(), ok: 7, tot: 11, t: 22_000, m: 2 }] },
};

function abrirPainel(snapshot = state) {
  render(<ParentDashboard state={snapshot} sound={false}
    onToggleSound={vi.fn()} onUpdateKids={vi.fn()} onResetKid={vi.fn()}
    onDeleteKid={vi.fn()} onAddKid={vi.fn()} onFactoryReset={vi.fn()}
    onBack={vi.fn()} onUpdateState={vi.fn()} />);
  const conta = screen.getByText(/^\d × \d = \?$/).textContent;
  const [a, b] = conta.match(/\d/g).map(Number);
  fireEvent.change(screen.getByPlaceholderText("Sua resposta"), { target: { value: String(a * b) } });
  fireEvent.click(screen.getByRole("button", { name: /Entrar/ }));
}

describe("Painel dos Pais", () => {
  it("mostra atividade e economia observadas por perfil, inclusive quando um ainda não jogou", () => {
    const fetch = vi.fn();
    vi.stubGlobal("fetch", fetch);
    abrirPainel();

    const ana = within(screen.getByRole("region", { name: "Ana" }));
    expect(ana.getByText("XP acumulado · 9")).toBeInTheDocument();
    expect(ana.getByText("Saldo de moedas · 12")).toBeInTheDocument();
    expect(ana.getByText("Rodadas de fluência concluídas · 1")).toBeInTheDocument();
    expect(ana.getByText("Acertos medidos na fluência · 5/8")).toBeInTheDocument();
    expect(ana.getByText("Acertos registrados · 7/11")).toBeInTheDocument();
    expect(ana.getByText("Questões sem acerto registrado · 4")).toBeInTheDocument();
    expect(ana.getByText("Nível atual 2 · 2/3 acertos registrados")).toBeInTheDocument();
    expect(ana.getByText(/inclusive após nova tentativa/)).toBeInTheDocument();

    const beto = within(screen.getByRole("region", { name: "Beto" }));
    expect(beto.getByText("XP acumulado · 0")).toBeInTheDocument();
    expect(beto.getByText("Nenhuma questão registrada nos últimos 14 dias.")).toBeInTheDocument();
    expect(beto.queryByText(/acertos registrados/i)).not.toBeInTheDocument();
    expect(screen.queryByText(/Gerar Relatório de IA/)).not.toBeInTheDocument();
    expect(fetch).not.toHaveBeenCalled();
  });

  it("distingue o nível do treino livre da habilidade correspondente na Jornada", () => {
    const prog = state.progress.ana;
    const base = Object.values(prog)[0];
    const snapshot = { ...state, progress: { ...state.progress, ana: { ...prog, "pratica-somar": { ...base, lvl: 1, maxLvl: 2, tot: 4, ok: 3 } } } };
    abrirPainel(snapshot);
    const ana = within(screen.getByRole("region", { name: "Ana" }));
    expect(ana.getByText("Prática · Somar")).toBeInTheDocument();
    expect(ana.getByText("Nível atual 1 · 3/4 acertos registrados")).toBeInTheDocument();
  });

  it("baixa uma cópia dos perfis e informa que o arquivo contém dados de família", async () => {
    vi.useFakeTimers({ toFake: ["setTimeout"] });
    const createObjectURL = vi.fn((_arquivo: Blob) => "blob:saga-perfis");
    const revokeObjectURL = vi.fn();
    vi.stubGlobal("URL", class extends URL {
      static createObjectURL = createObjectURL;
      static revokeObjectURL = revokeObjectURL;
    });

    let filename = "";
    vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(function () {
      filename = this.download;
    });
    abrirPainel();
    const baixar = screen.getByRole("button", { name: "Baixar cópia dos perfis" });
    expect(baixar).toHaveAccessibleDescription(/todos os perfis da família/);
    fireEvent.click(baixar);

    expect(filename).toBe(`saga-perfis-${localDay()}.json`);
    const [blob] = createObjectURL.mock.calls[0];
    expect(blob.type).toBe("application/json");
    const json = await new Promise<string>((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(String(reader.result));
      reader.onerror = () => reject(reader.error);
      reader.readAsText(blob);
    });
    expect(JSON.parse(json)).toEqual(state);
    vi.advanceTimersByTime(1000);
    expect(revokeObjectURL).toHaveBeenCalledWith("blob:saga-perfis");
  });
});
