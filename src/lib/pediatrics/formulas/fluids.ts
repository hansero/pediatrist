import { costeffBsa } from "./bsa";

/** İntravenöz potasyum güvenlik referans limitleri (`fluid_check` ve `iv_maintenance_fluid` tek kaynaktır). */
export const POTASSIUM_LIMITS = {
  maxDailyMeqPerKg: 4,
  maxWeightRateMeqPerKgH: 0.2,
  maxAbsRateMeqPerH: 10,
} as const;

export const MAINTENANCE_MAX_BSA_M2 = 2;
export const MAINTENANCE_ADULT_CAP_ML = 2400;
export const MAINTENANCE_PERIPHERAL_K_MAX_MEQ_L = 40;

export type MaintenanceVolumeMethod = "holliday_segar" | "bsa" | "kg";
export type MaintenanceKMode = "none" | "meq_l" | "cc_kg";

export type MaintenanceSolutionId =
  | "d5_ns"
  | "d5_half_ns"
  | "d333_third_ns"
  | "d5_fifth_ns"
  | "ns_09"
  | "d5w"
  | "ringer_lactate"
  | "izolyte_p"
  | "izolyte_m"
  | "izolyte_s";

export interface MaintenanceSolutionDef {
  id: MaintenanceSolutionId;
  label: string;
  shortOrderName: string;
  naMeqL: number;
  baseKMeqL: number;
  dextrosePct: number;
  isHypotonic: boolean;
}

/** Türkiye KÜB verilerine göre doğrulanmış 10 hazır jenerik ve dengeli IV idame solüsyonu. */
export const MAINTENANCE_SOLUTIONS: readonly MaintenanceSolutionDef[] = [
  {
    id: "d5_ns",
    label: "%5 Dekstroz + %0,9 NaCl (İzotonik — AAP 2018 1. tercih)",
    shortOrderName: "%5 Dekstroz + %0,9 NaCl",
    naMeqL: 154,
    baseKMeqL: 0,
    dextrosePct: 5,
    isHypotonic: false,
  },
  {
    id: "d5_half_ns",
    label: "%5 Dekstroz + %0,45 NaCl (1/2 SF)",
    shortOrderName: "%5 Dekstroz + %0,45 NaCl",
    naMeqL: 77,
    baseKMeqL: 0,
    dextrosePct: 5,
    isHypotonic: true,
  },
  {
    id: "d333_third_ns",
    label: "%3,33 Dekstroz + %0,3 NaCl (1/3 İzodeks)",
    shortOrderName: "%3,33 Dekstroz + %0,3 NaCl (1/3)",
    naMeqL: 51,
    baseKMeqL: 0,
    dextrosePct: 3.33,
    isHypotonic: true,
  },
  {
    id: "d5_fifth_ns",
    label: "%5 Dekstroz + %0,2 NaCl (1/5 SF)",
    shortOrderName: "%5 Dekstroz + %0,2 NaCl",
    naMeqL: 34,
    baseKMeqL: 0,
    dextrosePct: 5,
    isHypotonic: true,
  },
  {
    id: "ns_09",
    label: "%0,9 NaCl (İzotonik SF)",
    shortOrderName: "%0,9 NaCl",
    naMeqL: 154,
    baseKMeqL: 0,
    dextrosePct: 0,
    isHypotonic: false,
  },
  {
    id: "d5w",
    label: "%5 Dekstroz",
    shortOrderName: "%5 Dekstroz",
    naMeqL: 0,
    baseKMeqL: 0,
    dextrosePct: 5,
    isHypotonic: true,
  },
  {
    id: "ringer_lactate",
    label: "Ringer Laktat (hazır 4 mEq/L K)",
    shortOrderName: "Ringer Laktat",
    naMeqL: 130,
    baseKMeqL: 4,
    dextrosePct: 0,
    isHypotonic: false,
  },
  {
    id: "izolyte_p",
    label: "İzolyte P (%5D, Na 25, hazır 20 mEq/L K)",
    shortOrderName: "İzolyte P",
    naMeqL: 25,
    baseKMeqL: 20,
    dextrosePct: 5,
    isHypotonic: true,
  },
  {
    id: "izolyte_m",
    label: "İzolyte M (%5D, Na 40, hazır 35 mEq/L K)",
    shortOrderName: "İzolyte M",
    naMeqL: 40,
    baseKMeqL: 35,
    dextrosePct: 5,
    isHypotonic: true,
  },
  {
    id: "izolyte_s",
    label: "İzolyte S (Na 140, hazır 5 mEq/L K)",
    shortOrderName: "İzolyte S",
    naMeqL: 140,
    baseKMeqL: 5,
    dextrosePct: 0,
    isHypotonic: false,
  },
] as const;

export const MAINTENANCE_SOLUTIONS_BY_ID: ReadonlyMap<MaintenanceSolutionId, MaintenanceSolutionDef> = new Map(
  MAINTENANCE_SOLUTIONS.map((s) => [s.id, s])
);

export function getMaintenanceSolution(id: string): MaintenanceSolutionDef {
  return MAINTENANCE_SOLUTIONS_BY_ID.get(id as MaintenanceSolutionId) ?? MAINTENANCE_SOLUTIONS[0];
}

export interface MaintenanceFluidInput {
  weightKg: number;
  volumeMethod: MaintenanceVolumeMethod;
  fluidPerM2?: number | null;
  fluidPerKg?: number | null;
  solutionId: MaintenanceSolutionId;
  kMode: MaintenanceKMode;
  kMeqPerL?: number | null;
  kCcPerKg?: number | null;
}

export interface MaintenanceFluidOutput {
  solution: MaintenanceSolutionDef;
  hsBreakdown: HollidaySegarOutput | null;
  rawBsaM2: number | null;
  effectiveBsaM2: number | null;
  bsaCapped: boolean;
  dailyMl: number;
  hourlyMl: number;
  naMeqDaily: number;
  naMeqPerKgDay: number;
  glucoseGDaily: number;
  gihMgKgMin: number;
  baseKMeq: number;
  addedKMeq: number;
  addedKVolumeMl: number;
  addedKPer500Ml: number;
  totalKMeq: number;
  totalKConcMeqL: number;
  kDailyPerKg: number;
  kRateAbsMeqH: number;
  kRatePerKgMeqKgH: number;
  hasAnyK: boolean;
  hasDoubleK: boolean;
  exceedsDailyLimit: boolean;
  exceedsWeightRateLimit: boolean;
  exceedsAbsRateLimit: boolean;
  requiresCentralLine: boolean;
}

export interface HollidaySegarOutput {
  tier1Kg: number;
  tier1Ml: number;
  tier2Kg: number;
  tier2Ml: number;
  tier3Kg: number;
  tier3Ml: number;
  dailyMl: number;
  hourlyMl: number;
  /** 4-2-1 saatlik kural karşılığı (Referans karşılaştırması için). */
  rule421HourlyMl: number;
}

export interface DehydrationDeficitOutput {
  grossDeficitMl: number;
  bolusMl: number;
  netDeficitMl: number;
  bolusExceededDeficit: boolean;
}

export interface Hydration24hPlanOutput {
  first8hMaintenanceMl: number;
  first8hDeficitMl: number;
  first8hTotalMl: number;
  first8hHourlyMl: number;
  next16hMaintenanceMl: number;
  next16hDeficitMl: number;
  next16hTotalMl: number;
  next16hHourlyMl: number;
  total24hMl: number;
}

/**
 * Holliday-Segar (1957) 100-50-20 kuralıyla 24 saatlik idame sıvısı ve saatlik hız.
 */
export function hollidaySegarMaintenance(weightKg: number): HollidaySegarOutput {
  const tier1Kg = Math.min(weightKg, 10);
  const tier2Kg = Math.max(0, Math.min(weightKg - 10, 10));
  const tier3Kg = Math.max(0, weightKg - 20);

  const tier1Ml = tier1Kg * 100;
  const tier2Ml = tier2Kg * 50;
  const tier3Ml = tier3Kg * 20;
  const dailyMl = tier1Ml + tier2Ml + tier3Ml;

  return {
    tier1Kg,
    tier1Ml,
    tier2Kg,
    tier2Ml,
    tier3Kg,
    tier3Ml,
    dailyMl,
    hourlyMl: dailyMl / 24,
    rule421HourlyMl: tier1Kg * 4 + tier2Kg * 2 + tier3Kg * 1,
  };
}

/**
 * Tahmini dehidratasyon yüzdesinden brüt ve verilen bolus düşülmüş net sıvı açığı.
 */
export function dehydrationDeficit(weightKg: number, dehydrationPct: number, bolusMl = 0): DehydrationDeficitOutput {
  const grossDeficitMl = weightKg * dehydrationPct * 10;
  const netDeficitMl = Math.max(0, grossDeficitMl - bolusMl);
  return {
    grossDeficitMl,
    bolusMl,
    netDeficitMl,
    bolusExceededDeficit: bolusMl > 0 && bolusMl >= grossDeficitMl,
  };
}

/**
 * Standart 24 saatlik izotonik rehidratasyon planı: ilk 8 sa (%50 defisit + 1/3 idame), sonraki 16 sa (%50 defisit + 2/3 idame).
 */
export function plan24hHydration(maintenance24hMl: number, netDeficitMl: number): Hydration24hPlanOutput {
  const first8hMaintenanceMl = maintenance24hMl / 3;
  const first8hDeficitMl = 0.5 * netDeficitMl;
  const first8hTotalMl = first8hMaintenanceMl + first8hDeficitMl;

  const next16hMaintenanceMl = (2 * maintenance24hMl) / 3;
  const next16hDeficitMl = 0.5 * netDeficitMl;
  const next16hTotalMl = next16hMaintenanceMl + next16hDeficitMl;

  return {
    first8hMaintenanceMl,
    first8hDeficitMl,
    first8hTotalMl,
    first8hHourlyMl: first8hTotalMl / 8,
    next16hMaintenanceMl,
    next16hDeficitMl,
    next16hTotalMl,
    next16hHourlyMl: next16hTotalMl / 16,
    total24hMl: maintenance24hMl + netDeficitMl,
  };
}

const COMPARE_EPSILON = 1e-9;

/**
 * İdame mayi planlayıcı (SIVI-01): 3 yöntemli günlük hacim (Holliday-Segar / Costeff VYA / kg bazlı),
 * hazır jenerik/dengeli solüsyon bileşimi (Na, hazır K⁺, dekstroz/GİH) ve isteğe bağlı %7,5 KCl (1 mEq/mL)
 * ilavesiyle güvenlik limiti denetimi.
 */
export function evaluateMaintenanceFluid(input: MaintenanceFluidInput): MaintenanceFluidOutput {
  const { weightKg, volumeMethod, fluidPerM2, fluidPerKg, solutionId, kMode, kMeqPerL, kCcPerKg } = input;
  const solution = getMaintenanceSolution(solutionId);

  let hsBreakdown: HollidaySegarOutput | null = null;
  let rawBsaM2: number | null = null;
  let effectiveBsaM2: number | null = null;
  let bsaCapped = false;
  let dailyMl = 0;

  if (volumeMethod === "holliday_segar") {
    hsBreakdown = hollidaySegarMaintenance(weightKg);
    dailyMl = hsBreakdown.dailyMl;
  } else if (volumeMethod === "bsa") {
    rawBsaM2 = costeffBsa(weightKg).bsaM2;
    effectiveBsaM2 = Math.min(rawBsaM2, MAINTENANCE_MAX_BSA_M2);
    bsaCapped = rawBsaM2 > MAINTENANCE_MAX_BSA_M2 + COMPARE_EPSILON;
    dailyMl = Math.round(effectiveBsaM2 * (fluidPerM2 ?? 1500));
  } else {
    dailyMl = weightKg * (fluidPerKg ?? 100);
  }

  const hourlyMl = dailyMl / 24;
  const naMeqDaily = (dailyMl / 1000) * solution.naMeqL;
  const naMeqPerKgDay = naMeqDaily / weightKg;
  const glucoseGDaily = dailyMl * (solution.dextrosePct / 100);
  const gihMgKgMin = (glucoseGDaily * 1000) / (weightKg * 1440);

  const baseKMeq = (dailyMl / 1000) * solution.baseKMeqL;
  let addedKMeq = 0;
  if (kMode === "meq_l") {
    addedKMeq = (dailyMl / 1000) * (kMeqPerL ?? 0);
  } else if (kMode === "cc_kg") {
    addedKMeq = weightKg * (kCcPerKg ?? 0);
  }
  const addedKVolumeMl = addedKMeq; // %7,5 KCl = 1 mEq/mL
  const addedKPer500Ml = dailyMl > 0 ? (addedKVolumeMl * 500) / dailyMl : 0;

  const totalKMeq = baseKMeq + addedKMeq;
  const totalKConcMeqL = dailyMl > 0 ? (totalKMeq * 1000) / dailyMl : 0;
  const kDailyPerKg = totalKMeq / weightKg;
  const kRateAbsMeqH = totalKMeq / 24;
  const kRatePerKgMeqKgH = kRateAbsMeqH / weightKg;

  const hasAnyK = totalKMeq > COMPARE_EPSILON;
  const hasDoubleK = solution.baseKMeqL > 0 && addedKMeq > COMPARE_EPSILON;

  return {
    solution,
    hsBreakdown,
    rawBsaM2,
    effectiveBsaM2,
    bsaCapped,
    dailyMl,
    hourlyMl,
    naMeqDaily,
    naMeqPerKgDay,
    glucoseGDaily,
    gihMgKgMin,
    baseKMeq,
    addedKMeq,
    addedKVolumeMl,
    addedKPer500Ml,
    totalKMeq,
    totalKConcMeqL,
    kDailyPerKg,
    kRateAbsMeqH,
    kRatePerKgMeqKgH,
    hasAnyK,
    hasDoubleK,
    exceedsDailyLimit: kDailyPerKg > POTASSIUM_LIMITS.maxDailyMeqPerKg + COMPARE_EPSILON,
    exceedsWeightRateLimit: kRatePerKgMeqKgH > POTASSIUM_LIMITS.maxWeightRateMeqPerKgH + COMPARE_EPSILON,
    exceedsAbsRateLimit: kRateAbsMeqH > POTASSIUM_LIMITS.maxAbsRateMeqPerH + COMPARE_EPSILON,
    requiresCentralLine: totalKConcMeqL > MAINTENANCE_PERIPHERAL_K_MAX_MEQ_L + COMPARE_EPSILON,
  };
}
