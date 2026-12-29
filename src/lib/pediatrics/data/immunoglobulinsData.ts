/**
 * Pediatrik serum immünoglobulin (IgG, IgA, IgM) ve IgG alt grubu (IgG1–IgG4) referans verileri.
 *
 * Tüm sayısal değerler birincil hakemli yayınlardan (mg/dL; Berkel & Tezcan 1994 g/L × 100 → mg/dL)
 * doğrudan aktarılmıştır:
 *  1. Bayram RO et al. Turk J Med Sci. 2019;49(2):497–505 (Tables 3–9).
 *  2. Aksu G et al. Turk J Pediatr. 2006;48(1):19–24 (Tables I–VII).
 *  3. Tezcan İ et al. Çocuk Sağlığı ve Hastalıkları Dergisi. 1996;39(4):649–656 (Hacettepe ±2/±3 SD tablosu).
 *  4. Berkel Aİ, Tezcan İ, Ersoy F, Sanal Ö. Turk J Pediatr. 1994;36(3):197–204 (Table I).
 */

export type IgSourceId = "bayram_2019" | "aksu_2006" | "tezcan_1996" | "berkel_1994";

export type IgMarkerId = "igg" | "iga" | "igm" | "igg1" | "igg2" | "igg3" | "igg4";

export type IgRangeBasis = "min_max" | "ci95";

export interface IgMarkerMeta {
  id: IgMarkerId;
  label: string;
  shortLabel: string;
  group: "basic" | "subclass";
  placeholder: string;
}

export const IG_MARKERS: readonly IgMarkerMeta[] = [
  { id: "igg", label: "IgG", shortLabel: "IgG", group: "basic", placeholder: "ör. 850" },
  { id: "iga", label: "IgA", shortLabel: "IgA", group: "basic", placeholder: "ör. 80" },
  { id: "igm", label: "IgM", shortLabel: "IgM", group: "basic", placeholder: "ör. 95" },
  { id: "igg1", label: "IgG1", shortLabel: "IgG1", group: "subclass", placeholder: "ör. 620" },
  { id: "igg2", label: "IgG2", shortLabel: "IgG2", group: "subclass", placeholder: "ör. 165" },
  { id: "igg3", label: "IgG3", shortLabel: "IgG3", group: "subclass", placeholder: "ör. 52" },
  { id: "igg4", label: "IgG4", shortLabel: "IgG4", group: "subclass", placeholder: "ör. 28" },
] as const;

/** Bayram (2019) ve Aksu (2006) için tek parametre istatistik kaydı (mg/dL). */
export interface IgNephelometricEntry {
  n: number;
  geoMean: number;
  sd: number;
  mean?: number;
  min: number;
  max: number;
  ciLow: number;
  ciHigh: number;
  /** Orijinal makaledeki baskı/dizgi düzeltme notu (varsa). */
  erratumNote?: string;
}

export interface IgNephelometricAgeGroup {
  id: string;
  label: string;
  /** Dahil alt sınır (gün). */
  minDays: number;
  /** Hariç üst sınır (gün); `null` ise üst sınır yok (erişkin/açık uçlu). */
  maxDaysExclusive: number | null;
  values: Partial<Record<IgMarkerId, IgNephelometricEntry>>;
}

/** Tezcan (1996) ±2 SD / ±3 SD kaydı (mg/dL). */
export interface IgTezcanEntry {
  mean: number;
  /** 1–2 ay satırında orijinal tabloda `±1 sd` etiketli aralık; diğer satırlarda `±2 sd`. */
  sd2Low: number;
  sd2High: number;
  sd3Low?: number;
  sd3High?: number;
  /** Kaynak tabloda +3 SD üst sınırı +2 SD'den küçük basılmışsa `> +3 SD` otomatik sınıflamasını kapatır. */
  erratumInvalidSd3High?: boolean;
  isSd1Only?: boolean;
  erratumNote?: string;
}

export interface IgTezcanAgeGroup {
  id: string;
  label: string;
  minDays: number;
  maxDaysExclusive: number | null;
  values: Partial<Record<IgMarkerId, IgTezcanEntry>>;
}

/** Berkel & Tezcan (1994) RID IgG1–3 kaydı (mg/dL; orijinal g/L × 100). */
export interface IgBerkelEntry {
  geoMean: number;
  min: number;
  max: number;
}

export interface IgBerkelAgeGroup {
  id: string;
  label: string;
  n: number;
  isCord?: boolean;
  minDays: number;
  maxDaysExclusive: number | null;
  values: Partial<Record<"igg1" | "igg2" | "igg3", IgBerkelEntry>>;
}

const D_MONTH = 30.4375;
const D_YEAR = 365.25;

// ============================================================================
// 1. BAYRAM ET AL. (2019) — Turk J Med Sci 49(2):497–505 (Konya, TR, n=330)
// ============================================================================

export const BAYRAM_2019_GROUPS: readonly IgNephelometricAgeGroup[] = [
  {
    id: "0_30d",
    label: "0–30 gün",
    minDays: 0,
    maxDaysExclusive: 31,
    values: {
      igg: { n: 30, geoMean: 913.85, sd: 262.19, mean: 953, min: 399, max: 1480, ciLow: 855.1, ciHigh: 1050.9 },
      iga: { n: 30, geoMean: 6.77, sd: 0.45, mean: 6.79, min: 6.67, max: 8.75, ciLow: 6.62, ciHigh: 6.95 },
      igm: {
        n: 30,
        geoMean: 16.89,
        sd: 8.87,
        mean: 20.38,
        min: 5.1,
        max: 50.9,
        ciLow: 15.57,
        ciHigh: 25.18,
        erratumNote:
          "Bayram (2019) Tablo 5'te 0–30 gün IgM %95 GA üst sınırı '5.18' basılmıştır (ort. 20,38; simetrik üst sınır 25,18).",
      },
    },
  },
  {
    id: "1_3m",
    label: "1–3 ay",
    minDays: 31,
    maxDaysExclusive: Math.round(4 * D_MONTH),
    values: {
      igg: { n: 30, geoMean: 409.86, sd: 145.59, mean: 429.5, min: 217, max: 981, ciLow: 375.14, ciHigh: 483.86 },
      iga: { n: 30, geoMean: 9.58, sd: 5.16, mean: 10.53, min: 6.67, max: 24.6, ciLow: 8.57, ciHigh: 12.49 },
      igm: { n: 30, geoMean: 34.21, sd: 13.55, mean: 36.66, min: 15.2, max: 68.5, ciLow: 31.6, ciHigh: 41.72 },
    },
  },
  {
    id: "4_6m",
    label: "4–6 ay",
    minDays: Math.round(4 * D_MONTH),
    maxDaysExclusive: Math.round(7 * D_MONTH),
    values: {
      igg: { n: 30, geoMean: 440.17, sd: 236.8, mean: 482.43, min: 270, max: 1110, ciLow: 394.01, ciHigh: 570.86 },
      iga: { n: 30, geoMean: 17.23, sd: 9.77, mean: 19.86, min: 6.67, max: 53, ciLow: 14.7, ciHigh: 25.01 },
      igm: { n: 30, geoMean: 69.05, sd: 29.73, mean: 75.44, min: 26.9, max: 130, ciLow: 64.34, ciHigh: 86.54 },
    },
  },
  {
    id: "7_12m",
    label: "7–12 ay",
    minDays: Math.round(7 * D_MONTH),
    maxDaysExclusive: Math.round(13 * D_MONTH),
    values: {
      igg: { n: 30, geoMean: 536.79, sd: 186.62, mean: 568.97, min: 242, max: 977, ciLow: 499.28, ciHigh: 638.65 },
      iga: { n: 30, geoMean: 23.63, sd: 12.37, mean: 29.41, min: 6.68, max: 114, ciLow: 21.06, ciHigh: 37.77 },
      igm: { n: 30, geoMean: 73.42, sd: 35.76, mean: 81.05, min: 24.2, max: 162, ciLow: 67.7, ciHigh: 94.41 },
    },
  },
  {
    id: "13_24m",
    label: "13–24 ay",
    minDays: Math.round(13 * D_MONTH),
    maxDaysExclusive: Math.round(25 * D_MONTH),
    values: {
      igg: { n: 30, geoMean: 726.79, sd: 238.61, mean: 761.7, min: 389, max: 1260, ciLow: 672.6, ciHigh: 850.8 },
      iga: { n: 30, geoMean: 34.09, sd: 17.1, mean: 37.62, min: 13.1, max: 103, ciLow: 31.34, ciHigh: 47.85 },
      igm: { n: 30, geoMean: 115.25, sd: 41.63, mean: 122.57, min: 38.6, max: 195, ciLow: 107.03, ciHigh: 138.12 },
    },
  },
  {
    id: "25_36m",
    label: "25–36 ay",
    minDays: Math.round(25 * D_MONTH),
    maxDaysExclusive: Math.round(3 * D_YEAR),
    values: {
      igg: { n: 30, geoMean: 786.41, sd: 249.14, mean: 811.5, min: 486, max: 1970, ciLow: 718.47, ciHigh: 904.53 },
      iga: { n: 30, geoMean: 48.87, sd: 24.52, mean: 59.77, min: 6.67, max: 135, ciLow: 46.05, ciHigh: 71.38 },
      igm: { n: 30, geoMean: 104.66, sd: 40.55, mean: 111.31, min: 42.7, max: 236, ciLow: 96.17, ciHigh: 126.46 },
      igg1: { n: 30, geoMean: 510.74, sd: 192.04, mean: 531.7, min: 309, max: 1450, ciLow: 459.98, ciHigh: 603.41 },
      igg2: { n: 30, geoMean: 137.88, sd: 38.59, mean: 141.98, min: 87.6, max: 289, ciLow: 127.57, ciHigh: 156.39 },
      igg3: { n: 30, geoMean: 48.78, sd: 16.9, mean: 51.73, min: 19.8, max: 75, ciLow: 45.41, ciHigh: 58.04 },
      igg4: { n: 30, geoMean: 15.53, sd: 8.54, mean: 18.37, min: 7.86, max: 57.5, ciLow: 13.67, ciHigh: 23.07 },
    },
  },
  {
    id: "3_5y",
    label: "3–5 yaş",
    minDays: Math.round(3 * D_YEAR),
    maxDaysExclusive: Math.round(6 * D_YEAR),
    values: {
      igg: { n: 30, geoMean: 823.19, sd: 164.19, mean: 839.87, min: 457, max: 1120, ciLow: 778.56, ciHigh: 901.18 },
      iga: { n: 30, geoMean: 62.75, sd: 34.05, mean: 68.98, min: 35.7, max: 192, ciLow: 56.27, ciHigh: 81.7 },
      igm: { n: 30, geoMean: 115.6, sd: 39.24, mean: 121.79, min: 58.7, max: 198, ciLow: 107.13, ciHigh: 136.44 },
      igg1: { n: 30, geoMean: 506.73, sd: 82.28, mean: 513.93, min: 273, max: 679, ciLow: 483.2, ciHigh: 544.65 },
      igg2: { n: 30, geoMean: 143.92, sd: 50.8, mean: 151.95, min: 73.3, max: 271, ciLow: 132.98, ciHigh: 170.92 },
      igg3: { n: 30, geoMean: 44.05, sd: 21.55, mean: 45.26, min: 20.8, max: 93.2, ciLow: 37.21, ciHigh: 53.3 },
      igg4: { n: 30, geoMean: 30.81, sd: 15.42, mean: 40.75, min: 7.86, max: 122, ciLow: 28.84, ciHigh: 52.65 },
    },
  },
  {
    id: "6_8y",
    label: "6–8 yaş",
    minDays: Math.round(6 * D_YEAR),
    maxDaysExclusive: Math.round(9 * D_YEAR),
    values: {
      igg: { n: 30, geoMean: 982.86, sd: 255.53, mean: 1014.93, min: 483, max: 1580, ciLow: 919.52, ciHigh: 1110.35 },
      iga: { n: 30, geoMean: 97.38, sd: 49.66, mean: 106.9, min: 44.8, max: 276, ciLow: 88.36, ciHigh: 125.45 },
      igm: { n: 30, geoMean: 108.05, sd: 41.27, mean: 114.73, min: 50.3, max: 242, ciLow: 99.32, ciHigh: 130.14 },
      igg1: { n: 30, geoMean: 567.94, sd: 121.64, mean: 581, min: 292, max: 781, ciLow: 535.87, ciHigh: 626.72 },
      igg2: { n: 30, geoMean: 196.57, sd: 86.41, mean: 213.67, min: 88.1, max: 408, ciLow: 181.4, ciHigh: 245.93 },
      igg3: { n: 30, geoMean: 56.82, sd: 30.55, mean: 65.53, min: 18.9, max: 135, ciLow: 53.01, ciHigh: 78.06 },
      igg4: { n: 30, geoMean: 39.33, sd: 23.05, mean: 50.94, min: 7.86, max: 157, ciLow: 37.11, ciHigh: 64.77 },
    },
  },
  {
    id: "9_11y",
    label: "9–11 yaş",
    minDays: Math.round(9 * D_YEAR),
    maxDaysExclusive: Math.round(12 * D_YEAR),
    values: {
      igg: { n: 30, geoMean: 1016.12, sd: 322.27, mean: 1055.43, min: 642, max: 2290, ciLow: 935.09, ciHigh: 1175.77 },
      iga: { n: 30, geoMean: 102.27, sd: 47.05, mean: 115.99, min: 32.6, max: 262, ciLow: 94.69, ciHigh: 137.29 },
      igm: { n: 30, geoMean: 104.95, sd: 43.68, mean: 113.18, min: 37.4, max: 213, ciLow: 96.87, ciHigh: 129.49 },
      igg1: {
        n: 30,
        geoMean: 634.17,
        sd: 216.39,
        mean: 660.23,
        min: 410,
        max: 1530,
        ciLow: 579.43,
        ciHigh: 741.03,
        erratumNote:
          "Bayram (2019) Tablo 6'da 9–11 yaş IgG1 maks değeri '153' basılmıştır (Toplam satırı 273–1530 → 1530 olarak düzeltildi).",
      },
      igg2: { n: 30, geoMean: 250.67, sd: 85.72, mean: 265.56, min: 81, max: 442, ciLow: 233.55, ciHigh: 297.57 },
      igg3: { n: 30, geoMean: 77.59, sd: 37.37, mean: 84.19, min: 34.1, max: 200, ciLow: 70.24, ciHigh: 98.15 },
      igg4: { n: 30, geoMean: 25.36, sd: 15.39, mean: 35.51, min: 7.86, max: 93.8, ciLow: 24.95, ciHigh: 46.07 },
    },
  },
  {
    id: "12_16y",
    label: "12–16 yaş",
    minDays: Math.round(12 * D_YEAR),
    maxDaysExclusive: Math.round(16 * D_YEAR),
    values: {
      igg: { n: 30, geoMean: 1123.56, sd: 203.83, mean: 1142.07, min: 636, max: 1610, ciLow: 1065.96, ciHigh: 1218.18 },
      iga: { n: 30, geoMean: 112.16, sd: 47.51, mean: 120.9, min: 36.4, max: 305, ciLow: 99.29, ciHigh: 172.11 },
      igm: { n: 30, geoMean: 119.16, sd: 39.31, mean: 125.78, min: 42.4, max: 197, ciLow: 111.1, ciHigh: 140.46 },
      igg1: { n: 30, geoMean: 635.52, sd: 131.01, mean: 648.53, min: 344, max: 958, ciLow: 599.61, ciHigh: 697.45 },
      igg2: { n: 30, geoMean: 261.62, sd: 69.15, mean: 270.23, min: 159, max: 406, ciLow: 244.41, ciHigh: 296.05 },
      igg3: { n: 30, geoMean: 75.3, sd: 31.86, mean: 81.39, min: 35.2, max: 150, ciLow: 69.49, ciHigh: 93.28 },
      igg4: { n: 30, geoMean: 31.03, sd: 16.73, mean: 39.51, min: 7.86, max: 119, ciLow: 29.53, ciHigh: 49.49 },
    },
  },
  {
    id: "16_18y",
    label: "16–18 yaş",
    minDays: Math.round(16 * D_YEAR),
    maxDaysExclusive: Math.round(19 * D_YEAR),
    values: {
      igg: { n: 30, geoMean: 1277.2, sd: 361.89, mean: 1322.77, min: 688, max: 2430, ciLow: 1187.63, ciHigh: 1457.9 },
      iga: { n: 30, geoMean: 179.21, sd: 89.92, mean: 201.84, min: 46.3, max: 385, ciLow: 168.26, ciHigh: 235.41 },
      igm: { n: 30, geoMean: 130.6, sd: 64.32, mean: 142.54, min: 60.7, max: 323, ciLow: 118.53, ciHigh: 166.55 },
      igg1: { n: 30, geoMean: 645.35, sd: 229.62, mean: 674.5, min: 403, max: 1520, ciLow: 588.75, ciHigh: 760.24 },
      igg2: { n: 30, geoMean: 359.76, sd: 115.84, mean: 375.9, min: 184, max: 696, ciLow: 332.6, ciHigh: 419.15 },
      igg3: { n: 30, geoMean: 86.33, sd: 43.29, mean: 95.12, min: 29.3, max: 200, ciLow: 78.95, ciHigh: 111.28 },
      igg4: { n: 30, geoMean: 38.89, sd: 23.08, mean: 50.16, min: 7.86, max: 157, ciLow: 36.32, ciHigh: 64.01 },
    },
  },
];

// ============================================================================
// 2. AKSU ET AL. (2006) — Turk J Pediatr 48(1):19–24 (İzmir, TR, n>500)
// ============================================================================

export const AKSU_2006_GROUPS: readonly IgNephelometricAgeGroup[] = [
  {
    id: "0_30d",
    label: "0–30 gün",
    minDays: 0,
    maxDaysExclusive: 31,
    values: {
      igg: { n: 16, geoMean: 884.2, sd: 230.4, min: 492, max: 1190, ciLow: 792.0, ciHigh: 1037.5 },
      iga: { n: 16, geoMean: 5.7, sd: 0.2, min: 5.0, max: 5.8, ciLow: 5.6, ciHigh: 5.9 },
      igm: { n: 14, geoMean: 18.5, sd: 3.5, min: 17.3, max: 29.6, ciLow: 16.7, ciHigh: 20.7 },
      igg1: { n: 16, geoMean: 675, sd: 152, min: 430, max: 897, ciLow: 611, ciHigh: 773 },
      igg2: { n: 15, geoMean: 156, sd: 50, min: 87, max: 263, ciLow: 135, ciHigh: 192 },
      igg3: { n: 15, geoMean: 37, sd: 17, min: 18, max: 78, ciLow: 31, ciHigh: 50 },
      igg4: { n: 15, geoMean: 24, sd: 17, min: 17, max: 81, ciLow: 17, ciHigh: 36 },
    },
  },
  {
    id: "1_5m",
    label: "1–5 ay",
    minDays: 31,
    maxDaysExclusive: Math.round(6 * D_MONTH),
    values: {
      igg: { n: 12, geoMean: 473.8, sd: 193.1, min: 270, max: 792, ciLow: 384.2, ciHigh: 629.7 },
      iga: { n: 12, geoMean: 20.2, sd: 19.7, min: 5.8, max: 58.0, ciLow: 15.8, ciHigh: 40.9 },
      igm: { n: 11, geoMean: 57.3, sd: 37.4, min: 18.4, max: 145.0, ciLow: 41.9, ciHigh: 92.1 },
      igg1: { n: 11, geoMean: 319, sd: 113, min: 160, max: 574, ciLow: 261, ciHigh: 413 },
      igg2: { n: 10, geoMean: 59, sd: 26, min: 32, max: 108, ciLow: 46, ciHigh: 84 },
      igg3: { n: 10, geoMean: 24, sd: 12, min: 13, max: 53, ciLow: 17, ciHigh: 35 },
      igg4: { n: 10, geoMean: 15, sd: 14, min: 2, max: 48, ciLow: 10, ciHigh: 31 },
    },
  },
  {
    id: "6_8m",
    label: "6–8 ay",
    minDays: Math.round(6 * D_MONTH),
    maxDaysExclusive: Math.round(9 * D_MONTH),
    values: {
      igg: { n: 18, geoMean: 581.9, sd: 207.9, min: 268, max: 898, ciLow: 515.6, ciHigh: 722.4 },
      iga: { n: 15, geoMean: 23.2, sd: 25.2, min: 5.8, max: 85.8, ciLow: 20.5, ciHigh: 48.5 },
      igm: { n: 17, geoMean: 68.7, sd: 38.9, min: 26.4, max: 146.0, ciLow: 58.5, ciHigh: 98.5 },
      igg1: { n: 14, geoMean: 485, sd: 188, min: 279, max: 820, ciLow: 408, ciHigh: 625 },
      igg2: { n: 14, geoMean: 67, sd: 37, min: 36, max: 146, ciLow: 53, ciHigh: 97 },
      igg3: { n: 14, geoMean: 35, sd: 25, min: 14, max: 100, ciLow: 27, ciHigh: 56 },
      igg4: { n: 15, geoMean: 14, sd: 11, min: 2, max: 52, ciLow: 12, ciHigh: 25 },
    },
  },
  {
    id: "9_12m",
    label: "9–12 ay",
    minDays: Math.round(9 * D_MONTH),
    maxDaysExclusive: Math.round(13 * D_MONTH),
    values: {
      igg: { n: 26, geoMean: 692.7, sd: 181.1, min: 421, max: 1100, ciLow: 641.9, ciHigh: 788.2 },
      iga: { n: 26, geoMean: 52.9, sd: 36.7, min: 18.4, max: 154.0, ciLow: 47.2, ciHigh: 76.9 },
      igm: { n: 27, geoMean: 86.1, sd: 40.3, min: 23.5, max: 180.0, ciLow: 78.9, ciHigh: 110.8 },
      igg1: { n: 29, geoMean: 562, sd: 240, min: 328, max: 1250, ciLow: 506, ciHigh: 690 },
      igg2: { n: 29, geoMean: 64, sd: 35, min: 25, max: 161, ciLow: 58, ciHigh: 85 },
      igg3: { n: 29, geoMean: 38, sd: 24, min: 18, max: 110, ciLow: 34, ciHigh: 53 },
      igg4: { n: 27, geoMean: 12, sd: 5, min: 2, max: 20, ciLow: 12, ciHigh: 16 },
    },
  },
  {
    id: "13_24m",
    label: "13–24 ay",
    minDays: Math.round(13 * D_MONTH),
    maxDaysExclusive: Math.round(25 * D_MONTH),
    values: {
      igg: { n: 60, geoMean: 774.4, sd: 199.7, min: 365, max: 1200, ciLow: 748.2, ciHigh: 851.4 },
      iga: { n: 57, geoMean: 44.1, sd: 18.3, min: 11.5, max: 94.3, ciLow: 42.9, ciHigh: 52.6 },
      igm: { n: 57, geoMean: 98.3, sd: 40.3, min: 25.6, max: 201.0, ciLow: 96.3, ciHigh: 117.7 },
      igg1: { n: 67, geoMean: 721, sd: 292, min: 344, max: 1435, ciLow: 702, ciHigh: 844 },
      igg2: { n: 67, geoMean: 93, sd: 49, min: 31, max: 264, ciLow: 92, ciHigh: 116 },
      igg3: { n: 65, geoMean: 37, sd: 25, min: 16, max: 132, ciLow: 37, ciHigh: 49 },
      igg4: { n: 69, geoMean: 16, sd: 17, min: 2, max: 99, ciLow: 18, ciHigh: 26 },
    },
  },
  {
    id: "25_36m",
    label: "25–36 ay",
    minDays: Math.round(25 * D_MONTH),
    maxDaysExclusive: Math.round(37 * D_MONTH),
    values: {
      igg: { n: 52, geoMean: 822.3, sd: 208.4, min: 430, max: 1290, ciLow: 790.4, ciHigh: 906.4 },
      iga: { n: 52, geoMean: 53.5, sd: 26.8, min: 23.0, max: 130.0, ciLow: 51.4, ciHigh: 66.3 },
      igm: { n: 53, geoMean: 92.5, sd: 33.9, min: 36.0, max: 199.0, ciLow: 89.0, ciHigh: 107.7 },
      igg1: { n: 60, geoMean: 736, sd: 285, min: 340, max: 1470, ciLow: 712, ciHigh: 860 },
      igg2: { n: 58, geoMean: 115, sd: 85, min: 43, max: 380, ciLow: 112, ciHigh: 157 },
      igg3: { n: 54, geoMean: 32, sd: 21, min: 14, max: 125, ciLow: 30, ciHigh: 42 },
      igg4: { n: 61, geoMean: 20, sd: 40, min: 2, max: 171, ciLow: 23, ciHigh: 43 },
    },
  },
  {
    id: "37_48m",
    label: "37–48 ay",
    minDays: Math.round(37 * D_MONTH),
    maxDaysExclusive: Math.round(49 * D_MONTH),
    values: {
      igg: { n: 40, geoMean: 879.9, sd: 157.2, min: 539, max: 1200, ciLow: 844.1, ciHigh: 944.6 },
      iga: { n: 39, geoMean: 68.8, sd: 22.2, min: 40.7, max: 115.0, ciLow: 64.8, ciHigh: 79.2 },
      igm: { n: 38, geoMean: 86.1, sd: 35.3, min: 26.1, max: 188.0, ciLow: 80.9, ciHigh: 104.0 },
      igg1: { n: 49, geoMean: 762, sd: 246, min: 439, max: 1333, ciLow: 726, ciHigh: 867 },
      igg2: { n: 44, geoMean: 161, sd: 92, min: 60, max: 410, ciLow: 155, ciHigh: 211 },
      igg3: { n: 45, geoMean: 37, sd: 25, min: 15, max: 120, ciLow: 35, ciHigh: 50 },
      igg4: { n: 50, geoMean: 27, sd: 37, min: 4, max: 185, ciLow: 27, ciHigh: 48 },
    },
  },
  {
    id: "49_72m",
    label: "49–72 ay (4–6 yaş)",
    minDays: Math.round(49 * D_MONTH),
    maxDaysExclusive: Math.round(7 * D_YEAR),
    values: {
      igg: { n: 70, geoMean: 986.2, sd: 209.6, min: 528, max: 1490, ciLow: 958.5, ciHigh: 1058.5 },
      iga: { n: 68, geoMean: 91.9, sd: 37.4, min: 23.0, max: 205.1, ciLow: 90.2, ciHigh: 108.3 },
      igm: { n: 69, geoMean: 105.8, sd: 40.8, min: 33.3, max: 207.0, ciLow: 103.7, ciHigh: 123.3 },
      igg1: { n: 58, geoMean: 755, sd: 209, min: 468, max: 1333, ciLow: 726, ciHigh: 837 },
      igg2: { n: 52, geoMean: 167, sd: 78, min: 85, max: 440, ciLow: 160, ciHigh: 204 },
      igg3: { n: 54, geoMean: 37, sd: 20, min: 15, max: 107, ciLow: 36, ciHigh: 47 },
      igg4: { n: 56, geoMean: 35, sd: 46, min: 8, max: 227, ciLow: 37, ciHigh: 62 },
    },
  },
  {
    id: "7_8y",
    label: "7–8 yaş",
    minDays: Math.round(7 * D_YEAR),
    maxDaysExclusive: Math.round(9 * D_YEAR),
    values: {
      igg: { n: 66, geoMean: 1040.7, sd: 203.2, min: 527, max: 1590, ciLow: 1011.5, ciHigh: 1111.4 },
      iga: { n: 64, geoMean: 108.4, sd: 42.3, min: 36.1, max: 268.0, ciLow: 105.9, ciHigh: 127.0 },
      igm: { n: 65, geoMean: 97.6, sd: 42.9, min: 30.5, max: 220.0, ciLow: 95.5, ciHigh: 116.8 },
      igg1: { n: 63, geoMean: 806, sd: 281, min: 420, max: 1470, ciLow: 778, ciHigh: 920 },
      igg2: { n: 60, geoMean: 197, sd: 101, min: 67, max: 460, ciLow: 193, ciHigh: 245 },
      igg3: { n: 62, geoMean: 51, sd: 43, min: 21, max: 186, ciLow: 51, ciHigh: 73 },
      igg4: { n: 64, geoMean: 42, sd: 46, min: 2, max: 198, ciLow: 49, ciHigh: 72 },
    },
  },
  {
    id: "9_10y",
    label: "9–10 yaş",
    minDays: Math.round(9 * D_YEAR),
    maxDaysExclusive: Math.round(11 * D_YEAR),
    values: {
      igg: { n: 57, geoMean: 1062.8, sd: 238.8, min: 646, max: 1620, ciLow: 1024.9, ciHigh: 1151.7 },
      iga: { n: 53, geoMean: 116.7, sd: 45.9, min: 54.0, max: 268.0, ciLow: 111.8, ciHigh: 137.0 },
      igm: { n: 53, geoMean: 93.9, sd: 49.3, min: 33.7, max: 257.0, ciLow: 90.8, ciHigh: 118.0 },
      igg1: { n: 66, geoMean: 860, sd: 329, min: 380, max: 1840, ciLow: 834, ciHigh: 996 },
      igg2: { n: 62, geoMean: 214, sd: 121, min: 70, max: 543, ciLow: 211, ciHigh: 273 },
      igg3: { n: 65, geoMean: 51, sd: 34, min: 20, max: 186, ciLow: 50, ciHigh: 67 },
      igg4: { n: 69, geoMean: 36, sd: 45, min: 5, max: 202, ciLow: 41, ciHigh: 63 },
    },
  },
  {
    id: "11_12y",
    label: "11–12 yaş",
    minDays: Math.round(11 * D_YEAR),
    maxDaysExclusive: Math.round(13 * D_YEAR),
    values: {
      igg: { n: 34, geoMean: 1051.7, sd: 228.9, min: 579, max: 1610, ciLow: 995.9, ciHigh: 1155.6 },
      iga: { n: 31, geoMean: 115.8, sd: 43.0, min: 27.0, max: 198.0, ciLow: 109.7, ciHigh: 141.3 },
      igm: { n: 32, geoMean: 102.4, sd: 38.8, min: 30.0, max: 187.0, ciLow: 96.0, ciHigh: 124.0 },
      igg1: { n: 35, geoMean: 842, sd: 241, min: 599, max: 1560, ciLow: 787, ciHigh: 953 },
      igg2: { n: 32, geoMean: 212, sd: 88, min: 111, max: 515, ciLow: 195, ciHigh: 259 },
      igg3: { n: 34, geoMean: 53, sd: 40, min: 29, max: 200, ciLow: 47, ciHigh: 75 },
      igg4: { n: 35, geoMean: 34, sd: 44, min: 4, max: 160, ciLow: 34, ciHigh: 64 },
    },
  },
  {
    id: "13_14y",
    label: "13–14 yaş",
    minDays: Math.round(13 * D_YEAR),
    maxDaysExclusive: Math.round(15 * D_YEAR),
    values: {
      igg: { n: 25, geoMean: 1087.8, sd: 236.0, min: 741, max: 1650, ciLow: 1014.2, ciHigh: 1209.0 },
      iga: { n: 23, geoMean: 130.5, sd: 47.4, min: 52.4, max: 225.0, ciLow: 118.0, ciHigh: 159.0 },
      igm: { n: 24, geoMean: 120.9, sd: 43.8, min: 44.0, max: 206.0, ciLow: 110.3, ciHigh: 147.3 },
      igg1: { n: 32, geoMean: 872, sd: 354, min: 490, max: 1560, ciLow: 805, ciHigh: 1061 },
      igg2: { n: 28, geoMean: 279, sd: 134, min: 100, max: 573, ciLow: 257, ciHigh: 361 },
      igg3: { n: 29, geoMean: 80, sd: 56, min: 28, max: 223, ciLow: 73, ciHigh: 117 },
      igg4: { n: 31, geoMean: 51, sd: 45, min: 10, max: 144, ciLow: 51, ciHigh: 84 },
    },
  },
  {
    id: "15_16y",
    label: "15–16 yaş",
    minDays: Math.round(15 * D_YEAR),
    maxDaysExclusive: Math.round(17 * D_YEAR),
    values: {
      igg: { n: 17, geoMean: 981.1, sd: 207.7, min: 666, max: 1370, ciLow: 895.3, ciHigh: 1108.9 },
      iga: { n: 15, geoMean: 109.8, sd: 29.4, min: 48.0, max: 158.0, ciLow: 97.8, ciHigh: 130.3 },
      igm: { n: 15, geoMean: 99.7, sd: 49.7, min: 33.0, max: 205.0, ciLow: 83.7, ciHigh: 138.8 },
      igg1: { n: 21, geoMean: 796, sd: 269, min: 498, max: 1460, ciLow: 711, ciHigh: 956 },
      igg2: { n: 20, geoMean: 238, sd: 83, min: 110, max: 398, ciLow: 214, ciHigh: 292 },
      igg3: { n: 18, geoMean: 58, sd: 21, min: 30, max: 120, ciLow: 51, ciHigh: 73 },
      igg4: { n: 20, geoMean: 36, sd: 44, min: 9, max: 187, ciLow: 30, ciHigh: 72 },
    },
  },
  {
    id: "gt_16y",
    label: ">16 yaş (Erişkin)",
    minDays: Math.round(17 * D_YEAR),
    maxDaysExclusive: null,
    values: {
      igg: { n: 17, geoMean: 1224.9, sd: 280.2, min: 830, max: 1820, ciLow: 1109.9, ciHigh: 1398.0 },
      iga: { n: 15, geoMean: 121.3, sd: 55.5, min: 46.5, max: 221.0, ciLow: 102.4, ciHigh: 163.8 },
      igm: { n: 16, geoMean: 130.9, sd: 44.5, min: 75.0, max: 198.5, ciLow: 114.6, ciHigh: 161.9 },
      igg1: { n: 21, geoMean: 857, sd: 214, min: 528, max: 1384, ciLow: 782, ciHigh: 978 },
      igg2: { n: 20, geoMean: 307, sd: 128, min: 147, max: 610, ciLow: 271, ciHigh: 391 },
      igg3: { n: 21, geoMean: 50, sd: 33, min: 21, max: 152, ciLow: 43, ciHigh: 73 },
      igg4: { n: 23, geoMean: 33, sd: 47, min: 15, max: 202, ciLow: 25, ciHigh: 66 },
    },
  },
];

// ============================================================================
// 3. TEZCAN ET AL. (1996) — Çocuk Sağlığı ve Hastalıkları Dergisi 39(4):649–656
//    (Hacettepe birleşik ±2 SD / ±3 SD tablosu: IgA, IgM, IgG, IgG1, IgG2, IgG3)
// ============================================================================

export const TEZCAN_1996_GROUPS: readonly IgTezcanAgeGroup[] = [
  {
    id: "1_2m",
    label: "1–2 ay",
    minDays: 30,
    maxDaysExclusive: 61,
    values: {
      iga: { mean: 15, sd2Low: 8, sd2High: 28, isSd1Only: true },
      igm: { mean: 48, sd2Low: 26, sd2High: 88, isSd1Only: true },
      igg: { mean: 703, sd2Low: 333, sd2High: 1482, isSd1Only: true },
      igg1: { mean: 535, sd2Low: 159, sd2High: 1803, isSd1Only: true },
      igg2: { mean: 147, sd2Low: 51.8, sd2High: 419, isSd1Only: true },
      igg3: { mean: 43, sd2Low: 21.1, sd2High: 92.4, isSd1Only: true },
    },
  },
  {
    id: "61d_5m",
    label: "61 gün–5 ay",
    minDays: 61,
    maxDaysExclusive: Math.round(6 * D_MONTH),
    values: {
      iga: { mean: 31, sd2Low: 13.5, sd2High: 72, sd3Low: 9, sd3High: 110 },
      igm: { mean: 72, sd2Low: 33, sd2High: 154, sd3Low: 22, sd3High: 226 },
      igg: {
        mean: 286,
        sd2Low: 254,
        sd2High: 1165,
        sd3Low: 209,
        sd3High: 1644,
        erratumNote:
          "Kaynak tabloda 61 gün–5 ay IgG ortalama değeri 286 basılmıştır; değerlendirme ±2 SD (254–1165) ve ±3 SD (209–1644) sınırlarıyla yapılır.",
      },
      igg1: { mean: 342, sd2Low: 158, sd2High: 742, sd3Low: 107, sd3High: 1092 },
      igg2: { mean: 62, sd2Low: 23, sd2High: 170, sd3Low: 14, sd3High: 281 },
      igg3: { mean: 44, sd2Low: 20, sd2High: 98, sd3Low: 13, sd3High: 146 },
    },
  },
  {
    id: "6_8m",
    label: "6–8 ay",
    minDays: Math.round(6 * D_MONTH),
    maxDaysExclusive: Math.round(9 * D_MONTH),
    values: {
      iga: { mean: 30, sd2Low: 7, sd2High: 123, sd3Low: 4, sd3High: 250 },
      igm: { mean: 81, sd2Low: 32, sd2High: 203, sd3Low: 20, sd3High: 322 },
      igg: { mean: 612, sd2Low: 304, sd2High: 1231, sd3Low: 215, sd3High: 1745 },
      igg1: { mean: 381, sd2Low: 152, sd2High: 951, sd3Low: 96, sd3High: 1504 },
      igg2: { mean: 62, sd2Low: 18, sd2High: 216, sd3Low: 10, sd3High: 400 },
      igg3: { mean: 48, sd2Low: 18, sd2High: 129, sd3Low: 11, sd3High: 212 },
    },
  },
  {
    id: "9_12m",
    label: "9–12 ay",
    minDays: Math.round(9 * D_MONTH),
    maxDaysExclusive: Math.round(13 * D_MONTH),
    values: {
      iga: { mean: 34, sd2Low: 17, sd2High: 69, sd3Low: 12, sd3High: 99 },
      igm: { mean: 86, sd2Low: 46, sd2High: 159, sd3Low: 34, sd3High: 215 },
      igg: { mean: 683, sd2Low: 463, sd2High: 1006, sd3Low: 381, sd3High: 1221 },
      igg1: { mean: 402, sd2Low: 243, sd2High: 662, sd3Low: 190, sd3High: 851 },
      igg2: { mean: 46, sd2Low: 16, sd2High: 124, sd3Low: 10, sd3High: 206 },
      igg3: { mean: 46, sd2Low: 26, sd2High: 81, sd3Low: 20, sd3High: 108 },
    },
  },
  {
    id: "13_24m",
    label: "13–24 ay",
    minDays: Math.round(13 * D_MONTH),
    maxDaysExclusive: Math.round(25 * D_MONTH),
    values: {
      iga: { mean: 56, sd2Low: 30, sd2High: 107, sd3Low: 21, sd3High: 148 },
      igm: { mean: 123, sd2Low: 66, sd2High: 228, sd3Low: 49, sd3High: 310 },
      igg: { mean: 930, sd2Low: 605, sd2High: 1430, sd3Low: 488, sd3High: 1774 },
      igg1: { mean: 645, sd2Low: 409, sd2High: 1018, sd3Low: 326, sd3High: 1279 },
      igg2: { mean: 93, sd2Low: 42, sd2High: 206, sd3Low: 28, sd3High: 307 },
      igg3: { mean: 60, sd2Low: 37, sd2High: 97, sd3Low: 29, sd3High: 124 },
    },
  },
  {
    id: "25_36m",
    label: "25–36 ay",
    minDays: Math.round(25 * D_MONTH),
    maxDaysExclusive: Math.round(37 * D_MONTH),
    values: {
      iga: { mean: 88, sd2Low: 26, sd2High: 256, sd3Low: 14, sd3High: 544 },
      igm: { mean: 129, sd2Low: 71, sd2High: 235, sd3Low: 52, sd3High: 317 },
      igg: { mean: 1082, sd2Low: 604, sd2High: 1941, sd3Low: 451, sd3High: 2599 },
      igg1: { mean: 716, sd2Low: 442, sd2High: 1159, sd3Low: 347, sd3High: 1474 },
      igg2: { mean: 110, sd2Low: 45, sd2High: 271, sd3Low: 29, sd3High: 425 },
      igg3: { mean: 55, sd2Low: 29, sd2High: 103, sd3Low: 21, sd3High: 141 },
    },
  },
  {
    id: "37_48m",
    label: "37–48 ay",
    minDays: Math.round(37 * D_MONTH),
    maxDaysExclusive: Math.round(49 * D_MONTH),
    values: {
      iga: { mean: 103, sd2Low: 44, sd2High: 244, sd3Low: 28, sd3High: 376 },
      igm: { mean: 124, sd2Low: 52, sd2High: 297, sd3Low: 33, sd3High: 459 },
      igg: { mean: 1135, sd2Low: 640, sd2High: 2010, sd3Low: 481, sd3High: 2675 },
      igg1: { mean: 797, sd2Low: 474, sd2High: 1340, sd3Low: 365, sd3High: 1739 },
      igg2: { mean: 137, sd2Low: 64, sd2High: 298, sd3Low: 43, sd3High: 439 },
      igg3: { mean: 60, sd2Low: 26, sd2High: 136, sd3Low: 18, sd3High: 205 },
    },
  },
  {
    id: "49_72m",
    label: "49–72 ay (4–6 yaş)",
    minDays: Math.round(49 * D_MONTH),
    maxDaysExclusive: Math.round(7 * D_YEAR),
    values: {
      iga: { mean: 126, sd2Low: 57, sd2High: 282, sd3Low: 38, sd3High: 421 },
      igm: { mean: 143, sd2Low: 78, sd2High: 261, sd3Low: 50, sd3High: 410 },
      igg: { mean: 1160, sd2Low: 745, sd2High: 1804, sd3Low: 593, sd3High: 2250 },
      igg1: { mean: 740, sd2Low: 474, sd2High: 1224, sd3Low: 347, sd3High: 1575 },
      igg2: { mean: 161, sd2Low: 75, sd2High: 350, sd3Low: 51, sd3High: 515 },
      igg3: { mean: 56, sd2Low: 28, sd2High: 110, sd3Low: 20, sd3High: 154 },
    },
  },
  {
    id: "7_8y",
    label: "7–8 yaş",
    minDays: Math.round(7 * D_YEAR),
    maxDaysExclusive: Math.round(9 * D_YEAR),
    values: {
      iga: { mean: 146, sd2Low: 70, sd2High: 303, sd3Low: 45, sd3High: 437 },
      igm: { mean: 169, sd2Low: 69, sd2High: 387, sd3Low: 44, sd3High: 644 },
      igg: { mean: 1277, sd2Low: 764, sd2High: 2134, sd3Low: 591, sd3High: 2760 },
      igg1: { mean: 768, sd2Low: 468, sd2High: 1262, sd3Low: 365, sd3High: 1618 },
      igg2: { mean: 191, sd2Low: 85, sd2High: 430, sd3Low: 57, sd3High: 644 },
      igg3: { mean: 78, sd2Low: 32, sd2High: 191, sd3Low: 26, sd3High: 300 },
    },
  },
  {
    id: "9_10y",
    label: "9–10 yaş",
    minDays: Math.round(9 * D_YEAR),
    maxDaysExclusive: Math.round(11 * D_YEAR),
    values: {
      iga: { mean: 156, sd2Low: 62, sd2High: 390, sd3Low: 39, sd3High: 416 },
      igm: { mean: 145, sd2Low: 54, sd2High: 342, sd3Low: 33, sd3High: 644 },
      igg: { mean: 1279, sd2Low: 842, sd2High: 1943, sd3Low: 683, sd3High: 2394 },
      igg1: { mean: 881, sd2Low: 431, sd2High: 1803, sd3Low: 301, sd3High: 2578 },
      igg2: { mean: 238, sd2Low: 126, sd2High: 449, sd3Low: 92, sd3High: 618 },
      igg3: { mean: 86, sd2Low: 45, sd2High: 164, sd3Low: 33, sd3High: 226 },
    },
  },
  {
    id: "11_12y",
    label: "11–12 yaş",
    minDays: Math.round(11 * D_YEAR),
    maxDaysExclusive: Math.round(13 * D_YEAR),
    values: {
      iga: { mean: 170, sd2Low: 67, sd2High: 433, sd3Low: 42, sd3High: 602 },
      igm: { mean: 151, sd2Low: 47, sd2High: 487, sd3Low: 30, sd3High: 747 },
      igg: { mean: 1322, sd2Low: 835, sd2High: 2094, sd3Low: 663, sd3High: 2635 },
      igg1: { mean: 1026, sd2Low: 519, sd2High: 2028, sd3Low: 369, sd3High: 2852 },
      igg2: { mean: 216, sd2Low: 107, sd2High: 437, sd3Low: 75, sd3High: 620 },
      igg3: { mean: 89, sd2Low: 28, sd2High: 287, sd3Low: 15, sd3High: 516 },
    },
  },
  {
    id: "13_14y",
    label: "13–14 yaş",
    minDays: Math.round(13 * D_YEAR),
    maxDaysExclusive: Math.round(15 * D_YEAR),
    values: {
      iga: { mean: 211, sd2Low: 96, sd2High: 465, sd3Low: 65, sd3High: 690 },
      igm: {
        mean: 78,
        sd2Low: 83,
        sd2High: 382,
        sd3Low: 56,
        sd3High: 560,
        erratumNote:
          "Kaynak tabloda 13–14 yaş IgM ortalama değeri 78 basılmıştır (olası dizgi: 178); değerlendirme ±2 SD (83–382) ve ±3 SD (56–560) sınırlarıyla yapılır.",
      },
      igg: { mean: 1334, sd2Low: 907, sd2High: 1958, sd3Low: 748, sd3High: 2380 },
      igg1: { mean: 800, sd2Low: 509, sd2High: 1258, sd3Low: 406, sd3High: 1577 },
      igg2: { mean: 239, sd2Low: 106, sd2High: 535, sd3Low: 71, sd3High: 802 },
      igg3: { mean: 86, sd2Low: 40, sd2High: 184, sd3Low: 27, sd3High: 269 },
    },
  },
  {
    id: "15_16y",
    label: "15–16 yaş",
    minDays: Math.round(15 * D_YEAR),
    maxDaysExclusive: Math.round(17 * D_YEAR),
    values: {
      iga: { mean: 211, sd2Low: 100, sd2High: 447, sd3Low: 60, sd3High: 649 },
      igm: { mean: 183, sd2Low: 75, sd2High: 448, sd3Low: 48, sd3High: 720 },
      igg: {
        mean: 1387,
        sd2Low: 876,
        sd2High: 2197,
        sd3Low: 696,
        sd3High: 2165,
        erratumInvalidSd3High: true,
        erratumNote:
          "Kaynak tabloda 15–16 yaş IgG +3 SD üst sınırı (2.165 mg/dL) +2 SD üst sınırından (2.197 mg/dL) düşük basılmıştır; otomatik > +3 SD sınıflaması devre dışı bırakılarak ±2 SD (876–2.197) ve −3 SD (696) sınırlarıyla değerlendirilir.",
      },
      igg1: { mean: 898, sd2Low: 547, sd2High: 1474, sd3Low: 426, sd3High: 1889 },
      igg2: { mean: 233, sd2Low: 77, sd2High: 706, sd3Low: 44, sd3High: 1229 },
      igg3: { mean: 93, sd2Low: 36, sd2High: 238, sd3Low: 23, sd3High: 381 },
    },
  },
  {
    id: "gt_16y",
    label: ">16 yaş",
    minDays: Math.round(17 * D_YEAR),
    maxDaysExclusive: null,
    values: {
      iga: { mean: 229, sd2Low: 139, sd2High: 378, sd3Low: 109, sd3High: 582 },
      igm: { mean: 168, sd2Low: 88, sd2High: 322, sd3Low: 64, sd3High: 445 },
      igg: { mean: 1311, sd2Low: 913, sd2High: 1884, sd3Low: 761, sd3High: 2257 },
      igg1: { mean: 662, sd2Low: 366, sd2High: 1196, sd3Low: 272, sd3High: 1608 },
      igg2: { mean: 377, sd2Low: 236, sd2High: 605, sd3Low: 186, sd3High: 767 },
      igg3: { mean: 70, sd2Low: 24, sd2High: 202, sd3Low: 14, sd3High: 343 },
    },
  },
];

// ============================================================================
// 4. BERKEL & TEZCAN ET AL. (1994) — Turk J Pediatr 36(3):197–204
//    (Table I: RID, IgG1–IgG3, orijinal g/L değerleri ×100 ile mg/dL)
// ============================================================================

export const BERKEL_1994_GROUPS: readonly IgBerkelAgeGroup[] = [
  {
    id: "cord",
    label: "Kord serumu",
    n: 20,
    isCord: true,
    minDays: -1,
    maxDaysExclusive: 0,
    values: {
      igg1: { geoMean: 1012, min: 610, max: 1400 },
      igg2: { geoMean: 253, min: 126, max: 439 },
      igg3: { geoMean: 91, min: 39, max: 170 },
    },
  },
  {
    id: "0_30d",
    label: "0–30 gün",
    n: 12,
    minDays: 0,
    maxDaysExclusive: 31,
    values: {
      igg1: { geoMean: 925, min: 742, max: 1260 },
      igg2: { geoMean: 183, min: 80, max: 293 },
      igg3: { geoMean: 57, min: 42, max: 75 },
    },
  },
  {
    id: "31_60d",
    label: "31–60 gün",
    n: 12,
    minDays: 31,
    maxDaysExclusive: 61,
    values: {
      igg1: { geoMean: 305, min: 185, max: 421 },
      igg2: { geoMean: 111, min: 45, max: 216 },
      igg3: { geoMean: 32, min: 21, max: 53 },
    },
  },
  {
    id: "3_5m",
    label: "3–5 ay",
    n: 12,
    minDays: 61,
    maxDaysExclusive: Math.round(6 * D_MONTH),
    values: {
      igg1: { geoMean: 342, min: 220, max: 715 },
      igg2: { geoMean: 62, min: 40, max: 140 },
      igg3: { geoMean: 44, min: 17, max: 80 },
    },
  },
  {
    id: "6_8m",
    label: "6–8 ay",
    n: 12,
    minDays: Math.round(6 * D_MONTH),
    maxDaysExclusive: Math.round(9 * D_MONTH),
    values: {
      igg1: { geoMean: 381, min: 151, max: 769 },
      igg2: { geoMean: 62, min: 25, max: 120 },
      igg3: { geoMean: 48, min: 20, max: 144 },
    },
  },
  {
    id: "9_12m",
    label: "9–12 ay",
    n: 16,
    minDays: Math.round(9 * D_MONTH),
    maxDaysExclusive: Math.round(13 * D_MONTH),
    values: {
      igg1: { geoMean: 402, min: 244, max: 550 },
      igg2: { geoMean: 46, min: 19, max: 90 },
      igg3: { geoMean: 46, min: 28, max: 56 },
    },
  },
  {
    id: "13_24m",
    label: "13–24 ay",
    n: 23,
    minDays: Math.round(13 * D_MONTH),
    maxDaysExclusive: Math.round(25 * D_MONTH),
    values: {
      igg1: { geoMean: 645, min: 466, max: 1130 },
      igg2: { geoMean: 93, min: 40, max: 170 },
      igg3: { geoMean: 60, min: 33, max: 101 },
    },
  },
  {
    id: "25_36m",
    label: "25–36 ay",
    n: 24,
    minDays: Math.round(25 * D_MONTH),
    maxDaysExclusive: Math.round(37 * D_MONTH),
    values: {
      igg1: { geoMean: 716, min: 450, max: 1110 },
      igg2: { geoMean: 110, min: 43, max: 241 },
      igg3: { geoMean: 55, min: 37, max: 120 },
    },
  },
  {
    id: "37_48m",
    label: "37–48 ay",
    n: 24,
    minDays: Math.round(37 * D_MONTH),
    maxDaysExclusive: Math.round(49 * D_MONTH),
    values: {
      igg1: { geoMean: 797, min: 513, max: 1550 },
      igg2: { geoMean: 137, min: 43, max: 270 },
      igg3: { geoMean: 60, min: 26, max: 114 },
    },
  },
  {
    id: "49_72m",
    label: "49–72 ay (4–6 yaş)",
    n: 40,
    minDays: Math.round(49 * D_MONTH),
    maxDaysExclusive: Math.round(7 * D_YEAR),
    values: {
      igg1: { geoMean: 740, min: 421, max: 1360 },
      igg2: { geoMean: 161, min: 80, max: 360 },
      igg3: { geoMean: 56, min: 21, max: 114 },
    },
  },
  {
    id: "7_8y",
    label: "7–8 yaş",
    n: 40,
    minDays: Math.round(7 * D_YEAR),
    maxDaysExclusive: Math.round(9 * D_YEAR),
    values: {
      igg1: { geoMean: 768, min: 410, max: 1180 },
      igg2: { geoMean: 191, min: 80, max: 570 },
      igg3: { geoMean: 78, min: 33, max: 183 },
    },
  },
  {
    id: "9_10y",
    label: "9–10 yaş",
    n: 30,
    minDays: Math.round(9 * D_YEAR),
    maxDaysExclusive: Math.round(11 * D_YEAR),
    values: {
      igg1: { geoMean: 881, min: 513, max: 1980 },
      igg2: { geoMean: 238, min: 140, max: 430 },
      igg3: { geoMean: 86, min: 37, max: 153 },
    },
  },
  {
    id: "11_12y",
    label: "11–12 yaş",
    n: 24,
    minDays: Math.round(11 * D_YEAR),
    maxDaysExclusive: Math.round(13 * D_YEAR),
    values: {
      igg1: { geoMean: 1026, min: 636, max: 1940 },
      igg2: { geoMean: 216, min: 95, max: 330 },
      igg3: { geoMean: 89, min: 26, max: 207 },
    },
  },
  {
    id: "13_14y",
    label: "13–14 yaş",
    n: 30,
    minDays: Math.round(13 * D_YEAR),
    maxDaysExclusive: Math.round(15 * D_YEAR),
    values: {
      igg1: { geoMean: 800, min: 466, max: 1400 },
      igg2: { geoMean: 239, min: 100, max: 520 },
      igg3: { geoMean: 86, min: 49, max: 200 },
    },
  },
  {
    id: "15_16y",
    label: "15–16 yaş",
    n: 30,
    minDays: Math.round(15 * D_YEAR),
    maxDaysExclusive: Math.round(17 * D_YEAR),
    values: {
      igg1: { geoMean: 898, min: 590, max: 1400 },
      igg2: { geoMean: 233, min: 77, max: 520 },
      igg3: { geoMean: 93, min: 36, max: 200 },
    },
  },
  {
    id: "adults",
    label: "Erişkin (>16 yaş)",
    n: 24,
    minDays: Math.round(17 * D_YEAR),
    maxDaysExclusive: null,
    values: {
      igg1: { geoMean: 662, min: 410, max: 1230 },
      igg2: { geoMean: 377, min: 216, max: 590 },
      igg3: { geoMean: 70, min: 16, max: 138 },
    },
  },
];

export const IG_SOURCE_META: Record<
  IgSourceId,
  {
    shortLabel: string;
    fullLabel: string;
    methodLabel: string;
    ageCoverageLabel: string;
    supportedMarkers: readonly IgMarkerId[];
  }
> = {
  bayram_2019: {
    shortLabel: "Bayram 2019 (TR)",
    fullLabel: "Bayram ve ark. (2019) — Türkiye, Nefelometrik",
    methodLabel: "Nefelometrik (Beckman Coulter IMMAGE 800)",
    ageCoverageLabel: "0 gün – 18 yaş (IgG1–4: >2 yaş)",
    supportedMarkers: ["igg", "iga", "igm", "igg1", "igg2", "igg3", "igg4"],
  },
  aksu_2006: {
    shortLabel: "Aksu 2006 (TR)",
    fullLabel: "Aksu ve ark. (2006) — Türkiye, Nefelometrik",
    methodLabel: "Nefelometrik (Dade Behring BN2)",
    ageCoverageLabel: "0 gün – >16 yaş (Erişkin dahil)",
    supportedMarkers: ["igg", "iga", "igm", "igg1", "igg2", "igg3", "igg4"],
  },
  tezcan_1996: {
    shortLabel: "Tezcan 1996 (TR)",
    fullLabel: "Tezcan ve ark. (1996) — Türkiye, Türbidimetrik (±2/±3 SD)",
    methodLabel: "Türbidimetrik (IgG/A/M) + Hacettepe ±2/±3 SD tablosu (IgG1–3)",
    ageCoverageLabel: "1 ay – >16 yaş (IgG4 yok)",
    supportedMarkers: ["igg", "iga", "igm", "igg1", "igg2", "igg3"],
  },
  berkel_1994: {
    shortLabel: "Berkel & Tezcan 1994 (TR)",
    fullLabel: "Berkel, Tezcan ve ark. (1994) — Türkiye, RID (IgG1–3)",
    methodLabel: "Radyal immünodifüzyon (RID, g/L → mg/dL)",
    ageCoverageLabel: "Kord kanı, 0 gün – Erişkin (yalnızca IgG1–3)",
    supportedMarkers: ["igg1", "igg2", "igg3"],
  },
};
