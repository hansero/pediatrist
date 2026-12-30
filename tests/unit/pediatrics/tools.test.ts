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

describe("15 aktif pediatri aracı — tam doğrulama, çıktı ve guardrail testleri", () => {
  it("her aracın adım, formül özeti, geçerlilik kısıtı ve referans dizisi doludur", () => {
    for (const tool of PEDIATRIC_CALCULATORS) {
      expect(tool.formulaSummary.length).toBeGreaterThanOrEqual(1);
      expect(tool.validityAndLimits.length).toBeGreaterThanOrEqual(1);
      expect(tool.references.length).toBeGreaterThanOrEqual(1);
    }
  });

  it("pediatric_bsa (GEN-01): Costeff (varsayılan), Mosteller ve Haycock geçişleri, gram birimi, VKİ, Lopez 2024 ve sert sınırlar", () => {
    const tool = getCalculatorById("pediatric_bsa")!;
    expect(tool.code).toBe("GEN-01");
    expect(tool.references.some((r) => r.doi === "10.1016/j.echo.2023.11.015")).toBe(true);

    // 1) Costeff (varsayılan)
    const res12 = runTool("pediatric_bsa", { method: { raw: "costeff" }, weight: { raw: "12,0", unitId: "kg" } });
    expect(res12.metrics[0].valueText).toBe("0,54");
    expect(res12.warnings).toHaveLength(0);
    expect(res12.steps).toHaveLength(3);

    const res3500g = runTool("pediatric_bsa", { method: { raw: "costeff" }, weight: { raw: "3500", unitId: "g" } });
    expect(res3500g.metrics[0].valueText).toBe("0,22");
    expect(res3500g.summaryLine).toBe("VYA (Costeff, 3,5 kg): 0,22 m²");

    const lowW = runTool("pediatric_bsa", { method: { raw: "costeff" }, weight: { raw: "1,2", unitId: "kg" } });
    expect(lowW.warnings[0]?.severity).toBe("warning");

    const highW = runTool("pediatric_bsa", { method: { raw: "costeff" }, weight: { raw: "110", unitId: "kg" } });
    expect(highW.warnings[0]?.severity).toBe("warning");

    expectInvalid(tool, { method: { raw: "costeff" }, weight: { raw: "0", unitId: "kg" } }, "weight");
    expectInvalid(tool, { method: { raw: "costeff" }, weight: { raw: "-2", unitId: "kg" } }, "weight");
    expectInvalid(tool, { method: { raw: "costeff" }, weight: { raw: "251", unitId: "kg" } }, "weight");

    // 2) Mosteller
    const resMost = runTool("pediatric_bsa", {
      method: { raw: "mosteller" },
      heightCm: { raw: "100" },
      weight: { raw: "16", unitId: "kg" },
    });
    expect(resMost.metrics[0].valueText).toBe("0,67");
    expect(resMost.metrics[1].valueText).toBe("16,0");
    expect(resMost.summaryLine).toBe("VYA (Mosteller, 100 cm / 16 kg): 0,67 m²");

    const tinyMost = runTool("pediatric_bsa", {
      method: { raw: "mosteller" },
      heightCm: { raw: "38" },
      weight: { raw: "1500", unitId: "g" },
    });
    expect(tinyMost.warnings.some((w) => w.severity === "warning")).toBe(true);

    const largeMost = runTool("pediatric_bsa", {
      method: { raw: "mosteller" },
      heightCm: { raw: "205" },
      weight: { raw: "125", unitId: "kg" },
    });
    expect(largeMost.warnings.some((w) => w.severity === "info")).toBe(true);

    expectInvalid(
      tool,
      { method: { raw: "mosteller" }, heightCm: { raw: "19" }, weight: { raw: "10", unitId: "kg" } },
      "heightCm"
    );
    expectInvalid(
      tool,
      { method: { raw: "mosteller" }, heightCm: { raw: "231" }, weight: { raw: "10", unitId: "kg" } },
      "heightCm"
    );

    // 3) Haycock
    const resHay = runTool("pediatric_bsa", {
      method: { raw: "haycock" },
      heightCm: { raw: "100" },
      weight: { raw: "16", unitId: "kg" },
    });
    expect(resHay.metrics[0].valueText).toBe("0,67");
    expect(resHay.metrics[1].valueText).toBe("16,0");
    expect(resHay.steps).toHaveLength(3);
    expect(resHay.summaryLine).toBe("VYA (Haycock, 100 cm / 16 kg): 0,67 m²");

    const gramsHay = runTool("pediatric_bsa", {
      method: { raw: "haycock" },
      heightCm: { raw: "50" },
      weight: { raw: "3500", unitId: "g" },
    });
    expect(gramsHay.metrics[0].valueText).toBe("0,22");

    const tinyHay = runTool("pediatric_bsa", {
      method: { raw: "haycock" },
      heightCm: { raw: "38" },
      weight: { raw: "1500", unitId: "g" },
    });
    expect(tinyHay.warnings.some((w) => w.id === "haycock_preterm" && w.severity === "warning")).toBe(true);

    const largeHay = runTool("pediatric_bsa", {
      method: { raw: "haycock" },
      heightCm: { raw: "205" },
      weight: { raw: "125", unitId: "kg" },
    });
    expect(largeHay.warnings.some((w) => w.id === "haycock_adult_range" && w.severity === "info")).toBe(true);

    expectInvalid(
      tool,
      { method: { raw: "haycock" }, heightCm: { raw: "19" }, weight: { raw: "10", unitId: "kg" } },
      "heightCm"
    );
    expectInvalid(
      tool,
      { method: { raw: "haycock" }, heightCm: { raw: "100" }, weight: { raw: "0", unitId: "kg" } },
      "weight"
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
      ...withKMeq.metrics.flatMap((m) => [m.label, m.sublabel ?? ""]),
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

  it("pediatric_egfr (NEF-01): Bedside Schwartz (varsayılan) ve CKiD U25 geçişleri, µmol/L, sistatin C ve <2 yaş kopyalama uyarısı", () => {
    const tool = getCalculatorById("pediatric_egfr")!;
    expect(tool.code).toBe("NEF-01");

    // 1) Bedside Schwartz (varsayılan)
    const resUmol = runTool("pediatric_egfr", {
      method: { raw: "schwartz" },
      heightCm: { raw: "120" },
      creatinine: { raw: "53,04", unitId: "umol_l" },
    });
    expect(resUmol.metrics[0].valueText).toBe("82,6");
    expect(resUmol.metrics[1].valueText).toBe("G2");
    expect(resUmol.visuals?.[0]?.kind).toBe("gauge");

    const g5 = runTool("pediatric_egfr", {
      method: { raw: "schwartz" },
      heightCm: { raw: "90" },
      creatinine: { raw: "2,5", unitId: "mg_dl" },
    });
    expect(g5.metrics[0].valueText).toBe("14,9");
    expect(g5.metrics[1].valueText).toBe("G5");
    expect(formatClinicalCopySummary(g5)).toContain("[UYARI: KDIGO G5");

    // O-03: age < 1 yıl iken tek birleşik yaş uyarısı ve includeInCopy: true
    const infant = runTool("pediatric_egfr", {
      method: { raw: "schwartz" },
      heightCm: { raw: "65" },
      creatinine: { raw: "0,3", unitId: "mg_dl" },
      age: { raw: "6", unitId: "months" },
    });
    const ageWarnings = infant.warnings.filter((w) => w.id.startsWith("schwartz_age_"));
    expect(ageWarnings).toHaveLength(1);
    expect(ageWarnings[0].id).toBe("schwartz_age_under_1");
    expect(ageWarnings[0].includeInCopy).toBe(true);
    expect(formatClinicalCopySummary(infant)).toContain("[UYARI: Süt çocuğu / yenidoğan yaş kısıtı");

    const toddler = runTool("pediatric_egfr", {
      method: { raw: "schwartz" },
      heightCm: { raw: "82" },
      creatinine: { raw: "0,35", unitId: "mg_dl" },
      age: { raw: "1,5", unitId: "years" },
    });
    expect(toddler.warnings.some((w) => w.id === "schwartz_age_under_2" && w.includeInCopy)).toBe(true);

    const adultAge = runTool("pediatric_egfr", {
      method: { raw: "schwartz" },
      heightCm: { raw: "170" },
      creatinine: { raw: "0,8", unitId: "mg_dl" },
      age: { raw: "18", unitId: "years" },
    });
    expect(adultAge.warnings.some((w) => w.id === "schwartz_age_over_16")).toBe(true);

    // 2) CKiD U25
    const m8Umol = runTool("pediatric_egfr", {
      method: { raw: "ckid_u25" },
      sex: { raw: "male" },
      age: { raw: "8", unitId: "years" },
      heightCm: { raw: "120" },
      creatinine: { raw: "53,04", unitId: "umol_l" },
    });
    expect(m8Umol.metrics[0].valueText).toBe("75,6");
    expect(m8Umol.metrics[1].valueText).toBe("G2");
    expect(m8Umol.visuals?.[0]?.kind).toBe("gauge");
    expect(m8Umol.steps).toHaveLength(3);

    const combined = runTool("pediatric_egfr", {
      method: { raw: "ckid_u25" },
      sex: { raw: "male" },
      age: { raw: "15", unitId: "years" },
      heightCm: { raw: "170" },
      creatinine: { raw: "0,9", unitId: "mg_dl" },
      cystatinC: { raw: "1,0" },
    });
    expect(combined.metrics[0].valueText).toBe("85,6");
    expect(combined.steps).toHaveLength(6);
    expect(combined.summaryLine).toContain("Kr: 84,1 / SisC: 87,2");

    const g5Ckid = runTool("pediatric_egfr", {
      method: { raw: "ckid_u25" },
      sex: { raw: "male" },
      age: { raw: "5", unitId: "years" },
      heightCm: { raw: "110" },
      creatinine: { raw: "3,0", unitId: "mg_dl" },
    });
    expect(g5Ckid.metrics[0].valueText).toBe("13,5");
    expect(g5Ckid.metrics[1].valueText).toBe("G5");
    expect(formatClinicalCopySummary(g5Ckid)).toContain("[UYARI: KDIGO G5");

    const toddlerCkid = runTool("pediatric_egfr", {
      method: { raw: "ckid_u25" },
      sex: { raw: "female" },
      age: { raw: "18", unitId: "months" },
      heightCm: { raw: "82" },
      creatinine: { raw: "0,35", unitId: "mg_dl" },
    });
    expect(toddlerCkid.warnings.some((w) => w.id === "ckid_u25_age_under_2" && w.includeInCopy)).toBe(true);

    const baseValid: RawInputValues = {
      method: { raw: "ckid_u25" },
      sex: { raw: "male" },
      age: { raw: "10", unitId: "years" },
      heightCm: { raw: "135" },
      creatinine: { raw: "0,6", unitId: "mg_dl" },
    };
    expectInvalid(tool, { ...baseValid, sex: { raw: "" } }, "sex");
    expectInvalid(tool, { ...baseValid, age: { raw: "" } }, "age");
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

    // 1) Temel olgu (24 sa): 4 özet metrik kartı, potasyumlu mayide zorunlu idrar çıkışı uyarısı, susuz dekstroz MA 180,16 ozmolaritesi
    const base = runTool("fluid_check", baseRaw);
    expect(base.visuals).toBeUndefined();
    expect(base.metrics).toHaveLength(4);
    expect(base.metrics.map((m) => m.id)).toEqual(["infusion_rate", "gih", "osmolarity_access", "na_k_load"]);
    expect(base.metrics[0].valueText).toBe("41,7");
    expect(base.metrics[1].valueText).toBe("3,5");
    expect(base.metrics[2].valueText).toBe("~465");
    expect(base.metrics[3].valueText).toBe("73,9 / 20,0");
    expect(base.warnings.map((w) => w.id)).toEqual(["urine_output_required"]);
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
    expect(base.tables?.[3].rows).toContainEqual(["Tahmini ozmolarite", "~465 mOsm/L", "Periferik"]);
    expect(base.tables?.[3].rows).toContainEqual(["K konsantrasyonu", "20,0 mEq/L", "Periferik"]);
    expect(base.interpretation?.title).toBe("Damar yolu uyumu: Periferik");
    expect(base.summaryLine).toBe(
      [
        "Mayi Kontrolü (10 kg, 1.000 mL / 24 sa, 41,7 mL/sa, GİH 3,5 mg/kg/dk, %5,0 Dekstroz, ~465 mOsm/L) — Bileşenler:",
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

    // 4) K günlük doz & konsantrasyon (santral ve idrar çıkışı uyarıları SIVI-01/03 ile hizalı)
    const highK = runTool("fluid_check", { ...baseRaw, dex10: { raw: "470" }, kVolume: { raw: "50" } });
    expect(highK.warnings.some((w) => w.id === "k_daily_limit_exceeded")).toBe(true);
    expect(highK.warnings.some((w) => w.id === "k_weight_rate_exceeded")).toBe(true);
    expect(highK.warnings.some((w) => w.id === "k_abs_rate_exceeded")).toBe(false);
    expect(highK.warnings.some((w) => w.id === "vascular_central_required" && w.includeInCopy)).toBe(true);
    expect(highK.warnings.some((w) => w.id === "urine_output_required" && w.includeInCopy)).toBe(true);
    expect(highK.interpretation?.title).toBe("Damar yolu uyumu: Santral");

    // 5) Uyumsuz dekstroz (%50 Dekstroz 500 mL → %25,0, ~1.575 mOsm/L, GİH 17,4)
    const dex50 = runTool("fluid_check", { ...baseRaw, dex10: { raw: "" }, dex50: { raw: "500" } });
    expect(dex50.tables?.[3].rows).toContainEqual(["Dekstroz %", "%25,0", "Uyumsuz"]);
    expect(dex50.tables?.[3].rows).toContainEqual(["Tahmini ozmolarite", "~1.575 mOsm/L", "Santral"]);
    expect(dex50.summaryLine).toContain("GİH 17,4 mg/kg/dk, %25,0 Dekstroz, ~1.575 mOsm/L");
    expect(dex50.warnings.some((w) => w.id === "vascular_incompatible_dextrose" && w.includeInCopy)).toBe(true);
    expect(dex50.warnings.some((w) => w.id === "urine_output_required")).toBe(true);

    // 5b) > 2.400 mL erişkin idame tavanı uyarısı
    const overAdultCap = runTool("fluid_check", {
      ...baseRaw,
      weight: { raw: "70", unitId: "kg" },
      na09: { raw: "1500" },
      dex10: { raw: "1000" },
      kVolume: { raw: "" },
    });
    expect(overAdultCap.warnings.some((w) => w.id === "maintenance_adult_cap")).toBe(true);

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
    expect(noK.tables?.some((t) => t.caption === "Fosfat özeti ve referans limitleri (yalnız mayi içi)")).toBe(false);

    // 9b) Kaliphos (KPO₄): KCl + KPO₄ birleşik K, fosfat tablosu, Ca/Mg geçimsizlik notu ve PO₄ kritik uyarısı
    const withKpo4 = runTool("fluid_check", {
      ...baseRaw,
      dex10: { raw: "485" },
      kVolume: { raw: "10" },
      kpo4Volume: { raw: "25" },
    });
    expect(withKpo4.summaryLine).toContain(
      "K: KCl %7,5 (1 mEq/mL) 10 mL + Potasyum Fosfat / Kaliphos (1 mEq K⁺, 0,6 mmol PO₄/mL) 25 mL (35,0 mEq/L, PO₄ 15 mmol (1,50 mmol/kg/gün))"
    );
    expect(withKpo4.tables?.some((t) => t.caption === "Fosfat özeti ve referans limitleri (yalnız mayi içi)")).toBe(
      true
    );
    expect(withKpo4.interpretation?.text).toContain("kalsiyum ve magnezyum içeren çözeltilerle");

    const po4Exceeded = runTool("fluid_check", {
      ...baseRaw,
      dex10: { raw: "485" },
      kVolume: { raw: "" },
      kpo4Volume: { raw: "35" },
    });
    expect(po4Exceeded.warnings.some((w) => w.id === "po4_daily_limit_exceeded" && w.includeInCopy)).toBe(true);
    expect(formatClinicalCopySummary(po4Exceeded)).toContain("Günlük fosfat limiti aşıldı");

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
      ...short8h.metrics.flatMap((m) => [m.label, m.sublabel ?? ""]),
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

  it("pediatric_bp (NEF-02): eşik modu, sınıflama, Evre 2 & acil uyarıları, ≥13 DKB 3 bant, 17,5 yaş kabulü ve doğrulama", () => {
    const tool = getCalculatorById("pediatric_bp")!;
    expect(tool.code).toBe("NEF-02");
    expect(tool.category).toBe("nephrology");
    expect(tool.references[0].doi).toBe("10.1542/peds.2017-1904");

    // 1) Eşik-only modu (KB boş): metrikler, 2 tablo, görsel yok, uyarı yok
    const thresholdOnly = runTool("pediatric_bp", {
      sex: { raw: "male" },
      age: { raw: "8", unitId: "years" },
      heightCm: { raw: "131" },
      sbp: { raw: "" },
      dbp: { raw: "" },
    });
    expect(thresholdOnly.metrics[0].valueText).toBe("114/74");
    expect(thresholdOnly.tables).toHaveLength(2);
    expect(thresholdOnly.tables?.[0].highlightRows).toBeUndefined();
    expect(thresholdOnly.tables?.[1].highlightColumns).toEqual([4]);
    expect(thresholdOnly.visuals).toBeUndefined();
    expect(thresholdOnly.warnings).toHaveLength(0);
    expect(thresholdOnly.summaryLine).toContain("Pediatrik KB Sınırları (Erkek, 8 yaş, 131 cm ≈ boy P50)");

    // 2) Evre 2 HT modu: SKB+DKB gauge, AAP §3d yönetim uyarısı (includeInCopy: true)
    const stage2 = runTool("pediatric_bp", {
      sex: { raw: "male" },
      age: { raw: "8", unitId: "years" },
      heightCm: { raw: "131" },
      sbp: { raw: "128" },
      dbp: { raw: "82" },
    });
    expect(stage2.metrics[0].valueText).toBe("Evre 2 HT");
    expect(stage2.tables?.[0].highlightRows).toEqual([3]);
    expect(stage2.visuals).toHaveLength(2);
    const s2Warn = stage2.warnings.find((w) => w.id === "bp_stage2_management");
    expect(s2Warn).toBeDefined();
    expect(s2Warn?.severity).toBe("critical");
    expect(s2Warn?.includeInCopy).toBe(true);
    expect(s2Warn?.message).toContain("Sağ kol, sol kol ve 1 bacak");
    expect(s2Warn?.message).toContain("1 hafta içinde");
    expect(s2Warn?.message).toContain("ABPM");
    expect(s2Warn?.message).toContain("semptomatikse");
    expect(formatClinicalCopySummary(stage2)).toContain("[UYARI: Evre 2 HT");

    // 3) Acil eşik (<13y: > P95+30)
    const emergencyChild = runTool("pediatric_bp", {
      sex: { raw: "male" },
      age: { raw: "8", unitId: "years" },
      heightCm: { raw: "131" },
      sbp: { raw: "145" },
      dbp: { raw: "90" },
    });
    expect(emergencyChild.warnings.some((w) => w.id === "bp_emergency_threshold" && w.includeInCopy)).toBe(true);
    expect(emergencyChild.tables?.[0].highlightRows).toEqual([3, 4]);
    expect(formatClinicalCopySummary(emergencyChild)).toContain("Acil Değerlendirme Eşiği Aşıldı");

    // 4) ≥13 yaş: acil eşik (>180/120), Yüksek KB DKB "< 80", DKB gauge'ında 3 bant
    const adol = runTool("pediatric_bp", {
      sex: { raw: "female" },
      age: { raw: "15", unitId: "years" },
      heightCm: { raw: "162" },
      sbp: { raw: "185" },
      dbp: { raw: "85" },
    });
    expect(adol.warnings.some((w) => w.id === "bp_emergency_threshold")).toBe(true);
    expect(adol.tables?.[0].rows[1][2]).toBe("< 80");
    expect(adol.tables?.[1].caption).toContain("Bilgi amaçlı");
    const dbpGauge = adol.visuals?.[1];
    expect(dbpGauge?.kind).toBe("gauge");
    if (dbpGauge?.kind === "gauge") {
      expect(dbpGauge.bands).toHaveLength(3);
    }

    // 5) 12,5 yaş yuvarlama uyarısı + P5 altı sabitleme + yalnız tek KB bileşeni
    const edgeCase = runTool("pediatric_bp", {
      sex: { raw: "male" },
      age: { raw: "12,5", unitId: "years" },
      heightCm: { raw: "120" },
      sbp: { raw: "110" },
      dbp: { raw: "" },
    });
    expect(edgeCase.warnings.some((w) => w.id === "bp_age_boundary_round")).toBe(true);
    expect(edgeCase.warnings.some((w) => w.id === "bp_height_clamped")).toBe(true);
    expect(edgeCase.warnings.some((w) => w.id === "bp_partial_reading")).toBe(true);

    // 5b) Boy girilmediğinde P50 (medyan) varsayılır ve şeffaflıkla bildirilir
    const heightField = tool.inputs.find((f) => f.id === "heightCm")!;
    expect(heightField.required).toBe(false);
    expect(heightField.hint).toContain("50. persentil");

    const assumedHeight = runTool("pediatric_bp", {
      sex: { raw: "male" },
      age: { raw: "8", unitId: "years" },
      heightCm: { raw: "" },
      sbp: { raw: "" },
      dbp: { raw: "" },
    });
    expect(assumedHeight.metrics[0].valueText).toBe("114/74");
    const assumedWarn = assumedHeight.warnings.find((w) => w.id === "bp_height_assumed_p50");
    expect(assumedWarn).toBeDefined();
    expect(assumedWarn?.severity).toBe("info");
    expect(assumedWarn?.includeInCopy).toBe(false);
    expect(assumedWarn?.title).toBe("Boy girilmedi — 50. persentil varsayıldı");
    expect(assumedWarn?.message).toContain("131,0 cm");
    expect(assumedHeight.summaryLine).toContain("boy girilmedi, P50 ≈ 131,0 cm varsayıldı");
    expect(assumedHeight.tables?.[1].caption).toContain("P50 varsayıldı");

    // 6) 17,5 yaş (<18) kabulü ve doğrulama reddi: dbp >= sbp, yaş ve boy sınırları, KB alt sınırı
    const teen175 = runTool("pediatric_bp", {
      sex: { raw: "female" },
      age: { raw: "17,5", unitId: "years" },
      heightCm: { raw: "153,5" },
      sbp: { raw: "" },
      dbp: { raw: "" },
    });
    expect(teen175.warnings.some((w) => w.id === "bp_height_clamped")).toBe(false);

    expectInvalid(
      tool,
      { sex: { raw: "male" }, age: { raw: "8" }, heightCm: { raw: "131" }, sbp: { raw: "100" }, dbp: { raw: "100" } },
      "dbp"
    );
    expectInvalid(
      tool,
      { sex: { raw: "male" }, age: { raw: "0,9" }, heightCm: { raw: "131" }, sbp: { raw: "" }, dbp: { raw: "" } },
      "age"
    );
    expectInvalid(
      tool,
      { sex: { raw: "male" }, age: { raw: "18" }, heightCm: { raw: "131" }, sbp: { raw: "" }, dbp: { raw: "" } },
      "age"
    );
    expectInvalid(
      tool,
      { sex: { raw: "male" }, age: { raw: "8" }, heightCm: { raw: "39" }, sbp: { raw: "" }, dbp: { raw: "" } },
      "heightCm"
    );
    expectInvalid(
      tool,
      { sex: { raw: "male" }, age: { raw: "8" }, heightCm: { raw: "131" }, sbp: { raw: "39" }, dbp: { raw: "" } },
      "sbp"
    );
  });

  it("vital_signs (GEN-02): yaş modu, tarih modu, visibleWhen, PALS 2025 + AAP 2017 referansları", () => {
    const tool = getCalculatorById("vital_signs")!;
    expect(tool.code).toBe("GEN-02");
    expect(tool.category).toBe("anthropometry");
    expect(tool.categoryLabel).toBe("Genel");
    expect(tool.references.map((r) => r.doi)).toEqual(["10.1161/CIR.0000000000001368", "10.1542/peds.2017-1904"]);

    // 1) Yenidoğan (14 gün): KB yüksek "—", <1 yaş uyarısı
    const neo = runTool("vital_signs", {
      sex: { raw: "male" },
      ageMode: { raw: "direct" },
      age: { raw: "14", unitId: "days" },
      birthDate: { raw: "" },
      examDate: { raw: "" },
    });
    expect(neo.metrics[0].valueText).toBe("Yenidoğan");
    expect(neo.tables?.[0].rows).toEqual([
      ["Nabız (uyanık, atım/dk)", "100", "205"],
      ["Solunum S. (soluk/dk)", "30", "60"],
      ["Kan Basıncı (mmHg)", "SKB < 60", "—"],
    ]);
    expect(neo.warnings.some((w) => w.id === "vitals_bp_under_1")).toBe(true);

    // 2) 8 yaş erkek: PALS + NEF-03 P50 KB 95. persentil ve dipnot
    const boy8 = runTool("vital_signs", {
      sex: { raw: "male" },
      ageMode: { raw: "direct" },
      age: { raw: "8", unitId: "years" },
      birthDate: { raw: "" },
      examDate: { raw: "" },
    });
    expect(boy8.tables?.[0].rows).toEqual([
      ["Nabız (uyanık, atım/dk)", "75", "118"],
      ["Solunum S. (soluk/dk)", "18", "25"],
      ["Kan Basıncı (mmHg)", "SKB < 86", "114/74"],
    ]);
    expect(boy8.interpretation?.text).toContain("95. persentil");
    expect(boy8.interpretation?.text).toContain("NEF-02");
    expect(boy8.tables?.[1].highlightRows).toEqual([4]);
    expect(boy8.warnings).toHaveLength(0);

    // 3) 8,5 yaş erkek: çift yuvarlama (SKB < 86, KB P95 = 9 yaş 115/76)
    const boy85 = runTool("vital_signs", {
      sex: { raw: "male" },
      ageMode: { raw: "direct" },
      age: { raw: "8,5", unitId: "years" },
      birthDate: { raw: "" },
      examDate: { raw: "" },
    });
    expect(boy85.tables?.[0].rows[2]).toEqual(["Kan Basıncı (mmHg)", "SKB < 86", "115/76"]);

    // 4) 16 yaş kız: >15 yaş ve ≥13 yaş sabit HT uyarıları + 130/80 (sabit) gösterimi
    const girl16 = runTool("vital_signs", {
      sex: { raw: "female" },
      ageMode: { raw: "direct" },
      age: { raw: "16", unitId: "years" },
      birthDate: { raw: "" },
      examDate: { raw: "" },
    });
    expect(girl16.warnings.some((w) => w.id === "vitals_pals_over_15")).toBe(true);
    expect(girl16.warnings.some((w) => w.id === "vitals_bp_adolescent_fixed")).toBe(true);
    expect(girl16.tables?.[0].rows[2]).toEqual(["Kan Basıncı (mmHg)", "SKB < 90", "130/80 (sabit)"]);
    expect(tool.validityAndLimits.some((l) => l.includes("30–60") && l.includes("30–53"))).toBe(true);

    // 5) Tarih modu + visibleWhen: gizli age alanındaki geçersiz değer doğrulamayı bozmaz
    const byDate = runTool("vital_signs", {
      sex: { raw: "male" },
      ageMode: { raw: "dates" },
      age: { raw: "-999", unitId: "years" },
      birthDate: { raw: "2018-12-20" },
      examDate: { raw: "2026-12-20" },
    });
    expect(byDate.metrics[0].valueText).toBe("Okul Çağı");
    expect(byDate.tables?.[0].rows[2]).toEqual(["Kan Basıncı (mmHg)", "SKB < 86", "114/74"]);

    // 6) Doğrulama redleri: ≥18 yaş (her iki modda) ve ters tarih
    expectInvalid(
      tool,
      { sex: { raw: "male" }, ageMode: { raw: "direct" }, age: { raw: "18", unitId: "years" } },
      "age"
    );
    expectInvalid(
      tool,
      {
        sex: { raw: "male" },
        ageMode: { raw: "dates" },
        birthDate: { raw: "2026-12-21" },
        examDate: { raw: "2026-12-20" },
      },
      "examDate"
    );
    expectInvalid(
      tool,
      {
        sex: { raw: "male" },
        ageMode: { raw: "dates" },
        birthDate: { raw: "2008-12-20" },
        examDate: { raw: "2026-12-20" },
      },
      "examDate"
    );
  });

  it("fluid_calculator (SIVI-03): ters hesaplama, doğrulama engelleri, uyarılar, HBYS özeti ve GIR yasağı", () => {
    const tool = getCalculatorById("fluid_calculator")!;
    expect(tool.code).toBe("SIVI-03");
    expect(tool.category).toBe("fluids");

    const baseRaw: RawInputValues = {
      age: { raw: "2", unitId: "years" },
      weight: { raw: "10", unitId: "kg" },
      fluidMethod: { raw: "holliday_segar" },
      fluidPerM2: { raw: "1500" },
      fluidPerKg: { raw: "100" },
      otherFluids: { raw: "" },
      infusionHours: { raw: "24" },
      targetGih: { raw: "4" },
      naTargetPreset: { raw: "77" },
      targetNaMeqL: { raw: "" },
      allowNa3: { raw: "na3_primary" },
      kMode: { raw: "none" },
      kMeqPerL: { raw: "" },
      kMeqPerKg: { raw: "" },
      kpo4Mode: { raw: "none" },
      kpo4MmolPerKg: { raw: "" },
      kpo4Volume: { raw: "" },
      bicarbForm: { raw: "none" },
      bicarbMeq: { raw: "" },
      otherKDaily: { raw: "" },
      otherKRate: { raw: "" },
    };

    // 1) Standart hipotonik: 1/2 SF → AAP 2018 uyarısı, 500 mL satırı ve 4 metrik kart
    const hypo = runTool("fluid_calculator", baseRaw);
    expect(hypo.metrics).toHaveLength(4);
    expect(hypo.warnings.some((w) => w.id === "hypotonic_fluid_aap")).toBe(true);
    expect(hypo.summaryLine).toContain("Mayi Hesaplama (10 kg, 1.000 mL / 24 sa");
    expect(hypo.summaryLine).toContain("Hazırlama (500 mL şişe):");
    expect(hypo.steps).toHaveLength(5);

    // 2) İzotonik SF 154 + GİH 3,5 → %3 NaCl uyarısı (includeInCopy: true)
    const iso = runTool("fluid_calculator", { ...baseRaw, naTargetPreset: { raw: "154" }, targetGih: { raw: "3,5" } });
    expect(iso.warnings.some((w) => w.id === "na3_hypertonic_used" && w.includeInCopy)).toBe(true);
    expect(iso.warnings.some((w) => w.id === "hypotonic_fluid_aap")).toBe(false);
    expect(formatClinicalCopySummary(iso)).toContain("[UYARI: %3 NaCl (hipertonik tuz) kullanıldı");

    // 3) Yenidoğan (< 28 gün) uyarısı
    const neo = runTool("fluid_calculator", { ...baseRaw, age: { raw: "10", unitId: "days" } });
    expect(neo.warnings.some((w) => w.id === "neonate_protocol_required" && w.includeInCopy)).toBe(true);
    expect(neo.interpretation?.text).toContain("Yenidoğan döneminde");

    // 4) Santral ve Uyumsuz uyarıları
    const central = runTool("fluid_calculator", {
      ...baseRaw,
      targetGih: { raw: "10" },
      naTargetPreset: { raw: "154" },
    });
    expect(central.warnings.some((w) => w.id === "vascular_central_required" && w.includeInCopy)).toBe(true);

    const incompatible = runTool("fluid_calculator", {
      ...baseRaw,
      weight: { raw: "25", unitId: "kg" },
      targetGih: { raw: "18" },
      naTargetPreset: { raw: "154" },
    });
    expect(incompatible.warnings.some((w) => w.id === "vascular_incompatible_dextrose" && w.includeInCopy)).toBe(true);

    // 5) Doğrulama engelleri: GİH=0 & Na=0, otherFluids >= target, elektrolit >= bag
    const zeroBoth = tool.validate({ ...baseRaw, targetGih: { raw: "0" }, naTargetPreset: { raw: "0" } });
    expect(zeroBoth.ok).toBe(false);
    if (!zeroBoth.ok) expect(zeroBoth.formError).toContain("steril su");

    const otherTooHigh = tool.validate({ ...baseRaw, otherFluids: { raw: "1000" } });
    expect(otherTooHigh.ok).toBe(false);
    if (!otherTooHigh.ok) expect(otherTooHigh.formError).toContain("mayi hacmi kalmadı");

    const addTooHigh = tool.validate({
      ...baseRaw,
      weight: { raw: "2", unitId: "kg" },
      bicarbForm: { raw: "bicarb_42" },
      bicarbMeq: { raw: "150" },
    });
    expect(addTooHigh.ok).toBe(false);
    if (!addTooHigh.ok) expect(addTooHigh.formError).toContain("ek elektrolit hacimleri");

    // 6) Arayüz/çıktı metinlerinde İngilizce GIR kısaltması yer almaz
    const displayTexts = [
      tool.title,
      tool.shortTitle,
      tool.summary,
      ...tool.formulaSummary,
      ...tool.validityAndLimits,
      ...tool.inputs.flatMap((f) => [f.label, f.hint ?? ""]),
      ...iso.metrics.flatMap((m) => [m.label, m.sublabel ?? ""]),
      ...(iso.tables?.flatMap((t) => [t.caption, ...t.columns, ...t.rows.flat()]) ?? []),
      ...iso.warnings.flatMap((w) => [w.title, w.message]),
      iso.interpretation?.title ?? "",
      iso.interpretation?.text ?? "",
      ...iso.steps.flatMap((s) => [s.label, s.expression, s.resultText]),
      iso.summaryLine,
    ].join("\n");
    expect(/\bgir\b/i.test(displayTexts)).toBe(false);
  });

  it("pediatric_cbc (GEN-03): referans modu, değerlendirme modu, WHO 2024 anemi eşiği, birim dönüşümü, tarih modu, uyarılar ve sınır reddi", () => {
    const tool = getCalculatorById("pediatric_cbc")!;
    expect(tool.code).toBe("GEN-03");
    expect(tool.category).toBe("anthropometry");
    expect(tool.references[0].doi).toBe("10.1093/ajcp/aqaa059");
    expect(tool.references.some((r) => r.year === 2024 && r.citation.includes("World Health Organization"))).toBe(true);

    // WHO 2024 6–23 ay sınır farkı (Hb 10,7 g/dL: WHO ≥ 10,5 normal, AAP < 11,0 tarama notu)
    const whoInfant = runTool("pediatric_cbc", {
      sex: { raw: "male" },
      ageMode: { raw: "direct" },
      age: { raw: "12", unitId: "months" },
      hb: { raw: "10,7", unitId: "g_dl" },
    });
    const whoGap = whoInfant.warnings.find((w) => w.id === "cbc_iron_screening_gap");
    expect(whoGap?.message).toContain("WHO 2024");
    expect(whoGap?.message).toContain("10,5");

    // 1) Referans modu (yalnızca cinsiyet + yaş)
    const refMode = runTool("pediatric_cbc", {
      sex: { raw: "male" },
      ageMode: { raw: "direct" },
      age: { raw: "8", unitId: "years" },
    });
    expect(refMode.metrics).toHaveLength(3);
    expect(refMode.tables).toHaveLength(3);
    expect(refMode.tables?.[0].columns).toEqual(["Parametre", "Birim", "CALIPER Yaş Grubu", "Referans Aralığı", "n"]);
    expect(refMode.summaryLine).toContain("Tam Kan Sayımı (CBC) Referansı (CALIPER 2020 — Erkek, 8 yıl)");

    // 2) Değerlendirme modu + birim dönüşümleri (g/L, L/L, /µL)
    const evalMode = runTool("pediatric_cbc", {
      sex: { raw: "male" },
      ageMode: { raw: "direct" },
      age: { raw: "8", unitId: "years" },
      hb: { raw: "65", unitId: "g_l" }, // 6,5 g/dL → ağır anemi
      hct: { raw: "0,22", unitId: "l_l" }, // %22 → düşük
      mcv: { raw: "80" },
      plt: { raw: "40000", unitId: "per_ul" }, // 40 ×10⁹/L → ağır trombositopeni
      wbc: { raw: "2500", unitId: "per_ul" }, // 2,5 ×10⁹/L → düşük
      neutAbs: { raw: "400", unitId: "per_ul" }, // 0,4 ×10⁹/L → ağır nötropeni
    });
    expect(evalMode.tables?.[0].columns).toEqual([
      "Parametre",
      "Hasta Değeri",
      "Referans Aralığı",
      "CALIPER Grubu",
      "Durum",
    ]);
    expect(evalMode.warnings.some((w) => w.id === "cbc_pancytopenia" && w.includeInCopy)).toBe(true);
    expect(evalMode.warnings.some((w) => w.id === "cbc_severe_anemia" && w.includeInCopy)).toBe(true);
    expect(evalMode.warnings.some((w) => w.id === "cbc_severe_thrombocytopenia" && w.includeInCopy)).toBe(true);
    expect(evalMode.warnings.some((w) => w.id === "cbc_severe_neutropenia" && w.includeInCopy)).toBe(true);
    expect(evalMode.summaryLine).toContain("[normositik anemi]");
    expect(formatClinicalCopySummary(evalMode)).toContain("[UYARI: Pansitopeni paterni");

    // 3) Yenidoğan (< 28 gün) ve erken süt çocuğu (3 ay) uyarıları + tarih modu
    const neo = runTool("pediatric_cbc", {
      sex: { raw: "female" },
      ageMode: { raw: "dates" },
      birthDate: { raw: "2026-12-10" },
      examDate: { raw: "2026-12-25" },
    });
    expect(neo.warnings.some((w) => w.id === "cbc_neonate_warning" && w.includeInCopy)).toBe(true);

    const earlyInfant = runTool("pediatric_cbc", {
      sex: { raw: "female" },
      ageMode: { raw: "direct" },
      age: { raw: "3", unitId: "months" },
    });
    expect(earlyInfant.warnings.some((w) => w.id === "cbc_early_infant_note")).toBe(true);

    // 4) 2 yaş Hb 10,4 → CALIPER normal ama demir tarama eşiği notu
    const ironGap = runTool("pediatric_cbc", {
      sex: { raw: "female" },
      ageMode: { raw: "direct" },
      age: { raw: "2", unitId: "years" },
      hb: { raw: "10,4", unitId: "g_dl" },
    });
    expect(ironGap.warnings.some((w) => w.id === "cbc_iron_screening_gap")).toBe(true);

    // 5) Doğrulama redleri: ≥21 yaş (her iki modda) ve ters tarih
    expectInvalid(tool, { sex: { raw: "male" }, ageMode: { raw: "direct" }, age: { raw: "21" } }, "age");
    expectInvalid(
      tool,
      {
        sex: { raw: "male" },
        ageMode: { raw: "dates" },
        birthDate: { raw: "2005-12-25" },
        examDate: { raw: "2026-12-25" },
      },
      "examDate"
    );
    expectInvalid(
      tool,
      {
        sex: { raw: "male" },
        ageMode: { raw: "dates" },
        birthDate: { raw: "2026-12-26" },
        examDate: { raw: "2026-12-25" },
      },
      "examDate"
    );

    // 6) Veri kalitesi tutarlılık uyarıları (includeInCopy: false, HBYS özetine sızmaz)
    const mismatch = runTool("pediatric_cbc", {
      sex: { raw: "male" },
      ageMode: { raw: "direct" },
      age: { raw: "8", unitId: "years" },
      wbc: { raw: "3000", unitId: "per_ul" },
      neutPct: { raw: "50" },
      neutAbs: { raw: "100", unitId: "per_ul" },
    });
    const mismatchWarn = mismatch.warnings.find((w) => w.id === "cbc_abs_pct_mismatch");
    expect(mismatchWarn).toBeDefined();
    expect(mismatchWarn?.severity).toBe("warning");
    expect(mismatchWarn?.includeInCopy).toBe(false);
    expect(mismatchWarn?.message).toContain("beklenen 1,50");
    expect(mismatchWarn?.message).toContain("girilen 0,1");
    expect(formatClinicalCopySummary(mismatch)).not.toContain("Veri kalitesi uyarısı");

    const exceeds = runTool("pediatric_cbc", {
      sex: { raw: "male" },
      ageMode: { raw: "direct" },
      age: { raw: "8", unitId: "years" },
      wbc: { raw: "3" },
      neutAbs: { raw: "4,5" },
    });
    expect(exceeds.warnings.some((w) => w.id === "cbc_abs_exceeds_wbc" && !w.includeInCopy)).toBe(true);

    const sumBelow = runTool("pediatric_cbc", {
      sex: { raw: "male" },
      ageMode: { raw: "direct" },
      age: { raw: "8", unitId: "years" },
      wbc: { raw: "10" },
      neutAbs: { raw: "3" },
      lymphAbs: { raw: "2" },
      monoAbs: { raw: "0,5" },
      eosAbs: { raw: "0,2" },
      basoAbs: { raw: "0,1" },
    });
    const sumBelowWarn = sumBelow.warnings.find((w) => w.id === "cbc_diff_abs_sum_mismatch");
    expect(sumBelowWarn).toBeDefined();
    expect(sumBelowWarn?.message).toContain("blast");
    expect(sumBelowWarn?.includeInCopy).toBe(false);
  });

  it("pediatric_reticulocyte (GEN-04): referans modu, CRC/RPI, birim dönüşümleri, uyarılar ve sınır reddi", () => {
    const tool = getCalculatorById("pediatric_reticulocyte")!;
    expect(tool.code).toBe("GEN-04");
    expect(tool.category).toBe("anthropometry");
    expect(tool.references[0].doi).toBe("10.1093/ajcp/aqaa059");

    // 1) Referans modu
    const refMode = runTool("pediatric_reticulocyte", {
      sex: { raw: "male" },
      ageMode: { raw: "direct" },
      age: { raw: "9", unitId: "years" },
    });
    expect(refMode.metrics).toHaveLength(4);
    expect(refMode.tables).toHaveLength(1);
    expect(refMode.summaryLine).toContain("Retikülosit Referansı (CALIPER 2020 — Erkek, 9 yıl)");

    // 2) Hipoproliferatif anemi + birim dönüşümleri (IRF %, Hct L/L, Ret # 10¹²/L)
    const hypo = runTool("pediatric_reticulocyte", {
      sex: { raw: "male" },
      ageMode: { raw: "direct" },
      age: { raw: "8", unitId: "years" },
      retPct: { raw: "1,0" },
      retAbs: { raw: "0,03", unitId: "e12_l" }, // 30 ×10⁹/L
      irf: { raw: "50", unitId: "pct" }, // 0,50 oran
      hct: { raw: "0,24", unitId: "l_l" }, // %24
    });
    expect(hypo.tables).toHaveLength(2);
    expect(hypo.warnings.some((w) => w.id === "ret_rpi_hypoproliferative" && w.includeInCopy)).toBe(true);
    expect(hypo.warnings.some((w) => w.id === "ret_early_regeneration")).toBe(true);
    expect(formatClinicalCopySummary(hypo)).toContain("[UYARI: Anemide hipoproliferatif yanıt");

    // 3) Veri kalitesi uyuşmazlığı (includeInCopy: false)
    const mismatch = runTool("pediatric_reticulocyte", {
      sex: { raw: "male" },
      ageMode: { raw: "direct" },
      age: { raw: "8", unitId: "years" },
      retPct: { raw: "2,0" },
      retAbs: { raw: "10000", unitId: "per_ul" }, // 10 ×10⁹/L (beklenen 80)
      rbc: { raw: "4,0" },
    });
    const mmWarn = mismatch.warnings.find((w) => w.id === "ret_abs_pct_mismatch");
    expect(mmWarn).toBeDefined();
    expect(mmWarn?.includeInCopy).toBe(false);
    expect(formatClinicalCopySummary(mismatch)).not.toContain("Veri kalitesi uyarısı");

    // 4) Yenidoğan uyarısı (< 28 gün) ve ≥21 yaş doğrulama reddi
    const neo = runTool("pediatric_reticulocyte", {
      sex: { raw: "female" },
      ageMode: { raw: "direct" },
      age: { raw: "10", unitId: "days" },
    });
    expect(neo.warnings.some((w) => w.id === "ret_neonate_warning" && w.includeInCopy)).toBe(true);

    expectInvalid(tool, { sex: { raw: "male" }, ageMode: { raw: "direct" }, age: { raw: "21" } }, "age");
    expectInvalid(
      tool,
      {
        sex: { raw: "male" },
        ageMode: { raw: "dates" },
        birthDate: { raw: "2005-12-25" },
        examDate: { raw: "2026-12-25" },
      },
      "examDate"
    );
  });
});
