import { bedsideSchwartzEgfr, classifyKdigoGfr } from "../formulas/renal";
import type { CalculatorDefinition, ClinicalWarning } from "../types";
import { AGE_UNITS, CREATININE_UNITS, CREATININE_UMOL_PER_MG_DL, formatTrClean, formatTrFixed } from "../units";
import { validateInputs } from "../validate";

const inputs: CalculatorDefinition["inputs"] = [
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
    hint: "İsteğe bağlı; yaşa özgü doğrulama uyarısı için (0–25 yıl)",
    canonicalUnit: "yıl",
    units: AGE_UNITS,
    defaultUnitId: "years",
    hardMin: 0,
    hardMax: 25,
  },
];

export const schwartzEgfrTool: CalculatorDefinition = {
  id: "schwartz_egfr",
  code: "NEF-01",
  title: "Yatak Başı (Bedside) Schwartz eGFR",
  shortTitle: "Bedside Schwartz eGFR",
  category: "nephrology",
  categoryLabel: "Nefroloji",
  summary: "Boy ve serum kreatininden Bedside Schwartz (2009) eGFR ve KDIGO evre sınıflaması.",
  keywords: ["schwartz", "egfr", "gfr", "böbrek", "kreatinin", "kdigo", "kbh", "kby", "renal"],
  inputs,
  formulaSummary: [
    "Bedside Schwartz (2009) denklemi: eGFR (mL/dk/1,73 m²) = (0,413 × Boy_cm) / Serum Kreatinin_mg/dL",
    "µmol/L cinsinden girilen serum kreatinin 88,4 katsayısına bölünerek mg/dL'ye çevrilir.",
    "KDIGO evreleri: G1 (≥ 90), G2 (60–89), G3a (45–59), G3b (30–44), G4 (15–29), G5 (< 15 mL/dk/1,73 m²).",
  ],
  validityAndLimits: [
    "0,413 katsayısı IDMS-izlenebilir enzimatik serum kreatinin ölçüm yöntemini varsayar (eski Jaffe yöntemiyle uyumlu değildir).",
    "1–16 yaş arası kronik böbrek hastalığı (KBY) kohortunda doğrulanmıştır; 2 yaş altında glomerüler filtrasyon matürasyonu sürdüğünden standart KDIGO eşikleri doğrudan uygulanmaz.",
    "Akut böbrek hasarında (hızla değişen/stabil olmayan kreatinin), ciddi malnütrisyon veya düşük kas kütlesinde (örn. nöromusküler hastalık) ya da belirgin ödemde formül gerçek GFH'yi olduğundan yüksek tahmin edebilir.",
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
        "Kidney Disease: Improving Global Outcomes (KDIGO) CKD Work Group. (2024). KDIGO 2024 clinical practice guideline for the evaluation and management of chronic kidney disease. Kidney International, 105(4S), S117–S314.",
      year: 2024,
      doi: "10.1016/j.kint.2023.10.018",
      pmid: "38490803",
      url: "https://kdigo.org/wp-content/uploads/2024/03/KDIGO-2024-CKD-Guideline.pdf",
      urlLabel: "KDIGO Kılavuz PDF (Açık Erişim)",
      accessedDate: "20.12.2026",
    },
  ],
  validate: (raw) => validateInputs(inputs, raw),
  compute: (canonical) => {
    const heightCm = canonical.heightCm as number;
    const creatinineMgDl = canonical.creatinine as number;
    const ageYears = canonical.age as number | null;

    const { egfr } = bedsideSchwartzEgfr(heightCm, creatinineMgDl);
    const kdigo = classifyKdigoGfr(egfr);

    const egfrText = formatTrFixed(egfr, 1);
    const crText = formatTrFixed(creatinineMgDl, 2);
    const heightText = formatTrClean(heightCm, 1);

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

    // O-03: age < 1 yıl iken < 2 yaş matürasyon ve < 1 yaş doğrulama dışı uyarısı tek kutuda birleşir.
    if (ageYears !== null) {
      if (ageYears < 1) {
        warnings.push({
          id: "schwartz_age_under_1",
          severity: "warning",
          title: "Süt çocuğu / yenidoğan yaş kısıtı (< 1 ve < 2 yaş)",
          message:
            "2 yaş altında glomerüler filtrasyon matürasyonu sürdüğü için standart KDIGO evre eşikleri doğrudan uygulanmaz; ayrıca Bedside Schwartz (2009) denklemi 1–16 yaş kohortunda doğrulanmıştır. Yaşa özgü referans değerlerle yorumlanmalıdır.",
        });
      } else if (ageYears < 2) {
        warnings.push({
          id: "schwartz_age_under_2",
          severity: "warning",
          title: "2 yaş altı GFH matürasyonu",
          message:
            "2 yaş altında glomerüler filtrasyon matürasyonu sürdüğü için standart KDIGO evre eşikleri doğrudan uygulanmaz; yaşa özgü referans değerlerle yorumlanmalıdır.",
        });
      } else if (ageYears > 16) {
        warnings.push({
          id: "schwartz_age_over_16",
          severity: "info",
          title: "16 yaş üstü doğrulama aralığı",
          message:
            "Bedside Schwartz (2009) denklemi 1–16 yaş arası KBY kohortunda doğrulanmıştır; 16 yaş üzerinde ve akut böbrek hasarında dikkatli yorumlanmalıdır.",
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
      visuals: [
        {
          kind: "gauge",
          title: "KDIGO eGFR evre skalası (mL/dk/1,73 m²)",
          min: 0,
          max: 130,
          value: Math.min(130, Number(egfr.toFixed(1))),
          valueLabel: `${egfrText} mL/dk/1,73 m²`,
          bands: [
            { from: 0, to: 15, label: "G5 (<15)", tone: "critical" },
            { from: 15, to: 30, label: "G4", tone: "warning" },
            { from: 30, to: 45, label: "G3b", tone: "warning" },
            { from: 45, to: 60, label: "G3a", tone: "warning" },
            { from: 60, to: 90, label: "G2", tone: "info" },
            { from: 90, to: 130, label: "G1 (≥90)", tone: "success" },
          ],
          note: "Düşük değerler daha ileri böbrek fonksiyon kaybını gösterir (≥ 90 normal/yüksek).",
        },
      ],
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
  },
};
