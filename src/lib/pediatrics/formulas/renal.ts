import type { Tone } from "@/components/ui/cx";

export type KdigoGfrStage = "G1" | "G2" | "G3a" | "G3b" | "G4" | "G5";
export type PediatricSex = "male" | "female";

export interface CkidU25Output {
  kCreatinine: number;
  egfrCreatinine: number;
  kCystatin: number | null;
  egfrCystatin: number | null;
  egfrCombined: number | null;
  /** Sistatin C girildiyse birleşik ortalama (`(eGFR_kr + eGFR_sis) / 2`), aksi halde `egfrCreatinine`. */
  primaryEgfr: number;
}

export interface KdigoClassification {
  stage: KdigoGfrStage;
  label: string;
  tone: Tone;
  description: string;
}

/**
 * Bedside Schwartz (2009) eGFR formülü: `(0,413 × Boy_cm) / Serum Kreatinin_mg/dL`.
 */
export function bedsideSchwartzEgfr(heightCm: number, creatinineMgDl: number): { egfr: number } {
  return {
    egfr: (0.413 * heightCm) / creatinineMgDl,
  };
}

/**
 * CKiD U25 (Pierce et al., 2021) yaş ve cinsiyete bağlı kreatinin katsayısı (`K_kr`, boy metre cinsinden).
 * - Erkek: `< 12 yaş` `39,0 × 1,008^(yaş−12)`, `12–<18 yaş` `39,0 × 1,045^(yaş−12)`, `18–25 yaş` `50,8`
 * - Kız:   `< 12 yaş` `36,1 × 1,008^(yaş−12)`, `12–<18 yaş` `36,1 × 1,023^(yaş−12)`, `18–25 yaş` `41,4`
 */
export function ckidU25CreatinineK(sex: PediatricSex, ageYears: number): number {
  if (sex === "male") {
    if (ageYears < 12) return 39.0 * 1.008 ** (ageYears - 12);
    if (ageYears < 18) return 39.0 * 1.045 ** (ageYears - 12);
    return 50.8;
  }
  if (ageYears < 12) return 36.1 * 1.008 ** (ageYears - 12);
  if (ageYears < 18) return 36.1 * 1.023 ** (ageYears - 12);
  return 41.4;
}

/**
 * CKiD U25 (Pierce et al., 2021) yaş ve cinsiyete bağlı sistatin C katsayısı (`K_sis`).
 * - Erkek: `< 15 yaş` `87,2 × 1,011^(yaş−15)`, `15–<18 yaş` `87,2 × 0,960^(yaş−15)`, `18–25 yaş` `77,1`
 * - Kız:   `< 12 yaş` `79,9 × 1,004^(yaş−12)`, `12–<18 yaş` `79,9 × 0,974^(yaş−12)`, `18–25 yaş` `68,3`
 */
export function ckidU25CystatinK(sex: PediatricSex, ageYears: number): number {
  if (sex === "male") {
    if (ageYears < 15) return 87.2 * 1.011 ** (ageYears - 15);
    if (ageYears < 18) return 87.2 * 0.96 ** (ageYears - 15);
    return 77.1;
  }
  if (ageYears < 12) return 79.9 * 1.004 ** (ageYears - 12);
  if (ageYears < 18) return 79.9 * 0.974 ** (ageYears - 12);
  return 68.3;
}

/**
 * CKiD U25 (Pierce et al., 2021) eGFR hesaplayıcısı:
 * - `eGFR_kr = K_kr × (Boy_m / Serum Kreatinin_mg/dL)`
 * - İsteğe bağlı `eGFR_sis = K_sis / Sistatin C_mg/L`
 * - Her ikisi mevcutsa birleşik ortalama `eGFR_kr-sis = (eGFR_kr + eGFR_sis) / 2`
 */
export function ckidU25Egfr(params: {
  sex: PediatricSex;
  ageYears: number;
  heightCm: number;
  creatinineMgDl: number;
  cystatinCMgL?: number | null;
}): CkidU25Output {
  const kCreatinine = ckidU25CreatinineK(params.sex, params.ageYears);
  const heightM = params.heightCm / 100;
  const egfrCreatinine = (kCreatinine * heightM) / params.creatinineMgDl;

  if (params.cystatinCMgL != null) {
    const kCystatin = ckidU25CystatinK(params.sex, params.ageYears);
    const egfrCystatin = kCystatin / params.cystatinCMgL;
    const egfrCombined = (egfrCreatinine + egfrCystatin) / 2;
    return {
      kCreatinine,
      egfrCreatinine,
      kCystatin,
      egfrCystatin,
      egfrCombined,
      primaryEgfr: egfrCombined,
    };
  }

  return {
    kCreatinine,
    egfrCreatinine,
    kCystatin: null,
    egfrCystatin: null,
    egfrCombined: null,
    primaryEgfr: egfrCreatinine,
  };
}

/**
 * KDIGO 2024 GFH evrelemesi (G1–G5).
 */
export function classifyKdigoGfr(egfr: number): KdigoClassification {
  if (egfr >= 90) {
    return {
      stage: "G1",
      label: "Normal veya yüksek",
      tone: "success",
      description: "Normal veya yüksek glomerüler filtrasyon hızı (≥ 90 mL/dk/1,73 m²).",
    };
  }
  if (egfr >= 60) {
    return {
      stage: "G2",
      label: "Hafif azalmış",
      tone: "info",
      description: "Hafif azalmış glomerüler filtrasyon hızı (60–89 mL/dk/1,73 m²).",
    };
  }
  if (egfr >= 45) {
    return {
      stage: "G3a",
      label: "Hafif-orta azalmış",
      tone: "warning",
      description:
        "Hafif-orta düzeyde azalmış GFH (45–59 mL/dk/1,73 m²); böbrekten atılan ilaçlarda doz ayarı gerekir.",
    };
  }
  if (egfr >= 30) {
    return {
      stage: "G3b",
      label: "Orta-ağır azalmış",
      tone: "warning",
      description: "Orta-ağır düzeyde azalmış GFH (30–44 mL/dk/1,73 m²); böbrekten atılan ilaçlarda doz ayarı gerekir.",
    };
  }
  if (egfr >= 15) {
    return {
      stage: "G4",
      label: "Ağır azalmış",
      tone: "warning",
      description: "Ağır azalmış GFH (15–29 mL/dk/1,73 m²); pediatrik nefroloji izlemi ve sıkı doz ayarı gerekir.",
    };
  }
  return {
    stage: "G5",
    label: "Böbrek yetmezliği",
    tone: "critical",
    description: "Böbrek yetmezliği düzeyi (< 15 mL/dk/1,73 m²); acil pediatrik nefroloji değerlendirmesi gerekir.",
  };
}
