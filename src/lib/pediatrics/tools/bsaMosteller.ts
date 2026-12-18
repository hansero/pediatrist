import { mostellerBsa } from "../formulas/bsa";
import type { CalculatorDefinition, ClinicalWarning } from "../types";
import { WEIGHT_UNITS, formatTrClean, formatTrFixed } from "../units";
import { validateInputs } from "../validate";

const inputs: CalculatorDefinition["inputs"] = [
  {
    kind: "number",
    id: "heightCm",
    label: "Boy",
    required: true,
    placeholder: "ör. 100",
    hint: "Sert sınır: 20–230 cm",
    canonicalUnit: "cm",
    hardMin: 20,
    hardMax: 230,
  },
  {
    kind: "number",
    id: "weight",
    label: "Vücut ağırlığı",
    required: true,
    placeholder: "ör. 16",
    hint: "Sert sınır: > 0 ve ≤ 250 kg",
    canonicalUnit: "kg",
    units: WEIGHT_UNITS,
    defaultUnitId: "kg",
    hardMin: 0,
    exclusiveMin: true,
    hardMax: 250,
  },
];

export const bsaMostellerTool: CalculatorDefinition = {
  id: "bsa_mosteller",
  code: "ANT-02",
  title: "Vücut Yüzey Alanı (VYA) — Mosteller",
  shortTitle: "VYA — Mosteller",
  category: "anthropometry",
  categoryLabel: "Antropometri",
  summary: "Boy ve vücut ağırlığından Mosteller formülüyle VYA (m²) ve referans VKİ hesabı.",
  keywords: ["vya", "bsa", "mosteller", "boy", "ağırlık", "yüzey alanı", "karekök", "vki", "bmi"],
  inputs,
  formulaSummary: [
    "Mosteller (1987) formülü: VYA (m²) = √((Boy_cm × W_kg) / 3600)",
    "Referans VKİ (kg/m²) = W_kg / (Boy_m)²",
  ],
  validityAndLimits: [
    "Boy ve vücut ağırlığı birlikte ölçülebilen tüm pediatrik yaş gruplarında standart VYA tahmin yöntemidir.",
    "Çok küçük prematüre yenidoğanlarda (< 2 kg veya < 40 cm) mezura ile alınan yatay boy ölçümünün doğruluğu teyit edilmelidir.",
    "Çocuklarda VKİ tek başına yaş/cinsiyetten bağımsız yorumlanmaz; mutlaka yaş ve cinsiyete özgü persentil/z-skoru eğrileriyle değerlendirilmelidir.",
  ],
  references: [
    {
      citation: "Mosteller RD. Simplified calculation of body-surface area. N Engl J Med. 1987;317(17):1098.",
      year: 1987,
      doi: "10.1056/NEJM198710223171717",
      pmid: "3657876",
    },
  ],
  validate: (raw) => validateInputs(inputs, raw),
  compute: (canonical) => {
    const heightCm = canonical.heightCm as number;
    const weightKg = canonical.weight as number;
    const { bsaM2, product, ratio, bmiKgM2 } = mostellerBsa(heightCm, weightKg);

    const bsa2 = formatTrFixed(bsaM2, 2);
    const bsa3 = formatTrFixed(bsaM2, 3);
    const bmiText = formatTrFixed(bmiKgM2, 1);
    const heightText = formatTrClean(heightCm, 1);
    const weightText = formatTrClean(weightKg, 2);

    const warnings: ClinicalWarning[] = [];
    if (weightKg < 2 || heightCm < 40) {
      warnings.push({
        id: "mosteller_preterm",
        severity: "warning",
        title: "Çok küçük prematüre yenidoğan ölçümü",
        message: "Çok küçük prematüre yenidoğanlarda ölçümlerin doğruluğunu teyit edin.",
      });
    }
    if (weightKg > 120 || heightCm > 200) {
      warnings.push({
        id: "mosteller_adult_range",
        severity: "info",
        title: "Erişkin / yüksek vücut kütlesi aralığı",
        message: "Erişkin/yüksek vücut kütlesi aralığı; ilaç dozlamasında kurum protokolünü kontrol edin.",
      });
    }

    return {
      metrics: [
        {
          id: "bsa",
          label: "Vücut Yüzey Alanı (Mosteller)",
          valueText: bsa2,
          unit: "m²",
          sublabel: `Hassas değer: ${bsa3} m²`,
          primary: true,
          tone: "info",
          copyText: `${bsa2} m²`,
        },
        {
          id: "bmi",
          label: "Referans VKİ",
          valueText: bmiText,
          unit: "kg/m²",
          sublabel: "Çocukta yaş ve cinsiyet persentiliyle yorumlanmalıdır",
          copyText: `${bmiText} kg/m²`,
        },
      ],
      warnings,
      steps: [
        {
          label: "Adım 1 — Çarpım (Boy_cm × W_kg)",
          expression: `${heightText} × ${weightText}`,
          resultText: formatTrClean(product, 2),
        },
        {
          label: "Adım 2 — 3600'e Bölme",
          expression: `${formatTrClean(product, 2)} / 3600`,
          resultText: formatTrFixed(ratio, 4),
        },
        {
          label: "Adım 3 — Karekök (VYA)",
          expression: `√(${formatTrFixed(ratio, 4)})`,
          resultText: `${bsa3} m² (${bsa2} m²)`,
        },
      ],
      summaryLine: `VYA (Mosteller, ${heightText} cm / ${weightText} kg): ${bsa2} m²`,
    };
  },
};
