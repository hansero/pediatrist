/**
 * Periferik Yayma / Lökosit Formül Sayacı (WBC Counter — GEN-07) saf hesaplama motoru.
 *
 * Kilitlenen klinik ve matematiksel ilkeler:
 * - Varsayılan mod: `excluded` (Pediatrik hematoloji standardı / CLSI H20-A2: nRBC 100 WBC
 *   paydasından ayrı sayılır; nRBC / 100 WBC ve Düzeltilmiş WBC hesaplanır).
 * - Alternatif mod: `included` (nRBC toplam hücre paydasına dahil edilir).
 * - Mutlak hücre sayıları (`/µL`): `Math.floor` (tam sayıya aşağı kesme).
 */

export const WBC_CELL_IDS = ["stab", "seg", "lym", "baso", "eos", "mono", "other1", "other2", "nrbc"] as const;
export type WbcCellId = (typeof WBC_CELL_IDS)[number];

/** 3×3 dokunmatik/Numpad sayım ızgarası sırası (Üst: 7-8-9, Orta: 4-5-6, Alt: 1-2-3). */
export const WBC_GRID_ORDER: readonly WbcCellId[] = [
  "nrbc",
  "other1",
  "other2",
  "baso",
  "eos",
  "mono",
  "stab",
  "seg",
  "lym",
] as const;

export const WBC_MILESTONES = [50, 100, 200] as const;
export type WbcMilestone = (typeof WBC_MILESTONES)[number];

export type WbcNrbcMode = "excluded" | "included";

export interface WbcCellMeta {
  id: WbcCellId;
  shortLabel: string;
  codeLabel: string;
  fullLabel: string;
  hotkey: string;
  color: string;
  isWbc: boolean;
  customizable?: boolean;
}

export const WBC_CELL_META: Record<WbcCellId, WbcCellMeta> = {
  stab: {
    id: "stab",
    shortLabel: "Çomak",
    codeLabel: "Stab",
    fullLabel: "Çomak (Bant) Nötrofil",
    hotkey: "1",
    color: "#98B91A",
    isWbc: true,
  },
  seg: {
    id: "seg",
    shortLabel: "Parçalı",
    codeLabel: "Seg",
    fullLabel: "Parçalı (Segment) Nötrofil",
    hotkey: "2",
    color: "#1B9E5A",
    isWbc: true,
  },
  lym: {
    id: "lym",
    shortLabel: "Lenf",
    codeLabel: "Lym",
    fullLabel: "Lenfosit",
    hotkey: "3",
    color: "#1D83C4",
    isWbc: true,
  },
  baso: {
    id: "baso",
    shortLabel: "Bazo",
    codeLabel: "Baso",
    fullLabel: "Bazofil",
    hotkey: "4",
    color: "#5B4BB7",
    isWbc: true,
  },
  eos: {
    id: "eos",
    shortLabel: "Eoz",
    codeLabel: "Eos",
    fullLabel: "Eozinofil",
    hotkey: "5",
    color: "#B43778",
    isWbc: true,
  },
  mono: {
    id: "mono",
    shortLabel: "Mono",
    codeLabel: "Mono",
    fullLabel: "Monosit",
    hotkey: "6",
    color: "#D94A56",
    isWbc: true,
  },
  nrbc: {
    id: "nrbc",
    shortLabel: "nRBC",
    codeLabel: "nRBC",
    fullLabel: "Çekirdekli Eritrosit (nRBC)",
    hotkey: "7",
    color: "#7C4D9E",
    isWbc: false,
  },
  other1: {
    id: "other1",
    shortLabel: "Diğer 1",
    codeLabel: "Other1",
    fullLabel: "Diğer 1",
    hotkey: "8",
    color: "#D97706",
    isWbc: true,
    customizable: true,
  },
  other2: {
    id: "other2",
    shortLabel: "Diğer 2",
    codeLabel: "Other2",
    fullLabel: "Diğer 2",
    hotkey: "9",
    color: "#64748B",
    isWbc: true,
    customizable: true,
  },
};

export const OTHER_CELL_PRESETS: readonly string[] = [
  "Blast",
  "Atipik Lenfosit",
  "Myelosit",
  "Metamyelosit",
  "Promyelosit",
  "Plazma Hücresi",
];

export type WbcCounts = Record<WbcCellId, number>;

export interface WbcCounterInput {
  counts: WbcCounts;
  nrbcMode: WbcNrbcMode;
  /** Ham (otomatik sayaç) toplam lökosit değeri (`/µL`). */
  wbcPerUl: number | null;
  other1Label?: string;
  other2Label?: string;
}

export interface WbcCellRow {
  id: WbcCellId;
  displayLabel: string;
  shortLabel: string;
  codeLabel: string;
  color: string;
  isWbc: boolean;
  count: number;
  /** `excluded` modunda `nrbc` satırı için `null` (oran yerine `/100 WBC` olarak raporlanır). */
  ratioPct: number | null;
  /** `Math.floor` uygulanmış mutlak hücre sayısı (`/µL`). */
  absPerUl: number | null;
  /** `absPerUl / 1000` (`10⁹/L`). */
  absE9L: number | null;
}

export interface WbcClinicalFlags {
  lowCount: boolean;
  significantNrbc: boolean;
  severeNeutropenia: boolean;
  moderateNeutropenia: boolean;
  leftShift: boolean;
  hasOtherCells: boolean;
}

export interface WbcCounterEvaluation {
  nrbcMode: WbcNrbcMode;
  wbcCounted: number;
  nrbcCounted: number;
  totalAllCounted: number;
  /** Aktif sayım paydası (`excluded`: `wbcCounted`, `included`: `totalAllCounted`). */
  activeTotal: number;
  rawWbcPerUl: number | null;
  /** `nRBC > 0` iken düzeltilmiş toplam lökosit (`Math.floor` uygulanmış `/µL`). */
  correctedWbcPerUl: number | null;
  /** Tam hassasiyetli düzeltilmiş WBC (ara adım gösterimi için). */
  exactCorrectedWbcPerUl: number | null;
  nrbcPer100Wbc: number | null;
  rows: WbcCellRow[];
  byId: ReadonlyMap<WbcCellId, WbcCellRow>;
  /** Toplam nötrofil (Çomak + Parçalı) sayımı, yüzdesi ve mutlak değeri (ANC). */
  totalNeutrophilCount: number;
  totalNeutrophilPct: number;
  ancPerUl: number | null;
  /** İmmatür / Total nötrofil oranı: `Stab / (Stab + Seg)`. */
  itRatio: number | null;
  flags: WbcClinicalFlags;
}

export function sanitizeOtherCellLabel(raw: string | null | undefined, fallback: string): string {
  const cleaned = (raw ?? "").trim().replace(/\s+/g, " ").slice(0, 24);
  return cleaned.length > 0 ? cleaned : fallback;
}

export function evaluateWbcCounter(input: WbcCounterInput): WbcCounterEvaluation {
  const { counts, nrbcMode, wbcPerUl } = input;
  const other1Label = sanitizeOtherCellLabel(input.other1Label, WBC_CELL_META.other1.fullLabel);
  const other2Label = sanitizeOtherCellLabel(input.other2Label, WBC_CELL_META.other2.fullLabel);

  const wbcCounted =
    counts.stab + counts.seg + counts.lym + counts.baso + counts.eos + counts.mono + counts.other1 + counts.other2;
  const nrbcCounted = counts.nrbc;
  const totalAllCounted = wbcCounted + nrbcCounted;
  const activeTotal = nrbcMode === "excluded" ? wbcCounted : totalAllCounted;

  const nrbcPer100Wbc = wbcCounted > 0 ? (nrbcCounted / wbcCounted) * 100 : null;

  const hasWbc = wbcPerUl !== null && Number.isFinite(wbcPerUl) && wbcPerUl > 0;
  const exactCorrectedWbcPerUl =
    hasWbc && totalAllCounted > 0 ? (nrbcCounted > 0 ? wbcPerUl * (wbcCounted / totalAllCounted) : wbcPerUl) : null;
  const correctedWbcPerUl = exactCorrectedWbcPerUl !== null ? Math.floor(exactCorrectedWbcPerUl) : null;

  const rows: WbcCellRow[] = WBC_CELL_IDS.map((id) => {
    const meta = WBC_CELL_META[id];
    const count = counts[id];
    const displayLabel = id === "other1" ? other1Label : id === "other2" ? other2Label : meta.fullLabel;
    const shortLabel = id === "other1" ? other1Label : id === "other2" ? other2Label : meta.shortLabel;

    let ratioPct: number | null;
    if (nrbcMode === "excluded" && !meta.isWbc) {
      ratioPct = null;
    } else {
      ratioPct = activeTotal > 0 ? (count / activeTotal) * 100 : 0;
    }

    let absPerUl: number | null = null;
    if (hasWbc && totalAllCounted > 0) {
      if (nrbcMode === "included") {
        absPerUl = Math.floor((wbcPerUl * count) / totalAllCounted);
      } else if (meta.isWbc) {
        absPerUl =
          wbcCounted > 0 && exactCorrectedWbcPerUl !== null
            ? Math.floor((exactCorrectedWbcPerUl * count) / wbcCounted)
            : null;
      } else {
        absPerUl = wbcCounted > 0 ? Math.floor((wbcPerUl * count) / totalAllCounted) : null;
      }
    }

    return {
      id,
      displayLabel,
      shortLabel,
      codeLabel: meta.codeLabel,
      color: meta.color,
      isWbc: meta.isWbc,
      count,
      ratioPct,
      absPerUl,
      absE9L: absPerUl !== null ? absPerUl / 1000 : null,
    };
  });

  const byId = new Map<WbcCellId, WbcCellRow>(rows.map((r) => [r.id, r]));
  const stabRow = byId.get("stab")!;
  const segRow = byId.get("seg")!;

  const totalNeutrophilCount = counts.stab + counts.seg;
  const totalNeutrophilPct = activeTotal > 0 ? (totalNeutrophilCount / activeTotal) * 100 : 0;
  const ancPerUl = stabRow.absPerUl !== null && segRow.absPerUl !== null ? stabRow.absPerUl + segRow.absPerUl : null;
  const itRatio = totalNeutrophilCount > 0 ? counts.stab / totalNeutrophilCount : null;

  const stabPct = stabRow.ratioPct ?? 0;

  const flags: WbcClinicalFlags = {
    lowCount: activeTotal > 0 && activeTotal < 100,
    significantNrbc: nrbcPer100Wbc !== null && nrbcPer100Wbc >= 5,
    severeNeutropenia: ancPerUl !== null && activeTotal >= 100 && ancPerUl < 500,
    moderateNeutropenia: ancPerUl !== null && activeTotal >= 100 && ancPerUl >= 500 && ancPerUl < 1000,
    leftShift: activeTotal >= 100 && ((itRatio !== null && itRatio >= 0.2) || stabPct >= 10),
    hasOtherCells: counts.other1 + counts.other2 > 0,
  };

  return {
    nrbcMode,
    wbcCounted,
    nrbcCounted,
    totalAllCounted,
    activeTotal,
    rawWbcPerUl: hasWbc ? wbcPerUl : null,
    correctedWbcPerUl,
    exactCorrectedWbcPerUl,
    nrbcPer100Wbc,
    rows,
    byId,
    totalNeutrophilCount,
    totalNeutrophilPct,
    ancPerUl,
    itRatio,
    flags,
  };
}
