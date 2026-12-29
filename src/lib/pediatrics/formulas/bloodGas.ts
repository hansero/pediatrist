import type { Tone } from "@/components/ui/cx";
import {
  calculateHhHco3,
  calculateHhPh,
  classifyNomogramRegion,
  phToHPlus,
  type NomogramRegionMatch,
} from "./bloodGasNomogram";

const EPS = 1e-9;

export type BloodGasSampleType = "arterial" | "venous" | "capillary";
export type BloodGasRespDuration = "acute" | "chronic";
export type BloodGasAgeGroup = "neonate" | "infant" | "child";

export interface BloodGasReferenceRange {
  sampleType: BloodGasSampleType;
  label: string;
  shortLabel: string;
  ph: readonly [number, number];
  pco2: readonly [number, number];
  hco3: readonly [number, number];
  be: readonly [number, number];
  po2: readonly [number, number] | null;
  so2: readonly [number, number] | null;
  lactate: readonly [number, number];
}

/**
 * Pediatrik kan gazı referans aralıkları (Prof. Dr. Mehmet Boşnak, Çocuk Yoğun Bakım Protokolleri 2024
 * ve standart pediatrik ABG/VBG/CBG korelasyon literatürü).
 * Not: Arteriyel HCO₃⁻ için uluslararası asit-baz konsensüsü ve nomogram merkezi olan 22–26 mmol/L kullanılır.
 */
export const BLOOD_GAS_REFERENCES: Record<BloodGasSampleType, BloodGasReferenceRange> = {
  arterial: {
    sampleType: "arterial",
    label: "Arteriyel (ABG)",
    shortLabel: "ABG",
    ph: [7.35, 7.45],
    pco2: [35, 45],
    hco3: [22, 26],
    be: [-2, 2],
    po2: [75, 100],
    so2: [95, 100],
    lactate: [0.5, 1.6],
  },
  venous: {
    sampleType: "venous",
    label: "Venöz (VBG)",
    shortLabel: "VBG",
    ph: [7.32, 7.42],
    pco2: [41, 51],
    hco3: [24, 30],
    be: [-3, 3],
    po2: [40, 50],
    so2: [60, 80],
    lactate: [0.5, 2.2],
  },
  capillary: {
    sampleType: "capillary",
    label: "Kapiller (CBG)",
    shortLabel: "CBG",
    ph: [7.35, 7.45],
    pco2: [35, 45],
    hco3: [22, 26],
    be: [-2, 2],
    po2: null,
    so2: null,
    lactate: [0.5, 2.2],
  },
};

export type BloodGasParamDirection = "low" | "normal" | "high";

export type PrimaryDisorderId =
  | "normal"
  | "primary_resp_acidosis"
  | "primary_met_acidosis"
  | "mixed_acidosis"
  | "primary_resp_alkalosis"
  | "primary_met_alkalosis"
  | "mixed_alkalosis"
  | "normal_ph_possible_mixed"
  | "indeterminate";

export type CompensationMatchStatus =
  | "appropriate"
  | "additional_resp_acidosis"
  | "additional_resp_alkalosis"
  | "additional_met_alkalosis"
  | "additional_met_acidosis";

export interface BloodGasCompensationResult {
  ruleName: string;
  formulaText: string;
  targetParam: "pco2" | "hco3";
  expectedValue: number;
  expectedLow: number;
  expectedHigh: number;
  actualValue: number;
  unit: "mmHg" | "mmol/L";
  status: CompensationMatchStatus;
  interpretation: string;
  tone: Tone;
}

export interface BloodGasAnionGapResult {
  rawAg: number;
  correctedAg: number | null;
  effectiveAg: number;
  status: "high" | "normal" | "low";
  label: string;
  differentialHint: string;
  occultHagma: boolean;
}

export interface BloodGasDeltaResult {
  deltaAg: number;
  deltaHco3: number;
  correctedHco3: number;
  correctedHco3Status: "nagma_component" | "pure_hagma" | "alkalosis_or_chronic_resp";
  correctedHco3Interpretation: string;
  deltaRatio: number | null;
  deltaRatioInterpretation: string | null;
}

export interface BloodGasOxygenationResult {
  pfRatio: number | null;
  pfCategory: string | null;
  pfTone: Tone | null;
  pAO2: number | null;
  aaGradient: number | null;
  respiratoryIndex: number | null;
  suppressedForNonArterial: boolean;
}

export interface BloodGasStewartResult {
  sidA: number;
  includesIonizedCa: boolean;
  status: "low" | "normal" | "high";
  interpretation: string;
}

export interface BloodGasInput {
  sampleType: BloodGasSampleType;
  respDuration: BloodGasRespDuration;
  ageGroup: BloodGasAgeGroup;
  ph: number;
  pco2: number; // mmHg
  hco3: number; // mmol/L
  be: number | null; // mmol/L
  na: number | null; // mmol/L
  cl: number | null; // mmol/L
  k: number | null; // mmol/L
  ica: number | null; // mmol/L
  albumin: number | null; // g/dL
  lactate: number | null; // mmol/L
  glucose: number | null; // mg/dL
  po2: number | null; // mmHg
  so2: number | null; // %
  fio2: number | null; // fraction 0.21..1.0
  cohb: number | null; // %
  methb: number | null; // %
}

export interface BloodGasFlags {
  hhMismatch: boolean;
  severeAcidemia: boolean;
  severeAlkalemia: boolean;
  severeHypercapnia: boolean;
  severeHypocapnia: boolean;
  severeHyperlactatemia: boolean;
  mildHyperlactatemia: boolean;
  criticalHypokalemia: boolean;
  criticalHyperkalemia: boolean;
  criticalHyponatremia: boolean;
  criticalHypernatremia: boolean;
  criticalHypoglycemia: boolean;
  dkaPattern: boolean;
  criticalHypocalcemia: boolean;
  criticalCohb: boolean;
  criticalMethb: boolean;
  hypoxemiaPf: boolean;
  severeHypoxemiaPf: boolean;
  occultHagma: boolean;
  normalPhMixedSuspicion: boolean;
}

export interface BloodGasOutput {
  ref: BloodGasReferenceRange;
  hPlusNmol: number;
  hhHco3: number;
  hhPh: number;
  hhHco3Diff: number;
  hhPhDiff: number;
  phDir: BloodGasParamDirection;
  pco2Dir: BloodGasParamDirection;
  hco3Dir: BloodGasParamDirection;
  acidBaseState: "asidemi" | "alkalemi" | "normal";
  primaryId: PrimaryDisorderId;
  primaryLabel: string;
  primaryTone: Tone;
  compensation: BloodGasCompensationResult | null;
  anionGap: BloodGasAnionGapResult | null;
  delta: BloodGasDeltaResult | null;
  correctedNa: number | null;
  oxygenation: BloodGasOxygenationResult;
  stewart: BloodGasStewartResult | null;
  nomogram: NomogramRegionMatch;
  flags: BloodGasFlags;
}

function classifyRange(value: number, range: readonly [number, number]): BloodGasParamDirection {
  if (value < range[0] - EPS) return "low";
  if (value > range[1] + EPS) return "high";
  return "normal";
}

/**
 * 7 adımlı deterministik pediatrik kan gazı değerlendirme motoru.
 */
export function evaluateBloodGas(input: BloodGasInput): BloodGasOutput {
  const ref = BLOOD_GAS_REFERENCES[input.sampleType];
  const { ph, pco2, hco3 } = input;

  // 1) Henderson-Hasselbalch iç tutarlılık
  const hPlusNmol = phToHPlus(ph);
  const hhHco3 = calculateHhHco3(ph, pco2);
  const hhPh = calculateHhPh(hco3, pco2);
  const hhHco3Diff = Math.abs(hco3 - hhHco3);
  const hhPhDiff = Math.abs(ph - hhPh);
  const hhMismatch = hhHco3Diff > 2.5 + EPS || hhPhDiff > 0.04 + EPS;

  // 2) Örnek türüne duyarlı yön ve primer bozukluk sınıflaması
  const phDir = classifyRange(ph, ref.ph);
  const pco2Dir = classifyRange(pco2, ref.pco2);
  const hco3Dir = classifyRange(hco3, ref.hco3);

  const acidBaseState: "asidemi" | "alkalemi" | "normal" =
    phDir === "low" ? "asidemi" : phDir === "high" ? "alkalemi" : "normal";

  let primaryId: PrimaryDisorderId = "indeterminate";
  let primaryLabel = "Belirsiz asit-baz paterni";
  let primaryTone: Tone = "warning";

  if (acidBaseState === "asidemi") {
    if (pco2Dir === "high" && hco3Dir === "low") {
      primaryId = "mixed_acidosis";
      primaryLabel = "Karma asidoz (Respiratuvar + Metabolik asidoz)";
      primaryTone = "critical";
    } else if (pco2Dir === "high") {
      primaryId = "primary_resp_acidosis";
      primaryLabel = "Primer respiratuvar asidoz";
      primaryTone = "warning";
    } else if (hco3Dir === "low") {
      primaryId = "primary_met_acidosis";
      primaryLabel = "Primer metabolik asidoz";
      primaryTone = "warning";
    } else {
      primaryId = "indeterminate";
      primaryLabel = "Asidemi (sınırda pCO₂ / HCO₃⁻ — klinik korelasyon gerekir)";
      primaryTone = "warning";
    }
  } else if (acidBaseState === "alkalemi") {
    if (pco2Dir === "low" && hco3Dir === "high") {
      primaryId = "mixed_alkalosis";
      primaryLabel = "Karma alkaloz (Respiratuvar + Metabolik alkaloz)";
      primaryTone = "critical";
    } else if (pco2Dir === "low") {
      primaryId = "primary_resp_alkalosis";
      primaryLabel = "Primer respiratuvar alkaloz";
      primaryTone = "warning";
    } else if (hco3Dir === "high") {
      primaryId = "primary_met_alkalosis";
      primaryLabel = "Primer metabolik alkaloz";
      primaryTone = "warning";
    } else {
      primaryId = "indeterminate";
      primaryLabel = "Alkalemi (sınırda pCO₂ / HCO₃⁻ — klinik korelasyon gerekir)";
      primaryTone = "warning";
    }
  } else {
    // pH normal aralıkta
    if (pco2Dir === "normal" && hco3Dir === "normal") {
      primaryId = "normal";
      primaryLabel = `Normal ${ref.shortLabel} asit-baz dengesi`;
      primaryTone = "success";
    } else if (pco2Dir === "high" && hco3Dir === "high") {
      primaryId = "normal_ph_possible_mixed";
      primaryLabel = "Normal pH ile yüksek pCO₂ ve HCO₃⁻ (karma bozukluk veya kronik kompansasyon)";
      primaryTone = "warning";
    } else if (pco2Dir === "low" && hco3Dir === "low") {
      primaryId = "normal_ph_possible_mixed";
      primaryLabel = "Normal pH ile düşük pCO₂ ve HCO₃⁻ (karma bozukluk veya kronik respiratuvar alkaloz)";
      primaryTone = "warning";
    } else {
      primaryId = "normal_ph_possible_mixed";
      primaryLabel = "Normal pH ile anormal pCO₂ / HCO₃⁻ (olası karma asit-baz bozukluğu)";
      primaryTone = "warning";
    }
  }

  // 3) Kompansasyon analizi (yalnızca tekil primer bozukluklarda; karma bozuklukta üst üste yazılmaz!)
  let compensation: BloodGasCompensationResult | null = null;
  const TOL = 2.0;

  if (primaryId === "primary_met_acidosis") {
    const expected = 1.5 * hco3 + 8;
    const low = expected - TOL;
    const high = expected + TOL;
    let status: CompensationMatchStatus = "appropriate";
    let interpretation = "Uygun solunumsal kompansasyon (saf metabolik asidoz ile uyumlu)";
    let tone: Tone = "success";
    if (pco2 > high + EPS) {
      status = "additional_resp_acidosis";
      interpretation = "pCO₂ beklenenden yüksek — eşlik eden respiratuvar asidoz (yetersiz solunumsal kompansasyon)";
      tone = "critical";
    } else if (pco2 < low - EPS) {
      status = "additional_resp_alkalosis";
      interpretation = "pCO₂ beklenenden düşük — eşlik eden primer respiratuvar alkaloz";
      tone = "warning";
    }
    compensation = {
      ruleName: "Winters formülü (Metabolik Asidoz)",
      formulaText: "Beklenen pCO₂ = 1,5 × HCO₃⁻ + 8 ± 2 mmHg",
      targetParam: "pco2",
      expectedValue: expected,
      expectedLow: low,
      expectedHigh: high,
      actualValue: pco2,
      unit: "mmHg",
      status,
      interpretation,
      tone,
    };
  } else if (primaryId === "primary_met_alkalosis") {
    const expected = 0.7 * (hco3 - 24) + 40;
    const low = expected - TOL;
    const high = expected + TOL;
    let status: CompensationMatchStatus = "appropriate";
    let interpretation = "Uygun solunumsal kompansasyon (saf metabolik alkaloz ile uyumlu)";
    let tone: Tone = "success";
    if (pco2 > high + EPS) {
      status = "additional_resp_acidosis";
      interpretation = "pCO₂ beklenenden yüksek — eşlik eden respiratuvar asidoz";
      tone = "warning";
    } else if (pco2 < low - EPS) {
      status = "additional_resp_alkalosis";
      interpretation = "pCO₂ beklenenden düşük — eşlik eden respiratuvar alkaloz";
      tone = "warning";
    }
    compensation = {
      ruleName: "Metabolik Alkaloz Kompansasyonu",
      formulaText: "Beklenen pCO₂ = 0,7 × (HCO₃⁻ − 24) + 40 ± 2 mmHg",
      targetParam: "pco2",
      expectedValue: expected,
      expectedLow: low,
      expectedHigh: high,
      actualValue: pco2,
      unit: "mmHg",
      status,
      interpretation,
      tone,
    };
  } else if (primaryId === "primary_resp_acidosis") {
    const isChronic = input.respDuration === "chronic";
    const factor = isChronic ? 3.5 : 1.0;
    const deltaPco2Steps = (pco2 - 40) / 10;
    const expected = 24 + factor * deltaPco2Steps;
    const low = expected - TOL;
    const high = expected + TOL;
    let status: CompensationMatchStatus = "appropriate";
    let interpretation = `Uygun ${isChronic ? "kronik renal" : "akut tamponlama"} kompansasyonu`;
    let tone: Tone = "success";
    if (hco3 > high + EPS) {
      status = "additional_met_alkalosis";
      interpretation = isChronic
        ? "HCO₃⁻ beklenenden yüksek — eşlik eden metabolik alkaloz"
        : "HCO₃⁻ akut beklentiden yüksek — kronik respiratuvar süreç veya eşlik eden metabolik alkaloz";
      tone = "warning";
    } else if (hco3 < low - EPS) {
      status = "additional_met_acidosis";
      interpretation = "HCO₃⁻ beklenenden düşük — eşlik eden metabolik asidoz";
      tone = "critical";
    }
    compensation = {
      ruleName: `Respiratuvar Asidoz (${isChronic ? "Kronik" : "Akut"})`,
      formulaText: `Beklenen HCO₃⁻ = 24 + ${isChronic ? "3,5" : "1,0"} × (pCO₂ − 40) / 10 ± 2 mmol/L`,
      targetParam: "hco3",
      expectedValue: expected,
      expectedLow: low,
      expectedHigh: high,
      actualValue: hco3,
      unit: "mmol/L",
      status,
      interpretation,
      tone,
    };
  } else if (primaryId === "primary_resp_alkalosis") {
    const isChronic = input.respDuration === "chronic";
    const factor = isChronic ? 5.0 : 2.0;
    const deltaPco2Steps = (40 - pco2) / 10;
    const expected = 24 - factor * deltaPco2Steps;
    const low = expected - TOL;
    const high = expected + TOL;
    let status: CompensationMatchStatus = "appropriate";
    let interpretation = `Uygun ${isChronic ? "kronik renal" : "akut"} kompansasyon`;
    let tone: Tone = "success";
    if (hco3 > high + EPS) {
      status = "additional_met_alkalosis";
      interpretation = "HCO₃⁻ beklenenden yüksek — eşlik eden metabolik alkaloz";
      tone = "warning";
    } else if (hco3 < low - EPS) {
      status = "additional_met_acidosis";
      interpretation = isChronic
        ? "HCO₃⁻ beklenenden düşük — eşlik eden metabolik asidoz"
        : "HCO₃⁻ akut beklentiden düşük — kronik süreç veya eşlik eden metabolik asidoz";
      tone = "warning";
    }
    compensation = {
      ruleName: `Respiratuvar Alkaloz (${isChronic ? "Kronik" : "Akut"})`,
      formulaText: `Beklenen HCO₃⁻ = 24 − ${isChronic ? "5,0" : "2,0"} × (40 − pCO₂) / 10 ± 2 mmol/L`,
      targetParam: "hco3",
      expectedValue: expected,
      expectedLow: low,
      expectedHigh: high,
      actualValue: hco3,
      unit: "mmol/L",
      status,
      interpretation,
      tone,
    };
  }

  // 4) Anyon Gap + Albümin düzeltmesi (Figge 1998) — pH'tan bağımsız her zaman hesaplanır
  let anionGap: BloodGasAnionGapResult | null = null;
  if (input.na !== null && input.cl !== null) {
    const rawAg = input.na - (input.cl + hco3);
    const correctedAg = input.albumin !== null ? rawAg + 2.5 * (4.0 - input.albumin) : null;
    const effectiveAg = correctedAg ?? rawAg;

    let status: "high" | "normal" | "low" = "normal";
    let label = "Normal Anyon Gap (8–12 mEq/L)";
    let differentialHint =
      "Metabolik asidoz eşlik ediyorsa hiperkloremik (NAGMA) nedenler: ishal, RTA, aşırı %0,9 NaCl infüzyonu, üreterointestinal diversiyon.";

    if (effectiveAg > 12 + EPS) {
      status = "high";
      label = "Yüksek Anyon Gap (> 12 mEq/L)";
      differentialHint =
        "MUDPILES / GOLDMARK: DKA, laktik asidoz, üremi, salisilat, metanol/etilen glikol, parasetamol (piroglutamik asit), doğumsal metabolizma hastalıkları.";
    } else if (effectiveAg < 8 - EPS) {
      status = "low";
      label = "Düşük Anyon Gap (< 8 mEq/L)";
      differentialHint =
        "Hipoalbüminemi (albümin girilmediyse düzeltin), hiperkalsemi/hiperkalemi, paraproteinemi veya elektrolit ölçüm hatası açısından kontrol edin.";
    }

    const occultHagma = status === "high" && primaryId !== "primary_met_acidosis" && primaryId !== "mixed_acidosis";

    anionGap = {
      rawAg,
      correctedAg,
      effectiveAg,
      status,
      label,
      differentialHint,
      occultHagma,
    };
  }

  // 5) Delta Analizi (Yüksek AG > 12 ise): Düzeltilmiş HCO₃⁻ + Delta Oranı
  let delta: BloodGasDeltaResult | null = null;
  if (anionGap && anionGap.effectiveAg > 12 + EPS) {
    const deltaAg = anionGap.effectiveAg - 12;
    const deltaHco3 = 24 - hco3;
    const correctedHco3 = hco3 + deltaAg;

    let correctedHco3Status: BloodGasDeltaResult["correctedHco3Status"] = "pure_hagma";
    let correctedHco3Interpretation = "Saf yüksek AG metabolik asidoz ile uyumlu (22–26 mmol/L)";
    if (correctedHco3 < 22 - EPS) {
      correctedHco3Status = "nagma_component";
      correctedHco3Interpretation = "Eşlik eden normal AG (hiperkloremik) metabolik asidoz bileşeni (< 22 mmol/L)";
    } else if (correctedHco3 > 26 + EPS) {
      correctedHco3Status = "alkalosis_or_chronic_resp";
      correctedHco3Interpretation = "Eşlik eden metabolik alkaloz veya kronik respiratuvar asidoz (> 26 mmol/L)";
    }

    let deltaRatio: number | null = null;
    let deltaRatioInterpretation: string | null = null;
    if (Math.abs(deltaHco3) >= 2 - EPS) {
      deltaRatio = deltaAg / deltaHco3;
      if (deltaRatio < 0) {
        deltaRatioInterpretation =
          "Oran negatif (HCO₃⁻ > 24): eşlik eden belirgin metabolik alkaloz / kronik resp. asidoz";
      } else if (deltaRatio < 1.0 - EPS) {
        deltaRatioInterpretation = "< 1,0: Eşlik eden hiperkloremik (normal AG) metabolik asidoz";
      } else if (deltaRatio > 2.0 + EPS) {
        deltaRatioInterpretation = "> 2,0: Eşlik eden metabolik alkaloz veya kronik respiratuvar asidoz";
      } else {
        deltaRatioInterpretation = "1,0–2,0: Saf yüksek AG metabolik asidoz ile uyumlu";
      }
    }

    delta = {
      deltaAg,
      deltaHco3,
      correctedHco3,
      correctedHco3Status,
      correctedHco3Interpretation,
      deltaRatio,
      deltaRatioInterpretation,
    };
  }

  // 6) Glukoz-düzeltilmiş Na⁺ (Katz 1973, Glukoz > 200 mg/dL)
  const correctedNa =
    input.na !== null && input.glucose !== null && input.glucose > 200 + EPS
      ? input.na + 0.016 * (input.glucose - 100)
      : null;

  // 7) Oksijenasyon (yalnızca Arteriyel örnekte geçerli)
  let oxygenation: BloodGasOxygenationResult = {
    pfRatio: null,
    pfCategory: null,
    pfTone: null,
    pAO2: null,
    aaGradient: null,
    respiratoryIndex: null,
    suppressedForNonArterial: input.sampleType !== "arterial" && (input.po2 !== null || input.fio2 !== null),
  };

  if (input.sampleType === "arterial" && input.po2 !== null && input.fio2 !== null && input.fio2 > 0) {
    const pfRatio = input.po2 / input.fio2;
    let pfCategory = "Normal oksijenasyon (≥ 300)";
    let pfTone: Tone = "success";
    if (pfRatio < 100) {
      pfCategory = "Ağır hipoksemi / PARDS aralığı (< 100)";
      pfTone = "critical";
    } else if (pfRatio < 200) {
      pfCategory = "Orta hipoksemi (100–199)";
      pfTone = "warning";
    } else if (pfRatio < 300) {
      pfCategory = "Hafif hipoksemi (200–299)";
      pfTone = "warning";
    }

    // Deniz seviyesi (PB = 760 mmHg, PH2O = 47 mmHg, RQ = 0,8)
    const pAO2 = (760 - 47) * input.fio2 - pco2 / 0.8;
    const aaGradient = pAO2 - input.po2;
    const respiratoryIndex = input.po2 > 0 ? aaGradient / input.po2 : null;

    oxygenation = {
      pfRatio,
      pfCategory,
      pfTone,
      pAO2,
      aaGradient,
      respiratoryIndex,
      suppressedForNonArterial: false,
    };
  }

  // 8) Basitleştirilmiş Stewart (SIDa) — yalnızca Na, Cl, K ve Laktat tamamı girildiyse (ikincil satır)
  let stewart: BloodGasStewartResult | null = null;
  if (input.na !== null && input.cl !== null && input.k !== null && input.lactate !== null) {
    const includesIonizedCa = input.ica !== null;
    const sidA = input.na + input.k + (includesIonizedCa ? 2 * input.ica! : 0) - (input.cl + input.lactate);
    const lowCut = includesIonizedCa ? 40 : 38;
    const highCut = includesIonizedCa ? 46 : 44;
    let status: "low" | "normal" | "high" = "normal";
    let interpretation = `Normal aralık (${lowCut}–${highCut} mEq/L)`;
    if (sidA < lowCut - EPS) {
      status = "low";
      interpretation = "Düşük SIDₐ → metabolik asidoz eğilimi";
    } else if (sidA > highCut + EPS) {
      status = "high";
      interpretation = "Yüksek SIDₐ → metabolik alkaloz eğilimi";
    }
    stewart = { sidA, includesIonizedCa, status, interpretation };
  }

  // 9) Yonca Yaprağı (Arbus/DuBose) geometrik bölge sınıflaması
  const nomogram = classifyNomogramRegion(ph, hco3);

  // 10) Klinik güvenlik bayrakları
  const hypercapniaCut = input.sampleType === "venous" ? 65 : 60;
  const flags: BloodGasFlags = {
    hhMismatch,
    severeAcidemia: ph < 7.2 - EPS,
    severeAlkalemia: ph > 7.6 + EPS,
    severeHypercapnia: pco2 > hypercapniaCut + EPS,
    severeHypocapnia: pco2 < 20 - EPS,
    severeHyperlactatemia: input.lactate !== null && input.lactate >= 4.0 - EPS,
    mildHyperlactatemia: input.lactate !== null && input.lactate >= 2.0 - EPS && input.lactate < 4.0 - EPS,
    criticalHypokalemia: input.k !== null && input.k < 2.5 - EPS,
    criticalHyperkalemia: input.k !== null && input.k > 6.5 + EPS,
    criticalHyponatremia: input.na !== null && input.na < 125 - EPS,
    criticalHypernatremia: input.na !== null && input.na > 155 + EPS,
    criticalHypoglycemia: input.glucose !== null && input.glucose < 50 - EPS,
    dkaPattern: input.glucose !== null && input.glucose >= 200 - EPS && (ph < 7.3 - EPS || hco3 < 18 - EPS),
    criticalHypocalcemia: input.ica !== null && input.ica < 0.9 - EPS,
    criticalCohb: input.cohb !== null && input.cohb >= 10 - EPS,
    criticalMethb: input.methb !== null && input.methb >= 10 - EPS,
    hypoxemiaPf: oxygenation.pfRatio !== null && oxygenation.pfRatio < 300 - EPS,
    severeHypoxemiaPf: oxygenation.pfRatio !== null && oxygenation.pfRatio < 100 - EPS,
    occultHagma: anionGap?.occultHagma ?? false,
    normalPhMixedSuspicion: primaryId === "normal_ph_possible_mixed",
  };

  return {
    ref,
    hPlusNmol,
    hhHco3,
    hhPh,
    hhHco3Diff,
    hhPhDiff,
    phDir,
    pco2Dir,
    hco3Dir,
    acidBaseState,
    primaryId,
    primaryLabel,
    primaryTone,
    compensation,
    anionGap,
    delta,
    correctedNa,
    oxygenation,
    stewart,
    nomogram,
    flags,
  };
}
