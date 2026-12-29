import type { Tone } from "@/components/ui/cx";
import {
  LYMPH_SOURCES,
  getLymphMarkersFor,
  type LymphAgeBracket,
  type LymphMarkerDef,
  type LymphPanelId,
  type LymphRange,
  type LymphSourceId,
} from "../data/lymphocyteSubsetsData";
import { formatTrClean } from "../units";

const BOUND_EPSILON = 1e-6;

export type LymphEvalStatus = "low" | "normal" | "high" | "erratum" | "not_entered";

export interface LymphMarkerEvalRow {
  marker: LymphMarkerDef;
  value: number | null;
  range: LymphRange;
  status: LymphEvalStatus;
  statusLabel: string;
  tone: Tone;
  rangeText: string;
  medianText: string;
  unitLabel: string;
}

export interface LymphEvaluationResult {
  sourceId: LymphSourceId;
  sourceShortLabel: string;
  sourceFullLabel: string;
  statsLabel: string;
  panelId: LymphPanelId;
  panelLabel: string;
  ageIndex: number;
  ageGroup: LymphAgeBracket;
  rows: LymphMarkerEvalRow[];
  enteredCount: number;
  abnormalCount: number;
  errataNotes: string[];
}

export function selectLymphAgeIndex(sourceId: LymphSourceId, totalDays: number, isCord = false): number | null {
  const src = LYMPH_SOURCES[sourceId];
  if (isCord) {
    const cordIdx = src.ageGroups.findIndex((g) => g.isCord);
    return cordIdx >= 0 ? cordIdx : null;
  }
  if (totalDays < -BOUND_EPSILON) return null;
  for (let i = 0; i < src.ageGroups.length; i++) {
    const g = src.ageGroups[i];
    if (g.isCord) continue;
    if (totalDays >= g.minDays - BOUND_EPSILON && (g.maxDaysExclusive === null || totalDays < g.maxDaysExclusive)) {
      return i;
    }
  }
  return null;
}

export function formatLymphRange(range: LymphRange, unitKind: LymphMarkerDef["unitKind"]): string {
  const dec = unitKind === "pct" ? 2 : 0;
  const base = `${formatTrClean(range.low, dec)}–${formatTrClean(range.high, dec)}`;
  return range.erratumNote ? `${base}†` : base;
}

export function formatLymphMedian(range: LymphRange, unitKind: LymphMarkerDef["unitKind"]): string {
  const dec = unitKind === "pct" ? 2 : 0;
  return formatTrClean(range.med, dec);
}

export interface EvaluateLymphocyteSubsetsInput {
  sourceId: LymphSourceId;
  panelId: LymphPanelId;
  unitFilter: "pct" | "abs";
  totalDays: number;
  isCord?: boolean;
  patientValues: Record<string, number | null>;
}

/**
 * Seçilen birincil makale, panel ve yaş grubuna göre hasta lenfosit alt grubu sonuçlarını değerlendirir.
 */
export function evaluateLymphocyteSubsets(input: EvaluateLymphocyteSubsetsInput): LymphEvaluationResult | null {
  const { sourceId, panelId, unitFilter, totalDays, isCord = false, patientValues } = input;
  const src = LYMPH_SOURCES[sourceId];
  const ageIndex = selectLymphAgeIndex(sourceId, totalDays, isCord);
  if (ageIndex === null) return null;

  const panelDef = src.panels.find((p) => p.id === panelId) ?? src.panels[0];
  const effectiveUnit: "pct" | "abs" =
    panelDef.hasPct && panelDef.hasAbs ? unitFilter : panelDef.hasPct ? "pct" : "abs";
  const markers = getLymphMarkersFor(sourceId, panelDef.id, effectiveUnit);
  const ageGroup = src.ageGroups[ageIndex];
  const errataSet = new Set<string>();

  const rows: LymphMarkerEvalRow[] = markers.map((marker) => {
    const range = marker.byAge[ageIndex];
    if (range.erratumNote) errataSet.add(range.erratumNote);

    const val = patientValues[marker.id] ?? null;
    const unitLabel = marker.unitKind === "pct" ? "%" : marker.unitKind === "trec" ? "/100 ng DNA" : "/µL";
    const rangeText = formatLymphRange(range, marker.unitKind);
    const medianText = formatLymphMedian(range, marker.unitKind);

    if (val === null) {
      return {
        marker,
        value: null,
        range,
        status: "not_entered",
        statusLabel: "—",
        tone: "info",
        rangeText,
        medianText,
        unitLabel,
      };
    }

    if (range.erratumInvalidRange) {
      return {
        marker,
        value: val,
        range,
        status: "erratum",
        statusLabel: range.erratumNote?.includes("yuvarla")
          ? "Yuvarlama nedeniyle sınıflama dışı†"
          : "Kaynak basım tutarsızlığı†",
        tone: "info",
        rangeText,
        medianText,
        unitLabel,
      };
    }

    if (val < range.low - BOUND_EPSILON) {
      return {
        marker,
        value: val,
        range,
        status: "low",
        statusLabel: "Düşük",
        tone: "warning",
        rangeText,
        medianText,
        unitLabel,
      };
    }

    if (val > range.high + BOUND_EPSILON) {
      return {
        marker,
        value: val,
        range,
        status: "high",
        statusLabel: "Yüksek",
        tone: "warning",
        rangeText,
        medianText,
        unitLabel,
      };
    }

    return {
      marker,
      value: val,
      range,
      status: "normal",
      statusLabel: "Normal",
      tone: "success",
      rangeText,
      medianText,
      unitLabel,
    };
  });

  return {
    sourceId,
    sourceShortLabel: src.shortLabel,
    sourceFullLabel: src.fullLabel,
    statsLabel: src.statsLabel,
    panelId: panelDef.id,
    panelLabel: panelDef.label,
    ageIndex,
    ageGroup,
    rows,
    enteredCount: rows.filter((row) => row.value !== null).length,
    abnormalCount: rows.filter((row) => row.status === "low" || row.status === "high").length,
    errataNotes: [...errataSet],
  };
}
