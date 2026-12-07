// @vitest-environment jsdom
import React from "react";
import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import type { Progress, Track } from "../../types";
import { PraticasIniciais } from "./PraticasIniciais";

const progress = (lvl: number, maxLvl = lvl): Progress => ({
  lvl, maxLvl, streak: 0, bad: 0, stars: 0, ok: 0, tot: 0, bank: [], mast: 0,
});

describe("Comparar no Tutor", () => {
  it("abre tamanhos desde o começo e abre quantidades após a base de contagem", () => {
    const onStart = vi.fn<(track: Track, level: number, modo?: "review") => void>();
    const { rerender } = render(<PraticasIniciais prog={{}} onStart={onStart} />);

    const quantities = screen.getByRole("button", { name: "Comparar quantidades" });
    const sizes = screen.getByRole("button", { name: "Comparar tamanhos" });
    expect((quantities as HTMLButtonElement).disabled).toBe(true);
    fireEvent.click(quantities);
    expect(onStart).not.toHaveBeenCalled();
    fireEvent.click(sizes);
    expect(onStart).toHaveBeenLastCalledWith(expect.objectContaining({ id: "pratica-comparar-tamanhos", totalQ: 4 }), 1, undefined);
    expect(onStart.mock.lastCall?.[0].gen(1).uiProps).toMatchObject({ atributo: "altura" });

    rerender(<PraticasIniciais prog={{ "pratica-contar": progress(2, 3) }} onStart={onStart} />);
    expect((quantities as HTMLButtonElement).disabled).toBe(false);
    expect(screen.getByRole("button", { name: "Montar quantidades" })).toBeTruthy();
    fireEvent.click(quantities);
    expect(onStart).toHaveBeenLastCalledWith(expect.objectContaining({ id: "pratica-comparar-quantidades", totalQ: 4 }), 1, undefined);
    expect(onStart.mock.lastCall?.[0].gen(1).uiProps).toMatchObject({ modo: "quantidade" });
  });

  it("retoma o progresso de cada comparação e deixa rever só os níveis daquela habilidade", () => {
    const onStart = vi.fn();
    render(<PraticasIniciais prog={{
      "N1.04": progress(3),
      "pratica-comparar-quantidades": progress(2, 3),
      "pratica-comparar-tamanhos": progress(1),
    }} onStart={onStart} />);

    fireEvent.click(screen.getByRole("button", { name: "Comparar quantidades" }));
    expect(onStart).toHaveBeenLastCalledWith(expect.objectContaining({ id: "pratica-comparar-quantidades" }), 2, undefined);
    fireEvent.click(screen.getByLabelText("Escolher nível de Comparar quantidades"));
    fireEvent.click(screen.getByRole("button", { name: "Comparar quantidades, nível 3" }));
    expect(onStart).toHaveBeenLastCalledWith(expect.objectContaining({ id: "pratica-comparar-quantidades" }), 3, "review");

    fireEvent.click(screen.getByRole("button", { name: "Comparar tamanhos" }));
    expect(onStart).toHaveBeenLastCalledWith(expect.objectContaining({ id: "pratica-comparar-tamanhos" }), 1, undefined);
    fireEvent.click(screen.getByLabelText("Escolher nível de Comparar tamanhos"));
    expect(screen.queryByRole("button", { name: "Comparar tamanhos, nível 2" })).toBeNull();
  });
});
