import { haycockBsa } from "../formulas/bsa";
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

export const bsaHaycockTool: CalculatorDefinition = {
  id: "bsa_haycock",
  code: "GEN-03",
  title: "Vücut Yüzey Alanı (VYA) — Haycock",
  shortTitle: "VYA — Haycock",
  category: "anthropometry",
  categoryLabel: "Genel",
  summary: "Boy ve vücut ağırlığından Haycock (1978) geometrik formülüyle pediatrik VYA (m²) ve referans VKİ hesabı.",
  keywords: ["vya", "bsa", "haycock", "boy", "ağırlık", "yüzey alanı", "kardiyoloji", "ekokardiyografi", "vki", "bmi"],
  inputs,
  formulaSummary: [
    "Haycock (1978) formülü: VYA (m²) = 0,024265 × W_kg^0,5378 × Boy_cm^0,3964",
    "Referans VKİ (kg/m²) = W_kg / (Boy_m)²",
  ],
  validityAndLimits: [
    "Süt çocukları, çocuklar ve erişkinlerde geometrik yöntemle doğrulanmıştır; özellikle pediatrik kardiyoloji (ekokardiyografi Z-skorları) ve küçük bebeklerde sık tercih edilir.",
    "Çok küçük prematüre yenidoğanlarda (< 2 kg veya < 40 cm) mezura ile alınan yatay boy ve tartı ölçümlerinin doğruluğu teyit edilmelidir.",
    "Çocuklarda VKİ tek başına yaş/cinsiyetten bağımsız yorumlanmaz; mutlaka yaş ve cinsiyete özgü persentil/Z-skoru eğrileriyle değerlendirilmelidir.",
  ],
  references: [
    {
      citation:
        "Haycock, G. B., Schwartz, G. J., & Wisotsky, D. H. (1978). Geometric method for measuring body surface area: A height-weight formula validated in infants, children, and adults. The Journal of Pediatrics, 93(1), 62–66.",
      year: 1978,
      doi: "10.1016/S0022-3476(78)80601-5",
      pmid: "650346",
    },
    {
      citation:
        "Wu, Q., Zhou, Y., Fan, X., Ma, H., Gu, W., & Sun, F. (2022). Evaluation of nine formulas for estimating the body surface area of children with hematological malignancies. Frontiers in Pediatrics, 10, Article 989049.",
      year: 2022,
      doi: "10.3389/fped.2022.989049",
      pmid: "36160791",
      url: "https://pmc.ncbi.nlm.nih.gov/articles/PMC9489993/",
      urlLabel: "PMC Açık Erişim",
      accessedDate: "20.12.2026",
    },
    {
      citation:
        "Lopez, L., Colan, S. D., Frommelt, P. C., Ensing, G. J., Kendall, K., Younoszai, A. K., Lai, W. W., & Geva, T. (2010). Recommendations for quantification methods during the performance of a pediatric echocardiogram: A report from the Pediatric Measurements Writing Group of the American Society of Echocardiography Pediatric and Congenital Heart Disease Council. Journal of the American Society of Echocardiography, 23(5), 465–495.",
      year: 2010,
      doi: "10.1016/j.echo.2010.03.019",
      pmid: "20451803",
    },
    {
      citation:
        "de Onis, M., Onyango, A. W., Borghi, E., Siyam, A., Nishida, C., & Siekmann, J. (2007). Development of a WHO growth reference for school-aged children and adolescents. Bulletin of the World Health Organization, 85(9), 660–667.",
      year: 2007,
      doi: "10.2471/BLT.07.043497",
      pmid: "18026621",
      url: "https://pmc.ncbi.nlm.nih.gov/articles/PMC2636412/",
      urlLabel: "PMC Açık Erişim",
      accessedDate: "20.12.2026",
    },
    {
      citation: "World Health Organization. (n.d.). Body mass index-for-age (BMI-for-age) [Child growth standards].",
      url: "https://www.who.int/toolkits/child-growth-standards/standards/body-mass-index-for-age-bmi-for-age",
      urlLabel: "WHO VKİ-Yaş (0–5 Yaş)",
      accessedDate: "20.12.2026",
    },
    {
      citation: "World Health Organization. (n.d.). Obesity and overweight.",
      url: "https://www.who.int/news-room/fact-sheets/detail/obesity-and-overweight",
      urlLabel: "WHO VKİ Formülü",
      accessedDate: "20.12.2026",
    },
  ],
  validate: (raw) => validateInputs(inputs, raw),
  compute: (canonical) => {
    const heightCm = canonical.heightCm as number;
    const weightKg = canonical.weight as number;
    const { bsaM2, weightTerm, heightTerm, bmiKgM2 } = haycockBsa(heightCm, weightKg);

    const bsa2 = formatTrFixed(bsaM2, 2);
    const bsa3 = formatTrFixed(bsaM2, 3);
    const bmiText = formatTrFixed(bmiKgM2, 1);
    const heightText = formatTrClean(heightCm, 1);
    const weightText = formatTrClean(weightKg, 2);

    const warnings: ClinicalWarning[] = [];
    if (weightKg < 2 || heightCm < 40) {
      warnings.push({
        id: "haycock_preterm",
        severity: "warning",
        title: "Çok küçük prematüre yenidoğan ölçümü",
        message: "Çok küçük prematüre yenidoğanlarda ölçümlerin doğruluğunu teyit edin.",
      });
    }
    if (weightKg > 120 || heightCm > 200) {
      warnings.push({
        id: "haycock_adult_range",
        severity: "info",
        title: "Erişkin / yüksek vücut kütlesi aralığı",
        message: "Erişkin/yüksek vücut kütlesi aralığı; ilaç dozlamasında kurum protokolünü kontrol edin.",
      });
    }

    return {
      metrics: [
        {
          id: "bsa",
          label: "Vücut Yüzey Alanı (Haycock)",
          valueText: bsa2,
          unit: "m²",
          sublabel: `Hassas değer: ${bsa3} m²`,
          primary: true,
          tone: "info",
        },
        {
          id: "bmi",
          label: "Referans VKİ",
          valueText: bmiText,
          unit: "kg/m²",
          sublabel: "Çocukta yaş ve cinsiyet persentiliyle yorumlanmalıdır",
        },
      ],
      sourceNote: "Kaynak: Haycock ve ark. (1978)",
      warnings,
      steps: [
        {
          label: "Adım 1 — Ağırlık terimi (W_kg^0,5378)",
          expression: `${weightText}^0,5378`,
          resultText: formatTrFixed(weightTerm, 4),
        },
        {
          label: "Adım 2 — Boy terimi (Boy_cm^0,3964)",
          expression: `${heightText}^0,3964`,
          resultText: formatTrFixed(heightTerm, 4),
        },
        {
          label: "Adım 3 — Haycock VYA",
          expression: `0,024265 × ${formatTrFixed(weightTerm, 4)} × ${formatTrFixed(heightTerm, 4)}`,
          resultText: `${bsa3} m² (${bsa2} m²)`,
        },
      ],
      summaryLine: `VYA (Haycock, ${heightText} cm / ${weightText} kg): ${bsa2} m²`,
    };
  },
};
