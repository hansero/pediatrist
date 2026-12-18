import type { Tone } from "@/components/ui/cx";

export interface PediatricGcsInput {
  eye: number;
  verbal: number;
  motor: number;
}

export interface PediatricGcsOutput {
  total: number;
  notation: string;
  severity: "mild" | "moderate" | "severe";
  label: string;
  tone: Tone;
}

export interface WestleyCroupInput {
  stridor: number;
  retractions: number;
  airEntry: number;
  cyanosis: number;
  consciousness: number;
}

export interface WestleyCroupOutput {
  total: number;
  hasRedFlag: boolean;
  severity: "mild" | "moderate" | "severe" | "impending_failure";
  label: string;
  shortLabel: string;
  tone: Tone;
}

/**
 * Pediatrik Glasgow Koma Skalası (3–15) toplamı ve şiddet sınıflaması.
 */
export function calculatePediatricGcs(input: PediatricGcsInput): PediatricGcsOutput {
  const total = input.eye + input.verbal + input.motor;
  const notation = `G${input.eye} S${input.verbal} M${input.motor}`;
  if (total >= 13) {
    return { total, notation, severity: "mild", label: "Hafif", tone: "info" };
  }
  if (total >= 9) {
    return { total, notation, severity: "moderate", label: "Orta", tone: "warning" };
  }
  return { total, notation, severity: "severe", label: "Ağır", tone: "critical" };
}

/**
 * Westley Krup Skoru (0–17) ve şiddet sınıflaması.
 * `K-E3`: `cyanosis > 0 || consciousness > 0` toplam skordan bağımsız kırmızı alarm (`hasRedFlag`) üretir.
 */
export function calculateWestleyCroup(input: WestleyCroupInput): WestleyCroupOutput {
  const total = input.stridor + input.retractions + input.airEntry + input.cyanosis + input.consciousness;
  const hasRedFlag = input.cyanosis > 0 || input.consciousness > 0;

  if (total >= 12) {
    return {
      total,
      hasRedFlag,
      severity: "impending_failure",
      label: "Solunum yetmezliği tehdidi",
      shortLabel: "Solunum yetmezliği tehdidi",
      tone: "critical",
    };
  }
  if (total >= 8) {
    return {
      total,
      hasRedFlag,
      severity: "severe",
      label: "Ağır krup",
      shortLabel: "Ağır",
      tone: "critical",
    };
  }
  if (total >= 3) {
    return {
      total,
      hasRedFlag,
      severity: "moderate",
      label: "Orta krup",
      shortLabel: "Orta",
      tone: hasRedFlag ? "critical" : "warning",
    };
  }
  return {
    total,
    hasRedFlag,
    severity: "mild",
    label: "Hafif krup",
    shortLabel: "Hafif",
    tone: hasRedFlag ? "critical" : "success",
  };
}
