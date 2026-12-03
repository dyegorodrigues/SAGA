// @vitest-environment jsdom
import React from "react";
import { fireEvent, render } from "@testing-library/react";
import { expect, it, vi } from "vitest";
import { InteractiveNumberLine } from "./InteractiveNumberLine";

it("confirma ao soltar um toque curto, mesmo que o navegador não emita click", () => {
  const onAnswer = vi.fn();
  const view = render(<InteractiveNumberLine start={1} end={5} startPos={3} onAnswer={onAnswer} disabled={false} />);
  fireEvent.click(view.getByRole("button", { name: "posição 4" }));
  const confirmar = view.getByRole("button", { name: "CONFIRMAR: 4" });
  const dedo = { identifier: 1, clientX: 150, clientY: 300 };

  fireEvent.touchStart(confirmar, { touches: [dedo] });
  expect(onAnswer).not.toHaveBeenCalled();
  expect(fireEvent.touchEnd(confirmar, { changedTouches: [dedo], touches: [] })).toBe(false);
  expect(onAnswer).toHaveBeenCalledExactlyOnceWith(4);
});

it("ignora um arrasto sobre a confirmação e aceita ativação por teclado", () => {
  const onAnswer = vi.fn();
  const view = render(<InteractiveNumberLine start={1} end={5} startPos={3} onAnswer={onAnswer} disabled={false} />);
  const confirmar = view.getByRole("button", { name: "CONFIRMAR: 3" });
  const dedo = { identifier: 1, clientX: 150, clientY: 300 };

  fireEvent.touchStart(confirmar, { touches: [dedo] });
  fireEvent.touchMove(confirmar, { touches: [{ ...dedo, clientX: 180 }] });
  fireEvent.touchEnd(confirmar, { changedTouches: [dedo], touches: [] });
  expect(onAnswer).not.toHaveBeenCalled();

  fireEvent.click(confirmar, { detail: 0 });
  expect(onAnswer).toHaveBeenCalledExactlyOnceWith(3);
});
