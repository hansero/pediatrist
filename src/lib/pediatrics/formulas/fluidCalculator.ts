import { formatTrClean, formatTrFixed } from "../units";
import { costeffBsa } from "./bsa";
import {
  FLUID_CHECK_MAX_BSA_M2,
  FLUID_CHECK_MAX_DAILY_ML,
  KPO4_K_MEQ_PER_ML,
  KPO4_PO4_MMOL_PER_ML,
  evaluateFluidCheck,
  type FluidCheckOutput,
  type FluidTargetMethod,
} from "./fluidCheck";
import { hollidaySegarMaintenance } from "./fluids";

const NA_09_MEQ_PER_ML = 0.154;
const NA_3_MEQ_PER_ML = 0.513;
const NA_3_MINUS_09_DIFF = NA_3_MEQ_PER_ML - NA_09_MEQ_PER_ML; // 0.359 mEq/mL
const BICARB_42_MEQ_PER_ML = 0.5;
const BICARB_84_MEQ_PER_ML = 1;
const STOCK_DEXTROSE_PCTS = [5, 10, 20, 30, 50] as const;
const EPS = 1e-9;

export const NA_TARGET_PRESETS: ReadonlyArray<{ id: string; label: string; concentrationMeqL: number }> = [
  { id: "154", label: "İzotonik SF — 154 mEq/L (AAP 2018 1. tercih)", concentrationMeqL: 154 },
  { id: "77", label: "1/2 SF — 77 mEq/L", concentrationMeqL: 77 },
  { id: "51", label: "1/3 SF — 51 mEq/L", concentrationMeqL: 51 },
  { id: "38.5", label: "1/4 SF — 38,5 mEq/L", concentrationMeqL: 38.5 },
  { id: "34", label: "1/5 SF — 34 mEq/L", concentrationMeqL: 34 },
  { id: "0", label: "Sodyumsuz — 0 mEq/L", concentrationMeqL: 0 },
];

export type Na3Policy = "na3_primary" | "na09_only";
export type FluidCalcKMode = "none" | "meq_l" | "meq_kg_day";
export type FluidCalcKpo4Mode = "none" | "mmol_kg_day" | "ml";
export type FluidCalcBicarbForm = "none" | "bicarb_84" | "bicarb_42";
export type AgeGuidanceBand = "neonate" | "infant" | "child" | "unknown";

export type FluidComponentId =
  "na09" | "na3" | "bicarb42" | "bicarb84" | "kVolume" | "kpo4Volume" | "dex5" | "dex10" | "dex20" | "dex30" | "dex50";

export interface FluidCalculatorInput {
  ageDays: number | null;
  weightKg: number;
  method: FluidTargetMethod;
  fluidPerM2: number | null;
  fluidPerKg: number | null;
  otherFluidsMl: number;
  infusionHours: number;
  targetGihMgKgMin: number;
  targetNaMeqL: number;
  na3Policy: Na3Policy;
  kMode: FluidCalcKMode;
  kMeqPerL: number | null;
  kMeqPerKgDay: number | null;
  kpo4Mode: FluidCalcKpo4Mode;
  kpo4MmolPerKgDay: number | null;
  kpo4Ml: number | null;
  bicarbForm: FluidCalcBicarbForm;
  bicarbMeq: number | null;
  otherKDailyMeq: number | null;
  otherKRateMeqH: number | null;
}

export interface FluidRecipeComponents {
  na09Ml: number;
  na3Ml: number;
  bicarb42Ml: number;
  bicarb84Ml: number;
  kVolumeMl: number;
  kpo4Ml: number;
  dex5Ml: number;
  dex10Ml: number;
  dex20Ml: number;
  dex30Ml: number;
  dex50Ml: number;
}

export interface RecipeComponentLine {
  id: FluidComponentId;
  label: string;
  volumeMl: number;
  per500Ml: number;
  contributionText: string;
}

export interface FluidCalculatorDeviations {
  bicarbExceedsTargetNa: boolean;
  sterileWaterUnavailableForZeroGih: boolean;
  dextroseFloorReached: boolean;
  dextroseCeilingReached: boolean;
  na3DisabledShortfall: boolean;
  physicalCapacityShortfall: boolean;
  dexPairLabel: string | null;
  requiredDexSegmentPct: number | null;
}

export interface FluidCalculatorOutput {
  ageBand: AgeGuidanceBand;
  rawBsaM2: number;
  effectiveBsaM2: number;
  bsaCapped: boolean;
  rawTargetDailyMl: number;
  targetDailyMl: number;
  targetDailyCapped: boolean;
  targetBagVolumeMl: number;
  targetGlucoseG: number;
  targetNaMeq: number;
  bicarbNaMeq: number;
  netNaMeqNeeded: number;
  components: FluidRecipeComponents;
  recipeLines: RecipeComponentLine[];
  check: FluidCheckOutput;
  naDiffMeqL: number;
  gihDiffMgKgMin: number;
  usedNa3: boolean;
  hasDoubleKSource: boolean;
  deviations: FluidCalculatorDeviations;
}

/**
 * Sabit elektrolit katkılarını (KCl, KPO₄, NaHCO₃) pratik enjektör adımına yuvarlar:
 * `< 1 mL` için 0,1 mL; `≥ 1 mL` için 0,5 mL.
 */
export function roundAdditiveMl(value: number): number {
  if (value <= 0) return 0;
  if (value < 1) return Math.max(0.1, Math.round(value * 10) / 10);
  return Math.round(value * 2) / 2;
}

/** Hedef sıvı yönteminden günlük hedef (mL) ve VYA bilgilerini hesaplar (`SIVI-02` ile aynı kurallar). */
export function resolveTargetDailyFluid(
  weightKg: number,
  method: FluidTargetMethod,
  fluidPerM2: number | null,
  fluidPerKg: number | null
): {
  rawBsaM2: number;
  effectiveBsaM2: number;
  bsaCapped: boolean;
  rawTargetDailyMl: number;
  targetDailyMl: number;
  targetDailyCapped: boolean;
} {
  const rawBsaM2 = costeffBsa(weightKg).bsaM2;
  const effectiveBsaM2 = Math.min(rawBsaM2, FLUID_CHECK_MAX_BSA_M2);
  const bsaCapped = method === "bsa" && rawBsaM2 > FLUID_CHECK_MAX_BSA_M2;

  let rawTargetDailyMl: number;
  if (method === "holliday_segar") {
    rawTargetDailyMl = hollidaySegarMaintenance(weightKg).dailyMl;
  } else if (method === "bsa") {
    rawTargetDailyMl = Math.round(effectiveBsaM2 * (fluidPerM2 ?? 1500));
  } else {
    rawTargetDailyMl = weightKg * (fluidPerKg ?? 100);
  }
  const targetDailyMl = Math.min(rawTargetDailyMl, FLUID_CHECK_MAX_DAILY_ML);
  const targetDailyCapped = rawTargetDailyMl > FLUID_CHECK_MAX_DAILY_ML;

  return { rawBsaM2, effectiveBsaM2, bsaCapped, rawTargetDailyMl, targetDailyMl, targetDailyCapped };
}

/** Sabit elektrolit katkı hacimlerini (mL) yuvarlanmış olarak döndürür; `validateExtra` ile ortaktır. */
export function computeAdditiveVolumes(params: {
  weightKg: number;
  targetBagVolumeMl: number;
  kMode: FluidCalcKMode;
  kMeqPerL: number | null;
  kMeqPerKgDay: number | null;
  kpo4Mode: FluidCalcKpo4Mode;
  kpo4MmolPerKgDay: number | null;
  kpo4Ml: number | null;
  bicarbForm: FluidCalcBicarbForm;
  bicarbMeq: number | null;
}): { kVolumeMl: number; kpo4Ml: number; bicarb42Ml: number; bicarb84Ml: number; totalAdditiveMl: number } {
  let kVolumeMl = 0;
  if (params.kMode === "meq_l") {
    kVolumeMl = roundAdditiveMl(((params.kMeqPerL ?? 0) * params.targetBagVolumeMl) / 1000);
  } else if (params.kMode === "meq_kg_day") {
    kVolumeMl = roundAdditiveMl((params.kMeqPerKgDay ?? 0) * params.weightKg);
  }

  let kpo4Ml = 0;
  if (params.kpo4Mode === "mmol_kg_day") {
    kpo4Ml = roundAdditiveMl(((params.kpo4MmolPerKgDay ?? 0) * params.weightKg) / KPO4_PO4_MMOL_PER_ML);
  } else if (params.kpo4Mode === "ml") {
    kpo4Ml = roundAdditiveMl(params.kpo4Ml ?? 0);
  }

  let bicarb42Ml = 0;
  let bicarb84Ml = 0;
  if (params.bicarbForm === "bicarb_84") {
    bicarb84Ml = roundAdditiveMl((params.bicarbMeq ?? 0) / BICARB_84_MEQ_PER_ML);
  } else if (params.bicarbForm === "bicarb_42") {
    bicarb42Ml = roundAdditiveMl((params.bicarbMeq ?? 0) / BICARB_42_MEQ_PER_ML);
  }

  const totalAdditiveMl = kVolumeMl + kpo4Ml + bicarb42Ml + bicarb84Ml;
  return { kVolumeMl, kpo4Ml, bicarb42Ml, bicarb84Ml, totalAdditiveMl };
}

function normalizeZero(value: number): number {
  return Object.is(value, -0) || Math.abs(value) < EPS ? 0 : value;
}

function resolveAgeBand(ageDays: number | null): AgeGuidanceBand {
  if (ageDays === null) return "unknown";
  if (ageDays < 28) return "neonate";
  if (ageDays < 365.25) return "infant";
  return "child";
}

type BaseKey = "na09Ml" | "na3Ml" | "dex5Ml" | "dex10Ml" | "dex20Ml" | "dex30Ml" | "dex50Ml";

function roundBasePreservingVolume(rawBase: Record<BaseKey, number>, remMl: number): Record<BaseKey, number> {
  const keys: BaseKey[] = ["na09Ml", "na3Ml", "dex5Ml", "dex10Ml", "dex20Ml", "dex30Ml", "dex50Ml"];
  const rounded: Record<BaseKey, number> = {
    na09Ml: 0,
    na3Ml: 0,
    dex5Ml: 0,
    dex10Ml: 0,
    dex20Ml: 0,
    dex30Ml: 0,
    dex50Ml: 0,
  };

  const scale = remMl < 10 ? 10 : 1;
  const activeKeys: BaseKey[] = [];
  let sum = 0;

  for (const key of keys) {
    if (rawBase[key] > 1e-6) {
      activeKeys.push(key);
      const val = Math.round(rawBase[key] * scale) / scale;
      rounded[key] = normalizeZero(val);
      sum += rounded[key];
    }
  }

  if (activeKeys.length === 0) return rounded;

  let diff = Math.round((remMl - sum) * 100) / 100;
  if (Math.abs(diff) > EPS) {
    const sorted = [...activeKeys].sort((a, b) => rounded[b] - rounded[a]);
    for (const key of sorted) {
      if (Math.abs(diff) <= EPS) break;
      const next = rounded[key] + diff;
      if (next >= 0) {
        rounded[key] = normalizeZero(Math.round(next * 100) / 100);
        diff = 0;
      } else {
        diff = Math.round((diff + rounded[key]) * 100) / 100;
        rounded[key] = 0;
      }
    }
  }

  return rounded;
}

function buildRecipeLines(components: FluidRecipeComponents, bagVolumeMl: number): RecipeComponentLine[] {
  const safeBag = bagVolumeMl > 0 ? bagVolumeMl : 1;
  const entries: Array<{
    id: FluidComponentId;
    label: string;
    volumeMl: number;
    contributionText: string;
  }> = [
    {
      id: "na09",
      label: "%0,9 NaCl (SF, 154 mEq/L)",
      volumeMl: components.na09Ml,
      contributionText: `${formatTrFixed(components.na09Ml * NA_09_MEQ_PER_ML, 1)} mEq Na`,
    },
    {
      id: "na3",
      label: "%3 NaCl (Hipertonik, 513 mEq/L)",
      volumeMl: components.na3Ml,
      contributionText: `${formatTrFixed(components.na3Ml * NA_3_MEQ_PER_ML, 1)} mEq Na`,
    },
    {
      id: "bicarb84",
      label: "%8,4 NaHCO₃ (1 mEq/mL)",
      volumeMl: components.bicarb84Ml,
      contributionText: `${formatTrFixed(components.bicarb84Ml * BICARB_84_MEQ_PER_ML, 1)} mEq Na · HCO₃`,
    },
    {
      id: "bicarb42",
      label: "%4,2 NaHCO₃ (0,5 mEq/mL)",
      volumeMl: components.bicarb42Ml,
      contributionText: `${formatTrFixed(components.bicarb42Ml * BICARB_42_MEQ_PER_ML, 1)} mEq Na · HCO₃`,
    },
    {
      id: "kVolume",
      label: "KCl %7,5 (1 mEq/mL)",
      volumeMl: components.kVolumeMl,
      contributionText: `${formatTrFixed(components.kVolumeMl, 1)} mEq K`,
    },
    {
      id: "kpo4Volume",
      label: "KPO₄ — Kaliphos (1 mEq K⁺ · 0,6 mmol PO₄/mL)",
      volumeMl: components.kpo4Ml,
      contributionText: `${formatTrFixed(components.kpo4Ml * KPO4_K_MEQ_PER_ML, 1)} mEq K · ${formatTrFixed(components.kpo4Ml * KPO4_PO4_MMOL_PER_ML, 1)} mmol PO₄`,
    },
    {
      id: "dex5",
      label: "%5 Dekstroz",
      volumeMl: components.dex5Ml,
      contributionText: `${formatTrFixed(components.dex5Ml * 0.05, 1)} g glukoz`,
    },
    {
      id: "dex10",
      label: "%10 Dekstroz",
      volumeMl: components.dex10Ml,
      contributionText: `${formatTrFixed(components.dex10Ml * 0.1, 1)} g glukoz`,
    },
    {
      id: "dex20",
      label: "%20 Dekstroz",
      volumeMl: components.dex20Ml,
      contributionText: `${formatTrFixed(components.dex20Ml * 0.2, 1)} g glukoz`,
    },
    {
      id: "dex30",
      label: "%30 Dekstroz",
      volumeMl: components.dex30Ml,
      contributionText: `${formatTrFixed(components.dex30Ml * 0.3, 1)} g glukoz`,
    },
    {
      id: "dex50",
      label: "%50 Dekstroz",
      volumeMl: components.dex50Ml,
      contributionText: `${formatTrFixed(components.dex50Ml * 0.5, 1)} g glukoz`,
    },
  ];

  return entries
    .filter((entry) => entry.volumeMl > EPS)
    .map((entry) => ({
      id: entry.id,
      label: entry.label,
      volumeMl: entry.volumeMl,
      per500Ml: (entry.volumeMl * 500) / safeBag,
      contributionText: entry.contributionText,
    }));
}

/**
 * SIVI-03 Mayi Hesaplama ters çözücüsü:
 * Hedef günlük sıvı hacmi, Glukoz İnfüzyon Hızı (GİH) ve Na konsantrasyonundan
 * (isteğe bağlı KCl, KPO₄, NaHCO₃ katkıları dahil) pratik bileşen mL reçetesi üretir
 * ve nihai bileşimi doğrudan `SIVI-02` motoru `evaluateFluidCheck` üzerinden doğrular.
 */
export function calculateInverseFluid(input: FluidCalculatorInput): FluidCalculatorOutput {
  const {
    ageDays,
    weightKg,
    method,
    fluidPerM2,
    fluidPerKg,
    otherFluidsMl,
    infusionHours,
    targetGihMgKgMin,
    targetNaMeqL,
    na3Policy,
    kMode,
    kMeqPerL,
    kMeqPerKgDay,
    kpo4Mode,
    kpo4MmolPerKgDay,
    kpo4Ml: kpo4MlInput,
    bicarbForm,
    bicarbMeq,
    otherKDailyMeq,
    otherKRateMeqH,
  } = input;

  // 1) Hedef günlük sıvı ve mayi hacmi
  const target = resolveTargetDailyFluid(weightKg, method, fluidPerM2, fluidPerKg);
  const targetBagVolumeMl = Math.max(0, target.targetDailyMl - otherFluidsMl);

  // 2) Sabit elektrolit katkıları (yuvarlanmış)
  const additives = computeAdditiveVolumes({
    weightKg,
    targetBagVolumeMl,
    kMode,
    kMeqPerL,
    kMeqPerKgDay,
    kpo4Mode,
    kpo4MmolPerKgDay,
    kpo4Ml: kpo4MlInput,
    bicarbForm,
    bicarbMeq,
  });

  const bicarbNaMeq = additives.bicarb42Ml * BICARB_42_MEQ_PER_ML + additives.bicarb84Ml * BICARB_84_MEQ_PER_ML;
  const remMl = Math.max(0, targetBagVolumeMl - additives.totalAdditiveMl);

  // 3) Hedef glukoz ve net NaCl ihtiyacı
  const targetGlucoseG = (targetGihMgKgMin * weightKg * infusionHours * 60) / 1000;
  const targetNaMeq = (targetNaMeqL * targetBagVolumeMl) / 1000;
  const rawNetNa = targetNaMeq - bicarbNaMeq;

  const deviations: FluidCalculatorDeviations = {
    bicarbExceedsTargetNa: rawNetNa < -1e-6,
    sterileWaterUnavailableForZeroGih: false,
    dextroseFloorReached: false,
    dextroseCeilingReached: false,
    na3DisabledShortfall: false,
    physicalCapacityShortfall: false,
    dexPairLabel: null,
    requiredDexSegmentPct: null,
  };
  const netNaMeqNeeded = deviations.bicarbExceedsTargetNa ? 0 : Math.max(0, rawNetNa);

  // 4) NaCl (%0,9 ve minimum %3) ile Dekstroz hacim dağılımı
  let v09 = 0;
  let v3 = 0;
  let vDex = 0;

  if (targetGlucoseG <= EPS) {
    // Dal 1: Dekstrozsuz mayi
    vDex = 0;
    if (netNaMeqNeeded <= NA_09_MEQ_PER_ML * remMl + 1e-6) {
      v09 = remMl;
      v3 = 0;
      if (NA_09_MEQ_PER_ML * remMl - netNaMeqNeeded > (targetBagVolumeMl / 1000) * 1) {
        deviations.sterileWaterUnavailableForZeroGih = true;
      }
    } else if (na3Policy === "na3_primary") {
      v3 = Math.min(remMl, (netNaMeqNeeded - NA_09_MEQ_PER_ML * remMl) / NA_3_MINUS_09_DIFF);
      v09 = remMl - v3;
      if (netNaMeqNeeded > NA_3_MEQ_PER_ML * remMl + 1e-6) {
        deviations.physicalCapacityShortfall = true;
      }
    } else {
      v09 = remMl;
      v3 = 0;
      deviations.na3DisabledShortfall = true;
    }
  } else {
    // Dal 2: Dekstrozlu mayi
    const vDexMin = targetGlucoseG / 0.5;
    const vDexMax = targetGlucoseG / 0.05;

    if (vDexMin >= remMl - EPS) {
      vDex = remMl;
      v09 = 0;
      v3 = 0;
      if (vDexMin > remMl + 1e-6) {
        deviations.dextroseCeilingReached = true;
      }
      if (netNaMeqNeeded > 1e-6) {
        if (na3Policy === "na09_only") deviations.na3DisabledShortfall = true;
        else deviations.physicalCapacityShortfall = true;
      }
    } else {
      const vNaMaxForDex = remMl - vDexMin;

      if (na3Policy === "na09_only") {
        // Yalnızca %0,9 NaCl (%3 NaCl kapalı)
        const v09Ideal = netNaMeqNeeded / NA_09_MEQ_PER_ML;
        if (v09Ideal <= vNaMaxForDex + EPS) {
          v09 = v09Ideal;
          v3 = 0;
          vDex = remMl - v09;
          if (vDex > vDexMax + 1e-6) {
            deviations.dextroseFloorReached = true;
          }
        } else {
          v09 = vNaMaxForDex;
          v3 = 0;
          vDex = vDexMin;
          deviations.na3DisabledShortfall = true;
        }
      } else {
        // Standart Mikst Mayi (%3 NaCl bazlı): Na ihtiyacını en az hacimle karşıla, dekstroza en geniş hacmi bırak
        const v3Ideal = netNaMeqNeeded / NA_3_MEQ_PER_ML;
        if (v3Ideal > vNaMaxForDex + EPS) {
          v3 = vNaMaxForDex;
          v09 = 0;
          vDex = vDexMin;
          deviations.physicalCapacityShortfall = true;
        } else if (remMl - v3Ideal <= vDexMax + EPS) {
          v3 = v3Ideal;
          v09 = 0;
          vDex = remMl - v3;
        } else {
          // Çok düşük GİH: saf %3 NaCl bırakınca %5 D tabanı aşılıyorsa %0,9 NaCl ile hacmi dengele
          const v09Ideal = netNaMeqNeeded / NA_09_MEQ_PER_ML;
          const vNaNeededToHitFloor = remMl - vDexMax;
          if (v09Ideal <= vNaNeededToHitFloor + EPS) {
            v09 = v09Ideal;
            v3 = 0;
            vDex = remMl - v09;
            deviations.dextroseFloorReached = true;
          } else {
            const vNa = vNaNeededToHitFloor;
            v3 = Math.max(0, (netNaMeqNeeded - NA_09_MEQ_PER_ML * vNa) / NA_3_MINUS_09_DIFF);
            v09 = Math.max(0, vNa - v3);
            vDex = vDexMax;
          }
        }
      }
    }
  }

  // 5) Komşu iki stokla dekstroz çaprazlaması (Alligation)
  const rawBase: Record<BaseKey, number> = {
    na09Ml: v09,
    na3Ml: v3,
    dex5Ml: 0,
    dex10Ml: 0,
    dex20Ml: 0,
    dex30Ml: 0,
    dex50Ml: 0,
  };

  if (vDex > EPS) {
    const cReq = (targetGlucoseG * 100) / vDex;
    deviations.requiredDexSegmentPct = cReq;
    const dexKeyMap: Record<(typeof STOCK_DEXTROSE_PCTS)[number], BaseKey> = {
      5: "dex5Ml",
      10: "dex10Ml",
      20: "dex20Ml",
      30: "dex30Ml",
      50: "dex50Ml",
    };

    if (cReq <= 5 + EPS) {
      rawBase.dex5Ml = vDex;
      deviations.dexPairLabel = "%5 Dekstroz";
    } else if (cReq >= 50 - EPS) {
      rawBase.dex50Ml = vDex;
      deviations.dexPairLabel = "%50 Dekstroz";
    } else {
      for (let i = 0; i < STOCK_DEXTROSE_PCTS.length - 1; i += 1) {
        const cLow = STOCK_DEXTROSE_PCTS[i];
        const cHigh = STOCK_DEXTROSE_PCTS[i + 1];
        if (cReq >= cLow - EPS && cReq <= cHigh + EPS) {
          const vHigh = vDex * ((cReq - cLow) / (cHigh - cLow));
          const vLow = vDex - vHigh;
          if (vHigh < EPS) {
            rawBase[dexKeyMap[cLow]] = vDex;
            deviations.dexPairLabel = `%${cLow} Dekstroz`;
          } else if (vLow < EPS) {
            rawBase[dexKeyMap[cHigh]] = vDex;
            deviations.dexPairLabel = `%${cHigh} Dekstroz`;
          } else {
            rawBase[dexKeyMap[cLow]] = vLow;
            rawBase[dexKeyMap[cHigh]] = vHigh;
            deviations.dexPairLabel = `%${cLow} + %${cHigh} Dekstroz`;
          }
          break;
        }
      }
    }
  }

  // 6) Hacim koruyan pratik yuvarlama
  const roundedBase = roundBasePreservingVolume(rawBase, remMl);
  const components: FluidRecipeComponents = {
    ...roundedBase,
    bicarb42Ml: additives.bicarb42Ml,
    bicarb84Ml: additives.bicarb84Ml,
    kVolumeMl: additives.kVolumeMl,
    kpo4Ml: additives.kpo4Ml,
  };

  // 7) SIVI-02 tek kaynak doğrulaması ve 500 mL ölçekleme
  const check = evaluateFluidCheck({
    weightKg,
    method,
    fluidPerM2,
    fluidPerKg,
    otherFluidsMl,
    infusionHours,
    na09Ml: components.na09Ml,
    na3Ml: components.na3Ml,
    bicarb42Ml: components.bicarb42Ml,
    bicarb84Ml: components.bicarb84Ml,
    kVolumeMl: components.kVolumeMl,
    kpo4Ml: components.kpo4Ml,
    dex5Ml: components.dex5Ml,
    dex10Ml: components.dex10Ml,
    dex20Ml: components.dex20Ml,
    dex30Ml: components.dex30Ml,
    dex50Ml: components.dex50Ml,
    otherKDailyMeq,
    otherKRateMeqH,
  });

  const recipeLines = buildRecipeLines(components, check.bagVolumeMl);

  return {
    ageBand: resolveAgeBand(ageDays),
    rawBsaM2: target.rawBsaM2,
    effectiveBsaM2: target.effectiveBsaM2,
    bsaCapped: target.bsaCapped,
    rawTargetDailyMl: target.rawTargetDailyMl,
    targetDailyMl: target.targetDailyMl,
    targetDailyCapped: target.targetDailyCapped,
    targetBagVolumeMl,
    targetGlucoseG,
    targetNaMeq,
    bicarbNaMeq,
    netNaMeqNeeded,
    components,
    recipeLines,
    check,
    naDiffMeqL: check.naConcMeqL - targetNaMeqL,
    gihDiffMgKgMin: check.infusionGihMgKgMin - targetGihMgKgMin,
    usedNa3: components.na3Ml > EPS,
    hasDoubleKSource: components.kVolumeMl > EPS && components.kpo4Ml > EPS,
    deviations,
  };
}

/** `SIVI-03` reçete özet metinleri için tek bileşen biçimi (örn. `"%0,9 NaCl 480 mL"`). */
export function formatRecipePart(label: string, volumeMl: number, maxDecimals = 1): string {
  return `${label} ${formatTrClean(volumeMl, maxDecimals)} mL`;
}
