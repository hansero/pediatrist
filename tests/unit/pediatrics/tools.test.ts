import { describe, expect, it } from "vitest";
import { PEDIATRIC_CALCULATORS, formatClinicalCopySummary, getCalculatorById } from "@/lib/pediatrics/registry";
import type { CalculatorDefinition, PediatricCalculatorId, RawInputValues } from "@/lib/pediatrics/types";

function runTool(id: PediatricCalculatorId, raw: RawInputValues) {
  const tool = getCalculatorById(id)!;
  const validated = tool.validate(raw);
  if (!validated.ok) {
    throw new Error(`Beklenmeyen doğrulama hatası (${id}): ${JSON.stringify(validated)}`);
  }
  return tool.compute(validated.canonical);
}

function expectInvalid(tool: CalculatorDefinition, raw: RawInputValues, fieldId: string) {
  const res = tool.validate(raw);
  expect(res.ok).toBe(false);
  if (!res.ok) {
    expect(res.fieldErrors[fieldId]).toBeTruthy();
  }
}

describe("11 atomik pediatri aracı — tam doğrulama, çıktı ve guardrail testleri", () => {
  it("her aracın adım, formül özeti, geçerlilik kısıtı ve referans dizisi doludur", () => {
    for (const tool of PEDIATRIC_CALCULATORS) {
      expect(tool.formulaSummary.length).toBeGreaterThanOrEqual(1);
      expect(tool.validityAndLimits.length).toBeGreaterThanOrEqual(1);
      expect(tool.references.length).toBeGreaterThanOrEqual(1);
    }
  });

  it("bsa_costeff: gram birimi, virgüllü ondalık, sert sınır ve 1,5–100 kg uyarısı", () => {
    const res12 = runTool("bsa_costeff", { weight: { raw: "12,0", unitId: "kg" } });
    expect(res12.metrics[0].valueText).toBe("0,54");
    expect(res12.warnings).toHaveLength(0);
    expect(res12.steps).toHaveLength(3);

    const res3500g = runTool("bsa_costeff", { weight: { raw: "3500", unitId: "g" } });
    expect(res3500g.metrics[0].valueText).toBe("0,22");
    expect(res3500g.summaryLine).toBe("VYA (Costeff, 3,5 kg): 0,22 m²");

    const lowW = runTool("bsa_costeff", { weight: { raw: "1,2", unitId: "kg" } });
    expect(lowW.warnings[0]?.severity).toBe("warning");

    const highW = runTool("bsa_costeff", { weight: { raw: "110", unitId: "kg" } });
    expect(highW.warnings[0]?.severity).toBe("warning");

    const tool = getCalculatorById("bsa_costeff")!;
    expectInvalid(tool, { weight: { raw: "0", unitId: "kg" } }, "weight");
    expectInvalid(tool, { weight: { raw: "-2", unitId: "kg" } }, "weight");
    expectInvalid(tool, { weight: { raw: "251", unitId: "kg" } }, "weight");
  });

  it("bsa_mosteller: boy+ağırlık, VKİ ve yenidoğan/erişkin uyarıları", () => {
    const res = runTool("bsa_mosteller", {
      heightCm: { raw: "100" },
      weight: { raw: "16", unitId: "kg" },
    });
    expect(res.metrics[0].valueText).toBe("0,67");
    expect(res.metrics[1].valueText).toBe("16,0");
    expect(res.summaryLine).toBe("VYA (Mosteller, 100 cm / 16 kg): 0,67 m²");

    const tiny = runTool("bsa_mosteller", {
      heightCm: { raw: "38" },
      weight: { raw: "1500", unitId: "g" },
    });
    expect(tiny.warnings.some((w) => w.severity === "warning")).toBe(true);

    const large = runTool("bsa_mosteller", {
      heightCm: { raw: "205" },
      weight: { raw: "125", unitId: "kg" },
    });
    expect(large.warnings.some((w) => w.severity === "info")).toBe(true);

    const tool = getCalculatorById("bsa_mosteller")!;
    expectInvalid(tool, { heightCm: { raw: "19" }, weight: { raw: "10", unitId: "kg" } }, "heightCm");
    expectInvalid(tool, { heightCm: { raw: "231" }, weight: { raw: "10", unitId: "kg" } }, "heightCm");
  });

  it("bsa_haycock: boy+ağırlık, gram birimi, VKİ, yenidoğan/erişkin uyarıları ve sert sınırlar", () => {
    const res = runTool("bsa_haycock", {
      heightCm: { raw: "100" },
      weight: { raw: "16", unitId: "kg" },
    });
    expect(res.metrics[0].valueText).toBe("0,67");
    expect(res.metrics[1].valueText).toBe("16,0");
    expect(res.steps).toHaveLength(3);
    expect(res.summaryLine).toBe("VYA (Haycock, 100 cm / 16 kg): 0,67 m²");

    const grams = runTool("bsa_haycock", {
      heightCm: { raw: "50" },
      weight: { raw: "3500", unitId: "g" },
    });
    expect(grams.metrics[0].valueText).toBe("0,22");

    const tiny = runTool("bsa_haycock", {
      heightCm: { raw: "38" },
      weight: { raw: "1500", unitId: "g" },
    });
    expect(tiny.warnings.some((w) => w.id === "haycock_preterm" && w.severity === "warning")).toBe(true);

    const large = runTool("bsa_haycock", {
      heightCm: { raw: "205" },
      weight: { raw: "125", unitId: "kg" },
    });
    expect(large.warnings.some((w) => w.id === "haycock_adult_range" && w.severity === "info")).toBe(true);

    const tool = getCalculatorById("bsa_haycock")!;
    expectInvalid(tool, { heightCm: { raw: "19" }, weight: { raw: "10", unitId: "kg" } }, "heightCm");
    expectInvalid(tool, { heightCm: { raw: "100" }, weight: { raw: "0", unitId: "kg" } }, "weight");
  });

  it("corrected_age: K-E1 term kuralı, negatif düzeltilmiş yaş (PMY), >24 ay ve O-02/O-05a", () => {
    const preterm = runTool("corrected_age", {
      gestationalWeeks: { raw: "28" },
      gestationalDays: { raw: "0" },
      birthDate: { raw: "2026-01-01" },
      evaluationDate: { raw: "2026-05-01" }, // 120 gün
    });
    expect(preterm.metrics[0].valueText).toBe("1 ay 6 gün");
    expect(preterm.metrics[2].sublabel).toContain("45+1");
    expect(preterm.summaryLine).toContain("5 hf 1 gün (1 ay 6 gün)");
    expect(preterm.warnings).toHaveLength(0);

    const preTermEq = runTool("corrected_age", {
      gestationalWeeks: { raw: "32" },
      gestationalDays: { raw: "3" },
      birthDate: { raw: "2026-01-01" },
      evaluationDate: { raw: "2026-01-31" }, // 30 gün
    });
    expect(preTermEq.metrics[0].valueText).toContain("23 gün kaldı");
    expect(preTermEq.warnings[0]?.severity).toBe("info");

    // K-E1: GH 37+0 term sınır olgusu
    const term = runTool("corrected_age", {
      gestationalWeeks: { raw: "37" },
      gestationalDays: { raw: "0" },
      birthDate: { raw: "2026-01-01" },
      evaluationDate: { raw: "2026-01-15" },
    });
    expect(term.metrics[3].valueText).toBe("0 gün");
    expect(term.warnings.some((w) => w.severity === "warning" && w.message.includes("0 gün"))).toBe(true);

    const over24m = runTool("corrected_age", {
      gestationalWeeks: { raw: "30" },
      gestationalDays: { raw: "0" },
      birthDate: { raw: "2023-01-01" },
      evaluationDate: { raw: "2025-06-01" },
    });
    expect(over24m.warnings.some((w) => w.id === "corrected_age_over_24m")).toBe(true);

    const tool = getCalculatorById("corrected_age")!;
    expect(tool.validityAndLimits.some((v) => v.includes("aşılama"))).toBe(true);
    expectInvalid(
      tool,
      {
        gestationalWeeks: { raw: "28.5" },
        birthDate: { raw: "2026-01-01" },
        evaluationDate: { raw: "2026-02-01" },
      },
      "gestationalWeeks"
    );
    expectInvalid(
      tool,
      {
        gestationalWeeks: { raw: "28" },
        birthDate: { raw: "2026-05-01" },
        evaluationDate: { raw: "2026-04-01" },
      },
      "evaluationDate"
    );
    expectInvalid(
      tool,
      {
        gestationalWeeks: { raw: "28" },
        birthDate: { raw: "2000-01-01" },
        evaluationDate: { raw: "2025-01-01" },
      },
      "evaluationDate"
    );
  });

  it("iv_maintenance_fluid: HBYS-first, 3 hacim yöntemi, jenerik ürünler, KCl limitleri, çift K ve zorunlu idrar uyarısı", () => {
    const tool = getCalculatorById("iv_maintenance_fluid")!;

    // 1) 15 kg Holliday-Segar, %5D + %0,9 NaCl, potasyumsuz (dekstrozlu olduğundan K4 uyarısı yok)
    const noK = runTool("iv_maintenance_fluid", {
      weight: { raw: "15", unitId: "kg" },
      volumeMethod: { raw: "holliday_segar" },
      solutionId: { raw: "d5_ns" },
      kMode: { raw: "none" },
    });
    expect(noK.layout).toBe("summary_first");
    expect(noK.metrics).toHaveLength(2);
    expect(noK.metrics[0].valueText).toBe("1.250");
    expect(noK.metrics[1].valueText).toBe("52,1");
    expect(noK.interpretation?.text).toContain("28 gün altı yenidoğanlarda");
    expect(noK.summaryLine).toContain(
      "İdame Mayi (15 kg, Holliday-Segar): %5 Dekstroz + %0,9 NaCl — 1.250 mL/24 sa (52,1 mL/sa) IV infüzyon."
    );
    expect(noK.warnings.some((w) => w.id === "urine_output_check" && w.severity === "info")).toBe(true);
    expect(noK.warnings.some((w) => w.id === "hypotonic_fluid_warning")).toBe(false);
    expect(noK.warnings.some((w) => w.id === "maintenance_no_dextrose")).toBe(false);

    // K4: Dekstrozsuz solüsyonlar (%0,9 NaCl, Ringer Laktat, çoklu elektrolit dengeli pH 7,4) hipoglisemi uyarısı + kopyalamaya dahil
    for (const solId of ["ns_09", "ringer_lactate", "izolyte_s"] as const) {
      const noDex = runTool("iv_maintenance_fluid", {
        weight: { raw: "15", unitId: "kg" },
        volumeMethod: { raw: "holliday_segar" },
        solutionId: { raw: solId },
        kMode: { raw: "none" },
      });
      expect(
        noDex.warnings.some((w) => w.id === "maintenance_no_dextrose" && w.severity === "warning" && w.includeInCopy)
      ).toBe(true);
      expect(formatClinicalCopySummary(noDex)).toContain("[UYARI: Dekstrozsuz idame mayi");
    }

    // 2) mEq/L ile KCl ekleme: HBYS'de 500 mL şişe hazırlama + zorunlu idrar uyarısı (warning, kopyalamaya dahil)
    const withKMeq = runTool("iv_maintenance_fluid", {
      weight: { raw: "15", unitId: "kg" },
      volumeMethod: { raw: "holliday_segar" },
      solutionId: { raw: "d5_ns" },
      kMode: { raw: "meq_l" },
      kMeqPerL: { raw: "20" },
    });
    expect(withKMeq.summaryLine).toContain("+ %7,5 KCl 25,0 mL");
    expect(withKMeq.summaryLine).toContain("Hazırlama (500 mL şişe): 500 mL %5 Dekstroz + %0,9 NaCl içine 10,0 mL");
    expect(
      withKMeq.warnings.some((w) => w.id === "urine_output_required" && w.severity === "warning" && w.includeInCopy)
    ).toBe(true);
    expect(formatClinicalCopySummary(withKMeq)).toContain("[UYARI: İdrar çıkışı doğrulaması zorunludur");

    // 3) cc/kg/gün ile KCl ekleme
    const withKCc = runTool("iv_maintenance_fluid", {
      weight: { raw: "15", unitId: "kg" },
      volumeMethod: { raw: "holliday_segar" },
      solutionId: { raw: "d5_ns" },
      kMode: { raw: "cc_kg" },
      kCcPerKg: { raw: "2" },
    });
    expect(withKCc.summaryLine).toContain("+ %7,5 KCl 30,0 mL");
    expect(withKCc.summaryLine).toContain("12,0 mL %7,5 KCl");

    // 4) Hazır K+ içeren solüsyon (Ringer Laktat): idrar uyarısı warning, 3 düzeyli tonisite info notu (hipotonik warning değil)
    const rl = runTool("iv_maintenance_fluid", {
      weight: { raw: "10", unitId: "kg" },
      volumeMethod: { raw: "holliday_segar" },
      solutionId: { raw: "ringer_lactate" },
      kMode: { raw: "none" },
    });
    expect(rl.summaryLine).toContain("Hazır K: 4 mEq/L");
    expect(rl.warnings.some((w) => w.id === "urine_output_required" && w.severity === "warning")).toBe(true);
    expect(rl.warnings.some((w) => w.id === "hypotonic_fluid_warning")).toBe(false);
    expect(rl.warnings.some((w) => w.id === "mildly_hypotonic_fluid_note" && w.severity === "info")).toBe(true);

    // 5) VYA tabanlı + çoklu elektrolit pediatrik idame + ek KCl → çift K uyarısı + hipotonik + HBYS örnekli ad + monohidrat notu
    const doubleK = runTool("iv_maintenance_fluid", {
      weight: { raw: "10", unitId: "kg" },
      volumeMethod: { raw: "bsa" },
      fluidPerM2: { raw: "1500" },
      solutionId: { raw: "izolyte_p" },
      kMode: { raw: "meq_l" },
      kMeqPerL: { raw: "20" },
    });
    expect(doubleK.metrics[0].valueText).toBe("705");
    expect(doubleK.warnings.some((w) => w.id === "double_potassium" && w.includeInCopy)).toBe(true);
    expect(doubleK.warnings.some((w) => w.id === "hypotonic_fluid_warning")).toBe(true);
    expect(doubleK.summaryLine).toContain("Çoklu elektrolit pediatrik idame (örn. Isolyte-P / İzolen-P)");
    expect(doubleK.tables?.[0].rows.flat().join(" ")).toContain("≈ %4,55 susuz");
    expect(doubleK.steps[1].expression).toContain("≈ %4,55 susuz");

    const balancedS = runTool("iv_maintenance_fluid", {
      weight: { raw: "15", unitId: "kg" },
      volumeMethod: { raw: "holliday_segar" },
      solutionId: { raw: "izolyte_s" },
      kMode: { raw: "none" },
    });
    expect(balancedS.summaryLine).toContain("Çoklu elektrolit dengeli pH 7,4 (örn. Isolyte-S / İzolen-S)");
    expect(balancedS.summaryLine).toContain("Na: 141 mEq/L");
    expect(balancedS.warnings.some((w) => w.id === "hypotonic_fluid_warning")).toBe(false);
    expect(balancedS.warnings.some((w) => w.id === "mildly_hypotonic_fluid_note")).toBe(false);

    const thirdNs = runTool("iv_maintenance_fluid", {
      weight: { raw: "10", unitId: "kg" },
      volumeMethod: { raw: "holliday_segar" },
      solutionId: { raw: "d333_third_ns" },
      kMode: { raw: "none" },
    });
    expect(thirdNs.tables?.[0].rows.flat().join(" ")).toContain("≈ %3,03 susuz");
    expect(noK.tables?.[0].rows.flat().join(" ")).not.toContain("monohidrat");

    // 6) Kilo tabanlı + 5 cc/kg/gün KCl → günlük, hız ve santral limit uyarıları
    const highK = runTool("iv_maintenance_fluid", {
      weight: { raw: "10", unitId: "kg" },
      volumeMethod: { raw: "kg" },
      fluidPerKg: { raw: "100" },
      solutionId: { raw: "d5_ns" },
      kMode: { raw: "cc_kg" },
      kCcPerKg: { raw: "5" },
    });
    expect(highK.warnings.some((w) => w.id === "k_daily_limit_exceeded" && w.severity === "critical")).toBe(true);
    expect(highK.warnings.some((w) => w.id === "k_weight_rate_exceeded" && w.severity === "critical")).toBe(true);
    expect(highK.warnings.some((w) => w.id === "k_central_conc" && w.includeInCopy)).toBe(true);

    // 7) 10 mEq/sa mutlak hız aşımı (60 kg, 100 mL/kg = 6000 mL, 50 mEq/L → 300 mEq/gün = 12,5 mEq/sa)
    const highAbs = runTool("iv_maintenance_fluid", {
      weight: { raw: "60", unitId: "kg" },
      volumeMethod: { raw: "kg" },
      fluidPerKg: { raw: "100" },
      solutionId: { raw: "d5_half_ns" },
      kMode: { raw: "meq_l" },
      kMeqPerL: { raw: "50" },
    });
    expect(highAbs.warnings.some((w) => w.id === "k_abs_rate_exceeded" && w.severity === "critical")).toBe(true);
    expect(highAbs.warnings.some((w) => w.id === "maintenance_adult_cap")).toBe(true);

    // 8) < 3 kg yenidoğan uyarısı & visibleWhen (gizli alanlarda geçersiz değerler doğrulamayı engellemez)
    const low = runTool("iv_maintenance_fluid", {
      weight: { raw: "2,5", unitId: "kg" },
      volumeMethod: { raw: "holliday_segar" },
      fluidPerM2: { raw: "-5" },
      fluidPerKg: { raw: "abc" },
      solutionId: { raw: "d5w" },
      kMode: { raw: "none" },
      kMeqPerL: { raw: "999" },
      kCcPerKg: { raw: "-1" },
    });
    expect(low.warnings.some((w) => w.id === "maintenance_under_3kg")).toBe(true);
    expect(low.warnings.some((w) => w.id === "hypotonic_fluid_warning")).toBe(true);

    // 9) Arayüz/çıktı metinlerinde İngilizce GIR kısaltması ve C3 marka adları (İzodeks, İzolyte/Isolyte) yer almaz
    const displayTexts = [
      tool.title,
      tool.shortTitle,
      tool.summary,
      ...tool.formulaSummary,
      ...tool.inputs.flatMap((f) => [
        f.label,
        f.hint ?? "",
        ...(f.kind === "select" ? f.options.map((o) => o.label) : []),
      ]),
      ...withKMeq.metrics.flatMap((m) => [m.label, m.sublabel ?? "", m.copyText]),
      ...(withKMeq.tables?.flatMap((t) => [t.caption, ...t.columns, ...t.rows.flat()]) ?? []),
      ...(doubleK.tables?.flatMap((t) => [t.caption, ...t.columns, ...t.rows.flat()]) ?? []),
      ...(balancedS.tables?.flatMap((t) => [t.caption, ...t.columns, ...t.rows.flat()]) ?? []),
      ...doubleK.warnings.flatMap((w) => [w.title, w.message]),
      ...balancedS.warnings.flatMap((w) => [w.title, w.message]),
      ...withKMeq.warnings.flatMap((w) => [w.title, w.message]),
      withKMeq.interpretation?.title ?? "",
      withKMeq.interpretation?.text ?? "",
      ...withKMeq.steps.flatMap((s) => [s.label, s.expression, s.resultText]),
      withKMeq.summaryLine,
    ].join("\n");
    expect(/\bgir\b/i.test(displayTexts)).toBe(false);
    expect(/izodeks|izolyte|isolyte|izolen/i.test(displayTexts)).toBe(false);

    // 10) R1 kaynak bütünlüğü: TİTCK KÜB PDF bağlantıları ve erişim tarihi mevcut, kök URL yok
    expect(tool.references.filter((r) => r.url?.includes("titck.gov.tr")).length).toBeGreaterThanOrEqual(10);
    expect(tool.references.every((r) => !r.url?.endsWith("dailymed.nlm.nih.gov/"))).toBe(true);
    expect(tool.references.every((r) => !r.url?.endsWith("paediatric-injectable-guidelines/"))).toBe(true);
    expect(tool.references.filter((r) => r.accessedDate === "19.12.2026").length).toBeGreaterThanOrEqual(11);
  });

  it("schwartz_egfr: µmol/L dönüşümü, KDIGO evreleri ve O-03 yaş uyarısı birleştirme", () => {
    const resUmol = runTool("schwartz_egfr", {
      heightCm: { raw: "120" },
      creatinine: { raw: "53,04", unitId: "umol_l" },
    });
    expect(resUmol.metrics[0].valueText).toBe("82,6");
    expect(resUmol.metrics[1].valueText).toBe("G2");
    expect(resUmol.visuals?.[0]?.kind).toBe("gauge");

    const g5 = runTool("schwartz_egfr", {
      heightCm: { raw: "90" },
      creatinine: { raw: "2,5", unitId: "mg_dl" },
    });
    expect(g5.metrics[0].valueText).toBe("14,9");
    expect(g5.metrics[1].valueText).toBe("G5");
    expect(formatClinicalCopySummary(g5)).toContain("[UYARI: KDIGO G5");

    // O-03: age < 1 yıl iken tek birleşik yaş uyarısı
    const infant = runTool("schwartz_egfr", {
      heightCm: { raw: "65" },
      creatinine: { raw: "0,3", unitId: "mg_dl" },
      age: { raw: "6", unitId: "months" },
    });
    const ageWarnings = infant.warnings.filter((w) => w.id.startsWith("schwartz_age_"));
    expect(ageWarnings).toHaveLength(1);
    expect(ageWarnings[0].id).toBe("schwartz_age_under_1");

    const toddler = runTool("schwartz_egfr", {
      heightCm: { raw: "82" },
      creatinine: { raw: "0,35", unitId: "mg_dl" },
      age: { raw: "1,5", unitId: "years" },
    });
    expect(toddler.warnings.some((w) => w.id === "schwartz_age_under_2")).toBe(true);

    const adultAge = runTool("schwartz_egfr", {
      heightCm: { raw: "170" },
      creatinine: { raw: "0,8", unitId: "mg_dl" },
      age: { raw: "18", unitId: "years" },
    });
    expect(adultAge.warnings.some((w) => w.id === "schwartz_age_over_16")).toBe(true);
  });

  it("ckid_u25_egfr: µmol/L, isteğe bağlı sistatin C birleşik eGFR, KDIGO G5, < 2 yaş uyarısı ve sert sınırlar", () => {
    const m8Umol = runTool("ckid_u25_egfr", {
      sex: { raw: "male" },
      age: { raw: "8", unitId: "years" },
      heightCm: { raw: "120" },
      creatinine: { raw: "53,04", unitId: "umol_l" },
    });
    expect(m8Umol.metrics[0].valueText).toBe("75,6");
    expect(m8Umol.metrics[1].valueText).toBe("G2");
    expect(m8Umol.visuals?.[0]?.kind).toBe("gauge");
    expect(m8Umol.steps).toHaveLength(3);

    const combined = runTool("ckid_u25_egfr", {
      sex: { raw: "male" },
      age: { raw: "15", unitId: "years" },
      heightCm: { raw: "170" },
      creatinine: { raw: "0,9", unitId: "mg_dl" },
      cystatinC: { raw: "1,0" },
    });
    expect(combined.metrics[0].valueText).toBe("85,6");
    expect(combined.steps).toHaveLength(6);
    expect(combined.summaryLine).toContain("Kr: 84,1 / SisC: 87,2");

    const g5 = runTool("ckid_u25_egfr", {
      sex: { raw: "male" },
      age: { raw: "5", unitId: "years" },
      heightCm: { raw: "110" },
      creatinine: { raw: "3,0", unitId: "mg_dl" },
    });
    expect(g5.metrics[0].valueText).toBe("13,5");
    expect(g5.metrics[1].valueText).toBe("G5");
    expect(formatClinicalCopySummary(g5)).toContain("[UYARI: KDIGO G5");

    const toddler = runTool("ckid_u25_egfr", {
      sex: { raw: "female" },
      age: { raw: "18", unitId: "months" },
      heightCm: { raw: "82" },
      creatinine: { raw: "0,35", unitId: "mg_dl" },
    });
    expect(toddler.warnings.some((w) => w.id === "ckid_u25_age_under_2")).toBe(true);

    const tool = getCalculatorById("ckid_u25_egfr")!;
    const baseValid: RawInputValues = {
      sex: { raw: "male" },
      age: { raw: "10", unitId: "years" },
      heightCm: { raw: "135" },
      creatinine: { raw: "0,6", unitId: "mg_dl" },
    };
    expectInvalid(tool, { ...baseValid, sex: { raw: "" } }, "sex");
    expectInvalid(tool, { ...baseValid, age: { raw: "0,5", unitId: "years" } }, "age");
    expectInvalid(tool, { ...baseValid, age: { raw: "11", unitId: "months" } }, "age");
    expectInvalid(tool, { ...baseValid, age: { raw: "26", unitId: "years" } }, "age");
    expectInvalid(tool, { ...baseValid, cystatinC: { raw: "0" } }, "cystatinC");
    expectInvalid(tool, { ...baseValid, cystatinC: { raw: "16" } }, "cystatinC");
  });

  it("pediatric_gcs: K-E2 <2 yaş sözel seçenek metinleri, koma kritik uyarısı ve özet", () => {
    const tool = getCalculatorById("pediatric_gcs")!;
    const verbalField = tool.inputs.find((f) => f.id === "verbal")!;
    if (verbalField.kind !== "segmented" || !verbalField.optionsFor) {
      throw new Error("verbal alanı segmented + optionsFor olmalıdır");
    }
    const lt2Opts = verbalField.optionsFor({ ageGroup: { raw: "lt2" } });
    expect(lt2Opts.find((o) => o.value === "5")?.label).toContain("Agular / gülümser / sese yönelir");
    expect(lt2Opts.find((o) => o.value === "4")?.label).toContain("Ağlar ama avutulabilir");
    expect(lt2Opts.find((o) => o.value === "3")?.label).toContain("Tutarsız avutulabilir / inler");
    expect(lt2Opts.find((o) => o.value === "2")?.label).toContain("Avutulamaz / ajite");

    const severe = runTool("pediatric_gcs", {
      ageGroup: { raw: "lt2" },
      eye: { raw: "2" },
      verbal: { raw: "2" },
      motor: { raw: "4" },
    });
    expect(severe.metrics[0].valueText).toBe("8 / 15");
    expect(severe.warnings.some((w) => w.severity === "critical" && w.includeInCopy)).toBe(true);
    expect(formatClinicalCopySummary(severe)).toContain("pGKS (< 2 yaş): 8/15 (G2 S2 M4 — Ağır)");
    expect(formatClinicalCopySummary(severe)).toContain("[UYARI:");
  });

  it("westley_croup: K-E3 altın güvenlik testi (düşük toplam skor + siyanoz → kritik uyarı ve kopyalama)", () => {
    const redFlagLowScore = runTool("westley_croup", {
      stridor: { raw: "0" },
      retractions: { raw: "0" },
      airEntry: { raw: "0" },
      cyanosis: { raw: "4" },
      consciousness: { raw: "0" },
    });
    expect(redFlagLowScore.metrics[0].valueText).toBe("4 / 17");
    expect(redFlagLowScore.warnings.some((w) => w.severity === "critical" && w.includeInCopy)).toBe(true);
    expect(redFlagLowScore.warnings.some((w) => w.severity === "warning")).toBe(false);
    expect(formatClinicalCopySummary(redFlagLowScore)).toContain("[UYARI: Siyanoz veya bilinç değişikliği mevcut!");

    const moderate = runTool("westley_croup", {
      stridor: { raw: "1" },
      retractions: { raw: "2" },
      airEntry: { raw: "1" },
      cyanosis: { raw: "0" },
      consciousness: { raw: "0" },
    });
    expect(moderate.metrics[0].valueText).toBe("4 / 17");
    expect(moderate.warnings.some((w) => w.severity === "warning")).toBe(true);
    expect(moderate.warnings.some((w) => w.severity === "critical")).toBe(false);

    // K1 (Bjornson & Johnson, CMAJ 2013): 5 Orta, 6 Ağır (kritik + kopyalamaya dahil)
    const mod5 = runTool("westley_croup", {
      stridor: { raw: "2" },
      retractions: { raw: "2" },
      airEntry: { raw: "1" },
      cyanosis: { raw: "0" },
      consciousness: { raw: "0" },
    });
    expect(mod5.metrics[0].valueText).toBe("5 / 17");
    expect(mod5.warnings.some((w) => w.id === "westley_moderate" && w.severity === "warning")).toBe(true);
    expect(mod5.warnings.some((w) => w.severity === "critical")).toBe(false);

    const sev6 = runTool("westley_croup", {
      stridor: { raw: "2" },
      retractions: { raw: "3" },
      airEntry: { raw: "1" },
      cyanosis: { raw: "0" },
      consciousness: { raw: "0" },
    });
    expect(sev6.metrics[0].valueText).toBe("6 / 17");
    expect(sev6.warnings.some((w) => w.id === "westley_severe" && w.severity === "critical" && w.includeInCopy)).toBe(
      true
    );
    expect(formatClinicalCopySummary(sev6)).toContain("[UYARI: Ağır krup (Westley 6–11)");

    const failure = runTool("westley_croup", {
      stridor: { raw: "2" },
      retractions: { raw: "3" },
      airEntry: { raw: "2" },
      cyanosis: { raw: "5" },
      consciousness: { raw: "5" },
    });
    expect(failure.metrics[0].valueText).toBe("17 / 17");
    expect(failure.warnings.some((w) => w.id === "westley_impending_failure")).toBe(true);
  });

  it("apgar_score: O-06 boş dakika varsayılanı, O-03 sabit alt not ve düşük/orta uyarılar", () => {
    const tool = getCalculatorById("apgar_score")!;
    const minuteField = tool.inputs.find((f) => f.id === "minute")!;
    expect(minuteField.kind === "segmented" && minuteField.defaultValue).toBeUndefined();

    const okNoMin = runTool("apgar_score", {
      minute: { raw: "" },
      appearance: { raw: "2" },
      pulse: { raw: "2" },
      grimace: { raw: "2" },
      activity: { raw: "2" },
      respiration: { raw: "2" },
    });
    expect(okNoMin.metrics[0].valueText).toBe("10 / 10");
    expect(okNoMin.interpretation?.text).toContain("1. dakika Apgar skoru beklenmez");
    expect(okNoMin.summaryLine).toBe("Apgar: 10/10 (Güven verici — Renk:2, Nabız:2, Refleks:2, Tonus:2, Solunum:2)");
    expect(okNoMin.warnings).toHaveLength(0);

    const low = runTool("apgar_score", {
      minute: { raw: "1" },
      appearance: { raw: "0" },
      pulse: { raw: "1" },
      grimace: { raw: "0" },
      activity: { raw: "1" },
      respiration: { raw: "1" },
    });
    expect(low.metrics[0].valueText).toBe("1. dk: 3/10");
    expect(low.warnings.some((w) => w.severity === "critical" && w.includeInCopy)).toBe(true);
    expect(formatClinicalCopySummary(low)).toContain("Apgar (1. dk): 3/10");
    expect(formatClinicalCopySummary(low)).toContain("[UYARI: Düşük Apgar skoru (0–3)");
  });

  it("fluid_check: §5A.11 altın vektörleri, sessiz eksik girdi, visibleWhen, limitler ve GIR yasağı", () => {
    const tool = getCalculatorById("fluid_check")!;
    expect(tool.code).toBe("SIVI-02");
    const baseRaw: RawInputValues = {
      weight: { raw: "10", unitId: "kg" },
      fluidMethod: { raw: "holliday_segar" },
      fluidPerM2: { raw: "1500" },
      fluidPerKg: { raw: "100" },
      infusionHours: { raw: "24" },
      na09: { raw: "480" },
      dex10: { raw: "500" },
      kVolume: { raw: "20" },
    };

    // 1) Temel olgu (24 sa): summary_first düzeni, metrik kartları yok, Mayi infüzyon hızı tabloda, tam HBYS özeti
    const base = runTool("fluid_check", baseRaw);
    expect(base.visuals).toBeUndefined();
    expect(base.layout).toBe("summary_first");
    expect(base.metrics).toEqual([]);
    expect(base.warnings).toHaveLength(0);
    expect(base.tables?.map((t) => t.caption)).toEqual([
      "Toplam günlük sıvı sınırı",
      "Sodyum özeti (yalnız mayi içi)",
      "Potasyum referans limitleri",
      "Damar yolu uyumu",
    ]);
    expect(base.tables?.[0].rows).toContainEqual(["Mayi infüzyon hızı", "41,7 mL/sa (24 sa)"]);
    expect(base.tables?.[1].rows).toContainEqual(["Na konsantrasyonu (mEq/L)", "73,9 mEq/L"]);
    expect(base.tables?.[1].rows).toContainEqual(["En yakın referans solüsyon ve fark", "1/2 SF 77 mEq/L (−3,1)"]);
    expect(base.tables?.[3].rows).toContainEqual(["Dekstroz %", "%5,0", "Periferik"]);
    expect(base.tables?.[3].rows).toContainEqual(["Tahmini ozmolarite", "~440 mOsm/L", "Periferik"]);
    expect(base.tables?.[3].rows).toContainEqual(["K konsantrasyonu", "20,0 mEq/L", "Periferik"]);
    expect(base.interpretation?.title).toBe("Damar yolu uyumu: Periferik");
    expect(base.summaryLine).toBe(
      [
        "Mayi Kontrolü (10 kg, 1.000 mL / 24 sa, 41,7 mL/sa, GİH 3,5 mg/kg/dk, %5,0 Dekstroz, ~440 mOsm/L) içeren mayi şu bileşenlerle hazırlanmıştır:",
        "Na: %0,9 NaCl 480 mL (73,9 mEq/L)",
        "K: KCl %7,5 (1 mEq/mL) 20 mL (20,0 mEq/L)",
        "Glukoz: %10 Dekstroz 500 mL (50 g)",
      ].join("\n")
    );

    // 2) K hız limiti (8 sa infüzyon) + kısa infüzyon GİH başlığı
    const short8h = runTool("fluid_check", { ...baseRaw, infusionHours: { raw: "8" } });
    expect(short8h.warnings.some((w) => w.id === "k_weight_rate_exceeded" && w.severity === "critical")).toBe(true);
    expect(short8h.tables?.[0].rows).toContainEqual(["Mayi infüzyon hızı", "125,0 mL/sa (8 sa)"]);
    expect(short8h.summaryLine).toContain("GİH 10,4 mg/kg/dk (24 sa ort. 3,5)");
    expect(formatClinicalCopySummary(short8h)).toContain("[UYARI: Kilo bazlı potasyum hız limiti aşıldı");

    // 3) Sessiz eksik girdi (yalnızca weight girilmiş, tüm solüsyonlar boş)
    const incomplete = tool.validate({
      weight: { raw: "10", unitId: "kg" },
      fluidMethod: { raw: "holliday_segar" },
      infusionHours: { raw: "24" },
    });
    expect(incomplete).toEqual({
      ok: false,
      fieldErrors: {},
      incomplete: "Mayi bileşenlerini girin.",
    });

    // 4) K günlük doz & konsantrasyon (Santral için ayrı sarı uyarı kutusu yok)
    const highK = runTool("fluid_check", { ...baseRaw, dex10: { raw: "470" }, kVolume: { raw: "50" } });
    expect(highK.warnings.some((w) => w.id === "k_daily_limit_exceeded")).toBe(true);
    expect(highK.warnings.some((w) => w.id === "k_weight_rate_exceeded")).toBe(true);
    expect(highK.warnings.some((w) => w.id === "k_abs_rate_exceeded")).toBe(false);
    expect(highK.warnings.some((w) => w.severity === "warning")).toBe(false);
    expect(highK.interpretation?.title).toBe("Damar yolu uyumu: Santral");

    // 5) Uyumsuz dekstroz (%50 Dekstroz 500 mL → %25,0, ~1.449 mOsm/L, GİH 17,4)
    const dex50 = runTool("fluid_check", { ...baseRaw, dex10: { raw: "" }, dex50: { raw: "500" } });
    expect(dex50.tables?.[3].rows).toContainEqual(["Dekstroz %", "%25,0", "Uyumsuz"]);
    expect(dex50.tables?.[3].rows).toContainEqual(["Tahmini ozmolarite", "~1.449 mOsm/L", "Santral"]);
    expect(dex50.summaryLine).toContain("GİH 17,4 mg/kg/dk, %25,0 Dekstroz, ~1.449 mOsm/L");
    expect(dex50.warnings.some((w) => w.id === "vascular_incompatible_dextrose" && w.includeInCopy)).toBe(true);
    expect(dex50.warnings.some((w) => w.severity === "warning")).toBe(false);

    // 6) 4.000 mL sert engel
    const overCap = tool.validate({ ...baseRaw, dex10: { raw: "3500" }, otherFluids: { raw: "100" } });
    expect(overCap.ok).toBe(false);
    if (!overCap.ok) {
      expect(overCap.formError).toContain("4.000 mL");
    }

    // 7) Esnek hacim farkı (−100 mL uyarısı, sonuç gösterilmeye devam eder)
    const mismatch = runTool("fluid_check", { ...baseRaw, dex10: { raw: "400" } });
    expect(mismatch.warnings.some((w) => w.id === "volume_mismatch" && w.title.includes("−100 mL"))).toBe(true);

    // 8) VYA 2 m² tavanı (100 kg, bsa, 1500 → hedef 3.000 mL)
    const bsaCap = runTool("fluid_check", {
      ...baseRaw,
      weight: { raw: "100", unitId: "kg" },
      fluidMethod: { raw: "bsa" },
      fluidPerM2: { raw: "1500" },
    });
    expect(bsaCap.tables?.[0].rows).toContainEqual(["Hedef günlük sıvı", "3.000 mL"]);
    expect(bsaCap.interpretation?.text).toContain("2 m² olarak sınırlandırıldı");

    // 9) Ayrı sıvı K tutarlılık hataları ve K yokken Potasyum tablosunun gizlenmesi
    const mismatchK = tool.validate({
      ...baseRaw,
      otherFluids: { raw: "200" },
      otherKDaily: { raw: "0" },
      otherKRate: { raw: "1" },
    });
    expect(mismatchK.ok).toBe(false);
    if (!mismatchK.ok) {
      expect(mismatchK.fieldErrors.otherKDaily).toBeTruthy();
      expect(mismatchK.fieldErrors.otherKRate).toBeTruthy();
    }

    const physicalK = tool.validate({
      ...baseRaw,
      otherFluids: { raw: "200" },
      otherKDaily: { raw: "30" },
      otherKRate: { raw: "1" },
    });
    expect(physicalK.ok).toBe(false);
    if (!physicalK.ok) {
      expect(physicalK.fieldErrors.otherKDaily).toContain("24");
    }

    const noK = runTool("fluid_check", { ...baseRaw, kVolume: { raw: "" } });
    expect(noK.tables?.some((t) => t.caption === "Potasyum referans limitleri")).toBe(false);

    // 10) visibleWhen: gizli alanlardaki geçersiz değerler doğrulamayı engellemez
    const hiddenInvalid = tool.validate({
      ...baseRaw,
      fluidMethod: { raw: "holliday_segar" },
      fluidPerM2: { raw: "-5" },
      fluidPerKg: { raw: "abc" },
      otherFluids: { raw: "" },
      otherKDaily: { raw: "-1" },
      otherKRate: { raw: "abc" },
    });
    expect(hiddenInvalid.ok).toBe(true);

    // 11) NaHCO₃ ayrı satırı + ayrı sıvı notu
    const withBicarb = runTool("fluid_check", {
      ...baseRaw,
      na09: { raw: "470" },
      bicarb84: { raw: "10" },
      otherFluids: { raw: "150" },
    });
    expect(withBicarb.summaryLine).toContain("NaHCO₃: %8,4 NaHCO₃ 10 mL (10 mEq)");
    expect(withBicarb.summaryLine).toContain("Ayrı sıvı: 150 mL/24 sa");
    expect(withBicarb.interpretation?.text).toContain("kimyasal geçimsizlik");
    expect(withBicarb.warnings.some((w) => w.id === "other_k_missing")).toBe(true);

    // 12) Arayüz/çıktı metinlerinde İngilizce GIR kısaltması yer almaz (yalnızca gizli keywords'te olabilir)
    const displayTexts = [
      tool.title,
      tool.shortTitle,
      tool.summary,
      ...tool.formulaSummary,
      ...tool.validityAndLimits,
      ...tool.inputs.flatMap((f) => [f.label, f.hint ?? ""]),
      ...short8h.metrics.flatMap((m) => [m.label, m.sublabel ?? "", m.copyText]),
      ...(short8h.tables?.flatMap((t) => [t.caption, ...t.columns, ...t.rows.flat()]) ?? []),
      ...short8h.warnings.flatMap((w) => [w.title, w.message]),
      short8h.interpretation?.title ?? "",
      short8h.interpretation?.text ?? "",
      ...short8h.steps.flatMap((s) => [s.label, s.expression, s.resultText]),
      short8h.summaryLine,
    ].join("\n");
    expect(/\bgir\b/i.test(displayTexts)).toBe(false);

    // R1: fluid_check kaynak temizliği ve TİTCK KÜB bağlantıları
    expect(tool.references.some((r) => r.url?.includes("titck.gov.tr"))).toBe(true);
    expect(tool.references.every((r) => !r.url?.endsWith("dailymed.nlm.nih.gov/"))).toBe(true);
    expect(tool.references.some((r) => r.accessedDate === "19.12.2026")).toBe(true);
  });
});
