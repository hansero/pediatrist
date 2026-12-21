import { PALS_2025_VITAL_GROUPS, type PalsVitalGroup } from "../data/palsVitals2025";
import { diffDaysUtc, parseIsoDateUtc } from "../units";
import { evaluatePediatricBp, type PediatricSex } from "./bloodPressure";

export type { PediatricSex };

const BOUND_EPSILON = 1e-9;
const DAYS_PER_YEAR = 365.25;
const DAYS_PER_MONTH = 30.4375;

export interface CalendarAge {
  totalDays: number;
  completedYears: number;
  remainingMonths: number;
  remainingDays: number;
  ageYearsDecimal: number;
}

export interface DirectAgeResolved {
  totalDays: number;
  completedYears: number;
  ageYearsDecimal: number;
}

export interface PediatricVitalLimitsInput {
  sex: PediatricSex;
  totalDays: number;
  completedYears: number;
  ageYearsDecimal: number;
}

export interface VitalBpP95Summary {
  tableAge: number;
  heightP50Cm: number;
  sbp95: number;
  dbp95: number;
}

export interface PediatricVitalLimitsOutput {
  group: PalsVitalGroup;
  completedYears: number;
  totalDays: number;
  ageYearsDecimal: number;
  hypotensionSbp: number;
  isOverPalsTableAge: boolean;
  isAdolescentBpRule: boolean;
  bpP95: VitalBpP95Summary | null;
}

/**
 * İki `YYYY-MM-DD` tarihi arasındaki tam takvim yaşını UTC üzerinden hesaplar.
 * Doğum gününde tam `completedYears` (örn. 1. yaş gününde `ageYearsDecimal === 1`) döner.
 */
export function calculateCalendarAge(birthIso: string, examIso: string): CalendarAge | null {
  const birth = parseIsoDateUtc(birthIso);
  const exam = parseIsoDateUtc(examIso);
  const totalDays = diffDaysUtc(birthIso, examIso);
  if (!birth || !exam || totalDays === null || totalDays < 0) return null;

  let years = exam.getUTCFullYear() - birth.getUTCFullYear();
  let months = exam.getUTCMonth() - birth.getUTCMonth();
  let days = exam.getUTCDate() - birth.getUTCDate();

  if (days < 0) {
    let prevYear = exam.getUTCFullYear();
    let prevMonth = exam.getUTCMonth() - 1;
    if (prevMonth < 0) {
      prevMonth = 11;
      prevYear -= 1;
    }
    const prevMonthDays = new Date(Date.UTC(prevYear, prevMonth + 1, 0)).getUTCDate();
    const clampedBirthDay = Math.min(birth.getUTCDate(), prevMonthDays);
    days = prevMonthDays - clampedBirthDay + exam.getUTCDate();
    months -= 1;
  }
  if (months < 0) {
    months += 12;
    years -= 1;
  }

  const ageYearsDecimal = years + Math.min(0.999, (months + days / DAYS_PER_MONTH) / 12);

  return {
    totalDays,
    completedYears: years,
    remainingMonths: months,
    remainingDays: days,
    ageYearsDecimal,
  };
}

/**
 * Yıl cinsinden doğrudan girilen yaşı PALS grubu ve hipotansiyon hesabı için normalize eder.
 */
export function resolveDirectAge(ageYears: number): DirectAgeResolved {
  return {
    totalDays: ageYears * DAYS_PER_YEAR,
    completedYears: Math.floor(ageYears + BOUND_EPSILON),
    ageYearsDecimal: ageYears,
  };
}

/**
 * Tamamlanan yaş/güne göre AHA/AAP PALS 2025 yaş grubunu seçer.
 */
export function selectPalsAgeGroup(totalDays: number, completedYears: number): PalsVitalGroup {
  if (totalDays < 28 - BOUND_EPSILON) return PALS_2025_VITAL_GROUPS[0];
  if (completedYears < 1) return PALS_2025_VITAL_GROUPS[1];
  if (completedYears < 3) return PALS_2025_VITAL_GROUPS[2];
  if (completedYears < 6) return PALS_2025_VITAL_GROUPS[3];
  if (completedYears < 12) return PALS_2025_VITAL_GROUPS[4];
  return PALS_2025_VITAL_GROUPS[5];
}

/**
 * AHA/AAP PALS 2025 hipotansiyon SKB (5. persentil) eşiğini hesaplar.
 * - `< 28 gün`: 60 mmHg
 * - `28 gün–< 1 yaş`: 70 mmHg
 * - `1–9 yaş`: 70 + (2 × tamamlanan yaş)
 * - `≥ 10 yaş`: 90 mmHg
 */
export function palsHypotensionSbp(totalDays: number, completedYears: number): number {
  if (totalDays < 28 - BOUND_EPSILON) return 60;
  if (completedYears < 1) return 70;
  if (completedYears < 10) return 70 + 2 * completedYears;
  return 90;
}

/**
 * PALS 2025 vital bulgu sınırları ile AAP 2017 medyan boy (P50) KB 95. persentil değerini birleştirir.
 */
export function evaluatePediatricVitalLimits(input: PediatricVitalLimitsInput): PediatricVitalLimitsOutput {
  const group = selectPalsAgeGroup(input.totalDays, input.completedYears);
  const hypotensionSbp = palsHypotensionSbp(input.totalDays, input.completedYears);
  const isOverPalsTableAge = input.completedYears >= 16;
  const isAdolescentBpRule = input.ageYearsDecimal >= 13 - BOUND_EPSILON;

  let bpP95: VitalBpP95Summary | null = null;
  if (input.ageYearsDecimal >= 1 - BOUND_EPSILON) {
    const bp = evaluatePediatricBp({
      sex: input.sex,
      ageYears: Math.max(1, input.ageYearsDecimal),
      heightCm: null,
    });
    bpP95 = {
      tableAge: bp.tableAge,
      heightP50Cm: bp.heightColCm,
      sbp95: bp.percentiles.sbp95,
      dbp95: bp.percentiles.dbp95,
    };
  }

  return {
    group,
    completedYears: input.completedYears,
    totalDays: input.totalDays,
    ageYearsDecimal: input.ageYearsDecimal,
    hypotensionSbp,
    isOverPalsTableAge,
    isAdolescentBpRule,
    bpP95,
  };
}
