import { costeffBsa } from "../formulas/bsa";
import type { CalculatorDefinition, ClinicalWarning } from "../types";
import { WEIGHT_UNITS, formatTrClean, formatTrFixed } from "../units";
import { validateInputs } from "../validate";

const inputs: CalculatorDefinition["inputs"] = [
  {
    kind: "number",
    id: "weight",
    label: "Vücut ağırlığı",
    required: true,
    placeholder: "ör. 12,5",
    hint: "Sert sınır: > 0 ve ≤ 250 kg",
    canonicalUnit: "kg",
    units: WEIGHT_UNITS,
    defaultUnitId: "kg",
    hardMin: 0,
    exclusiveMin: true,
    hardMax: 250,
  },
];

export const bsaCosteffTool: CalculatorDefinition = {
  id: "bsa_costeff",
  code: "ANT-01",
  title: "Vücut Yüzey Alanı (VYA) — Costeff",
  shortTitle: "VYA — Costeff",
  category: "anthropometry",
  categoryLabel: "Antropometri",
  summary: "Boy ölçümü olmadan yalnızca vücut ağırlığından pediatrik vücut yüzey alanı tahmini.",
  keywords: ["vya", "bsa", "costeff", "vücut yüzey alanı", "kilo", "ağırlık", "kemoterapi", "doz"],
  inputs,
  formulaSummary: [
    "Costeff (1966) formülü: VYA (m²) = (4 × W_kg + 7) / (W_kg + 90)",
    "Yalnızca vücut ağırlığı (kg) kullanılarak boy ölçümü olmayan ya da güvenilir alınamadığı durumlarda VYA tahmini sağlar.",
  ],
  validityAndLimits: [
    "Costeff denklemi ağırlıklı olarak 1,5–100 kg arasındaki pediatrik hastalarda türetilmiş ve doğrulanmıştır.",
    "Aşırı düşük (< 1,5 kg) veya yüksek (> 100 kg) ağırlıklarda, ağır ödem/asit veya amputasyon varlığında sonuç sapabilir; mümkünse boy+ağırlık içeren Mosteller formülüyle doğrulayın.",
    "Onkolojik kemoterapi ve dar terapötik indeksli ilaç dozlamasında kurum protokolünüzü esas alın.",
  ],
  references: [
    {
      citation:
        "Costeff H. A simple empirical formula for calculating approximate surface area in children. Arch Dis Child. 1966;41(220):681–683.",
      year: 1966,
      doi: "10.1136/adc.41.220.681",
      pmid: "5927926",
    },
  ],
  validate: (raw) => validateInputs(inputs, raw),
  compute: (canonical) => {
    const weightKg = canonical.weight as number;
    const { bsaM2, numerator, denominator } = costeffBsa(weightKg);
    const bsa2 = formatTrFixed(bsaM2, 2);
    const bsa3 = formatTrFixed(bsaM2, 3);
    const weightText = formatTrClean(weightKg, 2);

    const warnings: ClinicalWarning[] = [];
    if (weightKg < 1.5 || weightKg > 100) {
      warnings.push({
        id: "costeff_range",
        severity: "warning",
        title: "Costeff geçerlilik aralığı dışı",
        message:
          "Costeff formülü 1,5–100 kg arasındaki pediatrik olgularda doğrulanmıştır; aşırı düşük/yüksek kiloda Mosteller formülüyle doğrulayın.",
      });
    }

    return {
      metrics: [
        {
          id: "bsa",
          label: "Vücut Yüzey Alanı (Costeff)",
          valueText: bsa2,
          unit: "m²",
          sublabel: `Hassas değer: ${bsa3} m²`,
          primary: true,
          tone: "info",
          copyText: `${bsa2} m²`,
        },
        {
          id: "weight",
          label: "Kanonik Ağırlık",
          valueText: weightText,
          unit: "kg",
          copyText: `${weightText} kg`,
        },
      ],
      warnings,
      steps: [
        {
          label: "Adım 1 — Pay (4 × W + 7)",
          expression: `(4 × ${weightText}) + 7`,
          resultText: formatTrClean(numerator, 3),
        },
        {
          label: "Adım 2 — Payda (W + 90)",
          expression: `${weightText} + 90`,
          resultText: formatTrClean(denominator, 3),
        },
        {
          label: "Adım 3 — Vücut Yüzey Alanı (Pay / Payda)",
          expression: `${formatTrClean(numerator, 3)} / ${formatTrClean(denominator, 3)}`,
          resultText: `${bsa3} m² (${bsa2} m²)`,
        },
      ],
      summaryLine: `VYA (Costeff, ${weightText} kg): ${bsa2} m²`,
    };
  },
};
