/**
 * CALIPER Hematology Reference Standards (I) — Beckman Coulter DxH 900
 * Tahmasebi H, Higgins V, Bohn MK, Hall A, Adeli K. Am J Clin Pathol. 2020;154(3):330–341.
 * DOI: 10.1093/ajcp/aqaa059 · Tablo 1 (s. 333–334), 0–<21 yaş, n = 566.
 *
 * Standart CBC (21 IVD parametre): Eritrosit (8), Trombosit (2), Lökosit ve Formül (11).
 * Not: Retikülosit parametreleri GEN-06 kapsamındadır; 18 RUO araştırma parametresi ve NRBC dahil edilmez.
 * Not: Tablo 1'de Erkek RBC için "1-≤14" basım çakışması, makale metni s. 332 uyarınca [1, 14) ve [14, 21) olarak tanımlanır.
 */

export type CbcGroupId = "rbc" | "platelet" | "wbc";

export type CbcParamId =
  | "rbc"
  | "hb"
  | "hct"
  | "mcv"
  | "mch"
  | "mchc"
  | "rdw"
  | "rdwSd"
  | "plt"
  | "mpv"
  | "wbc"
  | "neutAbs"
  | "neutPct"
  | "lymphAbs"
  | "lymphPct"
  | "monoAbs"
  | "monoPct"
  | "eosAbs"
  | "eosPct"
  | "basoAbs"
  | "basoPct";

export interface CbcAgePartition {
  minYears: number;
  maxYearsExclusive: number;
  ageLabel: string;
  low: number;
  high: number;
  n: number;
  sexSpecific?: boolean;
  /** n < 40 nedeniyle non-parametrik yerine min–maks kullanılan alt grup. */
  minMaxMethod?: boolean;
}

export interface CbcParamDef {
  id: CbcParamId;
  group: CbcGroupId;
  label: string;
  shortLabel: string;
  unit: string;
  siUnitNote?: string;
  decimals: number;
  male: readonly CbcAgePartition[];
  female: readonly CbcAgePartition[];
}

export const CBC_GROUPS: ReadonlyArray<{ id: CbcGroupId; label: string }> = [
  { id: "rbc", label: "Eritrosit parametreleri" },
  { id: "platelet", label: "Trombosit parametreleri" },
  { id: "wbc", label: "Lökosit ve formül parametreleri" },
];

const MCV_PARTITIONS: readonly CbcAgePartition[] = [
  { minYears: 0, maxYearsExclusive: 1, ageLabel: "0–<1 yaş", low: 70.5, high: 94.9, n: 48 },
  { minYears: 1, maxYearsExclusive: 4, ageLabel: "1–<4 yaş", low: 72.8, high: 85.2, n: 63 },
  { minYears: 4, maxYearsExclusive: 14, ageLabel: "4–<14 yaş", low: 77.4, high: 89.9, n: 240 },
  { minYears: 14, maxYearsExclusive: 21, ageLabel: "14–<21 yaş", low: 77.6, high: 95.7, n: 190 },
];

const MCH_PARTITIONS: readonly CbcAgePartition[] = [
  { minYears: 0, maxYearsExclusive: 1, ageLabel: "0–<1 yaş", low: 22.9, high: 32.7, n: 48 },
  { minYears: 1, maxYearsExclusive: 3, ageLabel: "1–<3 yaş", low: 22.7, high: 29.0, n: 47 },
  { minYears: 3, maxYearsExclusive: 6, ageLabel: "3–<6 yaş", low: 25.2, high: 29.3, n: 78 },
  { minYears: 6, maxYearsExclusive: 13, ageLabel: "6–<13 yaş", low: 25.4, high: 30.8, n: 161 },
  { minYears: 13, maxYearsExclusive: 21, ageLabel: "13–<21 yaş", low: 25.9, high: 32.4, n: 210 },
];

const MCHC_PARTITIONS: readonly CbcAgePartition[] = [
  { minYears: 0, maxYearsExclusive: 21, ageLabel: "0–<21 yaş", low: 32.3, high: 35.0, n: 549 },
];

const RDW_PARTITIONS: readonly CbcAgePartition[] = [
  { minYears: 0, maxYearsExclusive: 2, ageLabel: "0–<2 yaş", low: 12.2, high: 17.7, n: 78 },
  { minYears: 2, maxYearsExclusive: 21, ageLabel: "2–<21 yaş", low: 12.2, high: 15.2, n: 476 },
];

const RDW_SD_PARTITIONS: readonly CbcAgePartition[] = [
  { minYears: 0, maxYearsExclusive: 2, ageLabel: "0–<2 yaş", low: 33.7, high: 49.6, n: 78 },
  { minYears: 2, maxYearsExclusive: 16, ageLabel: "2–<16 yaş", low: 35.9, high: 43.3, n: 343 },
  { minYears: 16, maxYearsExclusive: 21, ageLabel: "16–<21 yaş", low: 36.3, high: 44.2, n: 125 },
];

const PLT_PARTITIONS: readonly CbcAgePartition[] = [
  { minYears: 0, maxYearsExclusive: 1, ageLabel: "0–<1 yaş", low: 287, high: 589, n: 46 },
  { minYears: 1, maxYearsExclusive: 12, ageLabel: "1–<12 yaş", low: 212, high: 480, n: 265 },
  { minYears: 12, maxYearsExclusive: 21, ageLabel: "12–<21 yaş", low: 170, high: 380, n: 238 },
];

const MPV_PARTITIONS: readonly CbcAgePartition[] = [
  { minYears: 0, maxYearsExclusive: 7, ageLabel: "0–<7 yaş", low: 6.9, high: 9.7, n: 194 },
  { minYears: 7, maxYearsExclusive: 21, ageLabel: "7–<21 yaş", low: 7.3, high: 10.7, n: 355 },
];

const WBC_PARTITIONS: readonly CbcAgePartition[] = [
  { minYears: 0, maxYearsExclusive: 3, ageLabel: "0–<3 yaş", low: 5.3, high: 13.2, n: 95 },
  { minYears: 3, maxYearsExclusive: 5, ageLabel: "3–<5 yaş", low: 4.8, high: 11.5, n: 58 },
  { minYears: 5, maxYearsExclusive: 21, ageLabel: "5–<21 yaş", low: 4.2, high: 10.2, n: 401 },
];

const NEUT_ABS_PARTITIONS: readonly CbcAgePartition[] = [
  { minYears: 0, maxYearsExclusive: 1, ageLabel: "0–<1 yaş", low: 0.9, high: 4.6, n: 47 },
  { minYears: 1, maxYearsExclusive: 21, ageLabel: "1–<21 yaş", low: 1.5, high: 6.4, n: 504 },
];

const LYMPH_ABS_PARTITIONS: readonly CbcAgePartition[] = [
  { minYears: 0, maxYearsExclusive: 1, ageLabel: "0–<1 yaş", low: 3.3, high: 8.8, n: 48 },
  { minYears: 1, maxYearsExclusive: 5, ageLabel: "1–<5 yaş", low: 1.8, high: 7.1, n: 102 },
  { minYears: 5, maxYearsExclusive: 15, ageLabel: "5–<15 yaş", low: 1.4, high: 4.1, n: 240 },
  { minYears: 15, maxYearsExclusive: 21, ageLabel: "15–<21 yaş", low: 1.1, high: 3.6, n: 155 },
];

const LYMPH_PCT_PARTITIONS: readonly CbcAgePartition[] = [
  { minYears: 0, maxYearsExclusive: 2, ageLabel: "0–<2 yaş", low: 34.7, high: 81.6, n: 78 },
  { minYears: 2, maxYearsExclusive: 4, ageLabel: "2–<4 yaş", low: 20.7, high: 72.3, n: 36, minMaxMethod: true },
  { minYears: 4, maxYearsExclusive: 12, ageLabel: "4–<12 yaş", low: 22.9, high: 58.4, n: 196 },
  { minYears: 12, maxYearsExclusive: 21, ageLabel: "12–<21 yaş", low: 20.1, high: 48.8, n: 234 },
];

const MONO_ABS_PARTITIONS: readonly CbcAgePartition[] = [
  { minYears: 0, maxYearsExclusive: 2, ageLabel: "0–<2 yaş", low: 0.4, high: 1.1, n: 70 },
  { minYears: 2, maxYearsExclusive: 5, ageLabel: "2–<5 yaş", low: 0.3, high: 1.1, n: 74 },
  { minYears: 5, maxYearsExclusive: 21, ageLabel: "5–<21 yaş", low: 0.3, high: 0.8, n: 396 },
];

const EOS_ABS_PARTITIONS: readonly CbcAgePartition[] = [
  { minYears: 0, maxYearsExclusive: 1, ageLabel: "0–<1 yaş", low: 0.1, high: 0.9, n: 44 },
  { minYears: 1, maxYearsExclusive: 13, ageLabel: "1–<13 yaş", low: 0.1, high: 0.5, n: 246 },
  { minYears: 13, maxYearsExclusive: 21, ageLabel: "13–<21 yaş", low: 0.1, high: 0.5, n: 174 },
];

const EOS_PCT_PARTITIONS: readonly CbcAgePartition[] = [
  { minYears: 0, maxYearsExclusive: 1, ageLabel: "0–<1 yaş", low: 0.7, high: 9.1, n: 45 },
  { minYears: 1, maxYearsExclusive: 5, ageLabel: "1–<5 yaş", low: 0.2, high: 8.5, n: 104 },
  { minYears: 5, maxYearsExclusive: 21, ageLabel: "5–<21 yaş", low: 0.4, high: 8.2, n: 390 },
];

const BASO_ABS_PARTITIONS: readonly CbcAgePartition[] = [
  { minYears: 0, maxYearsExclusive: 21, ageLabel: "0–<21 yaş", low: 0.0, high: 0.1, n: 551 },
];

const BASO_PCT_PARTITIONS: readonly CbcAgePartition[] = [
  { minYears: 0, maxYearsExclusive: 21, ageLabel: "0–<21 yaş", low: 0.4, high: 1.3, n: 489 },
];

export const CALIPER_CBC_2020_PARAMS: readonly CbcParamDef[] = [
  {
    id: "rbc",
    group: "rbc",
    label: "RBC",
    shortLabel: "RBC",
    unit: "10¹²/L",
    decimals: 2,
    male: [
      { minYears: 0, maxYearsExclusive: 1, ageLabel: "0–<1 yaş", low: 2.9, high: 5.16, n: 48 },
      { minYears: 1, maxYearsExclusive: 14, ageLabel: "1–<14 yaş", low: 4.1, high: 5.08, n: 156, sexSpecific: true },
      { minYears: 14, maxYearsExclusive: 21, ageLabel: "14–<21 yaş", low: 4.26, high: 5.6, n: 89, sexSpecific: true },
    ],
    female: [
      { minYears: 0, maxYearsExclusive: 1, ageLabel: "0–<1 yaş", low: 2.9, high: 5.16, n: 48 },
      { minYears: 1, maxYearsExclusive: 14, ageLabel: "1–<14 yaş", low: 3.94, high: 4.97, n: 157, sexSpecific: true },
      { minYears: 14, maxYearsExclusive: 21, ageLabel: "14–<21 yaş", low: 3.95, high: 5.13, n: 97, sexSpecific: true },
    ],
  },
  {
    id: "hb",
    group: "rbc",
    label: "Hemoglobin (Hb)",
    shortLabel: "Hb",
    unit: "g/dL",
    siUnitNote: "SI: g/L ÷ 10",
    decimals: 1,
    male: [
      { minYears: 0, maxYearsExclusive: 1, ageLabel: "0–<1 yaş", low: 9.3, high: 13.4, n: 48 },
      { minYears: 1, maxYearsExclusive: 4, ageLabel: "1–<4 yaş", low: 9.9, high: 13.4, n: 66 },
      { minYears: 4, maxYearsExclusive: 14, ageLabel: "4–<14 yaş", low: 11.4, high: 14.1, n: 248 },
      { minYears: 14, maxYearsExclusive: 21, ageLabel: "14–<21 yaş", low: 12.9, high: 16.5, n: 90, sexSpecific: true },
    ],
    female: [
      { minYears: 0, maxYearsExclusive: 1, ageLabel: "0–<1 yaş", low: 9.3, high: 13.4, n: 48 },
      { minYears: 1, maxYearsExclusive: 4, ageLabel: "1–<4 yaş", low: 9.9, high: 13.4, n: 66 },
      { minYears: 4, maxYearsExclusive: 14, ageLabel: "4–<14 yaş", low: 11.4, high: 14.1, n: 248 },
      { minYears: 14, maxYearsExclusive: 21, ageLabel: "14–<21 yaş", low: 11.3, high: 14.9, n: 101, sexSpecific: true },
    ],
  },
  {
    id: "hct",
    group: "rbc",
    label: "Hematokrit (Hct)",
    shortLabel: "Hct",
    unit: "%",
    siUnitNote: "SI: L/L × 100",
    decimals: 1,
    male: [
      { minYears: 0, maxYearsExclusive: 1, ageLabel: "0–<1 yaş", low: 26.5, high: 40.0, n: 48 },
      { minYears: 1, maxYearsExclusive: 4, ageLabel: "1–<4 yaş", low: 30.4, high: 39.8, n: 66 },
      { minYears: 4, maxYearsExclusive: 14, ageLabel: "4–<14 yaş", low: 33.5, high: 41.8, n: 248 },
      { minYears: 14, maxYearsExclusive: 21, ageLabel: "14–<21 yaş", low: 38.8, high: 48.2, n: 88, sexSpecific: true },
    ],
    female: [
      { minYears: 0, maxYearsExclusive: 1, ageLabel: "0–<1 yaş", low: 26.5, high: 40.0, n: 48 },
      { minYears: 1, maxYearsExclusive: 4, ageLabel: "1–<4 yaş", low: 30.4, high: 39.8, n: 66 },
      { minYears: 4, maxYearsExclusive: 14, ageLabel: "4–<14 yaş", low: 33.5, high: 41.8, n: 248 },
      { minYears: 14, maxYearsExclusive: 21, ageLabel: "14–<21 yaş", low: 34.4, high: 43.7, n: 101, sexSpecific: true },
    ],
  },
  {
    id: "mcv",
    group: "rbc",
    label: "MCV",
    shortLabel: "MCV",
    unit: "fL",
    decimals: 1,
    male: MCV_PARTITIONS,
    female: MCV_PARTITIONS,
  },
  {
    id: "mch",
    group: "rbc",
    label: "MCH",
    shortLabel: "MCH",
    unit: "pg",
    decimals: 1,
    male: MCH_PARTITIONS,
    female: MCH_PARTITIONS,
  },
  {
    id: "mchc",
    group: "rbc",
    label: "MCHC",
    shortLabel: "MCHC",
    unit: "g/dL",
    siUnitNote: "SI: g/L ÷ 10",
    decimals: 1,
    male: MCHC_PARTITIONS,
    female: MCHC_PARTITIONS,
  },
  {
    id: "rdw",
    group: "rbc",
    label: "RDW-CV",
    shortLabel: "RDW",
    unit: "%",
    decimals: 1,
    male: RDW_PARTITIONS,
    female: RDW_PARTITIONS,
  },
  {
    id: "rdwSd",
    group: "rbc",
    label: "RDW-SD",
    shortLabel: "RDW-SD",
    unit: "fL",
    decimals: 1,
    male: RDW_SD_PARTITIONS,
    female: RDW_SD_PARTITIONS,
  },
  {
    id: "plt",
    group: "platelet",
    label: "Trombosit (PLT)",
    shortLabel: "PLT",
    unit: "10⁹/L",
    decimals: 0,
    male: PLT_PARTITIONS,
    female: PLT_PARTITIONS,
  },
  {
    id: "mpv",
    group: "platelet",
    label: "MPV",
    shortLabel: "MPV",
    unit: "fL",
    decimals: 1,
    male: MPV_PARTITIONS,
    female: MPV_PARTITIONS,
  },
  {
    id: "wbc",
    group: "wbc",
    label: "Lökosit (WBC)",
    shortLabel: "WBC",
    unit: "10⁹/L",
    decimals: 1,
    male: WBC_PARTITIONS,
    female: WBC_PARTITIONS,
  },
  {
    id: "neutAbs",
    group: "wbc",
    label: "Nötrofil (#)",
    shortLabel: "Nötrofil #",
    unit: "10⁹/L",
    decimals: 1,
    male: NEUT_ABS_PARTITIONS,
    female: NEUT_ABS_PARTITIONS,
  },
  {
    id: "neutPct",
    group: "wbc",
    label: "Nötrofil (%)",
    shortLabel: "Nötrofil %",
    unit: "%",
    decimals: 1,
    male: [
      { minYears: 0, maxYearsExclusive: 1, ageLabel: "0–<1 yaş", low: 9.2, high: 45.3, n: 48 },
      { minYears: 1, maxYearsExclusive: 5, ageLabel: "1–<5 yaş", low: 17.6, high: 68.1, n: 105 },
      { minYears: 5, maxYearsExclusive: 15, ageLabel: "5–<15 yaş", low: 29.7, high: 68.6, n: 243 },
      { minYears: 15, maxYearsExclusive: 21, ageLabel: "15–<21 yaş", low: 41.3, high: 76.1, n: 73, sexSpecific: true },
    ],
    female: [
      { minYears: 0, maxYearsExclusive: 1, ageLabel: "0–<1 yaş", low: 9.2, high: 45.3, n: 48 },
      { minYears: 1, maxYearsExclusive: 5, ageLabel: "1–<5 yaş", low: 17.6, high: 68.1, n: 105 },
      { minYears: 5, maxYearsExclusive: 15, ageLabel: "5–<15 yaş", low: 29.7, high: 68.6, n: 243 },
      { minYears: 15, maxYearsExclusive: 21, ageLabel: "15–<21 yaş", low: 42.8, high: 75.1, n: 82, sexSpecific: true },
    ],
  },
  {
    id: "lymphAbs",
    group: "wbc",
    label: "Lenfosit (#)",
    shortLabel: "Lenfosit #",
    unit: "10⁹/L",
    decimals: 1,
    male: LYMPH_ABS_PARTITIONS,
    female: LYMPH_ABS_PARTITIONS,
  },
  {
    id: "lymphPct",
    group: "wbc",
    label: "Lenfosit (%)",
    shortLabel: "Lenfosit %",
    unit: "%",
    decimals: 1,
    male: LYMPH_PCT_PARTITIONS,
    female: LYMPH_PCT_PARTITIONS,
  },
  {
    id: "monoAbs",
    group: "wbc",
    label: "Monosit (#)",
    shortLabel: "Monosit #",
    unit: "10⁹/L",
    decimals: 1,
    male: MONO_ABS_PARTITIONS,
    female: MONO_ABS_PARTITIONS,
  },
  {
    id: "monoPct",
    group: "wbc",
    label: "Monosit (%)",
    shortLabel: "Monosit %",
    unit: "%",
    decimals: 1,
    male: [
      { minYears: 0, maxYearsExclusive: 15, ageLabel: "0–<15 yaş", low: 4.6, high: 12.1, n: 388 },
      { minYears: 15, maxYearsExclusive: 21, ageLabel: "15–<21 yaş", low: 1.0, high: 11.4, n: 71, sexSpecific: true },
    ],
    female: [
      { minYears: 0, maxYearsExclusive: 15, ageLabel: "0–<15 yaş", low: 4.6, high: 12.1, n: 388 },
      { minYears: 15, maxYearsExclusive: 21, ageLabel: "15–<21 yaş", low: 4.1, high: 12.9, n: 83, sexSpecific: true },
    ],
  },
  {
    id: "eosAbs",
    group: "wbc",
    label: "Eozinofil (#)",
    shortLabel: "Eozinofil #",
    unit: "10⁹/L",
    decimals: 1,
    male: EOS_ABS_PARTITIONS,
    female: EOS_ABS_PARTITIONS,
  },
  {
    id: "eosPct",
    group: "wbc",
    label: "Eozinofil (%)",
    shortLabel: "Eozinofil %",
    unit: "%",
    decimals: 1,
    male: EOS_PCT_PARTITIONS,
    female: EOS_PCT_PARTITIONS,
  },
  {
    id: "basoAbs",
    group: "wbc",
    label: "Bazofil (#)",
    shortLabel: "Bazofil #",
    unit: "10⁹/L",
    decimals: 1,
    male: BASO_ABS_PARTITIONS,
    female: BASO_ABS_PARTITIONS,
  },
  {
    id: "basoPct",
    group: "wbc",
    label: "Bazofil (%)",
    shortLabel: "Bazofil %",
    unit: "%",
    decimals: 1,
    male: BASO_PCT_PARTITIONS,
    female: BASO_PCT_PARTITIONS,
  },
];

export const CALIPER_CBC_BY_ID: ReadonlyMap<CbcParamId, CbcParamDef> = new Map(
  CALIPER_CBC_2020_PARAMS.map((param) => [param.id, param])
);
