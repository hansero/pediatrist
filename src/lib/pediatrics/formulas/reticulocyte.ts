import type { Tone } from "@/components/ui/cx";
import { CALIPER_CBC_BY_ID } from "../data/caliperCbc2020";
import {
  CALIPER_RET_2020_PARAMS,
  type RetAgePartition,
  type RetParamDef,
  type RetParamId,
} from "../data/caliperReticulocyte2020";
import { selectCbcPartition } from "./cbc";
import type { PediatricSex } from "./vitalSigns";

const BOUND_EPSILON = 1e-9;

export type RetEvalStatus = "low" | "normal" | "high" | "not_entered";
export type RpiClassification = "non_anemic" | "adequate_marrow" | "hypoproliferative";

export interface RetParamEvaluation {
  param: RetParamDef;
  partition: RetAgePartition;
  value: number | null;
  status: RetEvalStatus;
  statusLabel: string;
  tone?: Tone;
  /** `retAbs` girilmediğinde `RBC × Ret % × 10` ile türetildiyse `true`. */
  isDerivedFromRbc?: boolean;
}

export interface RetRpiResult {
  hctPct: number;
  expectedNormalHctPct: number;
  hctRefLow: number;
  hctRefHigh: number;
  isAnemicByHct: boolean;
  correctedRetPct: number;
  maturationDays: number;
  rpi: number;
  classification: RpiClassification;
}

export interface RetAbsPctMismatch {
  enteredAbs: number;
  expectedAbs: number;
  rbc: number;
  retPct: number;
}

export interface RetClinicalFlags {
  earlyMarrowRegeneration: boolean;
  spuriousRetReminder: boolean;
  retAbsPctMismatch: RetAbsPctMismatch | null;
}

export interface PediatricRetInput {
  sex: PediatricSex;
  ageYearsDecimal: number;
  totalDays: number;
  retPct: number | null;
  retAbs: number | null;
  mrv: number | null;
  irf: number | null;
  hctPct: number | null;
  rbc: number | null;
}

export interface PediatricRetOutput {
  evaluations: RetParamEvaluation[];
  byId: ReadonlyMap<RetParamId, RetParamEvaluation>;
  enteredCount: number;
  abnormalCount: number;
  isEvaluationMode: boolean;
  isNeonate: boolean;
  isEarlyInfant: boolean;
  hctRefLow: number;
  hctRefHigh: number;
  expectedNormalHctPct: number;
  rpiResult: RetRpiResult | null;
  flags: RetClinicalFlags;
}

export function selectRetPartition(def: RetParamDef, ageYears: number): RetAgePartition | null {
  if (ageYears < -BOUND_EPSILON || ageYears >= 21 - BOUND_EPSILON) return null;
  for (const part of def.partitions) {
    if (ageYears >= part.minYears - BOUND_EPSILON && ageYears < part.maxYearsExclusive - BOUND_EPSILON) {
      return part;
    }
  }
  return def.partitions[def.partitions.length - 1] ?? null;
}

/** Hillman (1969) hematokrit bazlı retikülosit olgunlaşma süresi (gün). */
export function hillmanMaturationDays(hctPct: number): number {
  if (hctPct >= 40 - BOUND_EPSILON) return 1.0;
  if (hctPct >= 30 - BOUND_EPSILON) return 1.5;
  if (hctPct >= 20 - BOUND_EPSILON) return 2.0;
  return 2.5;
}

function classifyValue(
  value: number | null,
  partition: RetAgePartition
): { status: RetEvalStatus; statusLabel: string; tone?: Tone } {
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
 * CALIPER 2020 (0–<21 yaş) 4 IVD retikülosit parametresinin değerlendirilmesi ve
 * isteğe bağlı Düzeltilmiş Retikülosit % (CRC) / Retikülosit Üretim İndeksi (RPI) hesabı.
 */
export function evaluatePediatricReticulocyte(input: PediatricRetInput): PediatricRetOutput {
  const { sex, ageYearsDecimal, totalDays, retPct, retAbs: retAbsInput, mrv, irf, hctPct, rbc } = input;

  const hctParam = CALIPER_CBC_BY_ID.get("hct")!;
  const hctPart = selectCbcPartition(hctParam, sex, ageYearsDecimal);
  if (!hctPart) {
    throw new Error(`CALIPER Hct yaş aralığı dışında değer (${ageYearsDecimal})`);
  }
  const expectedNormalHctPct = (hctPart.low + hctPart.high) / 2;

  const canDeriveAbs = retAbsInput === null && rbc !== null && rbc > 0 && retPct !== null;
  const effectiveRetAbs = canDeriveAbs ? rbc * retPct * 10 : retAbsInput;

  const rawMap: Record<RetParamId, number | null> = {
    retPct,
    retAbs: effectiveRetAbs,
    mrv,
    irf,
  };

  const evaluations: RetParamEvaluation[] = [];
  const byId = new Map<RetParamId, RetParamEvaluation>();
  let enteredCount = 0;
  let abnormalCount = 0;

  for (const param of CALIPER_RET_2020_PARAMS) {
    const partition = selectRetPartition(param, ageYearsDecimal);
    if (!partition) {
      throw new Error(`CALIPER retikülosit yaş aralığı dışında değer (${param.id}, ${ageYearsDecimal})`);
    }
    const val = rawMap[param.id];
    const value = typeof val === "number" && Number.isFinite(val) ? val : null;
    const { status, statusLabel, tone } = classifyValue(value, partition);

    if (value !== null) {
      enteredCount += 1;
      if (status === "low" || status === "high") abnormalCount += 1;
    }

    const item: RetParamEvaluation = {
      param,
      partition,
      value,
      status,
      statusLabel,
      tone,
      ...(param.id === "retAbs" && canDeriveAbs ? { isDerivedFromRbc: true } : {}),
    };
    evaluations.push(item);
    byId.set(param.id, item);
  }

  // CRC & RPI (yalnızca retPct ve hctPct girildiğinde)
  let rpiResult: RetRpiResult | null = null;
  if (retPct !== null && hctPct !== null) {
    const isAnemicByHct = hctPct < hctPart.low - BOUND_EPSILON;
    const correctedRetPct = retPct * (hctPct / expectedNormalHctPct);
    const maturationDays = hillmanMaturationDays(hctPct);
    const rpi = correctedRetPct / maturationDays;
    const classification: RpiClassification = !isAnemicByHct
      ? "non_anemic"
      : rpi >= 2.0 - BOUND_EPSILON
        ? "adequate_marrow"
        : "hypoproliferative";

    rpiResult = {
      hctPct,
      expectedNormalHctPct,
      hctRefLow: hctPart.low,
      hctRefHigh: hctPart.high,
      isAnemicByHct,
      correctedRetPct,
      maturationDays,
      rpi,
      classification,
    };
  }

  // Veri kalitesi ve klinik bayraklar
  const retPctStatus = byId.get("retPct")!.status;
  const retAbsStatus = byId.get("retAbs")!.status;
  const irfStatus = byId.get("irf")!.status;

  const earlyMarrowRegeneration =
    irfStatus === "high" &&
    (retPctStatus === "low" || retPctStatus === "normal" || retAbsStatus === "low" || retAbsStatus === "normal");

  const spuriousRetReminder = retPctStatus === "high" || retAbsStatus === "high";

  let retAbsPctMismatch: RetAbsPctMismatch | null = null;
  if (rbc !== null && rbc > 0 && retPct !== null && retAbsInput !== null) {
    const expectedAbs = rbc * retPct * 10;
    const tol = Math.max(0.15 * expectedAbs, 10);
    if (Math.abs(retAbsInput - expectedAbs) > tol + BOUND_EPSILON) {
      retAbsPctMismatch = {
        enteredAbs: retAbsInput,
        expectedAbs,
        rbc,
        retPct,
      };
    }
  }

  return {
    evaluations,
    byId,
    enteredCount,
    abnormalCount,
    isEvaluationMode: enteredCount > 0 || rpiResult !== null,
    isNeonate: totalDays < 28 - BOUND_EPSILON,
    isEarlyInfant: totalDays >= 28 - BOUND_EPSILON && totalDays < 183 - BOUND_EPSILON,
    hctRefLow: hctPart.low,
    hctRefHigh: hctPart.high,
    expectedNormalHctPct,
    rpiResult,
    flags: {
      earlyMarrowRegeneration,
      spuriousRetReminder,
      retAbsPctMismatch,
    },
  };
}
