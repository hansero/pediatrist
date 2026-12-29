import { describe, expect, it } from "vitest";
import { BLOOD_GAS_REFERENCES, evaluateBloodGas, type BloodGasInput } from "@/lib/pediatrics/formulas/bloodGas";
import {
  calculateHhHco3,
  calculateHhPh,
  classifyNomogramRegion,
  generatePco2IsobarPoints,
  hPlusToPh,
  phToHPlus,
} from "@/lib/pediatrics/formulas/bloodGasNomogram";
import { getCalculatorById } from "@/lib/pediatrics/registry";
import type { RawInputValues } from "@/lib/pediatrics/types";

function baseInput(overrides: Partial<BloodGasInput> = {}): BloodGasInput {
  return {
    sampleType: "arterial",
    respDuration: "acute",
    ageGroup: "child",
    ph: 7.4,
    pco2: 40,
    hco3: 24,
    be: null,
    na: null,
    cl: null,
    k: null,
    ica: null,
    albumin: null,
    lactate: null,
    glucose: null,
    po2: null,
    so2: null,
    fio2: null,
    cohb: null,
    methb: null,
    ...overrides,
  };
}

function runTool(raw: RawInputValues) {
  const tool = getCalculatorById("blood_gas_analysis")!;
  const val = tool.validate(raw);
  if (!val.ok) {
    throw new Error(`Beklenmeyen doğrulama hatası: ${JSON.stringify(val)}`);
  }
  return tool.compute(val.canonical);
}

describe("Yonca Yaprağı (Arbus / DuBose) nomogram geometrisi ve Henderson-Hasselbalch", () => {
  it("Henderson-Hasselbalch ve [H⁺] dönüşümlerini doğru hesaplar", () => {
    expect(calculateHhHco3(7.4, 40)).toBeCloseTo(23.94, 1);
    expect(calculateHhPh(24, 40)).toBeCloseTo(7.401, 2);
    expect(phToHPlus(7.4)).toBeCloseTo(39.81, 1);
    expect(hPlusToPh(40)).toBeCloseTo(7.398, 2);
  });

  it("pCO₂ izobar eğrilerini sınırlar içinde üretir", () => {
    const iso40 = generatePco2IsobarPoints(40, 0.02);
    expect(iso40.length).toBeGreaterThan(20);
    expect(iso40[0].ph).toBeCloseTo(7.0, 2);
    expect(iso40[iso40.length - 1].hco3).toBeLessThanOrEqual(60.01);

    const iso120 = generatePco2IsobarPoints(120, 0.01);
    expect(iso120[iso120.length - 1].hco3).toBeCloseTo(60, 1);
  });

  it("7 klasik bölgeyi ve karma/bant-dışı bölgeyi kesin olarak sınıflar", () => {
    expect(classifyNomogramRegion(7.4, 24).regionId).toBe("normal");
    expect(classifyNomogramRegion(7.26, 26).regionId).toBe("acute_resp_acidosis");
    expect(classifyNomogramRegion(7.32, 35).regionId).toBe("chronic_resp_acidosis");
    expect(classifyNomogramRegion(7.28, 12).regionId).toBe("metabolic_acidosis");
    expect(classifyNomogramRegion(7.53, 44).regionId).toBe("metabolic_alkalosis");
    expect(classifyNomogramRegion(7.55, 21).regionId).toBe("acute_resp_alkalosis");
    expect(classifyNomogramRegion(7.46, 16.5).regionId).toBe("chronic_resp_alkalosis");
    // Ağır karma asidoz (pH 7.10, pCO₂ 60, HCO₃⁻ 18) → kesinlikle akut resp. asidoz değil, karma bölge!
    expect(classifyNomogramRegion(7.1, 18).regionId).toBe("mixed_or_borderline");
    // Grafik sınırı dışı
    expect(classifyNomogramRegion(6.92, 5).outOfBounds).toBe(true);
  });
});

describe("evaluateBloodGas — pediatrik klinik senaryolar", () => {
  it("normal ABG ve normal VBG'yi örnek türüne göre doğru sınıflar", () => {
    const abg = evaluateBloodGas(baseInput());
    expect(abg.primaryId).toBe("normal");
    expect(abg.flags.hhMismatch).toBe(false);

    // Rutin normal venöz kan gazı ABG sınırıyla yanlışlıkla respiratuvar asidoz sayılmamalı!
    const vbg = evaluateBloodGas(baseInput({ sampleType: "venous", ph: 7.34, pco2: 48, hco3: 26 }));
    expect(vbg.primaryId).toBe("normal");
    expect(vbg.phDir).toBe("normal");
    expect(vbg.pco2Dir).toBe("normal");
    expect(vbg.hco3Dir).toBe("normal");
  });

  it("DKA yüksek AG metabolik asidoz: Winters ±2, Düzeltilmiş HCO₃⁻, Katz Na⁺ ve kritik uyarılar", () => {
    // HCO3 = 10 → Winters beklenen pCO2 = 23 ± 2 (21–25). pCO2 = 23 → uygun kompansasyon.
    const dka = evaluateBloodGas(
      baseInput({
        ph: 7.26,
        pco2: 23,
        hco3: 10,
        na: 132,
        cl: 98,
        k: 5.1,
        glucose: 450,
        lactate: 2.5,
      })
    );
    expect(dka.primaryId).toBe("primary_met_acidosis");
    expect(dka.compensation?.status).toBe("appropriate");
    expect(dka.compensation?.expectedLow).toBeCloseTo(21, 1);
    expect(dka.compensation?.expectedHigh).toBeCloseTo(25, 1);
    expect(dka.anionGap?.rawAg).toBeCloseTo(24, 1);
    expect(dka.anionGap?.status).toBe("high");
    // Düzeltilmiş HCO3 = 10 + (24 - 12) = 22 → saf HAGMA
    expect(dka.delta?.correctedHco3).toBeCloseTo(22, 1);
    expect(dka.delta?.correctedHco3Status).toBe("pure_hagma");
    // Katz düzeltilmiş Na = 132 + 0.016 * 350 = 137.6
    expect(dka.correctedNa).toBeCloseTo(137.6, 1);
    expect(dka.flags.dkaPattern).toBe(true);
    expect(dka.flags.mildHyperlactatemia).toBe(true);

    // Aynı DKA'da pCO2 = 27 (> 25) → eski ±5 toleransının kaçırdığı erken solunum yorgunluğu yakalanır!
    const dkaFatigue = evaluateBloodGas(baseInput({ ph: 7.19, pco2: 27, hco3: 10 }));
    expect(dkaFatigue.compensation?.status).toBe("additional_resp_acidosis");
    expect(dkaFatigue.flags.severeAcidemia).toBe(true);
  });

  it("gizli yüksek AG metabolik asidoz + metabolik alkalozu (normal pH/HCO₃⁻) yakalar", () => {
    const occult = evaluateBloodGas(baseInput({ ph: 7.4, pco2: 40, hco3: 24, na: 140, cl: 92, albumin: 4.0 }));
    expect(occult.primaryId).toBe("normal");
    expect(occult.anionGap?.effectiveAg).toBeCloseTo(24, 1);
    expect(occult.flags.occultHagma).toBe(true);
    expect(occult.delta?.correctedHco3).toBeCloseTo(36, 1);
    expect(occult.delta?.correctedHco3Status).toBe("alkalosis_or_chronic_resp");
    // deltaHco3 = 0 olduğundan sıfıra bölme olmaz; deltaRatio null, correctedHco3 güvenle hesaplanır
    expect(occult.delta?.deltaRatio).toBeNull();
  });

  it("albümin düzeltmesi (Figge 1998) hipoalbüminemide gizli yüksek AG'yi ortaya çıkarır", () => {
    const hypoAlb = evaluateBloodGas(baseInput({ ph: 7.3, pco2: 31, hco3: 15, na: 138, cl: 112, albumin: 2.0 }));
    // Ham AG = 138 - (112 + 15) = 11 (normal görünür); Düzeltilmiş = 11 + 2.5*(4-2) = 16 (yüksek!)
    expect(hypoAlb.anionGap?.rawAg).toBeCloseTo(11, 1);
    expect(hypoAlb.anionGap?.correctedAg).toBeCloseTo(16, 1);
    expect(hypoAlb.anionGap?.status).toBe("high");
  });

  it("karma asidozda kompansasyon kuralı üst üste yazılmaz ve nomogram karma bölge döner", () => {
    const mixed = evaluateBloodGas(baseInput({ ph: 7.1, pco2: 60, hco3: 18 }));
    expect(mixed.primaryId).toBe("mixed_acidosis");
    expect(mixed.compensation).toBeNull();
    expect(mixed.nomogram.regionId).toBe("mixed_or_borderline");
  });

  it("akut ve kronik respiratuvar asidoz / alkaloz kompansasyonunu doğru hesaplar", () => {
    const acuteRespAcid = evaluateBloodGas(baseInput({ ph: 7.26, pco2: 60, hco3: 26, respDuration: "acute" }));
    expect(acuteRespAcid.primaryId).toBe("primary_resp_acidosis");
    expect(acuteRespAcid.compensation?.expectedValue).toBeCloseTo(26, 1);
    expect(acuteRespAcid.compensation?.status).toBe("appropriate");

    const chronicRespAcid = evaluateBloodGas(baseInput({ ph: 7.32, pco2: 70, hco3: 35, respDuration: "chronic" }));
    expect(chronicRespAcid.primaryId).toBe("primary_resp_acidosis");
    expect(chronicRespAcid.compensation?.expectedValue).toBeCloseTo(34.5, 1);
    expect(chronicRespAcid.compensation?.status).toBe("appropriate");

    const acuteRespAlk = evaluateBloodGas(baseInput({ ph: 7.55, pco2: 25, hco3: 21, respDuration: "acute" }));
    expect(acuteRespAlk.primaryId).toBe("primary_resp_alkalosis");
    expect(acuteRespAlk.compensation?.expectedValue).toBeCloseTo(21, 1);
    expect(acuteRespAlk.compensation?.status).toBe("appropriate");
  });

  it("ABG oksijenasyon (P/F ve A-a DO₂) hesaplar, VBG/CBG'de baskılar", () => {
    const abgOxy = evaluateBloodGas(baseInput({ po2: 80, fio2: 0.5 }));
    expect(abgOxy.oxygenation.pfRatio).toBeCloseTo(160, 0);
    expect(abgOxy.oxygenation.aaGradient).toBeGreaterThan(200);
    expect(abgOxy.flags.hypoxemiaPf).toBe(true);

    const vbgOxy = evaluateBloodGas(
      baseInput({ sampleType: "venous", ph: 7.35, pco2: 45, hco3: 25, po2: 42, fio2: 0.5 })
    );
    expect(vbgOxy.oxygenation.pfRatio).toBeNull();
    expect(vbgOxy.oxygenation.suppressedForNonArterial).toBe(true);
  });

  it("Henderson-Hasselbalch uyumsuzluğu, ikincil Stewart SIDa ve kritik dishemoglobinleri yakalar", () => {
    const badHh = evaluateBloodGas(baseInput({ ph: 7.4, pco2: 40, hco3: 14 }));
    expect(badHh.flags.hhMismatch).toBe(true);

    const stew = evaluateBloodGas(baseInput({ na: 140, cl: 108, k: 4.0, lactate: 5.0, cohb: 14, methb: 12 }));
    expect(stew.stewart?.sidA).toBeCloseTo(31, 1);
    expect(stew.stewart?.status).toBe("low");
    expect(stew.flags.severeHyperlactatemia).toBe(true);
    expect(stew.flags.criticalCohb).toBe(true);
    expect(stew.flags.criticalMethb).toBe(true);
  });
});

describe("blood_gas_analysis (GEN-06) araç sözleşmesi ve birim dönüşümleri", () => {
  it("ISPAD 2022 DKA eşiği (HCO₃⁻ < 18), CBG pO₂/sO₂ güvenilir değil satırı ve VBG kompansasyon uyarısı", () => {
    const ispadDka = evaluateBloodGas(
      baseInput({ sampleType: "venous", ph: 7.31, pco2: 32, hco3: 16, glucose: 350 })
    );
    expect(ispadDka.flags.dkaPattern).toBe(true);

    expect(BLOOD_GAS_REFERENCES.capillary.po2).toBeNull();
    expect(BLOOD_GAS_REFERENCES.capillary.so2).toBeNull();

    const cbgRes = runTool({
      sampleType: { raw: "capillary" },
      respDuration: { raw: "acute" },
      ageGroup: { raw: "child" },
      ph: { raw: "7,38" },
      pco2: { raw: "40", unitId: "mmhg" },
      hco3: { raw: "23" },
      po2: { raw: "55", unitId: "mmhg" },
      so2: { raw: "88" },
    });
    const extraTable = cbgRes.tables?.[1];
    expect(extraTable?.rows).toContainEqual([
      "pO₂ (CBG)",
      "55,0 mmHg",
      "Güvenilir değil",
      "Güvenilir değil (ABG / SpO₂ kullanın)",
    ]);
    expect(extraTable?.rows).toContainEqual([
      "sO₂ (CBG)",
      "%88,0",
      "Güvenilir değil",
      "Güvenilir değil (ABG / SpO₂ kullanın)",
    ]);

    const vbgComp = runTool({
      sampleType: { raw: "venous" },
      respDuration: { raw: "acute" },
      ageGroup: { raw: "child" },
      ph: { raw: "7,25" },
      pco2: { raw: "38", unitId: "mmhg" },
      hco3: { raw: "16" },
    });
    expect(vbgComp.metrics.find((m) => m.id === "compensation")?.label).toBe("Beklenen Kompansasyon (ABG eşiği)");
    expect(vbgComp.warnings.find((w) => w.id === "bg_non_arterial_note")?.severity).toBe("warning");
  });

  it("kPa, mmol/L glukoz, g/L albümin, % FiO₂ dönüşümlerini ve vektörize Yonca Yaprağı çıktısını üretir", () => {
    const res = runTool({
      sampleType: { raw: "arterial" },
      respDuration: { raw: "acute" },
      ageGroup: { raw: "neonate" },
      ph: { raw: "7,28" },
      pco2: { raw: "3,46", unitId: "kpa" }, // ~26.0 mmHg
      hco3: { raw: "12" },
      be: { raw: "-13,5" },
      na: { raw: "136" },
      cl: { raw: "100" },
      k: { raw: "4,5" },
      albumin: { raw: "40", unitId: "g_l" }, // 4.0 g/dL
      lactate: { raw: "2,4", unitId: "mmol_l" },
      glucose: { raw: "15", unitId: "mmol_l" }, // ~270 mg/dL
      po2: { raw: "90", unitId: "mmhg" },
      fio2: { raw: "21", unitId: "pct" },
    });

    expect(res.visuals).toHaveLength(1);
    expect(res.visuals?.[0].kind).toBe("acidBaseNomogram");
    if (res.visuals?.[0].kind === "acidBaseNomogram") {
      expect(res.visuals[0].regionId).toBe("metabolic_acidosis");
      expect(res.visuals[0].hhMismatch).toBe(false);
    }
    expect(res.warnings.some((w) => w.id === "bg_neonate_note")).toBe(true);
    expect(res.warnings.some((w) => w.id === "bg_dka_pattern")).toBe(true);
    expect(res.tables?.some((t) => t.rows.some((r) => r[0].includes("Stewart SID")))).toBe(true);
    expect(res.metrics[0].valueText).toBe("pH 7,280");
    expect(res.summaryLine).toContain("Kan Gazı (ABG): pH 7,280");
    expect(res.summaryLine).toContain("Laktat 2,40");
    expect(res.summaryLine).toContain("Na⁺ 136,0");
    expect(res.summaryLine).toContain("K⁺ 4,50");
    expect(res.summaryLine).toContain("pO₂ 90,0");
    expect(res.summaryLine).toContain("Metabolik Asidoz");
  });
});
