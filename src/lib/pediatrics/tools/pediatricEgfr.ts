import { CALCULATOR_CODES } from "@shared/constants";
import { bedsideSchwartzEgfr, ckidU25Egfr, classifyKdigoGfr, type PediatricSex } from "../formulas/renal";
import type { CalculationStep, CalculatorDefinition, ClinicalWarning, OutputMetric } from "../types";
import { AGE_UNITS, CREATININE_UNITS, CREATININE_UMOL_PER_MG_DL, formatTrClean, formatTrFixed } from "../units";
import { validateInputs } from "../validate";

export type EgfrMethodId = "schwartz" | "ckid_u25";

const BOUND_EPSILON = 1e-9;

const inputs: CalculatorDefinition["inputs"] = [
  {
    kind: "segmented",
    id: "method",
    label: "eGFR denklemi",
    required: true,
    defaultValue: "schwartz",
    options: [
      { value: "schwartz", label: "Bedside Schwartz (2009)" },
      { value: "ckid_u25", label: "CKiD U25 (2021)" },
    ],
  },
  {
    kind: "segmented",
    id: "sex",
    label: "Cinsiyet",
    required: true,
    options: [
      { value: "male", label: "Erkek" },
      { value: "female", label: "Kız" },
    ],
    visibleWhen: (raw) => raw.method?.raw === "ckid_u25",
  },
  {
    kind: "number",
    id: "heightCm",
    label: "Boy",
    required: true,
    placeholder: "ör. 120",
    hint: "Sert sınır: 20–230 cm",
    canonicalUnit: "cm",
    hardMin: 20,
    hardMax: 230,
  },
  {
    kind: "number",
    id: "creatinine",
    label: "Serum kreatinin",
    required: true,
    placeholder: "ör. 0,60",
    hint: "Sert sınır: > 0 ve ≤ 30 mg/dL (≤ 2.652 µmol/L)",
    canonicalUnit: "mg/dL",
    units: CREATININE_UNITS,
    defaultUnitId: "mg_dl",
    hardMin: 0,
    exclusiveMin: true,
    hardMax: 30,
  },
  {
    kind: "number",
    id: "age",
    label: "Yaş",
    required: false,
    placeholder: "ör. 8",
    hint: "Bedside Schwartz'ta isteğe bağlı (0–25 yıl); CKiD U25'te zorunlu (1–25 yıl / 12–300 ay)",
    canonicalUnit: "yıl",
    units: AGE_UNITS,
    defaultUnitId: "years",
    hardMin: 0,
    hardMax: 25,
  },
  {
    kind: "number",
    id: "cystatinC",
    label: "Serum sistatin C (isteğe bağlı)",
    required: false,
    placeholder: "ör. 0,90",
    hint: "IFCC-kalibreli (mg/L); girilirse sistatin C ve birleşik ortalama eGFR hesaplanır (> 0 ve ≤ 15 mg/L)",
    canonicalUnit: "mg/L",
    hardMin: 0,
    exclusiveMin: true,
    hardMax: 15,
    visibleWhen: (raw) => raw.method?.raw === "ckid_u25",
  },
];

function kCreatinineExpression(sex: PediatricSex, ageYears: number): string {
  const ageText = formatTrClean(ageYears, 2);
  if (sex === "male") {
    if (ageYears < 12) return `39,0 × 1,008^(${ageText} − 12)`;
    if (ageYears < 18) return `39,0 × 1,045^(${ageText} − 12)`;
    return "50,8 (18–25 yaş sabit)";
  }
  if (ageYears < 12) return `36,1 × 1,008^(${ageText} − 12)`;
  if (ageYears < 18) return `36,1 × 1,023^(${ageText} − 12)`;
  return "41,4 (18–25 yaş sabit)";
}

function kCystatinExpression(sex: PediatricSex, ageYears: number): string {
  const ageText = formatTrClean(ageYears, 2);
  if (sex === "male") {
    if (ageYears < 15) return `87,2 × 1,011^(${ageText} − 15)`;
    if (ageYears < 18) return `87,2 × 0,960^(${ageText} − 15)`;
    return "77,1 (18–25 yaş sabit)";
  }
  if (ageYears < 12) return `79,9 × 1,004^(${ageText} − 12)`;
  if (ageYears < 18) return `79,9 × 0,974^(${ageText} − 12)`;
  return "68,3 (18–25 yaş sabit)";
}

function buildKdigoGauge(egfr: number, egfrText: string) {
  return {
    kind: "gauge" as const,
    title: "KDIGO eGFR evre skalası (mL/dk/1,73 m²)",
    min: 0,
    max: 130,
    value: Math.min(130, Number(egfr.toFixed(1))),
    valueLabel: `${egfrText} mL/dk/1,73 m²`,
    bands: [
      { from: 0, to: 15, label: "G5 (<15)", tone: "critical" as const },
      { from: 15, to: 30, label: "G4", tone: "warning" as const },
      { from: 30, to: 45, label: "G3b", tone: "warning" as const },
      { from: 45, to: 60, label: "G3a", tone: "warning" as const },
      { from: 60, to: 90, label: "G2", tone: "info" as const },
      { from: 90, to: 130, label: "G1 (≥90)", tone: "success" as const },
    ],
    note: "Düşük değerler daha ileri böbrek fonksiyon kaybını gösterir (≥ 90 normal/yüksek).",
  };
}

export const pediatricEgfrTool: CalculatorDefinition = {
  id: "pediatric_egfr",
  code: CALCULATOR_CODES.pediatric_egfr,
  title: "Pediatrik eGFR (Schwartz / CKiD U25)",
  shortTitle: "Pediatrik eGFR",
  category: "nephrology",
  categoryLabel: "Nefroloji",
  summary:
    "Varsayılan Bedside Schwartz (2009) ve CKiD U25 (2021; kreatinin ± sistatin C) denklemleriyle pediatrik eGFR ve KDIGO 2024 evrelemesi.",
  keywords: [
    "egfr",
    "gfr",
    "schwartz",
    "bedside",
    "ckid",
    "u25",
    "böbrek",
    "kreatinin",
    "sistatin",
    "cystatin",
    "kdigo",
    "kbh",
    "kby",
    "renal",
    "pierce",
  ],
  inputs,
  formulaSummary: [
    "Bedside Schwartz (2009 — varsayılan): eGFR (mL/dk/1,73 m²) = (0,413 × Boy_cm) / Serum Kreatinin_mg/dL.",
    "CKiD U25 (2021) Kreatinin: eGFR_kr = K_kr(yaş, cinsiyet) × (Boy_m / Serum Kreatinin_mg/dL). Erkek K_kr: < 12 yaş 39,0 × 1,008^(yaş−12); 12–<18 yaş 39,0 × 1,045^(yaş−12); 18–25 yaş 50,8. Kız K_kr: < 12 yaş 36,1 × 1,008^(yaş−12); 12–<18 yaş 36,1 × 1,023^(yaş−12); 18–25 yaş 41,4.",
    "CKiD U25 (2021) Sistatin C (isteğe bağlı): eGFR_sis = K_sis(yaş, cinsiyet) / Sistatin C_mg/L (Erkek: < 15 yaş 87,2 × 1,011^(yaş−15), 15–<18 yaş 87,2 × 0,960^(yaş−15), 18–25 yaş 77,1; Kız: < 12 yaş 79,9 × 1,004^(yaş−12), 12–<18 yaş 79,9 × 0,974^(yaş−12), 18–25 yaş 68,3). Birleşik eGFR = (eGFR_kr + eGFR_sis) / 2.",
    "µmol/L cinsinden girilen serum kreatinin 88,4 katsayısına bölünerek mg/dL'ye çevrilir.",
    "KDIGO 2024 evreleri: G1 (≥ 90), G2 (60–89), G3a (45–59), G3b (30–44), G4 (15–29), G5 (< 15 mL/dk/1,73 m²).",
  ],
  validityAndLimits: [
    "Her iki denklem de IDMS-izlenebilir enzimatik serum kreatinin ölçüm yöntemini (ve CKiD U25 için IFCC-kalibreli serum sistatin C'yi) varsayar.",
    "Bedside Schwartz (2009) 1–16 yaş arası KBY kohortunda, CKiD U25 (2021) ise 1–25 yaş arası KBY kohortunda doğrulanmıştır; 1 yaş altı ve 25 yaş üstü için CKiD U25 geçerli değildir.",
    "2 yaş altında glomerüler filtrasyon matürasyonu sürdüğünden standart KDIGO evre eşikleri doğrudan uygulanmaz; yaşa özgü referans değerlerle yorumlanmalıdır.",
    "Akut böbrek hasarında (stabil olmayan kreatinin), ciddi malnütrisyonda, düşük kas kütlesinde veya belirgin ödemde kreatinin tabanlı tahmin gerçek GFH'yi olduğundan yüksek gösterebilir; bu olgularda CKiD U25 + sistatin C eklenmesi doğruluk sağlar.",
  ],
  references: [
    {
      citation:
        "Schwartz, G. J., Muñoz, A., Schneider, M. F., Mak, R. H., Kaskel, F., Warady, B. A., & Furth, S. L. (2009). New equations to estimate GFR in children with CKD. Journal of the American Society of Nephrology, 20(3), 629–637.",
      year: 2009,
      doi: "10.1681/ASN.2008030287",
      pmid: "19158356",
      url: "https://pmc.ncbi.nlm.nih.gov/articles/PMC2653687/",
      urlLabel: "PMC Tam Metin (Açık Erişim)",
      accessedDate: "20.12.2026",
    },
    {
      citation:
        "Pierce, C. B., Muñoz, A., Ng, D. K., Warady, B. A., Furth, S. L., & Schwartz, G. J. (2021). Age- and sex-dependent clinical equations to estimate glomerular filtration rates in children and young adults with chronic kidney disease. Kidney International, 99(4), 948–956.",
      year: 2021,
      doi: "10.1016/j.kint.2020.10.047",
      pmid: "33301749",
      url: "https://pmc.ncbi.nlm.nih.gov/articles/PMC9083470/",
      urlLabel: "PMC Tam Metin (Açık Erişim)",
      accessedDate: "20.12.2026",
    },
    {
      citation:
        "Chronic Kidney Disease in Children (CKiD) Study, Johns Hopkins Bloomberg School of Public Health. (n.d.). CKiD U25 eGFR [Web application].",
      url: "https://ckid-gfrcalculator.shinyapps.io/eGFR/",
      urlLabel: "CKiD U25 Resmî Hesaplayıcı",
      accessedDate: "20.12.2026",
    },
    {
      citation:
        "Kidney Disease: Improving Global Outcomes (KDIGO) CKD Work Group. (2024). KDIGO 2024 clinical practice guideline for the evaluation and management of chronic kidney disease. Kidney International, 105(4S), S117–S314.",
      year: 2024,
      doi: "10.1016/j.kint.2023.10.018",
      pmid: "38490803",
      url: "https://kdigo.org/wp-content/uploads/2024/03/KDIGO-2024-CKD-Guideline.pdf",
      urlLabel: "KDIGO Kılavuz PDF (Açık Erişim)",
      accessedDate: "20.12.2026",
    },
  ],
  validate: (raw) =>
    validateInputs(inputs, raw, (canonical) => {
      const method = (canonical.method as EgfrMethodId) || "schwartz";
      if (method === "ckid_u25") {
        const ageYears = canonical.age as number | null;
        if (ageYears === null) {
          return { fieldErrors: { age: "CKiD U25 için yaş girilmelidir." } };
        }
        if (ageYears < 1 - BOUND_EPSILON) {
          return { fieldErrors: { age: "CKiD U25 için yaş en az 1 yıl (12 ay) olmalıdır." } };
        }
      }
      return null;
    }),
  compute: (canonical) => {
    const method = (canonical.method as EgfrMethodId) || "schwartz";
    const heightCm = canonical.heightCm as number;
    const creatinineMgDl = canonical.creatinine as number;
    const ageYears = canonical.age as number | null;
    const heightText = formatTrClean(heightCm, 1);
    const crText = formatTrFixed(creatinineMgDl, 2);

    if (method === "schwartz") {
      const { egfr } = bedsideSchwartzEgfr(heightCm, creatinineMgDl);
      const kdigo = classifyKdigoGfr(egfr);
      const egfrText = formatTrFixed(egfr, 1);

      const warnings: ClinicalWarning[] = [];
      if (egfr < 15) {
        warnings.push({
          id: "schwartz_g5",
          severity: "critical",
          title: "KDIGO G5 düzeyi (< 15 mL/dk/1,73 m²)",
          message:
            "Acil pediatrik nefroloji değerlendirmesi ve böbrekten atılan tüm ilaçlarda sıkı doz ayarlaması/kontrendikasyon kontrolü gerekir.",
          includeInCopy: true,
        });
      } else if (egfr < 60) {
        warnings.push({
          id: "schwartz_reduced_gfr",
          severity: "warning",
          title: `Azalmış eGFR (KDIGO ${kdigo.stage}: ${egfrText} mL/dk/1,73 m²)`,
          message: "Böbrek yoluyla atılan antibiyotik ve ilaçlar için doz veya doz aralığı ayarlaması gerektirir.",
          includeInCopy: true,
        });
      }

      if (ageYears !== null) {
        if (ageYears < 1) {
          warnings.push({
            id: "schwartz_age_under_1",
            severity: "warning",
            title: "Süt çocuğu / yenidoğan yaş kısıtı (< 1 ve < 2 yaş)",
            message:
              "2 yaş altında glomerüler filtrasyon matürasyonu sürdüğü için standart KDIGO evre eşikleri doğrudan uygulanmaz; ayrıca Bedside Schwartz (2009) denklemi 1–16 yaş kohortunda doğrulanmıştır. Yaşa özgü referans değerlerle yorumlanmalıdır.",
            includeInCopy: true,
          });
        } else if (ageYears < 2) {
          warnings.push({
            id: "schwartz_age_under_2",
            severity: "warning",
            title: "2 yaş altı GFH matürasyonu",
            message:
              "2 yaş altında glomerüler filtrasyon matürasyonu sürdüğü için standart KDIGO evre eşikleri doğrudan uygulanmaz; yaşa özgü referans değerlerle yorumlanmalıdır.",
            includeInCopy: true,
          });
        } else if (ageYears > 16) {
          warnings.push({
            id: "schwartz_age_over_16",
            severity: "info",
            title: "16 yaş üstü doğrulama aralığı",
            message:
              "Bedside Schwartz (2009) denklemi 1–16 yaş arası KBY kohortunda doğrulanmıştır; 16 yaş üzerinde CKiD U25 yöntemine geçilmesi veya dikkatli yorumlama önerilir.",
          });
        }
      }

      return {
        metrics: [
          {
            id: "egfr",
            label: "Bedside Schwartz eGFR",
            valueText: egfrText,
            unit: "mL/dk/1,73 m²",
            sublabel: `KDIGO Evre ${kdigo.stage} (${kdigo.label})`,
            primary: true,
            tone: kdigo.tone,
          },
          {
            id: "kdigoStage",
            label: "KDIGO Evresi",
            valueText: kdigo.stage,
            sublabel: kdigo.label,
            tone: kdigo.tone,
          },
          {
            id: "creatinine",
            label: "Kanonik Serum Kreatinin",
            valueText: crText,
            unit: "mg/dL",
            sublabel: `${formatTrFixed(creatinineMgDl * CREATININE_UMOL_PER_MG_DL, 1)} µmol/L`,
          },
        ],
        interpretation: {
          title: `KDIGO ${kdigo.stage} — ${kdigo.label}`,
          text: kdigo.description,
          tone: kdigo.tone,
        },
        sourceNote: "Kaynak: Bedside Schwartz (2009) · KDIGO (2024)",
        visuals: [buildKdigoGauge(egfr, egfrText)],
        warnings,
        steps: [
          {
            label: "Adım 1 — Kanonik Serum Kreatinin",
            expression: `${crText} mg/dL`,
            resultText: `${crText} mg/dL`,
          },
          {
            label: "Adım 2 — Pay (0,413 × Boy)",
            expression: `0,413 × ${heightText}`,
            resultText: formatTrFixed(0.413 * heightCm, 3),
          },
          {
            label: "Adım 3 — Bedside Schwartz eGFR ve Evreleme",
            expression: `${formatTrFixed(0.413 * heightCm, 3)} ÷ ${crText}`,
            resultText: `${egfrText} mL/dk/1,73 m² (KDIGO ${kdigo.stage})`,
          },
        ],
        summaryLine: `Bedside Schwartz eGFR (${heightText} cm, Cr ${crText} mg/dL): ${egfrText} mL/dk/1,73 m² (KDIGO ${kdigo.stage})`,
      };
    }

    // CKiD U25 (2021)
    const sex = canonical.sex as PediatricSex;
    const validAgeYears = ageYears as number;
    const cystatinCMgL = canonical.cystatinC as number | null;

    const res = ckidU25Egfr({ sex, ageYears: validAgeYears, heightCm, creatinineMgDl, cystatinCMgL });
    const kdigo = classifyKdigoGfr(res.primaryEgfr);

    const sexLabel = sex === "male" ? "Erkek" : "Kız";
    const ageText = formatTrClean(validAgeYears, 2);
    const heightMText = formatTrFixed(heightCm / 100, 3);
    const kCrText = formatTrFixed(res.kCreatinine, 1);
    const kCrStepText = formatTrFixed(res.kCreatinine, 2);
    const egfrCrText = formatTrFixed(res.egfrCreatinine, 1);
    const primaryText = formatTrFixed(res.primaryEgfr, 1);

    const warnings: ClinicalWarning[] = [];
    if (res.primaryEgfr < 15) {
      warnings.push({
        id: "ckid_u25_g5",
        severity: "critical",
        title: "KDIGO G5 düzeyi (< 15 mL/dk/1,73 m²)",
        message:
          "Acil pediatrik nefroloji değerlendirmesi ve böbrekten atılan tüm ilaçlarda sıkı doz ayarlaması/kontrendikasyon kontrolü gerekir.",
        includeInCopy: true,
      });
    } else if (res.primaryEgfr < 60) {
      warnings.push({
        id: "ckid_u25_reduced_gfr",
        severity: "warning",
        title: `Azalmış eGFR (KDIGO ${kdigo.stage}: ${primaryText} mL/dk/1,73 m²)`,
        message: "Böbrek yoluyla atılan antibiyotik ve ilaçlar için doz veya doz aralığı ayarlaması gerektirir.",
        includeInCopy: true,
      });
    }

    if (validAgeYears < 2) {
      warnings.push({
        id: "ckid_u25_age_under_2",
        severity: "warning",
        title: "2 yaş altı GFH matürasyonu",
        message:
          "2 yaş altında glomerüler filtrasyon matürasyonu sürdüğü için standart KDIGO evre eşikleri doğrudan uygulanmaz; yaşa özgü referans değerlerle yorumlanmalıdır.",
        includeInCopy: true,
      });
    }

    const hasCystatin = cystatinCMgL !== null && res.kCystatin !== null && res.egfrCystatin !== null;
    const cysText = hasCystatin ? formatTrFixed(cystatinCMgL, 2) : "";
    const kCysText = hasCystatin ? formatTrFixed(res.kCystatin!, 1) : "";
    const kCysStepText = hasCystatin ? formatTrFixed(res.kCystatin!, 2) : "";
    const egfrCysText = hasCystatin ? formatTrFixed(res.egfrCystatin!, 1) : "";

    const metrics: OutputMetric[] = hasCystatin
      ? [
          {
            id: "egfr",
            label: "CKiD U25 Birleşik eGFR (Kr + SisC)",
            valueText: primaryText,
            unit: "mL/dk/1,73 m²",
            sublabel: `KDIGO Evre ${kdigo.stage} (${kdigo.label})`,
            primary: true,
            tone: kdigo.tone,
          },
          {
            id: "kdigoStage",
            label: "KDIGO Evresi",
            valueText: kdigo.stage,
            sublabel: kdigo.label,
            tone: kdigo.tone,
          },
          {
            id: "egfrCr",
            label: "Kreatinin eGFR",
            valueText: egfrCrText,
            unit: "mL/dk/1,73 m²",
            sublabel: `K_kr = ${kCrText}`,
          },
          {
            id: "egfrCys",
            label: "Sistatin C eGFR",
            valueText: egfrCysText,
            unit: "mL/dk/1,73 m²",
            sublabel: `K_sis = ${kCysText}`,
          },
        ]
      : [
          {
            id: "egfr",
            label: "CKiD U25 eGFR (Kreatinin)",
            valueText: egfrCrText,
            unit: "mL/dk/1,73 m²",
            sublabel: `KDIGO Evre ${kdigo.stage} (${kdigo.label})`,
            primary: true,
            tone: kdigo.tone,
          },
          {
            id: "kdigoStage",
            label: "KDIGO Evresi",
            valueText: kdigo.stage,
            sublabel: kdigo.label,
            tone: kdigo.tone,
          },
          {
            id: "kCreatinine",
            label: "Katsayı (K_kr)",
            valueText: kCrText,
            sublabel: `${sexLabel}, ${ageText} yaş`,
          },
          {
            id: "creatinine",
            label: "Kanonik Serum Kreatinin",
            valueText: crText,
            unit: "mg/dL",
            sublabel: `${formatTrFixed(creatinineMgDl * CREATININE_UMOL_PER_MG_DL, 1)} µmol/L`,
          },
        ];

    const steps: CalculationStep[] = [
      {
        label: "Adım 1 — Kanonik Girdiler",
        expression: hasCystatin
          ? `${sexLabel}, ${ageText} yaş, Boy ${heightMText} m, Cr ${crText} mg/dL, SisC ${cysText} mg/L`
          : `${sexLabel}, ${ageText} yaş, Boy ${heightMText} m, Cr ${crText} mg/dL`,
        resultText: hasCystatin ? `${crText} mg/dL · ${cysText} mg/L` : `${crText} mg/dL`,
      },
      {
        label: "Adım 2 — Yaş ve Cinsiyete Bağlı K_kr",
        expression: kCreatinineExpression(sex, validAgeYears),
        resultText: kCrStepText,
      },
      {
        label: "Adım 3 — Kreatinin eGFR",
        expression: `${kCrStepText} × (${heightMText} ÷ ${crText})`,
        resultText: `${egfrCrText} mL/dk/1,73 m²`,
      },
    ];

    if (hasCystatin) {
      steps.push(
        {
          label: "Adım 4 — Yaş ve Cinsiyete Bağlı K_sis",
          expression: kCystatinExpression(sex, validAgeYears),
          resultText: kCysStepText,
        },
        {
          label: "Adım 5 — Sistatin C eGFR",
          expression: `${kCysStepText} ÷ ${cysText}`,
          resultText: `${egfrCysText} mL/dk/1,73 m²`,
        },
        {
          label: "Adım 6 — Birleşik CKiD U25 eGFR ve Evreleme",
          expression: `(${egfrCrText} + ${egfrCysText}) ÷ 2`,
          resultText: `${primaryText} mL/dk/1,73 m² (KDIGO ${kdigo.stage})`,
        }
      );
    }

    const summaryLine = hasCystatin
      ? `CKiD U25 Birleşik eGFR (${sexLabel}, ${ageText} yaş, ${heightText} cm, Cr ${crText} mg/dL, SisC ${cysText} mg/L): ${primaryText} mL/dk/1,73 m² (Kr: ${egfrCrText} / SisC: ${egfrCysText} — KDIGO ${kdigo.stage})`
      : `CKiD U25 eGFR (${sexLabel}, ${ageText} yaş, ${heightText} cm, Cr ${crText} mg/dL, K=${kCrText}): ${egfrCrText} mL/dk/1,73 m² (KDIGO ${kdigo.stage})`;

    return {
      metrics,
      interpretation: {
        title: `KDIGO ${kdigo.stage} — ${kdigo.label}`,
        text: kdigo.description,
        tone: kdigo.tone,
      },
      sourceNote: "Kaynak: CKiD U25 (2021) · KDIGO (2024)",
      visuals: [buildKdigoGauge(res.primaryEgfr, primaryText)],
      warnings,
      steps,
      summaryLine,
    };
  },
};
