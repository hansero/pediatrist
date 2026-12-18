export interface CosteffBsaOutput {
  bsaM2: number;
  numerator: number;
  denominator: number;
}

export interface MostellerBsaOutput {
  bsaM2: number;
  product: number;
  ratio: number;
  bmiKgM2: number;
}

/**
 * Costeff (1966) yalnızca vücut ağırlığından VYA tahmini: `(4 × W + 7) / (W + 90)`.
 */
export function costeffBsa(weightKg: number): CosteffBsaOutput {
  const numerator = 4 * weightKg + 7;
  const denominator = weightKg + 90;
  return {
    bsaM2: numerator / denominator,
    numerator,
    denominator,
  };
}

/**
 * Mosteller (1987) boy ve ağırlıktan VYA tahmini: `sqrt((Boy_cm × W_kg) / 3600)` ve referans VKİ.
 */
export function mostellerBsa(heightCm: number, weightKg: number): MostellerBsaOutput {
  const product = heightCm * weightKg;
  const ratio = product / 3600;
  const heightM = heightCm / 100;
  return {
    bsaM2: Math.sqrt(ratio),
    product,
    ratio,
    bmiKgM2: weightKg / (heightM * heightM),
  };
}
