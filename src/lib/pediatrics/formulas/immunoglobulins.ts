import {
  AKSU_2006_GROUPS,
  BAYRAM_2019_GROUPS,
  BERKEL_1994_GROUPS,
  IG_MARKERS,
  IG_SOURCE_META,
  TEZCAN_1996_GROUPS,
  type IgBerkelAgeGroup,
  type IgMarkerId,
  type IgNephelometricAgeGroup,
  type IgRangeBasis,
  type IgSourceId,
  type IgTezcanAgeGroup,
} from "../data/immunoglobulinsData";
import type { Tone } from "@/components/ui/cx";
import { formatTrClean } from "../units";

const BOUND_EPSILON = 1e-6;

export type IgEvalStatus = "severe_low" | "low" | "normal" | "high" | "severe_high" | "unavailable";

export interface IgMarkerEvaluation {
  markerId: IgMarkerId;
  label: string;
  valueMgDl: number | null;
  status: IgEvalStatus;
  statusLabel: string;
  tone: Tone;
  /** Değerlendirmede esas alınan alt–üst sınır (mg/dL). */
  evalLow: number | null;
  evalHigh: number | null;
  /** Tabloda gösterilen referans özeti. */
  primaryRangeText: string;
  /** İkincil aralık (Bayram/Aksu için %95 GA veya Min–Maks; Tezcan için ±3 SD). */
  secondaryRangeText: string;
  /** Ortalama / geometrik ortalama metni. */
  centerText: string;
  /** Varsa ek klinik/istatistik notu (ör. Min–Maks içinde ama %95 GA altında). */
  note?: string;
  /** Varsa birincil makale baskı düzeltme notu. */
  erratumNote?: string;
}

export interface IgSourceEvaluation {
  sourceId: IgSourceId;
  sourceShortLabel: string;
  sourceFullLabel: string;
  ageGroupId: string;
  ageGroupLabel: string;
  rangeBasisLabel: string;
  rows: IgMarkerEvaluation[];
  enteredCount: number;
  abnormalCount: number;
  errataNotes: string[];
}

export function selectBayramGroup(totalDays: number): IgNephelometricAgeGroup | null {
  if (totalDays < -BOUND_EPSILON || totalDays >= Math.round(19 * 365.25)) return null;
  for (const g of BAYRAM_2019_GROUPS) {
    if (totalDays >= g.minDays - BOUND_EPSILON && (g.maxDaysExclusive === null || totalDays < g.maxDaysExclusive)) {
      return g;
    }
  }
  return null;
}

export function selectAksuGroup(totalDays: number): IgNephelometricAgeGroup | null {
  if (totalDays < -BOUND_EPSILON) return null;
  for (const g of AKSU_2006_GROUPS) {
    if (totalDays >= g.minDays - BOUND_EPSILON && (g.maxDaysExclusive === null || totalDays < g.maxDaysExclusive)) {
      return g;
    }
  }
  return AKSU_2006_GROUPS[AKSU_2006_GROUPS.length - 1];
}

export function selectTezcanGroup(totalDays: number): IgTezcanAgeGroup | null {
  if (totalDays < 30 - BOUND_EPSILON) return null;
  for (const g of TEZCAN_1996_GROUPS) {
    if (totalDays >= g.minDays - BOUND_EPSILON && (g.maxDaysExclusive === null || totalDays < g.maxDaysExclusive)) {
      return g;
    }
  }
  return TEZCAN_1996_GROUPS[TEZCAN_1996_GROUPS.length - 1];
}

export function selectBerkelGroup(totalDays: number, isCord = false): IgBerkelAgeGroup | null {
  if (isCord) return BERKEL_1994_GROUPS[0];
  if (totalDays < -BOUND_EPSILON) return null;
  for (const g of BERKEL_1994_GROUPS) {
    if (g.isCord) continue;
    if (totalDays >= g.minDays - BOUND_EPSILON && (g.maxDaysExclusive === null || totalDays < g.maxDaysExclusive)) {
      return g;
    }
  }
  return BERKEL_1994_GROUPS[BERKEL_1994_GROUPS.length - 1];
}

function fmtRange(low: number, high: number, decimals = 1): string {
  return `${formatTrClean(low, decimals)}–${formatTrClean(high, decimals)}`;
}

function classifyAgainstBounds(
  value: number,
  low: number,
  high: number,
  severeLow?: number,
  severeHigh?: number
): { status: IgEvalStatus; statusLabel: string; tone: Tone } {
  if (severeLow !== undefined && value < severeLow - BOUND_EPSILON) {
    return { status: "severe_low", statusLabel: "Belirgin düşük (< −3 SD)", tone: "critical" };
  }
  if (value < low - BOUND_EPSILON) {
    return { status: "low", statusLabel: "Düşük", tone: "warning" };
  }
  if (severeHigh !== undefined && value > severeHigh + BOUND_EPSILON) {
    return { status: "severe_high", statusLabel: "Belirgin yüksek (> +3 SD)", tone: "warning" };
  }
  if (value > high + BOUND_EPSILON) {
    return { status: "high", statusLabel: "Yüksek", tone: "warning" };
  }
  return { status: "normal", statusLabel: "Normal", tone: "success" };
}

export interface EvaluateImmunoglobulinsInput {
  sourceId: IgSourceId;
  rangeBasis: IgRangeBasis;
  totalDays: number;
  isCord?: boolean;
  markerIds: readonly IgMarkerId[];
  patientValues: Partial<Record<IgMarkerId, number | null>>;
}

/**
 * Seçilen birincil makaleye göre hasta immünoglobulin değerlerini yaşa özgü referans aralıklarıyla değerlendirir.
 */
export function evaluateImmunoglobulins(input: EvaluateImmunoglobulinsInput): IgSourceEvaluation | null {
  const { sourceId, rangeBasis, totalDays, isCord = false, markerIds, patientValues } = input;
  const meta = IG_SOURCE_META[sourceId];
  const errataSet = new Set<string>();
  const rows: IgMarkerEvaluation[] = [];

  if (sourceId === "bayram_2019" || sourceId === "aksu_2006") {
    const group = sourceId === "bayram_2019" ? selectBayramGroup(totalDays) : selectAksuGroup(totalDays);
    if (!group) return null;

    const rangeBasisLabel =
      rangeBasis === "min_max" ? "Min–Maks (bireysel gözlenen aralık)" : "%95 GA (grup ortalaması güven aralığı)";

    for (const markerId of markerIds) {
      const markerMeta = IG_MARKERS.find((m) => m.id === markerId)!;
      const entry = group.values[markerId];
      const val = patientValues[markerId] ?? null;

      if (!entry) {
        rows.push({
          markerId,
          label: markerMeta.label,
          valueMgDl: val,
          status: "unavailable",
          statusLabel: "Bu yaş grubunda veri yok",
          tone: "info",
          evalLow: null,
          evalHigh: null,
          primaryRangeText: "Veri yok",
          secondaryRangeText: "—",
          centerText: "—",
        });
        continue;
      }

      if (entry.erratumNote) errataSet.add(entry.erratumNote);

      const evalLow = rangeBasis === "min_max" ? entry.min : entry.ciLow;
      const evalHigh = rangeBasis === "min_max" ? entry.max : entry.ciHigh;
      const minMaxText = fmtRange(entry.min, entry.max, 2);
      const ciText = `${fmtRange(entry.ciLow, entry.ciHigh, 2)}${entry.erratumNote ? "†" : ""}`;
      const centerText = `${formatTrClean(entry.geoMean, 2)} ± ${formatTrClean(entry.sd, 2)}`;

      if (val === null) {
        rows.push({
          markerId,
          label: markerMeta.label,
          valueMgDl: null,
          status: "unavailable",
          statusLabel: "—",
          tone: "info",
          evalLow,
          evalHigh,
          primaryRangeText: rangeBasis === "min_max" ? minMaxText : ciText,
          secondaryRangeText: rangeBasis === "min_max" ? ciText : minMaxText,
          centerText,
          erratumNote: entry.erratumNote,
        });
        continue;
      }

      const judged = classifyAgainstBounds(val, evalLow, evalHigh);
      let note: string | undefined;
      if (rangeBasis === "min_max" && judged.status === "normal") {
        if (val < entry.ciLow - BOUND_EPSILON) {
          note = `Min–Maks içinde; grup ort. %95 GA (${fmtRange(entry.ciLow, entry.ciHigh, 2)}) altında`;
        } else if (val > entry.ciHigh + BOUND_EPSILON) {
          note = `Min–Maks içinde; grup ort. %95 GA (${fmtRange(entry.ciLow, entry.ciHigh, 2)}) üzerinde`;
        }
      } else if (rangeBasis === "ci95" && judged.status !== "normal") {
        if (val >= entry.min - BOUND_EPSILON && val <= entry.max + BOUND_EPSILON) {
          note = `Grup ort. %95 GA dışında ancak gözlenen Min–Maks (${minMaxText}) içinde`;
        }
      }

      rows.push({
        markerId,
        label: markerMeta.label,
        valueMgDl: val,
        status: judged.status,
        statusLabel: judged.statusLabel,
        tone: judged.tone,
        evalLow,
        evalHigh,
        primaryRangeText: rangeBasis === "min_max" ? minMaxText : ciText,
        secondaryRangeText: rangeBasis === "min_max" ? ciText : minMaxText,
        centerText,
        note,
        erratumNote: entry.erratumNote,
      });
    }

    return {
      sourceId,
      sourceShortLabel: meta.shortLabel,
      sourceFullLabel: meta.fullLabel,
      ageGroupId: group.id,
      ageGroupLabel: group.label,
      rangeBasisLabel,
      rows,
      enteredCount: rows.filter((r) => r.valueMgDl !== null).length,
      abnormalCount: rows.filter((r) => r.valueMgDl !== null && r.status !== "normal" && r.status !== "unavailable")
        .length,
      errataNotes: [...errataSet],
    };
  }

  if (sourceId === "tezcan_1996") {
    const group = selectTezcanGroup(totalDays);
    if (!group) return null;

    const isFirstGroup = group.id === "1_2m";
    const rangeBasisLabel = isFirstGroup ? "±1 SD (kaynak tablo 1–2 ay satırı)" : "±2 SD (ve ±3 SD eşiği)";

    for (const markerId of markerIds) {
      const markerMeta = IG_MARKERS.find((m) => m.id === markerId)!;
      const entry = group.values[markerId];
      const val = patientValues[markerId] ?? null;

      if (!entry) {
        rows.push({
          markerId,
          label: markerMeta.label,
          valueMgDl: val,
          status: "unavailable",
          statusLabel: "Bu kaynakta veri yok",
          tone: "info",
          evalLow: null,
          evalHigh: null,
          primaryRangeText: "Veri yok",
          secondaryRangeText: "—",
          centerText: "—",
        });
        continue;
      }

      if (entry.erratumNote) errataSet.add(entry.erratumNote);

      const primaryRangeText = fmtRange(entry.sd2Low, entry.sd2High, 1);
      const effectiveSd3High =
        entry.erratumInvalidSd3High || (entry.sd3High !== undefined && entry.sd3High < entry.sd2High)
          ? undefined
          : entry.sd3High;
      const secondaryRangeText =
        entry.sd3Low !== undefined && entry.sd3High !== undefined
          ? `${fmtRange(entry.sd3Low, entry.sd3High, 1)}${effectiveSd3High === undefined ? "†" : ""}`
          : "—";
      const centerText = `${formatTrClean(entry.mean, 1)}${entry.erratumNote ? "†" : ""}`;

      if (val === null) {
        rows.push({
          markerId,
          label: markerMeta.label,
          valueMgDl: null,
          status: "unavailable",
          statusLabel: "—",
          tone: "info",
          evalLow: entry.sd2Low,
          evalHigh: entry.sd2High,
          primaryRangeText,
          secondaryRangeText,
          centerText,
          erratumNote: entry.erratumNote,
        });
        continue;
      }

      const judged = classifyAgainstBounds(val, entry.sd2Low, entry.sd2High, entry.sd3Low, effectiveSd3High);
      rows.push({
        markerId,
        label: markerMeta.label,
        valueMgDl: val,
        status: judged.status,
        statusLabel:
          entry.isSd1Only && judged.status === "low"
            ? "Düşük (< −1 SD)"
            : entry.isSd1Only && judged.status === "high"
              ? "Yüksek (> +1 SD)"
              : judged.statusLabel,
        tone: judged.tone,
        evalLow: entry.sd2Low,
        evalHigh: entry.sd2High,
        primaryRangeText,
        secondaryRangeText,
        centerText,
        erratumNote: entry.erratumNote,
      });
    }

    return {
      sourceId,
      sourceShortLabel: meta.shortLabel,
      sourceFullLabel: meta.fullLabel,
      ageGroupId: group.id,
      ageGroupLabel: group.label,
      rangeBasisLabel,
      rows,
      enteredCount: rows.filter((r) => r.valueMgDl !== null).length,
      abnormalCount: rows.filter((r) => r.valueMgDl !== null && r.status !== "normal" && r.status !== "unavailable")
        .length,
      errataNotes: [...errataSet],
    };
  }

  // Berkel & Tezcan (1994) — RID IgG1–3
  const group = selectBerkelGroup(totalDays, isCord);
  if (!group) return null;

  for (const markerId of markerIds) {
    const markerMeta = IG_MARKERS.find((m) => m.id === markerId)!;
    const val = patientValues[markerId] ?? null;
    const entry =
      markerId === "igg1" || markerId === "igg2" || markerId === "igg3" ? group.values[markerId] : undefined;

    if (!entry) {
      rows.push({
        markerId,
        label: markerMeta.label,
        valueMgDl: val,
        status: "unavailable",
        statusLabel: "Bu kaynakta veri yok",
        tone: "info",
        evalLow: null,
        evalHigh: null,
        primaryRangeText: "Veri yok",
        secondaryRangeText: "—",
        centerText: "—",
      });
      continue;
    }

    const primaryRangeText = fmtRange(entry.min, entry.max, 0);
    const centerText = formatTrClean(entry.geoMean, 0);

    if (val === null) {
      rows.push({
        markerId,
        label: markerMeta.label,
        valueMgDl: null,
        status: "unavailable",
        statusLabel: "—",
        tone: "info",
        evalLow: entry.min,
        evalHigh: entry.max,
        primaryRangeText,
        secondaryRangeText: `${fmtRange(entry.min / 100, entry.max / 100, 2)} g/L`,
        centerText,
      });
      continue;
    }

    const judged = classifyAgainstBounds(val, entry.min, entry.max);
    rows.push({
      markerId,
      label: markerMeta.label,
      valueMgDl: val,
      status: judged.status,
      statusLabel: judged.statusLabel,
      tone: judged.tone,
      evalLow: entry.min,
      evalHigh: entry.max,
      primaryRangeText,
      secondaryRangeText: `${fmtRange(entry.min / 100, entry.max / 100, 2)} g/L`,
      centerText,
    });
  }

  return {
    sourceId,
    sourceShortLabel: meta.shortLabel,
    sourceFullLabel: meta.fullLabel,
    ageGroupId: group.id,
    ageGroupLabel: group.label,
    rangeBasisLabel: "Gözlenen aralık (Min–Maks; orijinal g/L × 100)",
    rows,
    enteredCount: rows.filter((r) => r.valueMgDl !== null).length,
    abnormalCount: rows.filter((r) => r.valueMgDl !== null && r.status !== "normal" && r.status !== "unavailable")
      .length,
    errataNotes: [...errataSet],
  };
}
