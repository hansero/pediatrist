import { CALCULATOR_CODES } from "@shared/constants";
import { costeffBsa, haycockBsa, mostellerBsa } from "../formulas/bsa";
import type { CalculatorDefinition, ClinicalWarning } from "../types";
import { WEIGHT_UNITS, formatTrClean, formatTrFixed } from "../units";
import { validateInputs } from "../validate";

export type BsaMethodId = "costeff" | "mosteller" | "haycock";

const inputs: CalculatorDefinition["inputs"] = [
  {
    kind: "segmented",
    id: "method",
    label: "Formül yöntemi",
    required: true,
    defaultValue: "costeff",
    options: [
      { value: "costeff", label: "Costeff (yalnız kilo)" },
      { value: "mosteller", label: "Mosteller" },
      { value: "haycock", label: "Haycock" },
    ],
  },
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
    visibleWhen: (raw) => (raw.method?.raw || "costeff") !== "costeff",
  },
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

export const pediatricBsaTool: CalculatorDefinition = {
  id: "pediatric_bsa",
  code: CALCULATOR_CODES.pediatric_bsa,
  title: "Vücut Yüzey Alanı (VYA)",
  shortTitle: "VYA (Costeff / Mosteller / Haycock)",
  category: "anthropometry",
  categoryLabel: "Genel",
  summary:
    "Varsayılan Costeff (yalnız kilo) ile Mosteller ve Haycock (boy + ağırlık) formülleriyle pediatrik VYA (m²) ve referans VKİ hesabı.",
  keywords: [
    "vya",
    "bsa",
    "costeff",
    "mosteller",
    "haycock",
    "vücut yüzey alanı",
    "yüzey alanı",
    "boy",
    "kilo",
    "ağırlık",
    "kemoterapi",
    "doz",
    "kardiyoloji",
    "ekokardiyografi",
    "karekök",
    "vki",
    "bmi",
  ],
  inputs,
  formulaSummary: [
    "Costeff (1966 — varsayılan, yalnız ağırlık): VYA (m²) = (4 × W_kg + 7) / (W_kg + 90).",
    "Mosteller (1987 — boy + ağırlık): VYA (m²) = √((Boy_cm × W_kg) / 3600).",
    "Haycock (1978 — boy + ağırlık, kardiyoloji/ekokardiyografi): VYA (m²) = 0,024265 × W_kg^0,5378 × Boy_cm^0,3964.",
    "Referans VKİ (Mosteller/Haycock): VKİ (kg/m²) = W_kg / (Boy_m)².",
  ],
  validityAndLimits: [
    "Costeff denklemi boy ölçümü olmayan ya da güvenilir alınamayan 1,5–100 kg arası pediatrik hastalarda türetilmiştir; aşırı düşük (< 1,5 kg) veya yüksek (> 100 kg) kiloda, ağır ödem/asit varlığında Mosteller veya Haycock ile doğrulayın.",
    "Mosteller, boy ve ağırlığın birlikte ölçüldüğü tüm pediatrik yaş gruplarında standart VYA yöntemidir.",
    "Haycock geometrik formülü süt çocukları, çocuklar ve erişkinlerde doğrulanmıştır; özellikle pediatrik kardiyoloji (ASE 2024 ekokardiyografi Z-skorları) ve küçük bebeklerde sık tercih edilir.",
    "Çok küçük prematüre yenidoğanlarda (< 2 kg veya < 40 cm) mezura ile alınan yatay boy ve tartı ölçümlerinin doğruluğu teyit edilmelidir.",
    "Çocuklarda VKİ tek başına yaş/cinsiyetten bağımsız yorumlanmaz; mutlaka yaş ve cinsiyete özgü persentil/Z-skoru eğrileriyle değerlendirilmelidir.",
    "Onkolojik kemoterapi ve dar terapötik indeksli ilaç dozlamasında kurum protokolünüzü esas alın.",
  ],
  references: [
    {
      citation:
        "Costeff, H. (1966). A simple empirical formula for calculating approximate surface area in children. Archives of Disease in Childhood, 41(220), 681–683.",
      year: 1966,
      doi: "10.1136/adc.41.220.681",
      pmid: "5927924",
      url: "https://pmc.ncbi.nlm.nih.gov/articles/PMC2019700/",
      urlLabel: "PMC Tam Metin (Ücretsiz PDF)",
      accessedDate: "20.12.2026",
    },
    {
      citation:
        "Mosteller, R. D. (1987). Simplified calculation of body-surface area. The New England Journal of Medicine, 317(17), 1098.",
      year: 1987,
      doi: "10.1056/NEJM198710223171717",
      pmid: "3657876",
    },
    {
      citation:
        "Haycock, G. B., Schwartz, G. J., & Wisotsky, D. H. (1978). Geometric method for measuring body surface area: A height-weight formula validated in infants, children, and adults. The Journal of Pediatrics, 93(1), 62–66.",
      year: 1978,
      doi: "10.1016/S0022-3476(78)80601-5",
      pmid: "650346",
    },
    {
      citation:
        "Lopez, L., Saurers, D. L., Barker, P. C. A., Cohen, M. S., Colan, S. D., Dwyer, J., Forsha, D., Friedberg, M. K., Lai, W. W., Printz, B. F., Sachdeva, R., Soni-Patel, N. R., Truong, D. T., Young, L. T., & Altman, C. A. (2024). Guidelines for performing a comprehensive pediatric transthoracic echocardiogram: Recommendations from the American Society of Echocardiography. Journal of the American Society of Echocardiography, 37(2), 119–170.",
      year: 2024,
      doi: "10.1016/j.echo.2023.11.015",
      pmid: "38309834",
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
  ],
  validate: (raw) => validateInputs(inputs, raw),
  compute: (canonical) => {
    const method = (canonical.method as BsaMethodId) || "costeff";
    const weightKg = canonical.weight as number;
    const weightText = formatTrClean(weightKg, 2);

    if (method === "costeff") {
      const { bsaM2, numerator, denominator } = costeffBsa(weightKg);
      const bsa2 = formatTrFixed(bsaM2, 2);
      const bsa3 = formatTrFixed(bsaM2, 3);

      const warnings: ClinicalWarning[] = [];
      if (weightKg < 1.5 || weightKg > 100) {
        warnings.push({
          id: "costeff_range",
          severity: "warning",
          title: "Costeff geçerlilik aralığı dışı",
          message:
            "Costeff formülü 1,5–100 kg arasındaki pediatrik olgularda doğrulanmıştır; aşırı düşük/yüksek kiloda Mosteller veya Haycock yöntemiyle doğrulayın.",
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
          },
          {
            id: "weight",
            label: "Kanonik Ağırlık",
            valueText: weightText,
            unit: "kg",
          },
        ],
        sourceNote: "Kaynak: Costeff (1966)",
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
    }

    const heightCm = canonical.heightCm as number;
    const heightText = formatTrClean(heightCm, 1);

    const warnings: ClinicalWarning[] = [];
    if (weightKg < 2 || heightCm < 40) {
      warnings.push({
        id: method === "mosteller" ? "mosteller_preterm" : "haycock_preterm",
        severity: "warning",
        title: "Çok küçük prematüre yenidoğan ölçümü",
        message: "Çok küçük prematüre yenidoğanlarda ölçümlerin doğruluğunu teyit edin.",
      });
    }
    if (weightKg > 120 || heightCm > 200) {
      warnings.push({
        id: method === "mosteller" ? "mosteller_adult_range" : "haycock_adult_range",
        severity: "info",
        title: "Erişkin / yüksek vücut kütlesi aralığı",
        message: "Erişkin/yüksek vücut kütlesi aralığı; ilaç dozlamasında kurum protokolünü kontrol edin.",
      });
    }

    if (method === "mosteller") {
      const { bsaM2, product, ratio, bmiKgM2 } = mostellerBsa(heightCm, weightKg);
      const bsa2 = formatTrFixed(bsaM2, 2);
      const bsa3 = formatTrFixed(bsaM2, 3);
      const bmiText = formatTrFixed(bmiKgM2, 1);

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
          },
          {
            id: "bmi",
            label: "Referans VKİ",
            valueText: bmiText,
            unit: "kg/m²",
            sublabel: "Çocukta yaş ve cinsiyet persentiliyle yorumlanmalıdır",
          },
        ],
        sourceNote: "Kaynak: Mosteller (1987)",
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
    }

    const { bsaM2, weightTerm, heightTerm, bmiKgM2 } = haycockBsa(heightCm, weightKg);
    const bsa2 = formatTrFixed(bsaM2, 2);
    const bsa3 = formatTrFixed(bsaM2, 3);
    const bmiText = formatTrFixed(bmiKgM2, 1);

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
      sourceNote: "Kaynak: Haycock ve ark. (1978) · ASE (2024)",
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
