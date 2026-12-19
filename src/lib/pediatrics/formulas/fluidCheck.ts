import { costeffBsa } from "./bsa";
import { hollidaySegarMaintenance } from "./fluids";

export const FLUID_CHECK_MAX_DAILY_ML = 4000;
export const FLUID_CHECK_MAX_BSA_M2 = 2;
export const FLUID_CHECK_VOLUME_EPSILON_ML = 0.1;
export const DEXTROSE_MONOHYDRATE_MW = 198.17;

export const POTASSIUM_LIMITS = {
  maxDailyMeqPerKg: 4,
  maxWeightRateMeqPerKgH: 0.2,
  maxAbsRateMeqPerH: 10,
} as const;

export const NA_REFERENCE_SOLUTIONS: ReadonlyArray<{ label: string; concentrationMeqL: number }> = [
  { label: "SF", concentrationMeqL: 154 },
  { label: "1/2 SF", concentrationMeqL: 77 },
  { label: "1/3 SF", concentrationMeqL: 51.2 },
  { label: "1/4 SF", concentrationMeqL: 38.5 },
  { label: "1/5 SF", concentrationMeqL: 30.8 },
  { label: "%3 NaCl", concentrationMeqL: 513 },
];

export type FluidTargetMethod = "holliday_segar" | "bsa" | "kg";
export type PotassiumLimitStatus = "within" | "exceeded" | "missing";
export type VascularAccessClass = "peripheral" | "central" | "incompatible";

export interface FluidCheckInput {
  weightKg: number;
  method: FluidTargetMethod;
  fluidPerM2: number | null;
  fluidPerKg: number | null;
  otherFluidsMl: number;
  infusionHours: number;
  na09Ml: number;
  na3Ml: number;
  bicarb42Ml: number;
  bicarb84Ml: number;
  kVolumeMl: number;
  dex5Ml: number;
  dex10Ml: number;
  dex20Ml: number;
  dex30Ml: number;
  dex50Ml: number;
  otherKDailyMeq: number | null;
  otherKRateMeqH: number | null;
}

export interface NearestNaReference {
  label: string;
  concentrationMeqL: number;
  diffMeqL: number;
}

export interface PotassiumLimitCheck {
  /** Yalnızca mayi katkısı (ilgili birimde). */
  bagValue: number;
  /** Birleşik IV toplamı (ayrı sıvı K verisi eksikken `null`). */
  combinedValue: number | null;
  limit: number;
  status: PotassiumLimitStatus;
}

export interface FluidCheckOutput {
  rawBsaM2: number;
  effectiveBsaM2: number;
  bsaCapped: boolean;
  rawTargetMl: number;
  targetMl: number;
  targetCapped: boolean;
  bagVolumeMl: number;
  totalDailyMl: number;
  remainingCapMl: number;
  deltaMl: number;
  hasVolumeMismatch: boolean;
  otherFluidsReachedTarget: boolean;
  infusionRateMlH: number;
  naMeq: number;
  hco3Meq: number;
  naConcMeqL: number;
  nearestNaRef: NearestNaReference | null;
  bagKMeq: number;
  kConcMeqL: number;
  bagKRateAbsMeqH: number;
  bagKRatePerKgMeqKgH: number;
  bagKDailyPerKgMeqKgDay: number;
  hasAnyK: boolean;
  hasMissingOtherK: boolean;
  kLimits: {
    daily: PotassiumLimitCheck;
    weightRate: PotassiumLimitCheck;
    absRate: PotassiumLimitCheck;
  };
  glucoseG: number;
  dextrosePct: number;
  infusionGihMgKgMin: number;
  avg24hGihMgKgMin: number;
  osmolarityMosmL: number;
  vascularAccess: {
    dextrose: VascularAccessClass;
    osmolarity: VascularAccessClass;
    potassium: VascularAccessClass;
    overall: VascularAccessClass;
  };
}

const COMPARE_EPSILON = 1e-9;

function worstVascularClass(classes: VascularAccessClass[]): VascularAccessClass {
  if (classes.includes("incompatible")) return "incompatible";
  if (classes.includes("central")) return "central";
  return "peripheral";
}

function checkPotassiumLimit(bagValue: number, combinedValue: number | null, limit: number): PotassiumLimitCheck {
  if (combinedValue !== null) {
    return {
      bagValue,
      combinedValue,
      limit,
      status: combinedValue > limit + COMPARE_EPSILON ? "exceeded" : "within",
    };
  }
  return {
    bagValue,
    combinedValue: null,
    limit,
    // Mayinin tek başına aşımı, ayrı sıvı K alanı boş bırakıldığında "eksik" olarak maskelenmez.
    status: bagValue > limit + COMPARE_EPSILON ? "exceeded" : "missing",
  };
}

/**
 * Mayi bileşim kontrolü (SIVI-03): hedef sıvı, sodyum/bikarbonat, potasyum referans limitleri,
 * dekstroz yüzdesi, Glukoz İnfüzyon Hızı (GİH), tahmini ozmolarite ve damar yolu uyum sınıfı.
 * Mevcut `costeffBsa` ve `hollidaySegarMaintenance` fonksiyonlarını yeniden kullanır.
 */
export function evaluateFluidCheck(input: FluidCheckInput): FluidCheckOutput {
  const {
    weightKg,
    method,
    fluidPerM2,
    fluidPerKg,
    otherFluidsMl,
    infusionHours,
    na09Ml,
    na3Ml,
    bicarb42Ml,
    bicarb84Ml,
    kVolumeMl,
    dex5Ml,
    dex10Ml,
    dex20Ml,
    dex30Ml,
    dex50Ml,
    otherKDailyMeq,
    otherKRateMeqH,
  } = input;

  // Hedef sıvı hesabı (VYA tavanı: 2 m², günlük hedef tavanı: 4.000 mL)
  const rawBsaM2 = costeffBsa(weightKg).bsaM2;
  const effectiveBsaM2 = Math.min(rawBsaM2, FLUID_CHECK_MAX_BSA_M2);
  const bsaCapped = method === "bsa" && rawBsaM2 > FLUID_CHECK_MAX_BSA_M2;

  let rawTargetMl: number;
  if (method === "holliday_segar") {
    rawTargetMl = hollidaySegarMaintenance(weightKg).dailyMl;
  } else if (method === "bsa") {
    rawTargetMl = Math.round(effectiveBsaM2 * (fluidPerM2 ?? 1500));
  } else {
    rawTargetMl = weightKg * (fluidPerKg ?? 100);
  }
  const targetMl = Math.min(rawTargetMl, FLUID_CHECK_MAX_DAILY_ML);
  const targetCapped = rawTargetMl > FLUID_CHECK_MAX_DAILY_ML;

  // Hacim ve infüzyon hızı
  const bagVolumeMl =
    na09Ml + na3Ml + bicarb42Ml + bicarb84Ml + kVolumeMl + dex5Ml + dex10Ml + dex20Ml + dex30Ml + dex50Ml;
  const totalDailyMl = bagVolumeMl + otherFluidsMl;
  const remainingCapMl = Math.max(0, FLUID_CHECK_MAX_DAILY_ML - totalDailyMl);
  const deltaMl = totalDailyMl - targetMl;
  const otherFluidsReachedTarget = otherFluidsMl >= targetMl;
  const hasVolumeMismatch = Math.abs(deltaMl) > FLUID_CHECK_VOLUME_EPSILON_ML || otherFluidsReachedTarget;
  const infusionRateMlH = bagVolumeMl / infusionHours;

  // Sodyum ve bikarbonat (yalnız mayi içi)
  const hco3Meq = bicarb42Ml * 0.5 + bicarb84Ml * 1;
  const naMeq = na09Ml * 0.154 + na3Ml * 0.513 + hco3Meq;
  const naConcMeqL = (naMeq * 1000) / bagVolumeMl;

  let nearestNaRef: NearestNaReference | null = null;
  if (naMeq > 0) {
    let best = NA_REFERENCE_SOLUTIONS[0];
    let bestAbsDiff = Math.abs(naConcMeqL - best.concentrationMeqL);
    for (let i = 1; i < NA_REFERENCE_SOLUTIONS.length; i += 1) {
      const candidate = NA_REFERENCE_SOLUTIONS[i];
      const absDiff = Math.abs(naConcMeqL - candidate.concentrationMeqL);
      if (absDiff < bestAbsDiff) {
        best = candidate;
        bestAbsDiff = absDiff;
      }
    }
    nearestNaRef = {
      label: best.label,
      concentrationMeqL: best.concentrationMeqL,
      diffMeqL: naConcMeqL - best.concentrationMeqL,
    };
  }

  // Potasyum ve sabit referans limit kontrolleri
  const bagKMeq = kVolumeMl * 1;
  const kConcMeqL = (bagKMeq * 1000) / bagVolumeMl;
  const bagKRateAbsMeqH = bagKMeq / infusionHours;
  const bagKRatePerKgMeqKgH = bagKRateAbsMeqH / weightKg;
  const bagKDailyPerKgMeqKgDay = bagKMeq / weightKg;

  const hasAnyK =
    kVolumeMl > 0 || (otherKDailyMeq !== null && otherKDailyMeq > 0) || (otherKRateMeqH !== null && otherKRateMeqH > 0);
  const hasMissingOtherK = otherFluidsMl > 0 && (otherKDailyMeq === null || otherKRateMeqH === null);

  const combinedDailyPerKg =
    otherFluidsMl === 0
      ? bagKDailyPerKgMeqKgDay
      : otherKDailyMeq !== null
        ? (bagKMeq + otherKDailyMeq) / weightKg
        : null;
  const combinedAbsRate =
    otherFluidsMl === 0 ? bagKRateAbsMeqH : otherKRateMeqH !== null ? bagKRateAbsMeqH + otherKRateMeqH : null;
  const combinedWeightRate = combinedAbsRate !== null ? combinedAbsRate / weightKg : null;

  const kLimits = {
    daily: checkPotassiumLimit(bagKDailyPerKgMeqKgDay, combinedDailyPerKg, POTASSIUM_LIMITS.maxDailyMeqPerKg),
    weightRate: checkPotassiumLimit(bagKRatePerKgMeqKgH, combinedWeightRate, POTASSIUM_LIMITS.maxWeightRateMeqPerKgH),
    absRate: checkPotassiumLimit(bagKRateAbsMeqH, combinedAbsRate, POTASSIUM_LIMITS.maxAbsRateMeqPerH),
  };

  // Glukoz, GİH ve tahmini ozmolarite (yalnız mayi içi)
  const glucoseG = dex5Ml * 0.05 + dex10Ml * 0.1 + dex20Ml * 0.2 + dex30Ml * 0.3 + dex50Ml * 0.5;
  const dextrosePct = (glucoseG * 100) / bagVolumeMl;
  const infusionGihMgKgMin = (glucoseG * 1000) / (weightKg * infusionHours * 60);
  const avg24hGihMgKgMin = (glucoseG * 1000) / (weightKg * 1440);
  const osmolarityMosmL = ((2 * (naMeq + bagKMeq) + (glucoseG * 1000) / DEXTROSE_MONOHYDRATE_MW) * 1000) / bagVolumeMl;

  // Damar yolu uyum sınıflaması (en kötü sınıf)
  const dextroseClass: VascularAccessClass =
    dextrosePct > 22.5 + COMPARE_EPSILON
      ? "incompatible"
      : dextrosePct > 12.5 + COMPARE_EPSILON
        ? "central"
        : "peripheral";
  const osmolarityClass: VascularAccessClass = osmolarityMosmL > 900 + COMPARE_EPSILON ? "central" : "peripheral";
  const potassiumClass: VascularAccessClass = kConcMeqL > 40 + COMPARE_EPSILON ? "central" : "peripheral";
  const overall = worstVascularClass([dextroseClass, osmolarityClass, potassiumClass]);

  return {
    rawBsaM2,
    effectiveBsaM2,
    bsaCapped,
    rawTargetMl,
    targetMl,
    targetCapped,
    bagVolumeMl,
    totalDailyMl,
    remainingCapMl,
    deltaMl,
    hasVolumeMismatch,
    otherFluidsReachedTarget,
    infusionRateMlH,
    naMeq,
    hco3Meq,
    naConcMeqL,
    nearestNaRef,
    bagKMeq,
    kConcMeqL,
    bagKRateAbsMeqH,
    bagKRatePerKgMeqKgH,
    bagKDailyPerKgMeqKgDay,
    hasAnyK,
    hasMissingOtherK,
    kLimits,
    glucoseG,
    dextrosePct,
    infusionGihMgKgMin,
    avg24hGihMgKgMin,
    osmolarityMosmL,
    vascularAccess: {
      dextrose: dextroseClass,
      osmolarity: osmolarityClass,
      potassium: potassiumClass,
      overall,
    },
  };
}
