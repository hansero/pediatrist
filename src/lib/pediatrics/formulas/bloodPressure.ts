import type { Tone } from "@/components/ui/cx";
import {
  AAP_BP_2017_FEMALE,
  AAP_BP_2017_MALE,
  BP_HEIGHT_PERCENTILES,
  type AapBpAgeRow,
  type BpHeightPercentile,
} from "../data/aapBp2017";
import type { PediatricSex } from "./renal";

export type { PediatricSex };

export type BpCategoryId = "normal" | "elevated" | "stage1" | "stage2";

export interface BpCategoryMeta {
  id: BpCategoryId;
  rank: 0 | 1 | 2 | 3;
  label: string;
  tone: Tone;
  description: string;
}

export const BP_CATEGORIES: Readonly<Record<BpCategoryId, BpCategoryMeta>> = {
  normal: {
    id: "normal",
    rank: 0,
    label: "Normal KB",
    tone: "success",
    description:
      "Ölçülen değer AAP 2017 normal sınırları içindedir. Rutin yıllık sağlıklı çocuk izleminde ölçüm tekrarlanır.",
  },
  elevated: {
    id: "elevated",
    rank: 1,
    label: "Yüksek KB",
    tone: "info",
    description:
      "Hipertansiyon eşiğinin altında ancak yükselmiş kan basıncı aralığındadır. Yaşam tarzı önerileri ve 6 ay içinde oskültasyonla tekrar ölçüm önerilir.",
  },
  stage1: {
    id: "stage1",
    rank: 2,
    label: "Evre 1 HT",
    tone: "warning",
    description:
      "Tek ölçüm hipertansiyon tanısı koydurmaz; asemptomatik hastada yaşam tarzı önerileri verilip 1–2 hafta içinde oskültasyonla tekrarlanmalı ve tanı için 3 ayrı vizitte doğrulanmalıdır.",
  },
  stage2: {
    id: "stage2",
    rank: 3,
    label: "Evre 2 HT",
    tone: "critical",
    description:
      "Sağ kol, sol kol ve 1 bacakta KB ölçümü yapılmalı, yaşam tarzı önerileri verilmeli ve 1 hafta içinde ölçüm tekrarlanmalı (veya yan dal uzmanına sevk edilmeli). Tekrarda sürerse ABPM dahil tanısal değerlendirme/tedavi başlanmalıdır.",
  },
};

export type HeightMatchStatus = "matched" | "below_p5" | "above_p95" | "assumed_p50";

export interface BpThresholds {
  elevatedMin: number;
  stage1Min: number;
  stage2Min: number;
  emergencyAbove: number;
}

export interface PediatricBpInput {
  sex: PediatricSex;
  ageYears: number;
  heightCm?: number | null;
  sbp?: number | null;
  dbp?: number | null;
}

export interface PediatricBpPercentiles {
  sbp50: number;
  sbp90: number;
  sbp95: number;
  sbp95Plus12: number;
  dbp50: number;
  dbp90: number;
  dbp95: number;
  dbp95Plus12: number;
}

export interface PediatricBpOutput {
  tableAge: number;
  isAdolescent: boolean;
  row: AapBpAgeRow;
  heightColIndex: number;
  heightPercentile: BpHeightPercentile;
  heightColCm: number;
  heightMatchStatus: HeightMatchStatus;
  percentiles: PediatricBpPercentiles;
  sbpThresholds: BpThresholds;
  dbpThresholds: BpThresholds;
  sbpCategory: BpCategoryMeta | null;
  dbpCategory: BpCategoryMeta | null;
  overallCategory: BpCategoryMeta | null;
  isEmergencyThreshold: boolean;
  emergencyTriggeredBy: Array<"sbp" | "dbp">;
}

/**
 * Ondalıklı yaşı en yakın tam yaş satırına yuvarlar (0,5 ve üzeri bir üst yaşa çıkar; 1–17 aralığına sıkıştırılır).
 */
export function roundBpTableAge(ageYears: number): number {
  return Math.min(17, Math.max(1, Math.round(ageYears)));
}

/**
 * Ölçülen boyu (cm) yaş/cinsiyet satırındaki 7 boy persentil sütunundan en yakın olanına eşler.
 * Boy girilmezse medyan (50. persentil, indeks 3) varsayılır; uç değerler P5/P95 sütununa sabitlenir;
 * eşit mesafede koruyucu (düşük) boy sütunu seçilir.
 */
export function matchHeightColumn(
  row: AapBpAgeRow,
  heightCm?: number | null
): { index: number; status: HeightMatchStatus } {
  if (heightCm === null || heightCm === undefined) {
    return { index: 3, status: "assumed_p50" };
  }
  if (heightCm < row.heightCm[0]) {
    return { index: 0, status: "below_p5" };
  }
  if (heightCm > row.heightCm[6]) {
    return { index: 6, status: "above_p95" };
  }
  let bestIndex = 0;
  let bestDiff = Math.abs(heightCm - row.heightCm[0]);
  for (let i = 1; i < row.heightCm.length; i += 1) {
    const diff = Math.abs(heightCm - row.heightCm[i]);
    if (diff < bestDiff) {
      bestDiff = diff;
      bestIndex = i;
    }
  }
  return { index: bestIndex, status: "matched" };
}

/**
 * Tek bir bileşeni (SKB veya DKB) eşiklere göre AAP 2017 kategorisine sınıflar.
 */
export function classifyBpComponent(value: number, thresholds: BpThresholds): BpCategoryMeta {
  if (value >= thresholds.stage2Min) return BP_CATEGORIES.stage2;
  if (value >= thresholds.stage1Min) return BP_CATEGORIES.stage1;
  if (value >= thresholds.elevatedMin) return BP_CATEGORIES.elevated;
  return BP_CATEGORIES.normal;
}

/**
 * AAP 2017 Tablo 3–5 tabanlı pediatrik kan basıncı eşik ve sınıflama motoru.
 */
export function evaluatePediatricBp(input: PediatricBpInput): PediatricBpOutput {
  const tableAge = roundBpTableAge(input.ageYears);
  const isAdolescent = input.ageYears >= 13;
  const table = input.sex === "male" ? AAP_BP_2017_MALE : AAP_BP_2017_FEMALE;
  const row = table[tableAge];
  const { index: heightColIndex, status: heightMatchStatus } = matchHeightColumn(row, input.heightCm ?? null);
  const heightPercentile = BP_HEIGHT_PERCENTILES[heightColIndex];
  const heightColCm = row.heightCm[heightColIndex];

  const sbp50 = row.sbp50[heightColIndex];
  const sbp90 = row.sbp90[heightColIndex];
  const sbp95 = row.sbp95[heightColIndex];
  const dbp50 = row.dbp50[heightColIndex];
  const dbp90 = row.dbp90[heightColIndex];
  const dbp95 = row.dbp95[heightColIndex];

  const percentiles: PediatricBpPercentiles = {
    sbp50,
    sbp90,
    sbp95,
    sbp95Plus12: sbp95 + 12,
    dbp50,
    dbp90,
    dbp95,
    dbp95Plus12: dbp95 + 12,
  };

  const sbpThresholds: BpThresholds = isAdolescent
    ? {
        elevatedMin: 120,
        stage1Min: 130,
        stage2Min: 140,
        emergencyAbove: 180,
      }
    : {
        elevatedMin: Math.min(sbp90, 120),
        stage1Min: Math.min(sbp95, 130),
        stage2Min: Math.min(sbp95 + 12, 140),
        emergencyAbove: sbp95 + 30,
      };

  const dbpThresholds: BpThresholds = isAdolescent
    ? {
        elevatedMin: 80,
        stage1Min: 80,
        stage2Min: 90,
        emergencyAbove: 120,
      }
    : {
        elevatedMin: Math.min(dbp90, 80),
        stage1Min: Math.min(dbp95, 80),
        stage2Min: Math.min(dbp95 + 12, 90),
        emergencyAbove: dbp95 + 30,
      };

  const sbp = input.sbp ?? null;
  const dbp = input.dbp ?? null;
  const sbpCategory = sbp !== null ? classifyBpComponent(sbp, sbpThresholds) : null;
  const dbpCategory = dbp !== null ? classifyBpComponent(dbp, dbpThresholds) : null;

  let overallCategory: BpCategoryMeta | null = null;
  if (sbpCategory && dbpCategory) {
    overallCategory = sbpCategory.rank >= dbpCategory.rank ? sbpCategory : dbpCategory;
  } else {
    overallCategory = sbpCategory ?? dbpCategory;
  }

  const emergencyTriggeredBy: Array<"sbp" | "dbp"> = [];
  if (sbp !== null && sbp > sbpThresholds.emergencyAbove) {
    emergencyTriggeredBy.push("sbp");
  }
  if (dbp !== null && dbp > dbpThresholds.emergencyAbove) {
    emergencyTriggeredBy.push("dbp");
  }

  return {
    tableAge,
    isAdolescent,
    row,
    heightColIndex,
    heightPercentile,
    heightColCm,
    heightMatchStatus,
    percentiles,
    sbpThresholds,
    dbpThresholds,
    sbpCategory,
    dbpCategory,
    overallCategory,
    isEmergencyThreshold: emergencyTriggeredBy.length > 0,
    emergencyTriggeredBy,
  };
}
