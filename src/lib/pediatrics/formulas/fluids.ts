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
