// @vitest-environment jsdom
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { CalculatorVisuals } from "@/components/calculators/CalculatorVisuals";
import type { OutputVisual } from "@/lib/pediatrics";

describe("CalculatorVisuals — Asit-Baz Nomogramı renk + şekil ayrımı ve 3 ondalıklı pH", () => {
  afterEach(() => cleanup());

  function makeNomogram(overrides: Partial<Extract<OutputVisual, { kind: "acidBaseNomogram" }>>): OutputVisual {
    return {
      kind: "acidBaseNomogram",
      title: "Asit-Baz Nomogramı — Yonca Yaprağı",
      sampleType: "arterial",
      ph: 7.4,
      hco3: 24,
      pco2: 40,
      hhHco3: 24,
      hhMismatch: false,
      regionId: "normal",
      regionLabel: "Normal",
      regionSummary: "Normal asit-baz dengesi.",
      outOfBounds: false,
      ...overrides,
    };
  }

  it("normal (✓), karma/sınır (▲) ve tekil anormal (✕) bölgelerini ayrı sembol, renk ve SVG şekliyle çizer", () => {
    const { rerender, container } = render(<CalculatorVisuals visuals={[makeNomogram({ regionId: "normal" })]} />);
    expect(screen.getByText("✓")).toBeTruthy();
    expect(screen.getByText("pH 7,400 · HCO₃⁻ 24,0")).toBeTruthy();

    rerender(
      <CalculatorVisuals
        visuals={[
          makeNomogram({
            sampleType: "venous",
            ph: 7.105,
            hco3: 18,
            pco2: 60,
            regionId: "mixed_or_borderline",
            regionLabel: "Karma / Bant Dışı",
            regionSummary: "Karma asit-baz bozukluğu.",
          }),
        ]}
      />
    );
    expect(screen.getByText("▲")).toBeTruthy();
    expect(screen.getByText("pH 7,105 · HCO₃⁻ 18,0")).toBeTruthy();
    expect(container.querySelector("svg polygon")).toBeTruthy();
    expect(screen.getByText(/Venöz \(VBG\) — ABG bantları referans alınmıştır/)).toBeTruthy();

    rerender(
      <CalculatorVisuals
        visuals={[
          makeNomogram({
            ph: 7.265,
            hco3: 12,
            pco2: 26,
            regionId: "metabolic_acidosis",
            regionLabel: "Metabolik Asidoz",
            regionSummary: "Metabolik asidoz bandı.",
          }),
        ]}
      />
    );
    expect(screen.getByText("✕")).toBeTruthy();
    expect(screen.getByText("pH 7,265 · HCO₃⁻ 12,0")).toBeTruthy();
  });
});
