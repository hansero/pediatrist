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

export interface HaycockBsaOutput {
  bsaM2: number;
  weightTerm: number;
  heightTerm: number;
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

/**
 * Haycock (1978) geometrik VYA formülü: `0,024265 × W_kg^0,5378 × Boy_cm^0,3964` ve referans VKİ.
 */
export function haycockBsa(heightCm: number, weightKg: number): HaycockBsaOutput {
  const weightTerm = weightKg ** 0.5378;
  const heightTerm = heightCm ** 0.3964;
  const heightM = heightCm / 100;
  return {
    bsaM2: 0.024265 * weightTerm * heightTerm,
    weightTerm,
    heightTerm,
    bmiKgM2: weightKg / (heightM * heightM),
  };
}
