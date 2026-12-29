import { CALCULATOR_CODES } from "@shared/constants";
import { CBC_GROUPS, type CbcGroupId, type CbcParamId } from "../data/caliperCbc2020";
import { evaluatePediatricCbc, type CbcAnemiaType, type CbcParamEvaluation } from "../formulas/cbc";
import { calculateCalendarAge, resolveDirectAge, type CalendarAge, type PediatricSex } from "../formulas/vitalSigns";
import type {
  CalculationStep,
  CalculatorDefinition,
  ClinicalWarning,
  InputFieldDef,
  InputFieldGroup,
  OutputMetric,
  OutputTable,
  UnitOption,
} from "../types";
import { formatTrClean, formatTrFixed } from "../units";
import { validateInputs } from "../validate";

const BOUND_EPSILON = 1e-9;

const CBC_AGE_UNITS: UnitOption[] = [
  { id: "years", label: "yıl", toCanonical: (v) => v, fromCanonical: (v) => v },
  { id: "months", label: "ay", toCanonical: (v) => v / 12, fromCanonical: (v) => v * 12 },
  { id: "days", label: "gün", toCanonical: (v) => v / 365.25, fromCanonical: (v) => v * 365.25 },
];

const HB_UNITS: UnitOption[] = [
  { id: "g_dl", label: "g/dL", toCanonical: (v) => v, fromCanonical: (v) => v },
  { id: "g_l", label: "g/L", toCanonical: (v) => v / 10, fromCanonical: (v) => v * 10 },
];

const HCT_UNITS: UnitOption[] = [
  { id: "pct", label: "%", toCanonical: (v) => v, fromCanonical: (v) => v },
  { id: "l_l", label: "L/L", toCanonical: (v) => v * 100, fromCanonical: (v) => v / 100 },
];

const CELL_COUNT_UNITS: UnitOption[] = [
  { id: "e9_l", label: "10⁹/L", toCanonical: (v) => v, fromCanonical: (v) => v },
  { id: "per_ul", label: "/µL", toCanonical: (v) => v / 1000, fromCanonical: (v) => v * 1000 },
];

const CORE_CBC_GROUP: InputFieldGroup = { id: "cbc_core", label: "Temel Hemogram (isteğe bağlı)", columns: 2 };
const RBC_INDICES_GROUP: InputFieldGroup = {
  id: "cbc_indices",
  label: "Eritrosit ve Trombosit İndeksleri (isteğe bağlı)",
  columns: 2,
  collapsible: true,
  defaultCollapsed: true,
};
const WBC_DIFF_GROUP: InputFieldGroup = {
  id: "cbc_wbc_diff",
  label: "Lökosit Formülü (isteğe bağlı)",
  columns: 2,
  collapsible: true,
  defaultCollapsed: true,
};

const CBC_PARAM_IDS: readonly CbcParamId[] = [
  "rbc",
  "hb",
  "hct",
  "mcv",
  "mch",
  "mchc",
  "rdw",
  "rdwSd",
  "plt",
  "mpv",
  "wbc",
  "neutAbs",
  "neutPct",
  "lymphAbs",
  "lymphPct",
  "monoAbs",
  "monoPct",
  "eosAbs",
  "eosPct",
  "basoAbs",
  "basoPct",
];

const inputs: InputFieldDef[] = [
  {
    kind: "segmented",
    id: "sex",
    label: "Cinsiyet",
    required: true,
    hint: "RBC (1–<21 yaş), Hb/Hct (14–<21 yaş) ile Nötrofil % ve Monosit % (15–<21 yaş) için kullanılır.",
    options: [
      { value: "male", label: "Erkek" },
      { value: "female", label: "Kız" },
    ],
  },
  {
    kind: "select",
    id: "ageMode",
    label: "Yaş girişi",
    required: true,
    defaultValue: "direct",
    options: [
      { value: "direct", label: "Yaş gir" },
      { value: "dates", label: "Yaş hesapla (Tarih)" },
    ],
  },
  {
    kind: "number",
    id: "age",
    label: "Yaş",
    required: true,
    placeholder: "ör. 8",
    hint: "Sert sınır: 0 gün – <21 yaş (yıl, ay veya gün seçilebilir)",
    canonicalUnit: "yıl",
    units: CBC_AGE_UNITS,
    defaultUnitId: "years",
    hardMin: 0,
    hardMax: 21,
    visibleWhen: (raw) => (raw.ageMode?.raw || "direct") === "direct",
  },
  {
    kind: "date",
    id: "birthDate",
    label: "Doğum tarihi",
    required: true,
    visibleWhen: (raw) => raw.ageMode?.raw === "dates",
  },
  {
    kind: "date",
    id: "examDate",
    label: "Muayene tarihi",
    required: true,
    defaultToday: true,
    hint: "Varsayılan bugündür; doğum tarihinden önce olamaz.",
    visibleWhen: (raw) => raw.ageMode?.raw === "dates",
  },
  // Temel Hemogram (Hb, WBC, PLT — açık)
  {
    kind: "number",
    id: "hb",
    label: "Hemoglobin (Hb)",
    required: false,
    placeholder: "ör. 12,5",
    canonicalUnit: "g/dL",
    units: HB_UNITS,
    defaultUnitId: "g_dl",
    hardMin: 0,
    hardMax: 30,
    group: CORE_CBC_GROUP,
  },
  {
    kind: "number",
    id: "wbc",
    label: "Lökosit (WBC)",
    required: false,
    placeholder: "ör. 7,2",
    canonicalUnit: "10⁹/L",
    units: CELL_COUNT_UNITS,
    defaultUnitId: "e9_l",
    hardMin: 0,
    hardMax: 5000,
    group: CORE_CBC_GROUP,
  },
  {
    kind: "number",
    id: "plt",
    label: "Trombosit (PLT)",
    required: false,
    placeholder: "ör. 280",
    canonicalUnit: "10⁹/L",
    units: CELL_COUNT_UNITS,
    defaultUnitId: "e9_l",
    hardMin: 0,
    hardMax: 5000,
    group: CORE_CBC_GROUP,
  },
  // Eritrosit ve Trombosit İndeksleri (8 — katlanır)
  {
    kind: "number",
    id: "hct",
    label: "Hematokrit (Hct)",
    required: false,
    placeholder: "ör. 38",
    canonicalUnit: "%",
    units: HCT_UNITS,
    defaultUnitId: "pct",
    hardMin: 0,
    hardMax: 90,
    group: RBC_INDICES_GROUP,
  },
  {
    kind: "number",
    id: "rbc",
    label: "RBC",
    required: false,
    placeholder: "ör. 4,5",
    canonicalUnit: "10¹²/L",
    hardMin: 0,
    hardMax: 15,
    group: RBC_INDICES_GROUP,
  },
  {
    kind: "number",
    id: "mcv",
    label: "MCV",
    required: false,
    placeholder: "ör. 82",
    canonicalUnit: "fL",
    hardMin: 0,
    hardMax: 200,
    group: RBC_INDICES_GROUP,
  },
  {
    kind: "number",
    id: "mch",
    label: "MCH",
    required: false,
    placeholder: "ör. 28",
    canonicalUnit: "pg",
    hardMin: 0,
    hardMax: 100,
    group: RBC_INDICES_GROUP,
  },
  {
    kind: "number",
    id: "mchc",
    label: "MCHC",
    required: false,
    placeholder: "ör. 33,5",
    canonicalUnit: "g/dL",
    units: HB_UNITS,
    defaultUnitId: "g_dl",
    hardMin: 0,
    hardMax: 60,
    group: RBC_INDICES_GROUP,
  },
  {
    kind: "number",
    id: "rdw",
    label: "RDW-CV",
    required: false,
    placeholder: "ör. 13,2",
    canonicalUnit: "%",
    hardMin: 0,
    hardMax: 100,
    group: RBC_INDICES_GROUP,
  },
  {
    kind: "number",
    id: "rdwSd",
    label: "RDW-SD",
    required: false,
    placeholder: "ör. 39",
    canonicalUnit: "fL",
    hardMin: 0,
    hardMax: 150,
    group: RBC_INDICES_GROUP,
  },
  {
    kind: "number",
    id: "mpv",
    label: "MPV",
    required: false,
    placeholder: "ör. 8,5",
    canonicalUnit: "fL",
    hardMin: 0,
    hardMax: 40,
    group: RBC_INDICES_GROUP,
  },
  // Lökosit Formülü (10 — katlanır)
  {
    kind: "number",
    id: "neutAbs",
    label: "Nötrofil (#)",
    required: false,
    placeholder: "ör. 3,8",
    canonicalUnit: "10⁹/L",
    units: CELL_COUNT_UNITS,
    defaultUnitId: "e9_l",
    hardMin: 0,
    hardMax: 5000,
    group: WBC_DIFF_GROUP,
  },
  {
    kind: "number",
    id: "neutPct",
    label: "Nötrofil (%)",
    required: false,
    placeholder: "ör. 52",
    canonicalUnit: "%",
    hardMin: 0,
    hardMax: 100,
    group: WBC_DIFF_GROUP,
  },
  {
    kind: "number",
    id: "lymphAbs",
    label: "Lenfosit (#)",
    required: false,
    placeholder: "ör. 2,5",
    canonicalUnit: "10⁹/L",
    units: CELL_COUNT_UNITS,
    defaultUnitId: "e9_l",
    hardMin: 0,
    hardMax: 5000,
    group: WBC_DIFF_GROUP,
  },
  {
    kind: "number",
    id: "lymphPct",
    label: "Lenfosit (%)",
    required: false,
    placeholder: "ör. 35",
    canonicalUnit: "%",
    hardMin: 0,
    hardMax: 100,
    group: WBC_DIFF_GROUP,
  },
  {
    kind: "number",
    id: "monoAbs",
    label: "Monosit (#)",
    required: false,
    placeholder: "ör. 0,5",
    canonicalUnit: "10⁹/L",
    units: CELL_COUNT_UNITS,
    defaultUnitId: "e9_l",
    hardMin: 0,
    hardMax: 1000,
    group: WBC_DIFF_GROUP,
  },
  {
    kind: "number",
    id: "monoPct",
    label: "Monosit (%)",
    required: false,
    placeholder: "ör. 7",
    canonicalUnit: "%",
    hardMin: 0,
    hardMax: 100,
    group: WBC_DIFF_GROUP,
  },
  {
    kind: "number",
    id: "eosAbs",
    label: "Eozinofil (#)",
    required: false,
    placeholder: "ör. 0,2",
    canonicalUnit: "10⁹/L",
    units: CELL_COUNT_UNITS,
    defaultUnitId: "e9_l",
    hardMin: 0,
    hardMax: 500,
    group: WBC_DIFF_GROUP,
  },
  {
    kind: "number",
    id: "eosPct",
    label: "Eozinofil (%)",
    required: false,
    placeholder: "ör. 3",
    canonicalUnit: "%",
    hardMin: 0,
    hardMax: 100,
    group: WBC_DIFF_GROUP,
  },
  {
    kind: "number",
    id: "basoAbs",
    label: "Bazofil (#)",
    required: false,
    placeholder: "ör. 0,05",
    canonicalUnit: "10⁹/L",
    units: CELL_COUNT_UNITS,
    defaultUnitId: "e9_l",
    hardMin: 0,
    hardMax: 200,
    group: WBC_DIFF_GROUP,
  },
  {
    kind: "number",
    id: "basoPct",
    label: "Bazofil (%)",
    required: false,
    placeholder: "ör. 0,6",
    canonicalUnit: "%",
    hardMin: 0,
    hardMax: 100,
    group: WBC_DIFF_GROUP,
  },
];

function formatCalendarAgeDisplay(cal: CalendarAge): string {
  if (cal.totalDays < 28) return `${cal.totalDays} gün`;
  if (cal.completedYears < 1) {
    return cal.remainingDays > 0 ? `${cal.remainingMonths} ay ${cal.remainingDays} gün` : `${cal.remainingMonths} ay`;
  }
  return cal.remainingMonths > 0 ? `${cal.completedYears} yıl ${cal.remainingMonths} ay` : `${cal.completedYears} yıl`;
}

function formatDirectAgeDisplay(totalDays: number, ageYearsDecimal: number): string {
  if (totalDays < 28 - BOUND_EPSILON) return `${Math.round(totalDays)} gün`;
  if (ageYearsDecimal < 1 - BOUND_EPSILON) return `${formatTrClean(ageYearsDecimal * 12, 1)} ay`;
  return `${formatTrClean(ageYearsDecimal, 2)} yıl`;
}

function formatRange(ev: CbcParamEvaluation): string {
  const { decimals } = ev.param;
  return `${formatTrFixed(ev.partition.low, decimals)}–${formatTrFixed(ev.partition.high, decimals)}`;
}

function formatGroupLabel(ev: CbcParamEvaluation, sex: PediatricSex): string {
  const sexTag = ev.partition.sexSpecific ? (sex === "male" ? " (E)" : " (K)") : "";
  const methodTag = ev.partition.minMaxMethod ? "*" : "";
  return `${ev.partition.ageLabel}${sexTag}${methodTag}`;
}

function anemiaTypeLabel(type: CbcAnemiaType): string {
  if (type === "microcytic") return "mikrositik anemi";
  if (type === "macrocytic") return "makrositik anemi";
  if (type === "normocytic") return "normositik anemi";
  return "anemi (MCV girilmedi)";
}

export const pediatricCbcTool: CalculatorDefinition = {
  id: "pediatric_cbc",
  code: CALCULATOR_CODES.pediatric_cbc,
  title: "Tam Kan Sayımı (CBC) Sınırları (CALIPER 2020)",
  shortTitle: "Tam Kan Sayımı (CBC)",
  category: "anthropometry",
  categoryLabel: "Genel",
  summary:
    "0 gün–<21 yaş için CALIPER 2020 (Beckman Coulter DxH 900) standart 21 CBC referans aralığı ve isteğe bağlı hasta sonucu değerlendirmesi.",
  keywords: [
    "tam kan",
    "cbc",
    "hemogram",
    "caliper",
    "hemoglobin",
    "hb",
    "hematokrit",
    "hct",
    "mcv",
    "mch",
    "mchc",
    "rdw",
    "trombosit",
    "plt",
    "mpv",
    "lökosit",
    "wbc",
    "nötrofil",
    "anc",
    "lenfosit",
    "monosit",
    "eozinofil",
    "bazofil",
    "anemi",
    "pansitopeni",
    "nötropeni",
    "trombositopeni",
  ],
  inputs,
  formulaSummary: [
    "CALIPER Hematology Reference Standards (I) — Beckman Coulter DxH 900 (n = 566, 0–<21 yaş, CLSI EP28-A3c) parametre bazlı bağımsız yaş ve cinsiyet kırılımlarını kullanır.",
    "SI → rutin Türkiye HBYS birim dönüşümleri: Hb (g/L ÷ 10 = g/dL), Hct (L/L × 100 = %), MCHC (g/L ÷ 10 = g/dL); WBC, PLT ve mutlak formül (10⁹/L = 10³/µL).",
    "Cinsiyet ayrımı bulunan 5 parametre: RBC (1–<14 ve 14–<21 yaş), Hb ve Hct (14–<21 yaş), Nötrofil % ve Monosit % (15–<21 yaş).",
    `Kapsam: Standart 21 IVD parametre (Eritrosit 8, Trombosit 2, Lökosit/Formül 11). Retikülosit parametreleri ${CALCULATOR_CODES.pediatric_reticulocyte} kapsamındadır; RUO araştırma kanalları ve NRBC dahil edilmemiştir.`,
  ],
  validityAndLimits: [
    "CALIPER 2020 ilk yılı tek havuzda (0–<1 yaş, n = 46–48) birleştirir. Yenidoğan (< 28 gün) ve ilk 6 ayda Hb, Hct, MCV ve WBC hızla değiştiğinden yaşa/güne özgü yenidoğan ve erken süt çocuğu sınırları esas alınmalıdır.",
    "6 ay–<6 yaş grubunda CALIPER Hb alt sınırı (9,3–11,4 g/dL) demir eksikliği tarama eşiklerinden farklılık gösterebilir: WHO (2024) anemi eşiği 6–23 ay için < 10,5 g/dL, 24–59 ay için < 11,0 g/dL'dir; AAP (2010) taramada genel < 11,0 g/dL sınırını kullanır.",
    "Veriler çok-etnikli Kanada kohortu ve Beckman Coulter DxH 900 cihazına aittir; CLSI EP28-A3c gereği yerel laboratuvar cihaz referansları ile doğrulanarak yorumlanmalıdır.",
    "Lenfosit % (2–<4 yaş) alt grubunda örneklem sayısı n = 36 (< 40) olduğundan non-parametrik yerine gözlenen min–maks aralığı kullanılmıştır (tabloda * ile işaretlidir).",
    "Otomatik CBC sonuçları EDTA trombosit kümelenmesi (psödotrombositopeni), soğuk aglütinin, hemoliz, lipemi, hiperglisemi veya saklama süresi > 24 sa nedeniyle yalancı değişebilir; klinik uyumsuz sonuçlarda periferik yayma ve tekrar örnek önerilir.",
  ],
  references: [
    {
      citation:
        "Tahmasebi, H., Higgins, V., Bohn, M. K., Hall, A., & Adeli, K. (2020). CALIPER hematology reference standards (I): Improving laboratory test interpretation in children (Beckman Coulter DxH 900–core laboratory hematology system). American Journal of Clinical Pathology, 154(3), 330–341.",
      year: 2020,
      doi: "10.1093/ajcp/aqaa059",
      url: "https://academic.oup.com/ajcp/article/154/3/330/5860205",
      urlLabel: "AJCP (CALIPER I)",
      accessedDate: "25.12.2026",
    },
    {
      citation:
        "Clinical and Laboratory Standards Institute (CLSI). (2008). Defining, establishing, and verifying reference intervals in the clinical laboratory; approved guideline—third edition (CLSI document EP28-A3c). Wayne, PA: CLSI.",
      year: 2008,
    },
    {
      citation:
        "World Health Organization. (2024). Guideline on haemoglobin cutoffs to define anaemia in individuals and populations. Geneva: World Health Organization.",
      year: 2024,
      url: "https://www.who.int/publications/i/item/9789240088542",
      urlLabel: "WHO 2024 Anemi Kılavuzu",
      accessedDate: "29.12.2026",
    },
    {
      citation:
        "Baker, R. D., Greer, F. R., & Committee on Nutrition American Academy of Pediatrics. (2010). Diagnosis and prevention of iron deficiency and iron-deficiency anemia in infants and young children (0–3 years of age). Pediatrics, 126(5), 1040–1050.",
      year: 2010,
      doi: "10.1542/peds.2010-2576",
    },
    {
      citation:
        "Brugnara, C., Oski, F. A., & Nathan, D. G. (2015). Diagnostic approach to the anemic patient. In S. H. Orkin, D. Ginsburg, D. E. Fisher, A. T. Look, S. E. Lux, & D. G. Nathan (Eds.), Nathan and Oski's hematology and oncology of infancy and childhood (8th ed., p. 293). Elsevier.",
      year: 2015,
    },
    {
      citation:
        "Chabot-Richards, D. S., Zhang, Q. Y., & George, T. I. (2023). Automated hematology. In N. Rifai (Ed.), Tietz textbook of laboratory medicine (7th ed.). Elsevier.",
      year: 2023,
    },
  ],
  validate: (raw) =>
    validateInputs(inputs, raw, (canonical) => {
      const fieldErrors: Record<string, string> = {};
      const ageMode = canonical.ageMode as "direct" | "dates";
      if (ageMode === "direct") {
        const ageYears = canonical.age as number;
        if (ageYears >= 21 - BOUND_EPSILON) {
          fieldErrors.age = "CALIPER referans aralığı 0 gün–<21 yaş içindir.";
          return { fieldErrors };
        }
        return null;
      }

      const birthDate = canonical.birthDate as string;
      const examDate = canonical.examDate as string;
      const cal = calculateCalendarAge(birthDate, examDate);
      if (!cal) {
        fieldErrors.examDate = "Muayene tarihi doğum tarihinden önce olamaz.";
        return { fieldErrors };
      }
      if (cal.completedYears >= 21) {
        fieldErrors.examDate = "CALIPER referans aralığı 0 gün–<21 yaş içindir.";
        return { fieldErrors };
      }
      return null;
    }),
  compute: (canonical) => {
    const sex = canonical.sex as PediatricSex;
    const sexLabel = sex === "male" ? "Erkek" : "Kız";
    const ageMode = canonical.ageMode as "direct" | "dates";

    let totalDays: number;
    let ageYearsDecimal: number;
    let ageText: string;

    if (ageMode === "dates") {
      const cal = calculateCalendarAge(canonical.birthDate as string, canonical.examDate as string)!;
      totalDays = cal.totalDays;
      ageYearsDecimal = cal.ageYearsDecimal;
      ageText = formatCalendarAgeDisplay(cal);
    } else {
      const resolved = resolveDirectAge(canonical.age as number);
      totalDays = resolved.totalDays;
      ageYearsDecimal = resolved.ageYearsDecimal;
      ageText = formatDirectAgeDisplay(totalDays, ageYearsDecimal);
    }

    const values: Partial<Record<CbcParamId, number | null>> = {};
    for (const id of CBC_PARAM_IDS) {
      values[id] = (canonical[id] as number | null) ?? null;
    }

    const res = evaluatePediatricCbc({ sex, ageYearsDecimal, totalDays, values });
    const { flags } = res;

    const hbEval = res.byId.get("hb")!;
    const hctEval = res.byId.get("hct")!;
    const mcvEval = res.byId.get("mcv")!;
    const rdwEval = res.byId.get("rdw")!;
    const pltEval = res.byId.get("plt")!;
    const wbcEval = res.byId.get("wbc")!;
    const neutAbsEval = res.byId.get("neutAbs")!;
    const lymphAbsEval = res.byId.get("lymphAbs")!;

    // Metrik kartları
    const metrics: OutputMetric[] = [];
    if (!res.isEvaluationMode) {
      metrics.push(
        {
          id: "ageSex",
          label: "Hasta Yaş / Cinsiyet",
          valueText: ageText,
          sublabel: sexLabel,
          primary: true,
          tone: "info",
        },
        {
          id: "rbcRef",
          label: "Hb / Hct / MCV Referansı",
          valueText: `${formatRange(hbEval)}`,
          unit: "g/dL",
          sublabel: `Hct %${formatRange(hctEval)} · MCV ${formatRange(mcvEval)} fL`,
          primary: true,
        },
        {
          id: "wbcPltRef",
          label: "WBC / PLT Referansı",
          valueText: `${formatRange(wbcEval)}`,
          unit: "10⁹/L",
          sublabel: `PLT ${formatRange(pltEval)} ×10⁹/L`,
        }
      );
    } else {
      metrics.push({
        id: "evalSummary",
        label: "Değerlendirme Özeti",
        valueText: `${res.enteredCount} parametre`,
        sublabel: res.abnormalCount > 0 ? `${res.abnormalCount} sınır dışı` : "Tümü referans aralığında",
        primary: true,
        tone: res.abnormalCount > 0 ? "warning" : "success",
      });
      if (hbEval.value !== null) {
        metrics.push({
          id: "hbVal",
          label: "Hemoglobin (Hb)",
          valueText: formatTrFixed(hbEval.value, 1),
          unit: "g/dL",
          sublabel: `${hbEval.statusLabel} (ref. ${formatRange(hbEval)})`,
          primary: true,
          tone: hbEval.tone,
        });
      }
      if (wbcEval.value !== null) {
        metrics.push({
          id: "wbcVal",
          label: "Lökosit (WBC)",
          valueText: formatTrFixed(wbcEval.value, 1),
          unit: "10⁹/L",
          sublabel: `${wbcEval.statusLabel} (ref. ${formatRange(wbcEval)})`,
          tone: wbcEval.tone,
        });
      }
      if (pltEval.value !== null) {
        metrics.push({
          id: "pltVal",
          label: "Trombosit (PLT)",
          valueText: formatTrFixed(pltEval.value, 0),
          unit: "10⁹/L",
          sublabel: `${pltEval.statusLabel} (ref. ${formatRange(pltEval)})`,
          tone: pltEval.tone,
        });
      }
    }

    // Tablolar (3 grup: Eritrosit, Trombosit, Lökosit ve Formül)
    const tables: OutputTable[] = CBC_GROUPS.map((group: { id: CbcGroupId; label: string }) => {
      const groupItems = res.evaluations.filter((e) => e.param.group === group.id);
      if (!res.isEvaluationMode) {
        return {
          caption: `${group.label} — CALIPER 2020`,
          columns: ["Parametre", "Birim", "CALIPER Yaş Grubu", "Referans Aralığı", "n"],
          rows: groupItems.map((e) => [
            e.param.label,
            e.param.unit,
            formatGroupLabel(e, sex),
            formatRange(e),
            String(e.partition.n),
          ]),
        };
      }

      const highlightRows: number[] = [];
      const rows = groupItems.map((e, idx) => {
        if (e.status === "low" || e.status === "high") highlightRows.push(idx);
        const valText = e.value !== null ? `${formatTrFixed(e.value, e.param.decimals)} ${e.param.unit}` : "—";
        return [e.param.label, valText, `${formatRange(e)} ${e.param.unit}`, formatGroupLabel(e, sex), e.statusLabel];
      });
      return {
        caption: `${group.label} — Değerlendirme`,
        columns: ["Parametre", "Hasta Değeri", "Referans Aralığı", "CALIPER Grubu", "Durum"],
        rows,
        ...(highlightRows.length > 0 ? { highlightRows } : {}),
      };
    });

    // Klinik uyarılar ve guardrails
    const warnings: ClinicalWarning[] = [];

    if (res.isNeonate) {
      warnings.push({
        id: "cbc_neonate_warning",
        severity: "warning",
        title: "Yenidoğan (< 28 gün) kısıtı",
        message:
          "CALIPER 2020 ilk yılı tek havuzda (0–<1 yaş) raporlar. Yenidoğanlarda postnatal güne özgü Hb, Hct, MCV ve WBC sınırları esas alınmalıdır.",
        includeInCopy: true,
      });
    } else if (res.isEarlyInfant) {
      warnings.push({
        id: "cbc_early_infant_note",
        severity: "info",
        title: "Erken süt çocukluğu (28 gün–<6 ay) fizyolojik değişim notu",
        message:
          "İlk 6 ayda fizyolojik anemi (6–9. haftada dip) ve hızlı MCV düşüşü görüldüğünden 0–<1 yaş tek havuz aralıkları klinik bağlamda yorumlanmalıdır.",
      });
    }

    if (flags.pancytopenia) {
      warnings.push({
        id: "cbc_pancytopenia",
        severity: "critical",
        title: "Pansitopeni paterni (anemi + trombositopeni + lökopeni/nötropeni)",
        message:
          "Çoklu seri etkilenmesi saptandı. Lösemi, aplastik anemi, myelosupresyon, ağır enfeksiyon veya B12/folat eksikliği açısından acil periferik yayma ve ileri hematolojik değerlendirme önerilir.",
        includeInCopy: true,
      });
    } else if (flags.anemiaWithLowPlt) {
      warnings.push({
        id: "cbc_anemia_low_plt",
        severity: "critical",
        title: "Anemi + trombositopeni (iki seri etkilenmesi)",
        message:
          "HÜS, TTP, DİK, Evans sendromu veya kemik iliği tutulumu açısından acil periferik yayma (şistosit/blast) ve ileri değerlendirme önerilir.",
        includeInCopy: true,
      });
    }

    if (flags.severeAnemia) {
      warnings.push({
        id: "cbc_severe_anemia",
        severity: "critical",
        title: "Ağır anemi (Hb < 7,0 g/dL)",
        message: `Hemoglobin ${formatTrFixed(hbEval.value!, 1)} g/dL; hemodinamik durum değerlendirmesi ve acil ileri inceleme gerekir.`,
        includeInCopy: true,
      });
    }
    if (flags.severeThrombocytopenia) {
      warnings.push({
        id: "cbc_severe_thrombocytopenia",
        severity: "critical",
        title: "Ağır trombositopeni (PLT < 50 ×10⁹/L)",
        message: `Trombosit ${formatTrFixed(pltEval.value!, 0)} ×10⁹/L; kanama riski açısından acil değerlendirme ve periferik yayma (psödotrombositopeni dışlaması dahil) önerilir.`,
        includeInCopy: true,
      });
    }
    if (flags.severeNeutropenia) {
      warnings.push({
        id: "cbc_severe_neutropenia",
        severity: "critical",
        title: "Ağır nötropeni (Mutlak nötrofil < 0,5 ×10⁹/L)",
        message: `Nötrofil (#) ${formatTrFixed(neutAbsEval.value!, 2)} ×10⁹/L; ateş varlığında febril nötropeni protokolü derhal değerlendirilmelidir.`,
        includeInCopy: true,
      });
    }

    if (flags.anemiaWithHighWbc) {
      warnings.push({
        id: "cbc_anemia_high_wbc",
        severity: "warning",
        title: "Anemi + lökositoz",
        message:
          "Enfeksiyon veya hematolojik malignite (lösemi) dışlanması için periferik yayma ve klinik korelasyon önerilir.",
        includeInCopy: true,
      });
    }
    if (flags.anemiaWithHighPlt) {
      warnings.push({
        id: "cbc_anemia_high_plt",
        severity: "info",
        title: "Anemi + trombositoz",
        message:
          "Reaktif trombositoz sık olarak demir eksikliği anemisi, enfeksiyon veya splenektomi sonrası durumlarla ilişkilidir.",
      });
    }
    if (flags.isolatedThrombocytopenia) {
      warnings.push({
        id: "cbc_isolated_low_plt",
        severity: "info",
        title: "İzole trombositopeni — psödotrombositopeni dışlaması",
        message:
          "EDTA'ya bağlı trombosit kümelenmesi, dev trombositler veya pıhtılı örnek yalancı düşüklüğe yol açabilir; periferik yayma ile doğrulama önerilir.",
      });
    }
    if (flags.highMchc) {
      warnings.push({
        id: "cbc_high_mchc",
        severity: "info",
        title: "Yüksek MCHC — yalancı sonuç kontrolü",
        message:
          "Yüksek MCHC; herediter sferositoz dışında soğuk aglütinin, hemoliz, lipemi veya belirgin lökositoz kaynaklı yalancı artışa işaret edebilir.",
      });
    }
    if (flags.ironScreeningGap) {
      const hbVal = hbEval.value!;
      const isWho2024Borderline = res.isWho2024InfantBand && hbVal >= 10.5 - BOUND_EPSILON;
      warnings.push({
        id: "cbc_iron_screening_gap",
        severity: "info",
        title: res.isWho2024InfantBand
          ? isWho2024Borderline
            ? "Anemi eşiği farkı notu (WHO 2024: < 10,5 vs AAP 2010: < 11,0 g/dL)"
            : "Demir eksikliği / anemi tarama eşiği notu (WHO 2024 < 10,5 g/dL)"
          : "Demir eksikliği tarama eşiği notu (WHO 2024 / AAP: Hb < 11,0 g/dL)",
        message: res.isWho2024InfantBand
          ? isWho2024Borderline
            ? `Hb ${formatTrFixed(hbVal, 1)} g/dL değeri CALIPER ${hbEval.partition.ageLabel} (${formatRange(hbEval)} g/dL) ve WHO 2024 6–23 ay eşiği (≥ 10,5 g/dL) içinde kalsa da, AAP (2010) demir eksikliği taraması için < 11,0 g/dL sınırını kullanır.`
            : `Hb ${formatTrFixed(hbVal, 1)} g/dL değeri CALIPER ${hbEval.partition.ageLabel} aralığı (${formatRange(hbEval)} g/dL) içinde kalsa da, WHO 2024 6–23 ay anemi eşiğinin (< 10,5 g/dL) ve AAP tarama sınırının (< 11,0 g/dL) altındadır.`
          : `Hb ${formatTrFixed(hbVal, 1)} g/dL değeri CALIPER ${hbEval.partition.ageLabel} aralığı (${formatRange(hbEval)} g/dL) içinde kalsa da, 24–59 ay (WHO 2024) ve AAP demir eksikliği taraması için Hb < 11,0 g/dL eşiği kullanılır.`,
      });
    }
    if (flags.diffPctSumMismatch && flags.diffPctSum !== null) {
      warnings.push({
        id: "cbc_diff_pct_sum_mismatch",
        severity: "warning",
        title: "Lökosit formül yüzdeleri toplamı uyumsuz",
        message: `Girilen 5 lökosit yüzdesinin toplamı %${formatTrFixed(flags.diffPctSum, 1)} (beklenen: %95–%105). Girdileri kontrol edin.`,
      });
    }

    if (flags.absPctMismatches.length > 0 && wbcEval.value !== null) {
      const wbcText = formatTrClean(wbcEval.value, 2);
      const details = flags.absPctMismatches
        .map(
          (m) =>
            `${m.label}: beklenen ${formatTrFixed(m.expectedAbs, 2)} ×10⁹/L (%${formatTrClean(m.pct, 1)} × WBC ${wbcText}), girilen ${formatTrClean(m.enteredAbs, 2)} ×10⁹/L`
        )
        .join("; ");
      warnings.push({
        id: "cbc_abs_pct_mismatch",
        severity: "warning",
        title: "Veri kalitesi uyarısı: # ve % değerleri WBC ile uyumsuz",
        message: `${details} — birim (10⁹/L ↔ /µL) veya veri girişini kontrol edin.`,
        includeInCopy: false,
      });
    }

    const mismatchAbsIds = new Set(flags.absPctMismatches.map((m) => m.absId));
    const unmatchedAbsExceeds = flags.absExceedsWbc.filter((item) => !mismatchAbsIds.has(item.absId));
    if (unmatchedAbsExceeds.length > 0 && wbcEval.value !== null) {
      const details = unmatchedAbsExceeds
        .map((item) => `${item.label} # ${formatTrClean(item.enteredAbs, 2)} ×10⁹/L`)
        .join(", ");
      warnings.push({
        id: "cbc_abs_exceeds_wbc",
        severity: "warning",
        title: "Veri kalitesi uyarısı: Mutlak alt grup sayısı toplam WBC'yi aşıyor",
        message: `${details}; toplam WBC ${formatTrClean(wbcEval.value, 2)} ×10⁹/L — birim (10⁹/L ↔ /µL) veya veri girişini kontrol edin.`,
        includeInCopy: false,
      });
    }

    if (flags.diffAbsSumStatus !== null && flags.diffAbsSum !== null && wbcEval.value !== null) {
      const sumText = formatTrFixed(flags.diffAbsSum, 2);
      const wbcText = formatTrClean(wbcEval.value, 2);
      warnings.push({
        id: "cbc_diff_abs_sum_mismatch",
        severity: "warning",
        title:
          flags.diffAbsSumStatus === "above"
            ? "Veri kalitesi uyarısı: Alt grup toplamı WBC'yi aşıyor"
            : "Veri kalitesi uyarısı: Alt grup toplamı WBC'nin altında",
        message:
          flags.diffAbsSumStatus === "above"
            ? `5 lökosit alt grubunun mutlak toplamı (${sumText} ×10⁹/L) toplam WBC'yi (${wbcText} ×10⁹/L) aşıyor; birim (10⁹/L ↔ /µL) veya veri girişini kontrol edin.`
            : `5 lökosit alt grubunun mutlak toplamı (${sumText} ×10⁹/L) toplam WBC'nin (${wbcText} ×10⁹/L) belirgin altında; veri girişini kontrol edin veya formülde yer almayan olgunlaşmamış/atipik hücreler (blast, bant, NRBC) açısından periferik yayma değerlendirin.`,
        includeInCopy: false,
      });
    }

    // Yorum ve kaynak notu
    const hasMinMaxRow = res.evaluations.some((e) => e.partition.minMaxMethod);
    const interpretationText = [
      `${sexLabel}, ${ageText} için CALIPER 2020 (Beckman Coulter DxH 900) standart 21 CBC parametresi listelenmiştir.`,
      res.isEvaluationMode
        ? `Girilen ${res.enteredCount} parametreden ${res.abnormalCount} tanesi referans aralığı dışındadır.`
        : "Hasta değerleri girildiğinde otomatik Düşük/Normal/Yüksek sınıflaması ve çoklu seri uyarıları üretilir.",
      hasMinMaxRow ? "* Lenfosit % (2–<4 yaş) alt grubunda n = 36 olduğundan min–maks aralığı gösterilmiştir." : "",
      `Yerel laboratuvar cihaz referansları ile birlikte değerlendirin. Retikülosit parametreleri ${CALCULATOR_CODES.pediatric_reticulocyte} kapsamındadır.`,
    ]
      .filter(Boolean)
      .join(" ");

    // HBYS / Epikriz özeti
    let summaryLine: string;
    if (!res.isEvaluationMode) {
      summaryLine = `Tam Kan Sayımı (CBC) Referansı (CALIPER 2020 — ${sexLabel}, ${ageText}): Hb ${formatRange(hbEval)} g/dL, Hct %${formatRange(hctEval)}, MCV ${formatRange(mcvEval)} fL, RDW %${formatRange(rdwEval)}, PLT ${formatRange(pltEval)} ×10⁹/L, WBC ${formatRange(wbcEval)} ×10⁹/L, Nötrofil # ${formatRange(neutAbsEval)} ×10⁹/L, Lenfosit # ${formatRange(lymphAbsEval)} ×10⁹/L.`;
    } else {
      const enteredParts = res.evaluations
        .filter((e) => e.value !== null)
        .map(
          (e) =>
            `${e.param.shortLabel} ${formatTrFixed(e.value!, e.param.decimals)} ${e.param.unit}${e.status !== "normal" ? ` (${e.statusLabel})` : ""}`
        );
      const abnormalParts = res.evaluations
        .filter((e) => e.status === "low" || e.status === "high")
        .map((e) => `${e.param.shortLabel}: ${e.statusLabel}`);
      const anemiaNote = flags.anemiaType ? ` [${anemiaTypeLabel(flags.anemiaType)}]` : "";
      summaryLine = [
        `Tam Kan Sayımı (CBC) Değerlendirmesi (CALIPER 2020 — ${sexLabel}, ${ageText})${anemiaNote}: ${enteredParts.join(", ")}.`,
        abnormalParts.length > 0
          ? `Referans dışı: ${abnormalParts.join(", ")}.`
          : "Girilen tüm parametreler CALIPER yaş/cinsiyet referans aralığındadır.",
      ].join("\n");
    }

    const steps: CalculationStep[] = [
      {
        label: "Adım 1 — Yaş ve Cinsiyet Eşleştirmesi",
        expression: `Cinsiyet: ${sexLabel} · Yaş: ${ageText} (${formatTrClean(ageYearsDecimal, 2)} yıl, ${Math.round(totalDays)} gün)`,
        resultText: res.isNeonate ? "Yenidoğan kısıtı aktif" : "0–<21 yaş aralığında",
      },
      {
        label: "Adım 2 — CALIPER Parametre Bazlı Yaş Kırılımları",
        expression: "21 standart IVD parametre (Eritrosit 8, Trombosit 2, Lökosit/Formül 11)",
        resultText: `Hb ${formatRange(hbEval)} · WBC ${formatRange(wbcEval)} · PLT ${formatRange(pltEval)}`,
      },
      {
        label: "Adım 3 — Hasta Değerleri ve Klinik Patern Kontrolü",
        expression: res.isEvaluationMode
          ? `${res.enteredCount} girilen değer, çoklu seri ve yalancı sonuç eşikleriyle karşılaştırıldı`
          : "Hasta CBC değeri girilmedi (yalnızca referans tablosu)",
        resultText: res.isEvaluationMode ? `${res.abnormalCount} anormal bulgu` : "Referans modu",
      },
    ];

    return {
      metrics,
      interpretation: {
        title: res.isEvaluationMode
          ? res.abnormalCount > 0
            ? `Değerlendirme: ${res.abnormalCount} referans dışı parametre`
            : "Değerlendirme: Girilen değerler normal"
          : "CALIPER 2020 referans aralıkları",
        text: interpretationText,
        tone: res.isEvaluationMode ? (res.abnormalCount > 0 ? "warning" : "success") : "info",
      },
      sourceNote: "Kaynak: Tahmasebi ve ark., AJCP 2020 (CALIPER I, DxH 900) · CLSI EP28-A3c · AAP 2010",
      tables,
      warnings,
      steps,
      summaryLine,
    };
  },
};
