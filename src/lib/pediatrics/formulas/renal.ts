import type { Tone } from "@/components/ui/cx";

export type KdigoGfrStage = "G1" | "G2" | "G3a" | "G3b" | "G4" | "G5";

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
