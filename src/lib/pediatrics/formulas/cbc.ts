import type { Tone } from "@/components/ui/cx";
import {
  CALIPER_CBC_2020_PARAMS,
  type CbcAgePartition,
  type CbcParamDef,
  type CbcParamId,
} from "../data/caliperCbc2020";
import type { PediatricSex } from "./vitalSigns";

const BOUND_EPSILON = 1e-9;

export type CbcEvalStatus = "low" | "normal" | "high" | "not_entered";
export type CbcAnemiaType = "microcytic" | "normocytic" | "macrocytic" | "unspecified" | null;

export interface CbcParamEvaluation {
  param: CbcParamDef;
  partition: CbcAgePartition;
  value: number | null;
  status: CbcEvalStatus;
  statusLabel: string;
  tone?: Tone;
}

export interface CbcAbsPctMismatch {
  label: string;
  absId: CbcParamId;
  pctId: CbcParamId;
  enteredAbs: number;
  pct: number;
  expectedAbs: number;
}

export interface CbcAbsExceedsWbc {
  label: string;
  absId: CbcParamId;
  enteredAbs: number;
  wbc: number;
}

export type CbcDiffAbsSumStatus = "above" | "below" | null;

export interface CbcClinicalFlags {
  anemiaType: CbcAnemiaType;
  pancytopenia: boolean;
  anemiaWithLowPlt: boolean;
  anemiaWithHighPlt: boolean;
  anemiaWithHighWbc: boolean;
  isolatedThrombocytopenia: boolean;
  highMchc: boolean;
  severeAnemia: boolean;
  severeThrombocytopenia: boolean;
  severeNeutropenia: boolean;
  ironScreeningGap: boolean;
  diffPctSum: number | null;
  diffPctSumMismatch: boolean;
  absPctMismatches: CbcAbsPctMismatch[];
  absExceedsWbc: CbcAbsExceedsWbc[];
  diffAbsSum: number | null;
  diffAbsSumStatus: CbcDiffAbsSumStatus;
}

export interface PediatricCbcInput {
  sex: PediatricSex;
  ageYearsDecimal: number;
  totalDays: number;
  values: Partial<Record<CbcParamId, number | null>>;
}

export interface PediatricCbcOutput {
  evaluations: CbcParamEvaluation[];
  byId: ReadonlyMap<CbcParamId, CbcParamEvaluation>;
  enteredCount: number;
  abnormalCount: number;
  isEvaluationMode: boolean;
  isNeonate: boolean;
  isEarlyInfant: boolean;
  isIronScreeningAge: boolean;
  /** WHO 2024 anemi kılavuzu 6–23 ay (< 10,5 g/dL) alt bandı. */
  isWho2024InfantBand: boolean;
  flags: CbcClinicalFlags;
}

export function selectCbcPartition(def: CbcParamDef, sex: PediatricSex, ageYears: number): CbcAgePartition | null {
  if (ageYears < -BOUND_EPSILON || ageYears >= 21 - BOUND_EPSILON) return null;
  const list = sex === "male" ? def.male : def.female;
  for (const part of list) {
    if (ageYears >= part.minYears - BOUND_EPSILON && ageYears < part.maxYearsExclusive - BOUND_EPSILON) {
      return part;
    }
  }
  return list[list.length - 1] ?? null;
}

function classifyValue(
  value: number | null,
  partition: CbcAgePartition
): { status: CbcEvalStatus; statusLabel: string; tone?: Tone } {
  if (value === null || value === undefined) {
    return { status: "not_entered", statusLabel: "—" };
  }
  if (value < partition.low - BOUND_EPSILON) {
    return { status: "low", statusLabel: "Düşük", tone: "warning" };
  }
  if (value > partition.high + BOUND_EPSILON) {
    return { status: "high", statusLabel: "Yüksek", tone: "warning" };
  }
  return { status: "normal", statusLabel: "Normal", tone: "success" };
}

/**
 * Standart 21 parametreli Tam Kan Sayımı (CBC) değerlendiricisi (CALIPER 2020, 0–<21 yaş).
 * Yalnızca yaş ve cinsiyet girildiğinde referans aralıklarını; hasta değerleri girildiğinde
 * durum sınıflaması, çoklu seri paternleri ve yalancı sonuç uyarı bayraklarını üretir.
 */
export function evaluatePediatricCbc(input: PediatricCbcInput): PediatricCbcOutput {
  const { sex, ageYearsDecimal, totalDays, values } = input;
  const evaluations: CbcParamEvaluation[] = [];
  const byId = new Map<CbcParamId, CbcParamEvaluation>();

  let enteredCount = 0;
  let abnormalCount = 0;

  for (const param of CALIPER_CBC_2020_PARAMS) {
    const partition = selectCbcPartition(param, sex, ageYearsDecimal);
    if (!partition) {
      throw new Error(`CALIPER CBC yaş aralığı dışında değer (${param.id}, ${ageYearsDecimal})`);
    }
    const rawVal = values[param.id];
    const value = typeof rawVal === "number" && Number.isFinite(rawVal) ? rawVal : null;
    const { status, statusLabel, tone } = classifyValue(value, partition);

    if (value !== null) {
      enteredCount += 1;
      if (status === "low" || status === "high") abnormalCount += 1;
    }

    const item: CbcParamEvaluation = { param, partition, value, status, statusLabel, tone };
    evaluations.push(item);
    byId.set(param.id, item);
  }

  const hbEval = byId.get("hb")!;
  const mcvEval = byId.get("mcv")!;
  const mchcEval = byId.get("mchc")!;
  const pltEval = byId.get("plt")!;
  const wbcEval = byId.get("wbc")!;
  const neutEval = byId.get("neutAbs")!;

  const lowHb = hbEval.status === "low";
  const lowPlt = pltEval.status === "low";
  const highPlt = pltEval.status === "high";
  const lowWbc = wbcEval.status === "low";
  const highWbc = wbcEval.status === "high";
  const lowNeut = neutEval.status === "low";

  let anemiaType: CbcAnemiaType = null;
  if (lowHb) {
    if (mcvEval.status === "low") anemiaType = "microcytic";
    else if (mcvEval.status === "high") anemiaType = "macrocytic";
    else if (mcvEval.status === "normal") anemiaType = "normocytic";
    else anemiaType = "unspecified";
  }

  const pancytopenia = lowHb && lowPlt && (lowWbc || lowNeut);
  const anemiaWithLowPlt = lowHb && lowPlt && !pancytopenia;
  const anemiaWithHighPlt = lowHb && highPlt;
  const anemiaWithHighWbc = lowHb && highWbc;
  const isolatedThrombocytopenia = lowPlt && !lowHb && !lowWbc && !lowNeut;

  const isNeonate = totalDays < 28 - BOUND_EPSILON;
  const isEarlyInfant = totalDays >= 28 - BOUND_EPSILON && totalDays < 183 - BOUND_EPSILON;
  const isIronScreeningAge = totalDays >= 183 - BOUND_EPSILON && ageYearsDecimal < 6 - BOUND_EPSILON;
  const isWho2024InfantBand = totalDays >= 183 - BOUND_EPSILON && ageYearsDecimal < 2 - BOUND_EPSILON;

  const ironScreeningGap =
    isIronScreeningAge && hbEval.value !== null && hbEval.value < 11.0 - BOUND_EPSILON && hbEval.status === "normal";

  const pctIds: CbcParamId[] = ["neutPct", "lymphPct", "monoPct", "eosPct", "basoPct"];
  const pctValues = pctIds.map((id) => byId.get(id)!.value);
  const allPctEntered = pctValues.every((v): v is number => v !== null);
  const diffPctSum = allPctEntered ? pctValues.reduce((sum, v) => sum + v, 0) : null;
  const diffPctSumMismatch =
    diffPctSum !== null && (diffPctSum < 95 - BOUND_EPSILON || diffPctSum > 105 + BOUND_EPSILON);

  // Veri kalitesi ve # / % tutarlılık kontrolleri
  const diffPairs: ReadonlyArray<{ label: string; absId: CbcParamId; pctId: CbcParamId }> = [
    { label: "Nötrofil", absId: "neutAbs", pctId: "neutPct" },
    { label: "Lenfosit", absId: "lymphAbs", pctId: "lymphPct" },
    { label: "Monosit", absId: "monoAbs", pctId: "monoPct" },
    { label: "Eozinofil", absId: "eosAbs", pctId: "eosPct" },
    { label: "Bazofil", absId: "basoAbs", pctId: "basoPct" },
  ];

  const wbcVal = wbcEval.value;
  const absPctMismatches: CbcAbsPctMismatch[] = [];
  const absExceedsWbc: CbcAbsExceedsWbc[] = [];

  for (const pair of diffPairs) {
    const absVal = byId.get(pair.absId)!.value;
    const pctVal = byId.get(pair.pctId)!.value;

    if (wbcVal !== null && wbcVal > 0 && absVal !== null && pctVal !== null) {
      const expectedAbs = (wbcVal * pctVal) / 100;
      const tol = Math.max(0.15 * expectedAbs, 0.15);
      if (Math.abs(absVal - expectedAbs) > tol + BOUND_EPSILON) {
        absPctMismatches.push({
          label: pair.label,
          absId: pair.absId,
          pctId: pair.pctId,
          enteredAbs: absVal,
          pct: pctVal,
          expectedAbs,
        });
      }
    }

    if (wbcVal !== null && absVal !== null && absVal > wbcVal + 0.2 + BOUND_EPSILON) {
      absExceedsWbc.push({
        label: pair.label,
        absId: pair.absId,
        enteredAbs: absVal,
        wbc: wbcVal,
      });
    }
  }

  const absValues = diffPairs.map((pair) => byId.get(pair.absId)!.value);
  const allAbsEntered = wbcVal !== null && wbcVal > 0 && absValues.every((v): v is number => v !== null);
  const diffAbsSum = allAbsEntered ? absValues.reduce((sum, v) => sum + v, 0) : null;
  let diffAbsSumStatus: CbcDiffAbsSumStatus = null;
  if (diffAbsSum !== null && wbcVal !== null) {
    const sumTol = Math.max(0.15 * wbcVal, 0.3);
    if (diffAbsSum > wbcVal + sumTol + BOUND_EPSILON) {
      diffAbsSumStatus = "above";
    } else if (diffAbsSum < wbcVal - sumTol - BOUND_EPSILON) {
      diffAbsSumStatus = "below";
    }
  }

  return {
    evaluations,
    byId,
    enteredCount,
    abnormalCount,
    isEvaluationMode: enteredCount > 0,
    isNeonate,
    isEarlyInfant,
    isIronScreeningAge,
    isWho2024InfantBand,
    flags: {
      anemiaType,
      pancytopenia,
      anemiaWithLowPlt,
      anemiaWithHighPlt,
      anemiaWithHighWbc,
      isolatedThrombocytopenia,
      highMchc: mchcEval.status === "high",
      severeAnemia: hbEval.value !== null && hbEval.value < 7.0 - BOUND_EPSILON,
      severeThrombocytopenia: pltEval.value !== null && pltEval.value < 50 - BOUND_EPSILON,
      severeNeutropenia: neutEval.value !== null && neutEval.value < 0.5 - BOUND_EPSILON,
      ironScreeningGap,
      diffPctSum,
      diffPctSumMismatch,
      absPctMismatches,
      absExceedsWbc,
      diffAbsSum,
      diffAbsSumStatus,
    },
  };
}
