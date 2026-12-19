import { describe, expect, it } from "vitest";
import {
  PEDIATRIC_CALCULATORS,
  createInitialRawInputs,
  filterCalculators,
  formatClinicalCopySummary,
  getCalculatorById,
} from "@/lib/pediatrics/registry";
import { CALCULATOR_CATEGORIES, PEDIATRIC_CALCULATOR_IDS, type CalculatorResult } from "@/lib/pediatrics/types";

describe("Pediatri hesaplayıcı kayıt defteri (registry.ts)", () => {
  it("PEDIATRIC_CALCULATOR_IDS ile 1-1 eşleşir, benzersiz ID ve kod taşır", () => {
    expect(PEDIATRIC_CALCULATORS.map((c) => c.id)).toEqual([...PEDIATRIC_CALCULATOR_IDS]);
    expect(new Set(PEDIATRIC_CALCULATORS.map((c) => c.code)).size).toBe(PEDIATRIC_CALCULATORS.length);
    const validCategories = new Set(CALCULATOR_CATEGORIES.map((c) => c.id));
    for (const tool of PEDIATRIC_CALCULATORS) {
      expect(validCategories.has(tool.category)).toBe(true);
      expect(getCalculatorById(tool.id)).toBe(tool);
    }
    expect(getCalculatorById("olmayan_arac")).toBeUndefined();
  });

  it("Türkçe harf/aksan duyarsız arama ve kategori süzgeciyle çalışır", () => {
    expect(filterCalculators("vya").map((c) => c.id)).toEqual(["bsa_costeff", "bsa_mosteller"]);
    expect(filterCalculators("BSA").map((c) => c.id)).toEqual(["bsa_costeff", "bsa_mosteller"]);
    expect(filterCalculators("SIVI").map((c) => c.id)).toEqual(["holliday_segar", "dehydration_fluid", "fluid_check"]);
    expect(filterCalculators("sıvı").map((c) => c.id)).toEqual(["holliday_segar", "dehydration_fluid", "fluid_check"]);
    expect(filterCalculators("mayi").map((c) => c.id)).toEqual(["holliday_segar", "fluid_check"]);
    expect(filterCalculators("gir").map((c) => c.id)).toContain("fluid_check");
    expect(filterCalculators("ozmolarite").map((c) => c.id)).toEqual(["fluid_check"]);
    expect(filterCalculators("premature").map((c) => c.id)).toEqual(["corrected_age"]);
    expect(filterCalculators("kreatinin").map((c) => c.id)).toEqual(["schwartz_egfr"]);
    expect(filterCalculators("krup").map((c) => c.id)).toEqual(["westley_croup"]);
    expect(filterCalculators("gks").map((c) => c.id)).toEqual(["pediatric_gcs"]);

    expect(filterCalculators("", "neonatology").map((c) => c.id)).toEqual(["corrected_age", "apgar_score"]);
    expect(filterCalculators("apgar", "fluids")).toEqual([]);
    expect(filterCalculators("eşleşmeyen_terim")).toEqual([]);
  });

  it("formatClinicalCopySummary yalnızca includeInCopy=true uyarılarını özete ekler", () => {
    const baseResult: CalculatorResult = {
      metrics: [],
      warnings: [
        { id: "w_info", severity: "info", title: "Bilgi", message: "Eklenmemeli", includeInCopy: false },
        { id: "w_crit", severity: "critical", title: "Kritik", message: "Acil değerlendirme", includeInCopy: true },
      ],
      steps: [],
      summaryLine: "Örnek Özet: 10",
    };

    expect(formatClinicalCopySummary(baseResult)).toBe("Örnek Özet: 10\n[UYARI: Kritik — Acil değerlendirme]");
    expect(formatClinicalCopySummary({ ...baseResult, warnings: [] })).toBe("Örnek Özet: 10");
  });

  it("createInitialRawInputs araç başlangıç değerlerini izole biçimde oluşturur", () => {
    const costeffInit = createInitialRawInputs(getCalculatorById("bsa_costeff")!);
    expect(costeffInit).toEqual({ weight: { raw: "", unitId: "kg" } });

    const correctedInit = createInitialRawInputs(getCalculatorById("corrected_age")!, "2026-12-18");
    expect(correctedInit).toEqual({
      gestationalWeeks: { raw: "" },
      gestationalDays: { raw: "" },
      birthDate: { raw: "" },
      evaluationDate: { raw: "2026-12-18" },
    });

    const gcsInit = createInitialRawInputs(getCalculatorById("pediatric_gcs")!);
    expect(gcsInit.ageGroup).toEqual({ raw: "ge2" });
    expect(gcsInit.eye).toEqual({ raw: "" });

    const apgarInit = createInitialRawInputs(getCalculatorById("apgar_score")!);
    expect(apgarInit.minute).toEqual({ raw: "" });

    const fluidCheckInit = createInitialRawInputs(getCalculatorById("fluid_check")!);
    expect(fluidCheckInit.fluidMethod).toEqual({ raw: "holliday_segar" });
    expect(fluidCheckInit.fluidPerM2).toEqual({ raw: "1500" });
    expect(fluidCheckInit.fluidPerKg).toEqual({ raw: "100" });
    expect(fluidCheckInit.infusionHours).toEqual({ raw: "24" });
  });
});
