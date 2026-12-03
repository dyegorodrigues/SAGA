import React from "react";
import { FONT } from "../Mascot";

export interface VisualAdditionProps {
  a: number;
  b: number;
  emojiA?: string;
  emojiB?: string;
  showNumbers?: boolean;
  mode?: "objects" | "numerals";
  merged?: boolean;
  highlightGroup?: "A" | "B";
  showResultBox?: boolean;
  reversed?: boolean;
  counted?: { group: "A" | "B"; items: number };
}

export function VisualAddition({
  a,
  b,
  emojiA = "🍎",
  emojiB = "🍎",
  showNumbers = true,
  mode = "objects",
  merged = false,
  highlightGroup,
  showResultBox = true,
  reversed = false,
  counted,
}: VisualAdditionProps) {
  const renderBox = (count: number, emoji: string, label: number, group: "A" | "B" | "TOTAL") => {
    const highlighted = highlightGroup === group;
    return (
      <div key={group} className="flex min-w-0 flex-col items-center gap-1 md:gap-4" data-visual-addition-group={group}>
        <div
          className={`flex min-h-[72px] w-24 max-w-full flex-wrap content-center items-center justify-center gap-1 rounded-2xl border-2 bg-white p-2 shadow-sm transition-colors md:min-h-[140px] md:w-48 md:gap-2 md:p-5 ${highlighted ? "border-blue-600 ring-4 ring-blue-100" : "border-slate-200"}`}
        >
          {mode === "objects"
            ? Array.from({ length: count }).map((_, i) => (
                <span key={i} className={`text-[21px] leading-none md:text-4xl ${counted?.group === group && i < counted.items ? "rounded bg-emerald-200 ring-1 ring-emerald-700" : ""}`} aria-hidden>
                  {emoji}
                </span>
              ))
            : (
                <span className="text-5xl md:text-6xl font-black text-slate-800" style={{ fontFamily: FONT }}>
                  {label}
                </span>
              )}
        </div>
        {showNumbers && mode === "objects" && (
          <div className="text-2xl font-black leading-none text-slate-800 md:text-4xl" style={{ fontFamily: FONT }}>
            {label}
          </div>
        )}
      </div>
    );
  };

  if (merged) {
    return (
      <div className="flex w-full select-none items-center justify-center p-1 md:p-4" data-visual-addition-merged>
        {renderBox(a + b, emojiA, a + b, "TOTAL")}
      </div>
    );
  }

  return (
    <div className="flex w-full select-none flex-col items-center justify-center gap-2 p-1 md:flex-row md:gap-6 md:p-4" data-visual-addition>
      <div className="flex items-center gap-2 md:gap-6">
        {reversed ? renderBox(b, emojiB, b, "B") : renderBox(a, emojiA, a, "A")}
        <div className="mb-5 text-3xl font-black text-slate-500 md:mb-12 md:text-6xl" style={{ fontFamily: FONT }} aria-hidden>
          +
        </div>
        {reversed ? renderBox(a, emojiA, a, "A") : renderBox(b, emojiB, b, "B")}
      </div>
      {showResultBox && <div className="flex items-center gap-2 md:gap-6 mt-2 md:mt-0">
        <div className="text-4xl md:text-6xl font-black text-slate-500 md:mb-12" style={{ fontFamily: FONT }} aria-hidden>
          =
        </div>
        <div className="flex flex-col items-center gap-4">
          <div className="border-4 border-dashed border-slate-300 rounded-2xl w-24 h-24 md:w-32 md:h-32 flex items-center justify-center bg-slate-50/50 md:mb-[52px]" role="img" aria-label="Resposta ainda vazia">
            <span className="text-3xl md:text-4xl text-slate-500 font-black" aria-hidden>?</span>
          </div>
        </div>
      </div>}
    </div>
  );
}
