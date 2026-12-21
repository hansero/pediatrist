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
    expect(PEDIATRIC_CALCULATORS).toHaveLength(13);
    expect(PEDIATRIC_CALCULATORS.map((c) => c.id)).toEqual([...PEDIATRIC_CALCULATOR_IDS]);
    expect(CALCULATOR_CATEGORIES.map((c) => c.id)).toEqual([
      "anthropometry",
      "fluids",
      "nephrology",
      "immunology",
      "emergency_scores",
    ]);
    expect(new Set(PEDIATRIC_CALCULATORS.map((c) => c.code)).size).toBe(PEDIATRIC_CALCULATORS.length);
    const validCategories = new Set(CALCULATOR_CATEGORIES.map((c) => c.id));
    for (const tool of PEDIATRIC_CALCULATORS) {
      expect(validCategories.has(tool.category)).toBe(true);
      expect(getCalculatorById(tool.id)).toBe(tool);
    }
    expect(getCalculatorById("corrected_age")).toBeUndefined();
    expect(getCalculatorById("apgar_score")).toBeUndefined();
    expect(getCalculatorById("olmayan_arac")).toBeUndefined();
  });

  it("Türkçe harf/aksan duyarsız arama ve kategori süzgeciyle çalışır", () => {
    expect(filterCalculators("vya").map((c) => c.id)).toEqual(["bsa_costeff", "bsa_mosteller", "bsa_haycock"]);
    expect(filterCalculators("BSA").map((c) => c.id)).toEqual(["bsa_costeff", "bsa_mosteller", "bsa_haycock"]);
    expect(filterCalculators("haycock").map((c) => c.id)).toEqual(["bsa_haycock"]);
    expect(filterCalculators("SIVI").map((c) => c.id)).toEqual(["iv_maintenance_fluid", "fluid_check"]);
    expect(filterCalculators("sıvı").map((c) => c.id)).toEqual(["iv_maintenance_fluid", "fluid_check"]);
    expect(filterCalculators("mayi").map((c) => c.id)).toEqual(["iv_maintenance_fluid", "fluid_check"]);
    expect(filterCalculators("izolyte").map((c) => c.id)).toEqual(["iv_maintenance_fluid"]);
    expect(filterCalculators("idame").map((c) => c.id)).toEqual(["iv_maintenance_fluid"]);
    expect(getCalculatorById("dehydration_fluid")).toBeUndefined();
    expect(filterCalculators("gir").map((c) => c.id)).toContain("fluid_check");
    expect(filterCalculators("ozmolarite").map((c) => c.id)).toEqual(["fluid_check"]);
    expect(filterCalculators("kaliphos").map((c) => c.id)).toEqual(["fluid_check"]);
    expect(filterCalculators("fosfat").map((c) => c.id)).toEqual(["fluid_check"]);
    expect(filterCalculators("premature")).toEqual([]);
    expect(filterCalculators("apgar")).toEqual([]);
    expect(filterCalculators("kreatinin").map((c) => c.id)).toEqual(["schwartz_egfr", "ckid_u25_egfr"]);
    expect(filterCalculators("ckid").map((c) => c.id)).toEqual(["ckid_u25_egfr"]);
    expect(filterCalculators("sistatin").map((c) => c.id)).toEqual(["ckid_u25_egfr"]);
    expect(filterCalculators("tansiyon").map((c) => c.id)).toEqual(["vital_signs", "pediatric_bp"]);
    expect(filterCalculators("hipertansiyon").map((c) => c.id)).toEqual(["pediatric_bp"]);
    expect(filterCalculators("kan basinci").map((c) => c.id)).toEqual(["vital_signs", "pediatric_bp"]);
    expect(filterCalculators("vital").map((c) => c.id)).toEqual(["vital_signs"]);
    expect(filterCalculators("nabiz").map((c) => c.id)).toEqual(["vital_signs"]);
    expect(filterCalculators("pals").map((c) => c.id)).toEqual(["vital_signs"]);
    expect(filterCalculators("krup").map((c) => c.id)).toEqual(["westley_croup"]);
    expect(filterCalculators("gks").map((c) => c.id)).toEqual(["pediatric_gcs"]);
    expect(filterCalculators("immunglobulin").map((c) => c.id)).toEqual(["immunoglobulins"]);
    expect(filterCalculators("igg4").map((c) => c.id)).toEqual(["immunoglobulins"]);
    expect(filterCalculators("lenfosit").map((c) => c.id)).toEqual(["lymphocyte_subsets"]);
    expect(filterCalculators("temra").map((c) => c.id)).toEqual(["lymphocyte_subsets"]);
    expect(filterCalculators("besci").map((c) => c.id)).toEqual(["lymphocyte_subsets"]);

    expect(filterCalculators("", "anthropometry").map((c) => c.id)).toEqual([
      "bsa_costeff",
      "bsa_mosteller",
      "bsa_haycock",
      "vital_signs",
    ]);
    expect(filterCalculators("", "nephrology").map((c) => c.id)).toEqual([
      "schwartz_egfr",
      "ckid_u25_egfr",
      "pediatric_bp",
    ]);
    expect(filterCalculators("", "immunology").map((c) => c.id)).toEqual(["immunoglobulins", "lymphocyte_subsets"]);
    expect(filterCalculators("", "emergency_scores").map((c) => c.id)).toEqual(["pediatric_gcs", "westley_croup"]);
    expect(filterCalculators("krup", "fluids")).toEqual([]);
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

    const gcsInit = createInitialRawInputs(getCalculatorById("pediatric_gcs")!);
    expect(gcsInit.ageGroup).toEqual({ raw: "ge2" });
    expect(gcsInit.eye).toEqual({ raw: "" });

    const fluidCheckInit = createInitialRawInputs(getCalculatorById("fluid_check")!);
    expect(fluidCheckInit.fluidMethod).toEqual({ raw: "holliday_segar" });
    expect(fluidCheckInit.fluidPerM2).toEqual({ raw: "1500" });
    expect(fluidCheckInit.fluidPerKg).toEqual({ raw: "100" });
    expect(fluidCheckInit.infusionHours).toEqual({ raw: "24" });

    const maintInit = createInitialRawInputs(getCalculatorById("iv_maintenance_fluid")!);
    expect(maintInit.volumeMethod).toEqual({ raw: "holliday_segar" });
    expect(maintInit.fluidPerM2).toEqual({ raw: "1500" });
    expect(maintInit.fluidPerKg).toEqual({ raw: "100" });
    expect(maintInit.solutionId).toEqual({ raw: "d5_ns" });
    expect(maintInit.kMode).toEqual({ raw: "none" });

    const ckidInit = createInitialRawInputs(getCalculatorById("ckid_u25_egfr")!);
    expect(ckidInit.sex).toEqual({ raw: "" });
    expect(ckidInit.age).toEqual({ raw: "", unitId: "years" });
    expect(ckidInit.creatinine).toEqual({ raw: "", unitId: "mg_dl" });
    expect(ckidInit.cystatinC).toEqual({ raw: "" });

    const bpInit = createInitialRawInputs(getCalculatorById("pediatric_bp")!);
    expect(bpInit.sex).toEqual({ raw: "" });
    expect(bpInit.age).toEqual({ raw: "", unitId: "years" });
    expect(bpInit.heightCm).toEqual({ raw: "" });
    expect(bpInit.sbp).toEqual({ raw: "" });
    expect(bpInit.dbp).toEqual({ raw: "" });

    const vitalInit = createInitialRawInputs(getCalculatorById("vital_signs")!, "2026-12-20");
    expect(vitalInit.sex).toEqual({ raw: "" });
    expect(vitalInit.ageMode).toEqual({ raw: "direct" });
    expect(vitalInit.age).toEqual({ raw: "", unitId: "years" });
    expect(vitalInit.birthDate).toEqual({ raw: "" });
    expect(vitalInit.examDate).toEqual({ raw: "2026-12-20" });
  });
});
