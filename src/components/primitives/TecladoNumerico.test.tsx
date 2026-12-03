// @vitest-environment jsdom
import "@testing-library/jest-dom/vitest";
import { fireEvent, render, screen } from "@testing-library/react";
import { expect, it, vi } from "vitest";
import { TecladoNumerico } from "./TecladoNumerico";

it("ouvir, trocar e cancelar a escolha ainda permitem responder sem registrar tentativa", () => {
  const falar = vi.fn();
  const onResponder = vi.fn();
  render(<TecladoNumerico fim={10} formato="somar" confirmar falar={falar} onResponder={onResponder} />);

  fireEvent.click(screen.getByRole("button", { name: "Responder 3" }));
  expect(falar).toHaveBeenLastCalledWith("três");
  expect(screen.getByRole("button", { name: "Responder 3" })).toHaveAttribute("aria-pressed", "true");
  fireEvent.click(screen.getByRole("button", { name: "Ouvir de novo: 3" }));
  fireEvent.click(screen.getByRole("button", { name: "Escolher outra" }));
  expect(screen.queryByRole("button", { name: /^Confirmar/ })).not.toBeInTheDocument();
  expect(onResponder).not.toHaveBeenCalled();

  fireEvent.click(screen.getByRole("button", { name: "Responder 2" }));
  fireEvent.click(screen.getByRole("button", { name: "Responder 5" }));
  expect(falar).toHaveBeenLastCalledWith("cinco");
  expect(onResponder).not.toHaveBeenCalled();
  fireEvent.click(screen.getByRole("button", { name: "Confirmar: 5" }));
  expect(onResponder).toHaveBeenCalledExactlyOnceWith(5);
});

it("bloqueia uma tentativa já confirmada e oferece a confirmação com o som desligado", () => {
  const onResponder = vi.fn();
  render(<TecladoNumerico inicio={1} fim={5} formato="contar" confirmar tentadas={[3]} onResponder={onResponder} />);
  expect(screen.getByRole("button", { name: "3" })).toBeDisabled();
  fireEvent.click(screen.getByRole("button", { name: "4" }));
  fireEvent.click(screen.getByRole("button", { name: "Confirmar: 4" }));
  expect(onResponder).toHaveBeenCalledExactlyOnceWith(4);
});
