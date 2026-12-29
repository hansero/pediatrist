import { BLOOD_GAS_UNIT_FACTORS, CALCULATOR_CODES } from "@shared/constants";
import {
  evaluateBloodGas,
  type BloodGasAgeGroup,
  type BloodGasParamDirection,
  type BloodGasRespDuration,
  type BloodGasSampleType,
} from "../formulas/bloodGas";
import type {
  CalculationStep,
  CalculatorDefinition,
  ClinicalWarning,
  InputFieldDef,
  InputFieldGroup,
  OutputMetric,
  OutputTable,
  OutputVisual,
  UnitOption,
} from "../types";
import { formatTrClean, formatTrFixed } from "../units";
import { validateInputs } from "../validate";

const {
  kpaToMmhg: KPA_TO_MMHG,
  glucoseMmolToMgdl: GLUCOSE_MMOL_TO_MGDL,
  lactateMgdlToMmol: LACTATE_MGDL_TO_MMOL,
  icaMgdlToMmol: ICA_MGDL_TO_MMOL,
} = BLOOD_GAS_UNIT_FACTORS;

const PRESSURE_UNITS: UnitOption[] = [
  { id: "mmhg", label: "mmHg", toCanonical: (v) => v, fromCanonical: (v) => v },
  { id: "kpa", label: "kPa", toCanonical: (v) => v * KPA_TO_MMHG, fromCanonical: (v) => v / KPA_TO_MMHG },
];

const ALBUMIN_UNITS: UnitOption[] = [
  { id: "g_dl", label: "g/dL", toCanonical: (v) => v, fromCanonical: (v) => v },
  { id: "g_l", label: "g/L", toCanonical: (v) => v / 10, fromCanonical: (v) => v * 10 },
];

const LACTATE_UNITS: UnitOption[] = [
  { id: "mmol_l", label: "mmol/L", toCanonical: (v) => v, fromCanonical: (v) => v },
  {
    id: "mg_dl",
    label: "mg/dL",
    toCanonical: (v) => v * LACTATE_MGDL_TO_MMOL,
    fromCanonical: (v) => v / LACTATE_MGDL_TO_MMOL,
  },
];

const GLUCOSE_UNITS: UnitOption[] = [
  { id: "mg_dl", label: "mg/dL", toCanonical: (v) => v, fromCanonical: (v) => v },
  {
    id: "mmol_l",
    label: "mmol/L",
    toCanonical: (v) => v * GLUCOSE_MMOL_TO_MGDL,
    fromCanonical: (v) => v / GLUCOSE_MMOL_TO_MGDL,
  },
];

const ICA_UNITS: UnitOption[] = [
  { id: "mmol_l", label: "mmol/L", toCanonical: (v) => v, fromCanonical: (v) => v },
  {
    id: "mg_dl",
    label: "mg/dL",
    toCanonical: (v) => v * ICA_MGDL_TO_MMOL,
    fromCanonical: (v) => v / ICA_MGDL_TO_MMOL,
  },
];

const FIO2_UNITS: UnitOption[] = [
  { id: "pct", label: "%", toCanonical: (v) => v / 100, fromCanonical: (v) => v * 100 },
  { id: "ratio", label: "oran", toCanonical: (v) => v, fromCanonical: (v) => v },
];

const CORE_GROUP: InputFieldGroup = { id: "bg_core", label: "Asit-Baz Çekirdeği", columns: 2 };
const ELEC_GROUP: InputFieldGroup = {
  id: "bg_elec",
  label: "Elektrolitler ve Anyon Gap (isteğe bağlı)",
  columns: 2,
  collapsible: true,
  defaultCollapsed: true,
};
const METAB_OXY_GROUP: InputFieldGroup = {
  id: "bg_metab_oxy",
  label: "Metabolik, Oksijenasyon ve Dishemoglobin (isteğe bağlı)",
  columns: 2,
  collapsible: true,
  defaultCollapsed: true,
};

const inputs: InputFieldDef[] = [
  {
    kind: "segmented",
    id: "sampleType",
    label: "Örnek türü",
    required: true,
    defaultValue: "arterial",
    hint: "Pediatride VBG ve CBG referans aralıkları arteriyelden farklıdır; nomogram arteriyel bantlara dayanır.",
    options: [
      { value: "arterial", label: "Arteriyel (ABG)" },
      { value: "venous", label: "Venöz (VBG)" },
      { value: "capillary", label: "Kapiller (CBG)" },
    ],
  },
  {
    kind: "segmented",
    id: "respDuration",
    label: "Solunumsal süreç",
    required: true,
    defaultValue: "acute",
    hint: "Respiratuvar asidoz/alkalozda akut veya kronik renal kompansasyon hesabını belirler.",
    options: [
      { value: "acute", label: "Akut / Bilinmiyor" },
      { value: "chronic", label: "Kronik solunum hast." },
    ],
  },
  {
    kind: "segmented",
    id: "ageGroup",
    label: "Yaş grubu",
    required: true,
    defaultValue: "child",
    hint: "Yenidoğan ve süt çocuğunda fizyolojik bikarbonat tabanı ve laktat kısıt uyarıları için kullanılır.",
    options: [
      { value: "neonate", label: "Yenidoğan (<28 gün)" },
      { value: "infant", label: "1–12 ay" },
      { value: "child", label: "≥ 1 yaş" },
    ],
  },
  // Asit-Baz Çekirdeği
  {
    kind: "number",
    id: "ph",
    label: "pH",
    required: true,
    placeholder: "ör. 7,35",
    canonicalUnit: "",
    hardMin: 6.5,
    hardMax: 8.0,
    group: CORE_GROUP,
  },
  {
    kind: "number",
    id: "pco2",
    label: "pCO₂",
    required: true,
    placeholder: "ör. 40",
    canonicalUnit: "mmHg",
    units: PRESSURE_UNITS,
    defaultUnitId: "mmhg",
    hardMin: 5,
    hardMax: 180,
    group: CORE_GROUP,
  },
  {
    kind: "number",
    id: "hco3",
    label: "HCO₃⁻ (aktüel)",
    required: true,
    placeholder: "ör. 24",
    canonicalUnit: "mmol/L",
    hardMin: 1,
    hardMax: 70,
    group: CORE_GROUP,
  },
  {
    kind: "number",
    id: "be",
    label: "Baz fazlası (BE)",
    required: false,
    placeholder: "ör. -2,0",
    canonicalUnit: "mmol/L",
    hardMin: -40,
    hardMax: 40,
    group: CORE_GROUP,
  },
  // Elektrolitler & Anyon Gap
  {
    kind: "number",
    id: "na",
    label: "Sodyum (Na⁺)",
    required: false,
    placeholder: "ör. 140",
    canonicalUnit: "mmol/L",
    hardMin: 100,
    hardMax: 200,
    group: ELEC_GROUP,
  },
  {
    kind: "number",
    id: "cl",
    label: "Klorür (Cl⁻)",
    required: false,
    placeholder: "ör. 103",
    canonicalUnit: "mmol/L",
    hardMin: 60,
    hardMax: 150,
    group: ELEC_GROUP,
  },
  {
    kind: "number",
    id: "k",
    label: "Potasyum (K⁺)",
    required: false,
    placeholder: "ör. 4,2",
    canonicalUnit: "mmol/L",
    hardMin: 1.0,
    hardMax: 12.0,
    group: ELEC_GROUP,
  },
  {
    kind: "number",
    id: "ica",
    label: "İyonize Ca²⁺ (iCa)",
    required: false,
    placeholder: "ör. 1,20",
    canonicalUnit: "mmol/L",
    units: ICA_UNITS,
    defaultUnitId: "mmol_l",
    hardMin: 0.3,
    hardMax: 3.0,
    group: ELEC_GROUP,
  },
  {
    kind: "number",
    id: "albumin",
    label: "Albümin",
    required: false,
    placeholder: "ör. 4,0",
    canonicalUnit: "g/dL",
    units: ALBUMIN_UNITS,
    defaultUnitId: "g_dl",
    hardMin: 0.5,
    hardMax: 8.0,
    group: ELEC_GROUP,
  },
  // Metabolik, Oksijenasyon ve Dishemoglobin
  {
    kind: "number",
    id: "lactate",
    label: "Laktat",
    required: false,
    placeholder: "ör. 1,2",
    canonicalUnit: "mmol/L",
    units: LACTATE_UNITS,
    defaultUnitId: "mmol_l",
    hardMin: 0,
    hardMax: 35,
    group: METAB_OXY_GROUP,
  },
  {
    kind: "number",
    id: "glucose",
    label: "Glukoz",
    required: false,
    placeholder: "ör. 95",
    canonicalUnit: "mg/dL",
    units: GLUCOSE_UNITS,
    defaultUnitId: "mg_dl",
    hardMin: 5,
    hardMax: 2000,
    group: METAB_OXY_GROUP,
  },
  {
    kind: "number",
    id: "po2",
    label: "pO₂",
    required: false,
    placeholder: "ör. 90",
    canonicalUnit: "mmHg",
    units: PRESSURE_UNITS,
    defaultUnitId: "mmhg",
    hardMin: 5,
    hardMax: 700,
    group: METAB_OXY_GROUP,
  },
  {
    kind: "number",
    id: "so2",
    label: "sO₂",
    required: false,
    placeholder: "ör. 98",
    canonicalUnit: "%",
    hardMin: 0,
    hardMax: 100,
    group: METAB_OXY_GROUP,
  },
  {
    kind: "number",
    id: "fio2",
    label: "FiO₂",
    required: false,
    placeholder: "ör. 21",
    hint: "Oda havası %21 (0,21); yalnızca ABG'de P/F ve A-a DO₂ hesaplar.",
    canonicalUnit: "oran",
    units: FIO2_UNITS,
    defaultUnitId: "pct",
    hardMin: 0.21,
    hardMax: 1.0,
    group: METAB_OXY_GROUP,
  },
  {
    kind: "number",
    id: "cohb",
    label: "COHb",
    required: false,
    placeholder: "ör. 1,0",
    canonicalUnit: "%",
    hardMin: 0,
    hardMax: 80,
    group: METAB_OXY_GROUP,
  },
  {
    kind: "number",
    id: "methb",
    label: "MetHb",
    required: false,
    placeholder: "ör. 0,8",
    canonicalUnit: "%",
    hardMin: 0,
    hardMax: 80,
    group: METAB_OXY_GROUP,
  },
];

function dirLabel(dir: BloodGasParamDirection): string {
  if (dir === "low") return "Düşük";
  if (dir === "high") return "Yüksek";
  return "Normal";
}

function fmtSigned(val: number, decimals: number = 1): string {
  const abs = formatTrFixed(Math.abs(val), decimals);
  if (val > 1e-9) return `+${abs}`;
  if (val < -1e-9) return `−${abs}`;
  return abs;
}

export const bloodGasAnalysisTool: CalculatorDefinition = {
  id: "blood_gas_analysis",
  code: CALCULATOR_CODES.blood_gas_analysis,
  title: "Kan Gazı Analizi ve Asit-Baz Nomogramı",
  shortTitle: "Kan Gazı Analizi",
  category: "anthropometry",
  categoryLabel: "Genel",
  summary:
    "Pediatrik ABG/VBG/CBG asit-baz sınıflaması, Winters/kompansasyon, albümin düzeltilmiş Anyon Gap, Düzeltilmiş HCO₃⁻ ve vektörize Yonca Yaprağı nomogramı.",
  keywords: [
    "kan gazı",
    "kan gazi",
    "abg",
    "vbg",
    "cbg",
    "asit baz",
    "asit-baz",
    "ph",
    "pco2",
    "hco3",
    "bikarbonat",
    "baz fazlası",
    "be",
    "anyon gap",
    "anion gap",
    "delta gap",
    "winters",
    "yonca",
    "nomogram",
    "asidoz",
    "alkaloz",
    "laktat",
    "dka",
    "stewart",
    "sida",
    "po2",
    "a-a gradient",
    "cohb",
    "methb",
  ],
  inputs,
  formulaSummary: [
    "Henderson-Hasselbalch iç tutarlılık: [HCO₃⁻]ₕₕ = 0,03 × pCO₂ × 10^(pH − 6,10) ve pHₕₕ = 6,10 + log₁₀([HCO₃⁻] / [0,03 × pCO₂]).",
    "Metabolik asidoz (Winters, 1967): Beklenen pCO₂ = 1,5 × HCO₃⁻ + 8 ± 2 mmHg. Metabolik alkaloz: Beklenen pCO₂ = 0,7 × (HCO₃⁻ − 24) + 40 ± 2 mmHg (alternatif protokol: 0,9 × HCO₃⁻ + 16 ± 2 mmHg).",
    "Respiratuvar asidoz: Akut HCO₃⁻ = 24 + 1,0 × (pCO₂ − 40)/10 ± 2; Kronik HCO₃⁻ = 24 + 3,5 × (pCO₂ − 40)/10 ± 2 (literatür 3,5–4,0). Respiratuvar alkaloz: Akut 24 − 2,0 × ΔpCO₂/10 ± 2; Kronik 24 − 5,0 × ΔpCO₂/10 ± 2.",
    "Anyon Gap = Na⁺ − (Cl⁻ + HCO₃⁻) [8–12 mEq/L]; Albümin düzeltmesi (Figge, 1998): AG_düz = AG + 2,5 × (4,0 − Albümin [g/dL]). Yüksek AG (> 12) varlığında Düzeltilmiş HCO₃⁻ = HCO₃⁻ + (AG_düz − 12) ve Delta Oranı = (AG_düz − 12) / (24 − HCO₃⁻).",
    "Glukoz > 200 mg/dL için düzeltilmiş Na⁺ (Katz, 1973) = Na⁺ + 0,016 × (Glukoz − 100). Yalnızca ABG'de: P/F = PaO₂ / FiO₂ ve A-a DO₂ = [(760 − 47) × FiO₂ − PaCO₂ / 0,8] − PaO₂.",
    "İkincil basitleştirilmiş Stewart SIDₐ = (Na⁺ + K⁺ + [varsa 2 × iCa²⁺]) − (Cl⁻ + Laktat) — yalnızca Na⁺, Cl⁻, K⁺ ve Laktat birlikte girildiğinde döküm tablosunda gösterilir.",
  ],
  validityAndLimits: [
    "Klasik Yonca Yaprağı (Arbus 1973 / DuBose) %95 güven bantları ve kompansasyon denklemleri arteriyel kan gazı (ABG) üzerinde valide edilmiştir. Venöz (VBG) örnekte pH tipik olarak 0,03–0,05 daha düşük ve pCO₂ 4–6 mmHg daha yüksektir.",
    "Venöz (VBG) ve kapiller (CBG) örneklerde pO₂ ve sO₂ hipoksemi değerlendirmesi, P/F oranı veya A-a gradyenti için güvenilir değildir; oksijenasyon için ABG veya nabız oksimetresi (SpO₂) esas alınmalıdır.",
    "Yenidoğan (< 28 gün) ve erken süt çocuğunda düşük renal bikarbonat eşiği nedeniyle fizyolojik bazal HCO₃⁻ daha düşük (19–22 mmol/L), topuk kapiller örneklerde ise laktat daha yüksek ölçülebilir.",
    "Fizyolojik kompansasyon pH'ı neredeyse hiçbir zaman tam normale döndürmez; normal pH ile birlikte anormal pCO₂ ve HCO₃⁻ (veya yüksek Anyon Gap) varlığında karma asit-baz bozukluğu dışlanmalıdır.",
    "A-a DO₂ hesabı deniz seviyesi barometrik basıncı (760 mmHg) ve solunum katsayısı RQ = 0,8 varsayımını kullanır; yüksek rakımda alveolar pO₂ daha düşüktür.",
  ],
  references: [
    {
      citation:
        "Arbus, G. S. (1973). An in vivo acid-base nomogram for clinical use. Canadian Medical Association Journal, 109(4), 291–293.",
      year: 1973,
      pmid: "4729098",
    },
    {
      citation:
        "Goldberg, M., Green, S. B., Moss, M. L., Marbach, C. B., & Garfinkel, D. (1973). Computer-based instruction and diagnosis of acid-base disorders: A systematic approach. JAMA, 223(3), 269–275.",
      year: 1973,
      doi: "10.1001/jama.1973.03220030013003",
    },
    {
      citation:
        "Albert, M. S., Dell, R. B., & Winters, R. W. (1967). Quantitative displacement of acid-base equilibrium in metabolic acidosis. Annals of Internal Medicine, 66(2), 312–322.",
      year: 1967,
      doi: "10.7326/0003-4819-66-2-312",
    },
    {
      citation:
        "Brackett, N. C., Jr., Cohen, J. J., & Schwartz, W. B. (1965). Carbon dioxide titration curve of normal man. New England Journal of Medicine, 272, 6–12.",
      year: 1965,
      doi: "10.1056/NEJM196501072720102",
    },
    {
      citation:
        "Arbus, G. S., Hebert, L. A., Levesque, P. R., Etsten, B. E., & Schwartz, W. B. (1969). Characterization and clinical application of the 'significance band' for acute respiratory alkalosis. New England Journal of Medicine, 280(3), 117–123.",
      year: 1969,
      doi: "10.1056/NEJM196901162800301",
    },
    {
      citation:
        "Figge, J., Jabor, A., Kazda, A., & Fencl, V. (1998). Anion gap and hypoalbuminemia. Critical Care Medicine, 26(11), 1807–1810.",
      year: 1998,
      doi: "10.1097/00003246-199811000-00019",
    },
    {
      citation:
        "Adrogué, H. J., & Madias, N. E. (1998). Management of life-threatening acid-base disorders. New England Journal of Medicine, 338(1), 26–34.",
      year: 1998,
      doi: "10.1056/NEJM199801013380106",
    },
    {
      citation:
        "Kraut, J. A., & Madias, N. E. (2010). Metabolic acidosis: pathophysiology, diagnosis and management. Nature Reviews Nephrology, 6(5), 274–285.",
      year: 2010,
      doi: "10.1038/nrneph.2010.33",
    },
    {
      citation: "Boşnak, M. (2024). Kolay Kan Gazı Değerlendirme — Çocuk Yoğun Bakım Protokolleri.",
      year: 2024,
    },
    {
      citation:
        "Glaser, N., Fritsch, M., Priyambada, L., Rewers, A., Cherubini, V., Estrada, S., Wolfsdorf, J. I., & Codner, E. (2022). ISPAD Clinical Practice Consensus Guidelines 2022: Diabetic ketoacidosis and hyperglycemic hyperosmolar state. Pediatric Diabetes, 23(7), 835–856.",
      year: 2022,
      doi: "10.1111/pedi.13406",
      pmid: "36250645",
    },
  ],
  validate: (raw) => validateInputs(inputs, raw),
  compute: (canonical) => {
    const sampleType = canonical.sampleType as BloodGasSampleType;
    const respDuration = canonical.respDuration as BloodGasRespDuration;
    const ageGroup = canonical.ageGroup as BloodGasAgeGroup;
    const ph = canonical.ph as number;
    const pco2 = canonical.pco2 as number;
    const hco3 = canonical.hco3 as number;
    const be = (canonical.be as number | null) ?? null;
    const na = (canonical.na as number | null) ?? null;
    const cl = (canonical.cl as number | null) ?? null;
    const k = (canonical.k as number | null) ?? null;
    const ica = (canonical.ica as number | null) ?? null;
    const albumin = (canonical.albumin as number | null) ?? null;
    const lactate = (canonical.lactate as number | null) ?? null;
    const glucose = (canonical.glucose as number | null) ?? null;
    const po2 = (canonical.po2 as number | null) ?? null;
    const so2 = (canonical.so2 as number | null) ?? null;
    const fio2 = (canonical.fio2 as number | null) ?? null;
    const cohb = (canonical.cohb as number | null) ?? null;
    const methb = (canonical.methb as number | null) ?? null;

    const res = evaluateBloodGas({
      sampleType,
      respDuration,
      ageGroup,
      ph,
      pco2,
      hco3,
      be,
      na,
      cl,
      k,
      ica,
      albumin,
      lactate,
      glucose,
      po2,
      so2,
      fio2,
      cohb,
      methb,
    });

    const { flags, ref } = res;

    // --- Metrik kartları ---
    const metrics: OutputMetric[] = [
      {
        id: "primary",
        label: `Primer Yorum (${ref.shortLabel})`,
        valueText: `pH ${formatTrFixed(ph, 3)}`,
        sublabel: res.primaryLabel,
        primary: true,
        tone: res.primaryTone,
      },
      {
        id: "pco2_hco3",
        label: "pCO₂ / HCO₃⁻",
        valueText: `${formatTrFixed(pco2, 1)} / ${formatTrFixed(hco3, 1)}`,
        unit: "mmHg · mmol/L",
        sublabel: `pCO₂ ${dirLabel(res.pco2Dir)} · HCO₃⁻ ${dirLabel(res.hco3Dir)} · [H⁺] ${formatTrFixed(res.hPlusNmol, 0)} nmol/L`,
        primary: true,
        tone: res.pco2Dir === "normal" && res.hco3Dir === "normal" ? "success" : "warning",
      },
    ];

    if (res.compensation) {
      metrics.push({
        id: "compensation",
        label: sampleType === "arterial" ? "Beklenen Kompansasyon" : "Beklenen Kompansasyon (ABG eşiği)",
        valueText: `${formatTrFixed(res.compensation.expectedLow, 1)}–${formatTrFixed(res.compensation.expectedHigh, 1)}`,
        unit: res.compensation.unit,
        sublabel:
          sampleType === "arterial"
            ? res.compensation.interpretation
            : `${res.compensation.interpretation} (${ref.shortLabel} örneğinde arteriyel eşik kullanıldı)`,
        tone: res.compensation.tone,
      });
    }

    if (res.anionGap) {
      const agSub =
        res.anionGap.correctedAg !== null
          ? `Ham AG ${formatTrFixed(res.anionGap.rawAg, 1)} → Alb. düzeltilmiş · ${res.anionGap.label}`
          : res.anionGap.label;
      metrics.push({
        id: "anion_gap",
        label: res.anionGap.correctedAg !== null ? "Düzeltilmiş Anyon Gap" : "Anyon Gap",
        valueText: formatTrFixed(res.anionGap.effectiveAg, 1),
        unit: "mEq/L",
        sublabel: agSub,
        tone: res.anionGap.status === "normal" ? "success" : "warning",
      });
    }

    if (res.delta) {
      metrics.push({
        id: "corrected_hco3",
        label: "Düzeltilmiş HCO₃⁻",
        valueText: formatTrFixed(res.delta.correctedHco3, 1),
        unit: "mmol/L",
        sublabel: res.delta.correctedHco3Interpretation,
        tone: res.delta.correctedHco3Status === "pure_hagma" ? "info" : "warning",
      });
    }

    if (res.oxygenation.pfRatio !== null) {
      metrics.push({
        id: "pf_ratio",
        label: "PaO₂ / FiO₂ (P/F)",
        valueText: formatTrFixed(res.oxygenation.pfRatio, 0),
        unit: "mmHg",
        sublabel: res.oxygenation.pfCategory ?? undefined,
        tone: res.oxygenation.pfTone ?? "info",
      });
    }

    // --- Vektörize Yonca Yaprağı Nomogramı ---
    const visuals: OutputVisual[] = [
      {
        kind: "acidBaseNomogram",
        title: "Asit-Baz Nomogramı — Yonca Yaprağı (Arbus / DuBose)",
        sampleType,
        ph,
        hco3,
        pco2,
        hhHco3: res.hhHco3,
        hhMismatch: flags.hhMismatch,
        regionId: res.nomogram.regionId,
        regionLabel: res.nomogram.label,
        regionSummary: res.nomogram.summary,
        outOfBounds: res.nomogram.outOfBounds,
        note: res.nomogram.outOfBounds
          ? "Girilen (pH, HCO₃⁻) değeri grafik sınırlarının (pH 7,0–7,8 · HCO₃⁻ 0–60 mmol/L) dışındadır; işaretçi kenara sabitlenmiştir."
          : sampleType !== "arterial"
            ? `Seçili örnek türü ${ref.label}. Nomogram arteriyel referans bantlarına dayanır; venöz/kapiller fizyolojik kayma dikkate alınmalıdır.`
            : undefined,
      },
    ];

    // --- Döküm Tabloları ---
    const coreRows: string[][] = [
      [
        "pH",
        formatTrFixed(ph, 3),
        `${formatTrFixed(ref.ph[0], 2)}–${formatTrFixed(ref.ph[1], 2)}`,
        dirLabel(res.phDir),
      ],
      [
        "pCO₂",
        `${formatTrFixed(pco2, 1)} mmHg`,
        `${formatTrFixed(ref.pco2[0], 0)}–${formatTrFixed(ref.pco2[1], 0)} mmHg`,
        dirLabel(res.pco2Dir),
      ],
      [
        "HCO₃⁻ (aktüel)",
        `${formatTrFixed(hco3, 1)} mmol/L`,
        `${formatTrFixed(ref.hco3[0], 0)}–${formatTrFixed(ref.hco3[1], 0)} mmol/L`,
        dirLabel(res.hco3Dir),
      ],
      [
        "Henderson-Hasselbalch HCO₃⁻",
        `${formatTrFixed(res.hhHco3, 1)} mmol/L`,
        `Fark ${formatTrFixed(res.hhHco3Diff, 1)} mmol/L`,
        flags.hhMismatch ? "Uyumsuz" : "Tutarlı",
      ],
    ];
    const coreHighlights: number[] = [];
    if (res.phDir !== "normal") coreHighlights.push(0);
    if (res.pco2Dir !== "normal") coreHighlights.push(1);
    if (res.hco3Dir !== "normal") coreHighlights.push(2);
    if (flags.hhMismatch) coreHighlights.push(3);

    if (be !== null) {
      const beStatus = be < ref.be[0] ? "Baz açığı (Düşük)" : be > ref.be[1] ? "Baz fazlası (Yüksek)" : "Normal";
      if (be < ref.be[0] || be > ref.be[1]) coreHighlights.push(coreRows.length);
      coreRows.push([
        "Baz Fazlası (BE)",
        `${fmtSigned(be, 1)} mmol/L`,
        `${fmtSigned(ref.be[0], 0)} – ${fmtSigned(ref.be[1], 0)} mmol/L`,
        beStatus,
      ]);
    }
    if (lactate !== null) {
      const lacStatus =
        lactate >= 4
          ? "Ağır yüksek (≥ 4,0)"
          : lactate > ref.lactate[1]
            ? "Yüksek"
            : lactate < ref.lactate[0]
              ? "Düşük"
              : "Normal";
      if (lactate > ref.lactate[1]) coreHighlights.push(coreRows.length);
      coreRows.push([
        "Laktat",
        `${formatTrFixed(lactate, 2)} mmol/L`,
        `${formatTrFixed(ref.lactate[0], 1)}–${formatTrFixed(ref.lactate[1], 1)} mmol/L`,
        lacStatus,
      ]);
    }

    const tables: OutputTable[] = [
      {
        caption: `Asit-Baz Temel Değerlendirme (${ref.label})`,
        columns: ["Parametre", "Hasta Değeri", `Referans (${ref.shortLabel})`, "Durum"],
        rows: coreRows,
        ...(coreHighlights.length > 0 ? { highlightRows: coreHighlights } : {}),
      },
    ];

    // İkincil tablo: Anyon Gap, Delta, Elektrolitler, Oksijenasyon, İkincil Stewart SIDa
    const extraRows: string[][] = [];
    const extraHighlights: number[] = [];

    if (res.anionGap) {
      if (res.anionGap.status !== "normal") extraHighlights.push(extraRows.length);
      extraRows.push([
        "Anyon Gap (AG)",
        `${formatTrFixed(res.anionGap.rawAg, 1)} mEq/L`,
        "8–12 mEq/L",
        res.anionGap.correctedAg !== null ? "Albümin düzeltmesi aşağıda" : res.anionGap.label,
      ]);
      if (res.anionGap.correctedAg !== null) {
        if (res.anionGap.status !== "normal") extraHighlights.push(extraRows.length);
        extraRows.push([
          "Albümin Düzeltilmiş AG",
          `${formatTrFixed(res.anionGap.correctedAg, 1)} mEq/L`,
          "8–12 mEq/L (Alb. 4,0 g/dL)",
          res.anionGap.label,
        ]);
      }
    }

    if (res.delta) {
      if (res.delta.correctedHco3Status !== "pure_hagma") extraHighlights.push(extraRows.length);
      extraRows.push([
        "Düzeltilmiş HCO₃⁻",
        `${formatTrFixed(res.delta.correctedHco3, 1)} mmol/L`,
        "22–26 mmol/L",
        res.delta.correctedHco3Interpretation,
      ]);
      if (res.delta.deltaRatio !== null && res.delta.deltaRatioInterpretation) {
        extraRows.push([
          "Delta Oranı (ΔAG / ΔHCO₃⁻)",
          formatTrFixed(res.delta.deltaRatio, 2),
          "1,0–2,0 (saf HAGMA)",
          res.delta.deltaRatioInterpretation,
        ]);
      }
    }

    if (res.correctedNa !== null && na !== null && glucose !== null) {
      extraRows.push([
        "Glukoz Düzeltilmiş Na⁺ (Katz)",
        `${formatTrFixed(res.correctedNa, 1)} mmol/L`,
        "135–145 mmol/L",
        `Ölçülen Na⁺ ${formatTrFixed(na, 1)}, Glukoz ${formatTrFixed(glucose, 0)} mg/dL`,
      ]);
    }

    if (k !== null) {
      const kStatus = k < 3.5 ? "Hipokalemi" : k > 5.0 ? "Hiperkalemi" : "Normal";
      if (k < 3.5 || k > 5.0) extraHighlights.push(extraRows.length);
      extraRows.push(["Potasyum (K⁺)", `${formatTrFixed(k, 2)} mmol/L`, "3,5–5,0 mmol/L", kStatus]);
    }

    if (ica !== null) {
      const icaStatus = ica < 1.12 ? "Düşük" : ica > 1.32 ? "Yüksek" : "Normal";
      if (ica < 1.12 || ica > 1.32) extraHighlights.push(extraRows.length);
      extraRows.push(["İyonize Ca²⁺ (iCa)", `${formatTrFixed(ica, 2)} mmol/L`, "1,12–1,32 mmol/L", icaStatus]);
    }

    if (res.oxygenation.pfRatio !== null && res.oxygenation.aaGradient !== null && res.oxygenation.pAO2 !== null) {
      if (flags.hypoxemiaPf) extraHighlights.push(extraRows.length);
      extraRows.push([
        "PaO₂ / FiO₂ (P/F Oranı)",
        `${formatTrFixed(res.oxygenation.pfRatio, 0)} mmHg`,
        "≥ 300 mmHg",
        res.oxygenation.pfCategory ?? "—",
      ]);
      extraRows.push([
        "Alveoler-Arteriyel Gradyent (A-a DO₂)",
        `${formatTrFixed(res.oxygenation.aaGradient, 1)} mmHg`,
        "Çocukta < 10–15 mmHg (oda havası)",
        `PAO₂ ${formatTrFixed(res.oxygenation.pAO2, 1)} mmHg${res.oxygenation.respiratoryIndex !== null ? ` · RI ${formatTrFixed(res.oxygenation.respiratoryIndex, 2)}` : ""}`,
      ]);
    } else if (sampleType === "capillary" && (po2 !== null || so2 !== null)) {
      if (po2 !== null) {
        extraRows.push([
          "pO₂ (CBG)",
          `${formatTrFixed(po2, 1)} mmHg`,
          "Güvenilir değil",
          "Güvenilir değil (ABG / SpO₂ kullanın)",
        ]);
      }
      if (so2 !== null) {
        extraRows.push([
          "sO₂ (CBG)",
          `%${formatTrFixed(so2, 1)}`,
          "Güvenilir değil",
          "Güvenilir değil (ABG / SpO₂ kullanın)",
        ]);
      }
    }

    if (cohb !== null) {
      if (cohb >= 3) extraHighlights.push(extraRows.length);
      extraRows.push([
        "Karboksihemoglobin (COHb)",
        `%${formatTrFixed(cohb, 1)}`,
        "< %2,0 (sigara içmeyen)",
        cohb >= 10 ? "Kritik yüksek (CO zehirlenmesi)" : cohb >= 3 ? "Yüksek" : "Normal",
      ]);
    }

    if (methb !== null) {
      if (methb >= 2) extraHighlights.push(extraRows.length);
      extraRows.push([
        "Methemoglobin (MetHb)",
        `%${formatTrFixed(methb, 1)}`,
        "< %1,5",
        methb >= 10 ? "Kritik yüksek (methemoglobinemi)" : methb >= 2 ? "Yüksek" : "Normal",
      ]);
    }

    // Onaylanan karar #4: Stewart (SIDa) yalnızca Na, Cl, K ve Laktat girildiğinde ikincil satır
    if (res.stewart) {
      extraRows.push([
        `Basitleştirilmiş Stewart SIDₐ${res.stewart.includesIonizedCa ? " (+iCa)" : ""}`,
        `${formatTrFixed(res.stewart.sidA, 1)} mEq/L`,
        res.stewart.includesIonizedCa ? "40–46 mEq/L" : "38–44 mEq/L",
        `${res.stewart.interpretation} (ikincil; Mg²⁺/P dahil değil)`,
      ]);
    }

    if (extraRows.length > 0) {
      tables.push({
        caption: "Anyon Gap, Elektrolitler, Oksijenasyon ve İkincil İndeksler",
        columns: ["Parametre", "Değer", "Referans", "Yorum"],
        rows: extraRows,
        ...(extraHighlights.length > 0 ? { highlightRows: extraHighlights } : {}),
      });
    }

    // --- Klinik Uyarılar ve Guardrails ---
    const warnings: ClinicalWarning[] = [];

    if (flags.hhMismatch) {
      warnings.push({
        id: "bg_hh_mismatch",
        severity: "warning",
        title: "Veri kalitesi uyarısı: Henderson-Hasselbalch uyumsuzluğu",
        message: `Girilen pH (${formatTrFixed(ph, 3)}) ve pCO₂ (${formatTrFixed(pco2, 1)} mmHg) ile beklenen HCO₃⁻ ≈ ${formatTrFixed(res.hhHco3, 1)} mmol/L iken girilen HCO₃⁻ ${formatTrFixed(hco3, 1)} mmol/L (fark ${formatTrFixed(res.hhHco3Diff, 1)}). Aktüel HCO₃⁻ yerine standart bikarbonat (SBC) girilmiş veya yazım/okuma hatası olabilir.`,
        includeInCopy: false,
      });
    }

    if (flags.severeAcidemia) {
      warnings.push({
        id: "bg_severe_acidemia",
        severity: "critical",
        title: "Ağır asidemi (pH < 7,20)",
        message: `pH ${formatTrFixed(ph, 3)}; hemodinami, solunum çabası ve altta yatan neden (DKA, sepsis, şok, solunum yetmezliği) açısından acil müdahale değerlendirilmelidir.`,
        includeInCopy: true,
      });
    }
    if (flags.severeAlkalemia) {
      warnings.push({
        id: "bg_severe_alkalemia",
        severity: "critical",
        title: "Ağır alkalemi (pH > 7,60)",
        message: `pH ${formatTrFixed(ph, 3)}; aritmi, hipokalsemik tetani/nöbet ve solunum depresyonu riski açısından acil değerlendirme gerekir.`,
        includeInCopy: true,
      });
    }
    if (flags.severeHypercapnia) {
      warnings.push({
        id: "bg_severe_hypercapnia",
        severity: "critical",
        title: `Ağır hiperkapni (pCO₂ ${formatTrFixed(pco2, 1)} mmHg)`,
        message:
          "Yetersiz alveoler ventilasyon; havayolu, solunum çabası ve solunum desteği gereksinimi acilen değerlendirilmelidir.",
        includeInCopy: true,
      });
    }
    if (flags.dkaPattern) {
      warnings.push({
        id: "bg_dka_pattern",
        severity: "critical",
        title: "Diyabetik ketoasidoz (DKA) uyumlu patern",
        message: `Hiperglisemi (${formatTrFixed(glucose!, 0)} mg/dL) ve metabolik asidoz (pH ${formatTrFixed(ph, 3)}, HCO₃⁻ ${formatTrFixed(hco3, 1)}) birlikteliği. Keton, serum K⁺ (asidemide ekstraselüler kayma!) ve düzeltilmiş Na⁺ (${res.correctedNa !== null ? formatTrFixed(res.correctedNa, 1) : "Na⁺ girilmedi"}) ile DKA protokolü değerlendirilmelidir.`,
        includeInCopy: true,
      });
    }
    if (flags.severeHyperlactatemia) {
      warnings.push({
        id: "bg_severe_lactate",
        severity: "critical",
        title: `Ağır hiperlaktatemi (Laktat ${formatTrFixed(lactate!, 2)} mmol/L ≥ 4,0)`,
        message:
          "Doku hipoperfüzyonu, şok, sepsis, ağır hipoksi veya doğumsal metabolizma bozukluğu açısından acil değerlendirme gerekir.",
        includeInCopy: true,
      });
    } else if (flags.mildHyperlactatemia) {
      warnings.push({
        id: "bg_mild_lactate",
        severity: "warning",
        title: `Laktat yüksek (${formatTrFixed(lactate!, 2)} mmol/L)`,
        message:
          "Klinik perfüzyon, turnike/örnekleme stazı (özellikle VBG/CBG) ve seri laktat takibi ile birlikte yorumlanmalıdır.",
      });
    }
    if (flags.criticalHypokalemia) {
      warnings.push({
        id: "bg_crit_low_k",
        severity: "critical",
        title: `Kritik hipokalemi (K⁺ ${formatTrFixed(k!, 2)} mmol/L < 2,5)`,
        message:
          "EKG monitörizasyonu ve acil potasyum replasmanı değerlendirilmelidir; asidemi düzeltildikçe K⁺ daha da düşebilir.",
        includeInCopy: true,
      });
    }
    if (flags.criticalHyperkalemia) {
      warnings.push({
        id: "bg_crit_high_k",
        severity: "critical",
        title: `Kritik hiperkalemi (K⁺ ${formatTrFixed(k!, 2)} mmol/L > 6,5)`,
        message:
          "Acil EKG değerlendirmesi ve hiperkalemi protokolü gerekir; hemoliz/psödohiperkalemi eşzamanlı dışlanmalıdır.",
        includeInCopy: true,
      });
    }
    if (flags.criticalHyponatremia || flags.criticalHypernatremia) {
      warnings.push({
        id: "bg_crit_na",
        severity: "critical",
        title: flags.criticalHyponatremia
          ? `Kritik hiponatremi (Na⁺ ${formatTrFixed(na!, 1)} mmol/L)`
          : `Kritik hipernatremi (Na⁺ ${formatTrFixed(na!, 1)} mmol/L)`,
        message:
          "Nörolojik bulgular açısından acil değerlendirme gerekir; düzeltme hızı ozmotik demiyelinizasyon / beyin ödemi riskine göre kontrollü planlanmalıdır.",
        includeInCopy: true,
      });
    }
    if (flags.criticalHypoglycemia) {
      warnings.push({
        id: "bg_crit_hypoglycemia",
        severity: "critical",
        title: `Kritik hipoglisemi (Glukoz ${formatTrFixed(glucose!, 0)} mg/dL < 50)`,
        message:
          "Acil dekstroz müdahalesi ve kritik örnek (insülin, keton, kortizol vb.) gereksinimi değerlendirilmelidir.",
        includeInCopy: true,
      });
    }
    if (flags.criticalHypocalcemia) {
      warnings.push({
        id: "bg_crit_hypocalcemia",
        severity: "critical",
        title: `Kritik iyonize hipokalsemi (iCa ${formatTrFixed(ica!, 2)} mmol/L < 0,90)`,
        message: "Tetani, nöbet ve QT uzaması riski; alkalemide serbest kalsiyum daha da düşer.",
        includeInCopy: true,
      });
    }
    if (flags.criticalCohb) {
      warnings.push({
        id: "bg_crit_cohb",
        severity: "critical",
        title: `Kritik karboksihemoglobinemi (COHb %${formatTrFixed(cohb!, 1)} ≥ %10)`,
        message:
          "Karbonmonoksit zehirlenmesi ile uyumludur; standart nabız oksimetresi (SpO₂) yalancı yüksek ölçebilir.",
        includeInCopy: true,
      });
    }
    if (flags.criticalMethb) {
      warnings.push({
        id: "bg_crit_methb",
        severity: "critical",
        title: `Kritik methemoglobinemi (MetHb %${formatTrFixed(methb!, 1)} ≥ %10)`,
        message:
          "Oksijen taşıma kapasitesi belirgin azalmıştır; oksijen tedavisine yanıtsız siyanoz ve metilen mavisi endikasyonu değerlendirilmelidir.",
        includeInCopy: true,
      });
    }
    if (flags.severeHypoxemiaPf) {
      warnings.push({
        id: "bg_severe_pf",
        severity: "critical",
        title: `Ağır hipoksemi (P/F ${formatTrFixed(res.oxygenation.pfRatio!, 0)} < 100)`,
        message:
          "Pediatrik ARDS (PARDS) ağır hipoksemi aralığındadır; ileri solunum desteği ve yoğun bakım değerlendirmesi gerekir.",
        includeInCopy: true,
      });
    }
    if (flags.occultHagma && res.anionGap) {
      warnings.push({
        id: "bg_occult_hagma",
        severity: "warning",
        title: "Gizli yüksek Anyon Gap metabolik asidoz",
        message: `pH/HCO₃⁻ tek başına metabolik asidoz göstermese de Anyon Gap yüksek (${formatTrFixed(res.anionGap.effectiveAg, 1)} mEq/L); eşlik eden metabolik alkaloz veya respiratuvar alkaloz altta yatan yüksek AG metabolik asidozu maskeliyor olabilir.`,
        includeInCopy: true,
      });
    }
    if (sampleType !== "arterial") {
      const hasCompMismatchOnNonArterial = res.compensation !== null && res.compensation.status !== "appropriate";
      warnings.push({
        id: "bg_non_arterial_note",
        severity: hasCompMismatchOnNonArterial ? "warning" : "info",
        title: `${ref.label} örneği yorumlama notu`,
        message: res.oxygenation.suppressedForNonArterial
          ? `${ref.label} örneğinde pO₂ ve FiO₂ üzerinden P/F oranı veya A-a gradyenti hesaplanmaz. Kompansasyon formülleri ve Yonca Yaprağı nomogramı arteriyel referans bantlarına dayanır.`
          : `Kompansasyon formülleri ve Yonca Yaprağı nomogramı arteriyel (ABG) referans bantlarına dayanır; ${sampleType === "venous" ? "venöz örnekte pH ~0,03–0,05 daha düşük ve pCO₂ ~4–6 mmHg daha yüksektir." : "kapiller örnek perfüzyon bozukluğunda venöze kayabilir ve pO₂/sO₂ hipoksemi değerlendirmesinde güvenilir değildir."}`,
      });
    }
    if (ageGroup === "neonate") {
      warnings.push({
        id: "bg_neonate_note",
        severity: "warning",
        title: "Yenidoğan (< 28 gün) fizyolojik kısıt notu",
        message:
          "Yenidoğanlarda düşük renal bikarbonat eşiği nedeniyle normal HCO₃⁻ tabanı 19–22 mmol/L olabilir; postnatal yaş ve gestasyonel haftaya özgü yenidoğan eşikleriyle birlikte yorumlanmalıdır.",
      });
    } else if (ageGroup === "infant") {
      warnings.push({
        id: "bg_infant_note",
        severity: "info",
        title: "Süt çocuğu (1–12 ay) yorumlama notu",
        message:
          "Süt çocuklarında bazal HCO₃⁻ erişkinlere göre 1–2 mmol/L daha düşük ve topuk kapiller laktat hafif yüksek olabilir.",
      });
    }

    // --- Yorum Özeti ---
    const interpParts: string[] = [
      `${ref.label}: ${res.primaryLabel}.`,
      res.compensation ? `${res.compensation.ruleName}: ${res.compensation.interpretation}.` : "",
      res.anionGap
        ? `Anyon Gap ${formatTrFixed(res.anionGap.effectiveAg, 1)} mEq/L${res.anionGap.correctedAg !== null ? " (albümin düzeltilmiş)" : ""} — ${res.anionGap.label}.`
        : "",
      res.delta
        ? `Düzeltilmiş HCO₃⁻ ${formatTrFixed(res.delta.correctedHco3, 1)} mmol/L (${res.delta.correctedHco3Interpretation}).`
        : "",
      `Yonca Yaprağı bölgesi: ${res.nomogram.label}.`,
    ].filter(Boolean);

    // --- HBYS / Epikriz Özet Satırı ---
    const summaryItems: string[] = [
      `pH ${formatTrFixed(ph, 3)}`,
      `pCO₂ ${formatTrFixed(pco2, 1)} mmHg`,
      `HCO₃⁻ ${formatTrFixed(hco3, 1)} mmol/L`,
    ];
    if (be !== null) summaryItems.push(`BE ${fmtSigned(be, 1)}`);
    if (lactate !== null) summaryItems.push(`Laktat ${formatTrFixed(lactate, 2)}`);
    if (res.anionGap) {
      summaryItems.push(
        `${res.anionGap.correctedAg !== null ? "AG(düz)" : "AG"} ${formatTrFixed(res.anionGap.effectiveAg, 1)}`
      );
    }
    if (res.delta) summaryItems.push(`HCO₃⁻(düz) ${formatTrFixed(res.delta.correctedHco3, 1)}`);
    if (na !== null) summaryItems.push(`Na⁺ ${formatTrFixed(na, 1)}`);
    if (k !== null) summaryItems.push(`K⁺ ${formatTrFixed(k, 2)}`);
    if (ica !== null) summaryItems.push(`iCa ${formatTrFixed(ica, 2)}`);
    if (po2 !== null) summaryItems.push(`pO₂ ${formatTrFixed(po2, 1)}`);
    if (so2 !== null) summaryItems.push(`sO₂ %${formatTrFixed(so2, 1)}`);
    if (res.oxygenation.pfRatio !== null) summaryItems.push(`P/F ${formatTrFixed(res.oxygenation.pfRatio, 0)}`);
    if (cohb !== null) summaryItems.push(`COHb %${formatTrFixed(cohb, 1)}`);
    if (methb !== null) summaryItems.push(`MetHb %${formatTrFixed(methb, 1)}`);

    const summaryLine = [
      `Kan Gazı (${ref.shortLabel}): ${summaryItems.join(", ")} → ${res.primaryLabel}.`,
      res.compensation ? `Kompansasyon: ${res.compensation.interpretation}.` : null,
      `Nomogram: ${res.nomogram.label}.`,
    ]
      .filter(Boolean)
      .join(" ");

    // --- Canlı Adım Adım Çözüm (Referans Sekmesi) ---
    const steps: CalculationStep[] = [
      {
        label: "Adım 1 — Henderson-Hasselbalch İç Tutarlılık",
        expression: `HCO₃⁻(HH) = 0,03 × ${formatTrFixed(pco2, 1)} × 10^(${formatTrFixed(ph, 3)} − 6,10)`,
        resultText: `${formatTrFixed(res.hhHco3, 1)} mmol/L (girilen: ${formatTrFixed(hco3, 1)} · ${flags.hhMismatch ? "uyumsuz" : "tutarlı"})`,
      },
      {
        label: `Adım 2 — Primer Bozukluk (${ref.label})`,
        expression: `pH ${formatTrFixed(ph, 3)} (${dirLabel(res.phDir)}), pCO₂ ${formatTrFixed(pco2, 1)} (${dirLabel(res.pco2Dir)}), HCO₃⁻ ${formatTrFixed(hco3, 1)} (${dirLabel(res.hco3Dir)})`,
        resultText: res.primaryLabel,
      },
      {
        label: "Adım 3 — Kompansasyon ve Nomogram",
        expression: res.compensation
          ? `${res.compensation.formulaText} → ${formatTrFixed(res.compensation.expectedLow, 1)}–${formatTrFixed(res.compensation.expectedHigh, 1)} ${res.compensation.unit}`
          : "Tekil kompansasyon kuralı uygulanmadı (normal veya karma patern)",
        resultText: res.compensation ? res.compensation.interpretation : res.nomogram.label,
      },
    ];

    if (res.anionGap) {
      steps.push({
        label: "Adım 4 — Anyon Gap ve Delta Analizi",
        expression: `AG = ${formatTrClean(na!, 1)} − (${formatTrClean(cl!, 1)} + ${formatTrClean(hco3, 1)}) = ${formatTrFixed(res.anionGap.rawAg, 1)}${res.anionGap.correctedAg !== null ? ` · AG(düz) = ${formatTrFixed(res.anionGap.correctedAg, 1)}` : ""}`,
        resultText: res.delta
          ? `Düzeltilmiş HCO₃⁻ ${formatTrFixed(res.delta.correctedHco3, 1)} mmol/L`
          : res.anionGap.label,
      });
    }

    return {
      metrics,
      interpretation: {
        title: res.primaryLabel,
        text: interpParts.join(" "),
        tone: res.primaryTone,
      },
      sourceNote:
        "Kaynak: Arbus 1973 · Goldberg 1973 · Winters 1967 · Figge 1998 · Adrogué & Madias 1998 · Boşnak 2024",
      visuals,
      tables,
      warnings,
      steps,
      summaryLine,
    };
  },
};
