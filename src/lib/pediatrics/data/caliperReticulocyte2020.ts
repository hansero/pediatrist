/**
 * CALIPER Hematology Reference Standards (I) — Beckman Coulter DxH 900
 * Tahmasebi H, Higgins V, Bohn MK, Hall A, Adeli K. Am J Clin Pathol. 2020;154(3):330–341.
 * DOI: 10.1093/ajcp/aqaa059 · Tablo 1 (s. 334–335), 0–<21 yaş, n = 566.
 *
 * 4 IVD Retikülosit parametresi (makale s. 337: cinsiyet farkı gözlenmemiştir).
 * Not: RUO retikülosit parametreleri (HLR, HLR#, RDWR, RDWR-SD) dahil edilmemiştir.
 */

export type RetParamId = "retPct" | "retAbs" | "mrv" | "irf";

export interface RetAgePartition {
  minYears: number;
  maxYearsExclusive: number;
  ageLabel: string;
  low: number;
  high: number;
  n: number;
  /** Tablo 1 dipnot d: dağılım nedeniyle görsel inceleme ile aykırı değer/cinsiyet kontrolü yapıldı. */
  visualInspectionNote?: boolean;
}

export interface RetParamDef {
  id: RetParamId;
  label: string;
  shortLabel: string;
  unit: string;
  siUnitNote?: string;
  decimals: number;
  partitions: readonly RetAgePartition[];
}

export const CALIPER_RET_2020_PARAMS: readonly RetParamDef[] = [
  {
    id: "retPct",
    label: "Retikülosit (%)",
    shortLabel: "Ret %",
    unit: "%",
    decimals: 2,
    partitions: [
      { minYears: 0, maxYearsExclusive: 2, ageLabel: "0–<2 yaş", low: 0.66, high: 2.55, n: 77 },
      { minYears: 2, maxYearsExclusive: 21, ageLabel: "2–<21 yaş", low: 0.56, high: 1.85, n: 474 },
    ],
  },
  {
    id: "retAbs",
    label: "Retikülosit (#)",
    shortLabel: "Ret #",
    unit: "10⁹/L",
    siUnitNote: "CALIPER SI: 0,0270–0,0902 ×10¹²/L",
    decimals: 1,
    partitions: [{ minYears: 0, maxYearsExclusive: 21, ageLabel: "0–<21 yaş", low: 27.0, high: 90.2, n: 548 }],
  },
  {
    id: "mrv",
    label: "Ortalama Retikülosit Hacmi (MRV)",
    shortLabel: "MRV",
    unit: "fL",
    decimals: 1,
    partitions: [
      { minYears: 0, maxYearsExclusive: 1, ageLabel: "0–<1 yaş", low: 91.2, high: 112.0, n: 48 },
      { minYears: 1, maxYearsExclusive: 3, ageLabel: "1–<3 yaş", low: 85.5, high: 109.3, n: 47 },
      { minYears: 3, maxYearsExclusive: 8, ageLabel: "3–<8 yaş", low: 92.7, high: 112.1, n: 124 },
      {
        minYears: 8,
        maxYearsExclusive: 10,
        ageLabel: "8–<10 yaş",
        low: 95.5,
        high: 111.0,
        n: 51,
        visualInspectionNote: true,
      },
      { minYears: 10, maxYearsExclusive: 15, ageLabel: "10–<15 yaş", low: 92.5, high: 116.3, n: 124 },
      { minYears: 15, maxYearsExclusive: 21, ageLabel: "15–<21 yaş", low: 97.5, high: 119.1, n: 150 },
    ],
  },
  {
    id: "irf",
    label: "İmmatür Retikülosit Fraksiyonu (IRF)",
    shortLabel: "IRF",
    unit: "oran",
    siUnitNote: "Yüzde karşılığı: ×100",
    decimals: 2,
    partitions: [
      { minYears: 0, maxYearsExclusive: 2, ageLabel: "0–<2 yaş", low: 0.21, high: 0.53, n: 78 },
      { minYears: 2, maxYearsExclusive: 17, ageLabel: "2–<17 yaş", low: 0.2, high: 0.42, n: 375 },
      { minYears: 17, maxYearsExclusive: 21, ageLabel: "17–<21 yaş", low: 0.24, high: 0.48, n: 94 },
    ],
  },
];

export const CALIPER_RET_BY_ID: ReadonlyMap<RetParamId, RetParamDef> = new Map(
  CALIPER_RET_2020_PARAMS.map((param) => [param.id, param])
);
