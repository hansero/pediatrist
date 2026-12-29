import { describe, expect, it } from "vitest";
import { CALCULATOR_CODES, resolveCalculatorId, resolveCalculatorTarget } from "@shared/constants";
import {
  PEDIATRIC_CALCULATORS,
  createInitialRawInputs,
  filterCalculators,
  formatClinicalCopySummary,
  getCalculatorById,
  resolveCalculatorTool,
} from "@/lib/pediatrics/registry";
import { CALCULATOR_CATEGORIES, PEDIATRIC_CALCULATOR_IDS, type CalculatorResult } from "@/lib/pediatrics/types";

describe("Pediatri hesaplayıcı kayıt defteri (registry.ts)", () => {
  it("PEDIATRIC_CALCULATOR_IDS ve CALCULATOR_CODES ile 1-1 eşleşir, benzersiz ID ve kod taşır", () => {
    expect(PEDIATRIC_CALCULATORS).toHaveLength(15);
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
      expect(tool.code).toBe(CALCULATOR_CODES[tool.id]);
      expect(getCalculatorById(tool.id)).toBe(tool);
    }
    expect(getCalculatorById("corrected_age")).toBeUndefined();
    expect(getCalculatorById("apgar_score")).toBeUndefined();
    expect(getCalculatorById("olmayan_arac")).toBeUndefined();
  });

  it("birleştirilen eski VYA ve eGFR kimliklerini yeni araç ve başlangıç yöntemine çözer", () => {
    expect(resolveCalculatorTarget("bsa_costeff")).toEqual({ id: "pediatric_bsa", initialMethod: "costeff" });
    expect(resolveCalculatorTarget("bsa_mosteller")).toEqual({ id: "pediatric_bsa", initialMethod: "mosteller" });
    expect(resolveCalculatorTarget("bsa_haycock")).toEqual({ id: "pediatric_bsa", initialMethod: "haycock" });
    expect(resolveCalculatorTarget("schwartz_egfr")).toEqual({ id: "pediatric_egfr", initialMethod: "schwartz" });
    expect(resolveCalculatorTarget("ckid_u25_egfr")).toEqual({ id: "pediatric_egfr", initialMethod: "ckid_u25" });
    expect(resolveCalculatorId("bsa_haycock")).toBe("pediatric_bsa");
    expect(resolveCalculatorTool("ckid_u25_egfr")?.id).toBe("pediatric_egfr");
    expect(resolveCalculatorId("corrected_age")).toBeUndefined();
  });

  it("Türkçe harf/aksan duyarsız arama ve kategori süzgeciyle çalışır", () => {
    expect(filterCalculators("vya").map((c) => c.id)).toEqual(["pediatric_bsa"]);
    expect(filterCalculators("BSA").map((c) => c.id)).toEqual(["pediatric_bsa"]);
    expect(filterCalculators("haycock").map((c) => c.id)).toEqual(["pediatric_bsa"]);
    expect(filterCalculators("mosteller").map((c) => c.id)).toEqual(["pediatric_bsa"]);
    expect(filterCalculators("costeff").map((c) => c.id)).toEqual(["pediatric_bsa"]);
    expect(filterCalculators("SIVI").map((c) => c.id)).toEqual([
      "iv_maintenance_fluid",
      "fluid_check",
      "fluid_calculator",
    ]);
    expect(filterCalculators("sıvı").map((c) => c.id)).toEqual([
      "iv_maintenance_fluid",
      "fluid_check",
      "fluid_calculator",
    ]);
    expect(filterCalculators("mayi").map((c) => c.id)).toEqual([
      "iv_maintenance_fluid",
      "fluid_check",
      "fluid_calculator",
    ]);
    expect(filterCalculators("izolyte").map((c) => c.id)).toEqual(["iv_maintenance_fluid"]);
    expect(filterCalculators("idame").map((c) => c.id)).toEqual(["iv_maintenance_fluid"]);
    expect(getCalculatorById("dehydration_fluid")).toBeUndefined();
    expect(filterCalculators("gir").map((c) => c.id)).toContain("fluid_check");
    expect(filterCalculators("gir").map((c) => c.id)).toContain("fluid_calculator");
    expect(filterCalculators("ozmolarite").map((c) => c.id)).toEqual(["fluid_check", "fluid_calculator"]);
    expect(filterCalculators("kaliphos").map((c) => c.id)).toEqual(["fluid_check", "fluid_calculator"]);
    expect(filterCalculators("fosfat").map((c) => c.id)).toEqual(["fluid_check", "fluid_calculator"]);
    expect(filterCalculators("premature")).toEqual([]);
    expect(filterCalculators("apgar")).toEqual([]);
    expect(filterCalculators("kreatinin").map((c) => c.id)).toEqual(["pediatric_egfr"]);
    expect(filterCalculators("ckid").map((c) => c.id)).toEqual(["pediatric_egfr"]);
    expect(filterCalculators("sistatin").map((c) => c.id)).toEqual(["pediatric_egfr"]);
    expect(filterCalculators("schwartz").map((c) => c.id)).toEqual(["pediatric_egfr"]);
    expect(filterCalculators("tansiyon").map((c) => c.id)).toEqual(["vital_signs", "pediatric_bp"]);
    expect(filterCalculators("hipertansiyon").map((c) => c.id)).toEqual(["pediatric_bp"]);
    expect(filterCalculators("kan basinci").map((c) => c.id)).toEqual(["vital_signs", "pediatric_bp"]);
    expect(filterCalculators("vital").map((c) => c.id)).toEqual(["vital_signs"]);
    expect(filterCalculators("nabiz").map((c) => c.id)).toEqual(["vital_signs"]);
    expect(filterCalculators("pals").map((c) => c.id)).toEqual(["vital_signs"]);
    expect(filterCalculators("cbc").map((c) => c.id)).toEqual(["pediatric_cbc", "pediatric_reticulocyte"]);
    expect(filterCalculators("hemogram").map((c) => c.id)).toEqual(["pediatric_cbc"]);
    expect(filterCalculators("caliper").map((c) => c.id)).toEqual(["pediatric_cbc", "pediatric_reticulocyte"]);
    expect(filterCalculators("retikülosit").map((c) => c.id)).toEqual(["pediatric_reticulocyte"]);
    expect(filterCalculators("rpi").map((c) => c.id)).toEqual(["pediatric_reticulocyte"]);
    expect(filterCalculators("irf").map((c) => c.id)).toEqual(["pediatric_reticulocyte"]);
    expect(filterCalculators("mrv").map((c) => c.id)).toEqual(["pediatric_reticulocyte"]);
    expect(filterCalculators("yayma").map((c) => c.id)).toEqual(["wbc_counter"]);
    expect(filterCalculators("comak").map((c) => c.id)).toEqual(["wbc_counter"]);
    expect(filterCalculators("nrbc").map((c) => c.id)).toEqual(["wbc_counter"]);
    expect(filterCalculators("wbc").map((c) => c.id)).toEqual(["pediatric_cbc", "wbc_counter"]);
    expect(filterCalculators("kan gazi").map((c) => c.id)).toEqual(["blood_gas_analysis"]);
    expect(filterCalculators("yonca").map((c) => c.id)).toEqual(["blood_gas_analysis"]);
    expect(filterCalculators("winters").map((c) => c.id)).toEqual(["blood_gas_analysis"]);
    expect(filterCalculators("abg").map((c) => c.id)).toEqual(["blood_gas_analysis"]);
    expect(filterCalculators("krup").map((c) => c.id)).toEqual(["westley_croup"]);
    expect(filterCalculators("gks").map((c) => c.id)).toEqual(["pediatric_gcs"]);
    expect(filterCalculators("immunglobulin").map((c) => c.id)).toEqual(["immunoglobulins"]);
    expect(filterCalculators("igg4").map((c) => c.id)).toEqual(["immunoglobulins"]);
    expect(filterCalculators("lenfosit").map((c) => c.id)).toEqual([
      "pediatric_cbc",
      "wbc_counter",
      "lymphocyte_subsets",
    ]);
    expect(filterCalculators("temra").map((c) => c.id)).toEqual(["lymphocyte_subsets"]);
    expect(filterCalculators("besci").map((c) => c.id)).toEqual(["lymphocyte_subsets"]);

    expect(filterCalculators("", "anthropometry").map((c) => c.id)).toEqual([
      "pediatric_bsa",
      "vital_signs",
      "pediatric_cbc",
      "pediatric_reticulocyte",
      "wbc_counter",
      "blood_gas_analysis",
    ]);
    expect(filterCalculators("", "nephrology").map((c) => c.id)).toEqual(["pediatric_egfr", "pediatric_bp"]);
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

  it("createInitialRawInputs araç başlangıç değerlerini ve initialOverrides'ı izole biçimde oluşturur", () => {
    const bsaInit = createInitialRawInputs(getCalculatorById("pediatric_bsa")!);
    expect(bsaInit).toEqual({ method: { raw: "costeff" }, heightCm: { raw: "" }, weight: { raw: "", unitId: "kg" } });

    const bsaHaycockInit = createInitialRawInputs(getCalculatorById("pediatric_bsa")!, undefined, {
      method: "haycock",
    });
    expect(bsaHaycockInit.method).toEqual({ raw: "haycock" });

    const egfrInit = createInitialRawInputs(getCalculatorById("pediatric_egfr")!);
    expect(egfrInit.method).toEqual({ raw: "schwartz" });
    expect(egfrInit.sex).toEqual({ raw: "" });
    expect(egfrInit.age).toEqual({ raw: "", unitId: "years" });
    expect(egfrInit.creatinine).toEqual({ raw: "", unitId: "mg_dl" });
    expect(egfrInit.cystatinC).toEqual({ raw: "" });

    const gcsInit = createInitialRawInputs(getCalculatorById("pediatric_gcs")!);
    expect(gcsInit.ageGroup).toEqual({ raw: "ge2" });
    expect(gcsInit.eye).toEqual({ raw: "" });

    const fluidCheckInit = createInitialRawInputs(getCalculatorById("fluid_check")!);
    expect(fluidCheckInit.fluidMethod).toEqual({ raw: "holliday_segar" });
    expect(fluidCheckInit.fluidPerM2).toEqual({ raw: "1500" });
    expect(fluidCheckInit.fluidPerKg).toEqual({ raw: "100" });
    expect(fluidCheckInit.infusionHours).toEqual({ raw: "24" });

    const fluidCalcInit = createInitialRawInputs(getCalculatorById("fluid_calculator")!);
    expect(fluidCalcInit.age).toEqual({ raw: "", unitId: "years" });
    expect(fluidCalcInit.weight).toEqual({ raw: "", unitId: "kg" });
    expect(fluidCalcInit.fluidMethod).toEqual({ raw: "holliday_segar" });
    expect(fluidCalcInit.infusionHours).toEqual({ raw: "24" });
    expect(fluidCalcInit.naTargetPreset).toEqual({ raw: "154" });
    expect(fluidCalcInit.allowNa3).toEqual({ raw: "na3_primary" });
    expect(fluidCalcInit.kMode).toEqual({ raw: "none" });
    expect(fluidCalcInit.kpo4Mode).toEqual({ raw: "none" });
    expect(fluidCalcInit.bicarbForm).toEqual({ raw: "none" });

    const maintInit = createInitialRawInputs(getCalculatorById("iv_maintenance_fluid")!);
    expect(maintInit.volumeMethod).toEqual({ raw: "holliday_segar" });
    expect(maintInit.fluidPerM2).toEqual({ raw: "1500" });
    expect(maintInit.fluidPerKg).toEqual({ raw: "100" });
    expect(maintInit.solutionId).toEqual({ raw: "d5_ns" });
    expect(maintInit.kMode).toEqual({ raw: "none" });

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

    const cbcInit = createInitialRawInputs(getCalculatorById("pediatric_cbc")!, "2026-12-25");
    expect(cbcInit.sex).toEqual({ raw: "" });
    expect(cbcInit.ageMode).toEqual({ raw: "direct" });
    expect(cbcInit.age).toEqual({ raw: "", unitId: "years" });
    expect(cbcInit.birthDate).toEqual({ raw: "" });
    expect(cbcInit.examDate).toEqual({ raw: "2026-12-25" });
    expect(cbcInit.hb).toEqual({ raw: "", unitId: "g_dl" });
    expect(cbcInit.plt).toEqual({ raw: "", unitId: "e9_l" });

    const retInit = createInitialRawInputs(getCalculatorById("pediatric_reticulocyte")!, "2026-12-25");
    expect(retInit.sex).toEqual({ raw: "" });
    expect(retInit.ageMode).toEqual({ raw: "direct" });
    expect(retInit.retAbs).toEqual({ raw: "", unitId: "e9_l" });
    expect(retInit.irf).toEqual({ raw: "", unitId: "ratio" });
    expect(retInit.hct).toEqual({ raw: "", unitId: "pct" });

    const wbcInit = createInitialRawInputs(getCalculatorById("wbc_counter")!);
    expect(wbcInit.seg).toEqual({ raw: "0" });
    expect(wbcInit.nrbc).toEqual({ raw: "0" });
    expect(wbcInit.nrbcMode).toEqual({ raw: "excluded" });
    expect(wbcInit.wbc).toEqual({ raw: "", unitId: "per_ul" });

    const bgInit = createInitialRawInputs(getCalculatorById("blood_gas_analysis")!);
    expect(bgInit.sampleType).toEqual({ raw: "arterial" });
    expect(bgInit.respDuration).toEqual({ raw: "acute" });
    expect(bgInit.ageGroup).toEqual({ raw: "child" });
    expect(bgInit.pco2).toEqual({ raw: "", unitId: "mmhg" });
    expect(bgInit.fio2).toEqual({ raw: "", unitId: "pct" });
  });
});
