import type { Tone } from "@/components/ui/cx";

export const TERM_THRESHOLD_DAYS = 37 * 7; // 259 gün (37+0 hafta)
export const TERM_EQUIVALENT_DAYS = 40 * 7; // 280 gün (40+0 hafta)

export interface CorrectedAgeInput {
  gestationalWeeks: number;
  gestationalDays: number;
  chronologicalDays: number;
}

export interface CorrectedAgeOutput {
  gestationalAgeDays: number;
  isTerm: boolean;
  prematurityDeficitDays: number;
  chronologicalDays: number;
  correctedDays: number;
  postmenstrualDays: number;
}

export interface ApgarInput {
  appearance: number;
  pulse: number;
  grimace: number;
  activity: number;
  respiration: number;
}

export interface ApgarOutput {
  total: number;
  category: "reassuring" | "moderately_abnormal" | "low";
  label: string;
  tone: Tone;
}

/**
 * AAP perinatal yaş terminolojisi (2004) ile düzeltilmiş yaş ve postmenstrüel yaş (PMY).
 * `K-E1`: GH ≥ 37 hafta (≥ 259 gün) term kabul edilir; prematürite eksiği doğrudan 0 gündür.
 */
export function calculateCorrectedAge(input: CorrectedAgeInput): CorrectedAgeOutput {
  const gestationalAgeDays = input.gestationalWeeks * 7 + input.gestationalDays;
  const isTerm = gestationalAgeDays >= TERM_THRESHOLD_DAYS;
  const prematurityDeficitDays = isTerm ? 0 : Math.max(0, TERM_EQUIVALENT_DAYS - gestationalAgeDays);
  const correctedDays = input.chronologicalDays - prematurityDeficitDays;
  const postmenstrualDays = gestationalAgeDays + input.chronologicalDays;

  return {
    gestationalAgeDays,
    isTerm,
    prematurityDeficitDays,
    chronologicalDays: input.chronologicalDays,
    correctedDays,
    postmenstrualDays,
  };
}

/**
 * Apgar skoru (0–10) ve AAP/ACOG (2015) sınıflaması.
 */
export function calculateApgarTotal(input: ApgarInput): ApgarOutput {
  const total = input.appearance + input.pulse + input.grimace + input.activity + input.respiration;
  if (total >= 7) {
    return { total, category: "reassuring", label: "Güven verici", tone: "success" };
  }
  if (total >= 4) {
    return { total, category: "moderately_abnormal", label: "Orta düzeyde anormal", tone: "warning" };
  }
  return { total, category: "low", label: "Düşük", tone: "critical" };
}
