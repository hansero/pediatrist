import { CALCULATOR_CODES } from "@shared/constants";
import {
  NA_TARGET_PRESETS,
  calculateInverseFluid,
  computeAdditiveVolumes,
  resolveTargetDailyFluid,
  type AgeGuidanceBand,
  type FluidCalcBicarbForm,
  type FluidCalcKMode,
  type FluidCalcKpo4Mode,
  type FluidComponentId,
  type Na3Policy,
} from "../formulas/fluidCalculator";
import {
  FLUID_CHECK_MAX_DAILY_ML,
  PHOSPHATE_LIMITS,
  POTASSIUM_LIMITS,
  type FluidTargetMethod,
  type PotassiumLimitStatus,
  type VascularAccessClass,
} from "../formulas/fluidCheck";
import type {
  CalculationStep,
  CalculatorDefinition,
  ClinicalWarning,
  InputFieldGroup,
  OutputMetric,
  OutputTable,
  RawInputValues,
  UnitOption,
} from "../types";
import { WEIGHT_UNITS, formatTrClean, formatTrFixed, parseDecimalInput } from "../units";
import { validateInputs } from "../validate";

const FLUID_CALC_AGE_UNITS: UnitOption[] = [
  { id: "years", label: "yıl", toCanonical: (v) => v * 365.25, fromCanonical: (v) => v / 365.25 },
  { id: "months", label: "ay", toCanonical: (v) => v * 30.4375, fromCanonical: (v) => v / 30.4375 },
  { id: "days", label: "gün", toCanonical: (v) => v, fromCanonical: (v) => v },
];

const SHORT_COMPONENT_NAMES: Record<FluidComponentId, string> = {
  na09: "%0,9 NaCl",
  na3: "%3 NaCl",
  bicarb42: "%4,2 NaHCO₃",
  bicarb84: "%8,4 NaHCO₃",
  kVolume: "KCl %7,5",
  kpo4Volume: "KPO₄ (Kaliphos)",
  dex5: "%5 Dekstroz",
  dex10: "%10 Dekstroz",
  dex20: "%20 Dekstroz",
  dex30: "%30 Dekstroz",
  dex50: "%50 Dekstroz",
};

const hasPositiveOtherFluids = (raw: RawInputValues): boolean => {
  const parsed = parseDecimalInput(raw.otherFluids?.raw ?? "");
  return parsed !== null && parsed > 0;
};

const SECONDARY_ADDITIVES_GROUP: InputFieldGroup = {
  id: "fc_secondary_additives",
  label: "İkincil Katkılar (KPO₄, NaHCO₃ — isteğe bağlı)",
  columns: 2,
  collapsible: true,
  defaultCollapsed: true,
};

const OTHER_FLUIDS_GROUP: InputFieldGroup = {
  id: "fc_other_fluids",
  label: "Ayrı İnfüzyon / Ek Sıvı (isteğe bağlı)",
  columns: 2,
  collapsible: true,
  defaultCollapsed: true,
};

const inputs: CalculatorDefinition["inputs"] = [
  {
    kind: "number",
    id: "age",
    label: "Yaş",
    required: false,
    placeholder: "ör. 2",
    hint: "İsteğe bağlı; formülü değiştirmez, yalnızca yenidoğan ve yaşa özgü GİH/AAP uyarılarını üretir (0–18 yıl).",
    canonicalUnit: "gün",
    units: FLUID_CALC_AGE_UNITS,
    defaultUnitId: "years",
    hardMin: 0,
    hardMax: 6575,
  },
  {
    kind: "number",
    id: "weight",
    label: "Vücut ağırlığı",
    required: true,
    placeholder: "ör. 10",
    hint: "Sert sınır: > 0 ve ≤ 250 kg",
    canonicalUnit: "kg",
    units: WEIGHT_UNITS,
    defaultUnitId: "kg",
    hardMin: 0,
    exclusiveMin: true,
    hardMax: 250,
  },
  {
    kind: "select",
    id: "fluidMethod",
    label: "Hedef sıvı yöntemi",
    required: true,
    defaultValue: "holliday_segar",
    options: [
      { value: "holliday_segar", label: "Holliday-Segar (önerilen)" },
      { value: "bsa", label: "VYA tabanlı" },
      { value: "kg", label: "Kilo tabanlı" },
    ],
  },
  {
    kind: "number",
    id: "fluidPerM2",
    label: "Günlük sıvı hedefi (VYA)",
    required: true,
    defaultValue: "1500",
    placeholder: "1500",
    hint: "Costeff VYA tavanı 2 m²; sert sınır: > 0 ve ≤ 5.000 mL/m²/gün",
    canonicalUnit: "mL/m²/gün",
    hardMin: 0,
    exclusiveMin: true,
    hardMax: 5000,
    visibleWhen: (raw) => raw.fluidMethod?.raw === "bsa",
  },
  {
    kind: "number",
    id: "fluidPerKg",
    label: "Günlük sıvı hedefi (kilo)",
    required: true,
    defaultValue: "100",
    placeholder: "100",
    hint: "Sert sınır: > 0 ve ≤ 300 mL/kg/gün",
    canonicalUnit: "mL/kg/gün",
    hardMin: 0,
    exclusiveMin: true,
    hardMax: 300,
    visibleWhen: (raw) => raw.fluidMethod?.raw === "kg",
  },
  {
    kind: "number",
    id: "infusionHours",
    label: "Mayi infüzyon süresi",
    required: true,
    defaultValue: "24",
    placeholder: "24",
    hint: "Sert sınır: > 0 ve ≤ 24 sa",
    canonicalUnit: "sa",
    hardMin: 0,
    exclusiveMin: true,
    hardMax: 24,
  },
  {
    kind: "number",
    id: "targetGih",
    label: "Hedef Glukoz İnfüzyon Hızı (GİH)",
    required: true,
    placeholder: "ör. 4",
    hint: "İnfüzyon süresine göre hesaplanır; 0 = dekstrozsuz mayi (0–20 mg/kg/dk).",
    canonicalUnit: "mg/kg/dk",
    hardMin: 0,
    hardMax: 20,
  },
  {
    kind: "select",
    id: "naTargetPreset",
    label: "Hedef Na konsantrasyonu",
    required: true,
    defaultValue: "154",
    options: [
      ...NA_TARGET_PRESETS.map((p) => ({ value: p.id, label: p.label })),
      { value: "custom", label: "Özel Na konsantrasyonu (mEq/L)" },
    ],
  },
  {
    kind: "number",
    id: "targetNaMeqL",
    label: "Özel hedef Na",
    required: true,
    placeholder: "ör. 110",
    hint: "Sert sınır: 0–513 mEq/L",
    canonicalUnit: "mEq/L",
    hardMin: 0,
    hardMax: 513,
    visibleWhen: (raw) => raw.naTargetPreset?.raw === "custom",
  },
  {
    kind: "select",
    id: "allowNa3",
    label: "Na kaynağı stratejisi",
    required: true,
    defaultValue: "na3_primary",
    hint: "Mikst mayi yaklaşımı Na ihtiyacını en az hacimle (%3 NaCl) karşılayarak dekstroz için en geniş hacmi bırakır.",
    options: [
      { value: "na3_primary", label: "%3 NaCl bazlı — Mikst mayi (önerilen)" },
      { value: "na09_only", label: "Yalnızca %0,9 NaCl (%3 NaCl yok)" },
    ],
  },
  {
    kind: "select",
    id: "kMode",
    label: "Potasyum (%7,5 KCl)",
    required: true,
    defaultValue: "none",
    hint: "1 mL %7,5 KCl = 1 mEq K⁺; gerçek ampul gücü doğrulanmalıdır.",
    options: [
      { value: "none", label: "Yok" },
      { value: "meq_l", label: "mEq/L" },
      { value: "meq_kg_day", label: "mEq/kg/gün" },
    ],
  },
  {
    kind: "number",
    id: "kMeqPerL",
    label: "Hedef KCl konsantrasyonu",
    required: true,
    placeholder: "ör. 20",
    hint: "Sert sınır: > 0 ve ≤ 80 mEq/L (periferik üst sınır ≤ 40 mEq/L).",
    canonicalUnit: "mEq/L",
    hardMin: 0,
    exclusiveMin: true,
    hardMax: 80,
    visibleWhen: (raw) => raw.kMode?.raw === "meq_l",
  },
  {
    kind: "number",
    id: "kMeqPerKg",
    label: "Hedef KCl dozu",
    required: true,
    placeholder: "ör. 2",
    hint: "Sert sınır: > 0 ve ≤ 6 mEq/kg/gün (referans üst sınır ≤ 4 mEq/kg/gün).",
    canonicalUnit: "mEq/kg/gün",
    hardMin: 0,
    exclusiveMin: true,
    hardMax: 6,
    visibleWhen: (raw) => raw.kMode?.raw === "meq_kg_day",
  },
  {
    kind: "select",
    id: "kpo4Mode",
    label: "Potasyum Fosfat (KPO₄ — Kaliphos)",
    required: true,
    defaultValue: "none",
    hint: "1 mL Kaliphos = 1 mEq K⁺ + 0,6 mmol PO₄ (20 mL ampul = 20 mEq K⁺ + 12 mmol PO₄).",
    options: [
      { value: "none", label: "Yok" },
      { value: "mmol_kg_day", label: "mmol PO₄/kg/gün" },
      { value: "ml", label: "Doğrudan mL" },
    ],
    group: SECONDARY_ADDITIVES_GROUP,
  },
  {
    kind: "number",
    id: "kpo4MmolPerKg",
    label: "Hedef fosfat dozu",
    required: true,
    placeholder: "ör. 0,5",
    hint: "Sert sınır: > 0 ve ≤ 3 mmol/kg/gün (RCH üst sınır ≤ 2 mmol/kg/gün).",
    canonicalUnit: "mmol/kg/gün",
    hardMin: 0,
    exclusiveMin: true,
    hardMax: 3,
    visibleWhen: (raw) => raw.kpo4Mode?.raw === "mmol_kg_day",
    group: SECONDARY_ADDITIVES_GROUP,
  },
  {
    kind: "number",
    id: "kpo4Volume",
    label: "KPO₄ (Kaliphos) hacmi",
    required: true,
    placeholder: "ör. 10",
    hint: "Sert sınır: > 0 ve ≤ 150 mL",
    canonicalUnit: "mL",
    hardMin: 0,
    exclusiveMin: true,
    hardMax: 150,
    visibleWhen: (raw) => raw.kpo4Mode?.raw === "ml",
    group: SECONDARY_ADDITIVES_GROUP,
  },
  {
    kind: "select",
    id: "bicarbForm",
    label: "Bikarbonat (NaHCO₃)",
    required: true,
    defaultValue: "none",
    hint: "Bikarbonattan gelen Na⁺ miktarı hedeflenen Na⁺ toplamından otomatik düşülür.",
    options: [
      { value: "none", label: "Yok" },
      { value: "bicarb_84", label: "%8,4 NaHCO₃ (1 mEq/mL)" },
      { value: "bicarb_42", label: "%4,2 NaHCO₃ (0,5 mEq/mL)" },
    ],
    group: SECONDARY_ADDITIVES_GROUP,
  },
  {
    kind: "number",
    id: "bicarbMeq",
    label: "NaHCO₃ miktarı",
    required: true,
    placeholder: "ör. 10",
    hint: "Sert sınır: > 0 ve ≤ 400 mEq",
    canonicalUnit: "mEq",
    hardMin: 0,
    exclusiveMin: true,
    hardMax: 400,
    visibleWhen: (raw) => raw.bicarbForm?.raw === "bicarb_84" || raw.bicarbForm?.raw === "bicarb_42",
    group: SECONDARY_ADDITIVES_GROUP,
  },
  {
    kind: "number",
    id: "otherFluids",
    label: "Ayrı verilen diğer sıvılar",
    required: false,
    placeholder: "0",
    hint: "İsteğe bağlı; günlük sıvı hedefinden düşülerek hazırlanacak mayi hacmi bulunur (≥ 0 mL/24 sa).",
    canonicalUnit: "mL/24 sa",
    hardMin: 0,
    group: OTHER_FLUIDS_GROUP,
    fullWidth: true,
  },
  {
    kind: "number",
    id: "otherKDaily",
    label: "Ayrı sıvılardan günlük K",
    required: false,
    placeholder: "Bilinmiyor",
    hint: "Boş = bilinmiyor · 0 = kesinlikle yok (≥ 0 mEq/24 sa)",
    canonicalUnit: "mEq/24 sa",
    hardMin: 0,
    visibleWhen: hasPositiveOtherFluids,
    group: OTHER_FLUIDS_GROUP,
  },
  {
    kind: "number",
    id: "otherKRate",
    label: "Ayrı IV K en yüksek ek hız",
    required: false,
    placeholder: "Bilinmiyor",
    hint: "Boş = bilinmiyor · 0 = kesinlikle yok (≥ 0 mEq/sa)",
    canonicalUnit: "mEq/sa",
    hardMin: 0,
    visibleWhen: hasPositiveOtherFluids,
    group: OTHER_FLUIDS_GROUP,
  },
];

function resolveTargetNaMeqL(preset: string, customNa: number | null): number {
  if (preset === "custom") return customNa ?? 0;
  const parsed = Number(preset);
  return Number.isFinite(parsed) ? parsed : 154;
}

function formatSignedTr(value: number, maxDecimals: number): string {
  const factor = 10 ** maxDecimals;
  const rounded = Math.round(value * factor) / factor;
  if (rounded === 0) return formatTrClean(0, maxDecimals);
  const absText = formatTrClean(Math.abs(rounded), maxDecimals);
  return rounded < 0 ? `−${absText}` : `+${absText}`;
}

function formatSignedFixedTr(value: number, decimals: number): string {
  const factor = 10 ** decimals;
  const rounded = Math.round(value * factor) / factor;
  if (rounded === 0) return formatTrFixed(0, decimals);
  const absText = formatTrFixed(Math.abs(rounded), decimals);
  return rounded < 0 ? `−${absText}` : `+${absText}`;
}

function potassiumStatusLabel(status: PotassiumLimitStatus): string {
  if (status === "within") return "Sınır içinde";
  if (status === "exceeded") return "Aşıyor";
  return "Eksik";
}

function vascularAccessLabel(access: VascularAccessClass): string {
  if (access === "peripheral") return "Periferik";
  if (access === "central") return "Santral";
  return "Uyumsuz";
}

function vascularAccessTone(access: VascularAccessClass): "success" | "warning" | "critical" {
  if (access === "peripheral") return "success";
  if (access === "central") return "warning";
  return "critical";
}

function ageGuidanceText(band: AgeGuidanceBand): string {
  if (band === "neonate") {
    return "Yaş rehberi (< 28 gün): Yenidoğan döneminde tipik başlangıç Glukoz İnfüzyon Hızı (GİH) term bebekte 4–6 mg/kg/dk (pretermde 6–8 mg/kg/dk) düzeyindedir; postnatal gün ve gestasyonel yaşa özgü yenidoğan sıvı protokolü esas alınmalıdır.";
  }
  if (band === "infant") {
    return "Yaş rehberi (28 gün–< 1 yaş): Süt çocuklarında tipik idame Glukoz İnfüzyon Hızı (GİH) yaklaşık 4–6 mg/kg/dk aralığındadır.";
  }
  if (band === "child") {
    return "Yaş rehberi (≥ 1 yaş): Çocuk ve adolesanlarda tipik idame Glukoz İnfüzyon Hızı (GİH) yaklaşık 2–5 mg/kg/dk aralığındadır.";
  }
  return "28 gün altı yenidoğanlarda yenidoğan sıvı protokolü esas alınmalıdır.";
}

export const fluidCalculatorTool: CalculatorDefinition = {
  id: "fluid_calculator",
  code: CALCULATOR_CODES.fluid_calculator,
  title: "Mayi Hesaplama",
  shortTitle: "Mayi Hesaplama",
  category: "fluids",
  categoryLabel: "Sıvı ve Elektrolit",
  summary:
    "Hedef sıvı hacmi, Glukoz İnfüzyon Hızı (GİH) ve Na konsantrasyonundan pratik IV mayi bileşimi, 500 mL şişe tarifi ve referans güvenlik kontrolü.",
  keywords: [
    "mayi",
    "sıvı",
    "hesaplama",
    "hazırlama",
    "reçete",
    "gih",
    "gir",
    "glukoz",
    "dekstroz",
    "sodyum",
    "sf",
    "izotonik",
    "potasyum",
    "kcl",
    "kpo4",
    "kaliphos",
    "fosfat",
    "bikarbonat",
    "ozmolarite",
    "holliday",
    "segar",
  ],
  inputs,
  formulaSummary: [
    "Hedef günlük sıvı: Holliday-Segar (100-50-20), VYA tabanlı (Costeff VYA en fazla 2 m² × mL/m²/gün) veya kilo tabanlı (W × mL/kg/gün); günlük hedef üst sınırı 4.000 mL. Mayi hacmi = Hedef günlük sıvı − Ayrı sıvılar.",
    "Sabit elektrolit katkıları (KCl %7,5 = 1 mEq/mL; KPO₄ Kaliphos = 1 mEq K⁺ ve 0,6 mmol PO₄/mL; NaHCO₃ %8,4 = 1 mEq/mL, %4,2 = 0,5 mEq/mL) pratik enjektör adımına (< 1 mL → 0,1 mL; ≥ 1 mL → 0,5 mL) yuvarlanır.",
    "Hedef glukoz (g) = GİH × W × infüzyon süresi (sa) × 60 ÷ 1.000; Net NaCl ihtiyacı (mEq) = (Hedef Na × Mayi ÷ 1.000) − NaHCO₃ kaynaklı Na.",
    "Mikst mayi stratejisinde (%3 NaCl bazlı — varsayılan) Na ihtiyacı en az hacimle %3 NaCl (0,513 mEq/mL) üzerinden karşılanarak dekstroz için en geniş hacim bırakılır; çok düşük GİH hedeflerinde %5 Dekstroz tabanını aşmamak için %0,9 NaCl ile dengelenir. İstenirse yalnızca %0,9 NaCl modu seçilebilir.",
    "Kalan dekstroz hacmi için gereken yüzde (%5–%50) hesaplanır ve ardışık iki stok solüsyonuyla (%5/%10/%20/%30/%50) çaprazlama (alligation) yapılır; baz sıvılar toplam mayi hacmini koruyacak biçimde yuvarlanır.",
    `Oluşan nihai 11 bileşen ${CALCULATOR_CODES.fluid_check} (Mayi Kontrolü) çekirdek motorundan geçirilir; Na, K, PO₄, Glukoz İnfüzyon Hızı (GİH), ozmolarite ve damar yolu uyum sınıfı tek kaynaktan doğrulanır.`,
  ],
  validityAndLimits: [
    "Üretilen bileşim pratik karar destek reçetesidir; uygulama öncesinde kurum stok etiketleri, gerçek ampul konsantrasyonları, böbrek fonksiyonu, serum elektrolitleri (Na, K, Ca, P dahil) ve idrar çıkışı hekim tarafından doğrulanmalıdır.",
    "28 gün altı yenidoğanlarda postnatal gün ve gestasyonel yaşa özgü yenidoğan sıvı protokolü esas alınmalıdır.",
    "Stok havuzunda steril distile su bulunmadığından GİH = 0 iken hipotonik Na veya çok düşük GİH hedeflerinde (%5 Dekstroz tabanı altında) en yakın mümkün karışım hesaplanır ve sapma uyarısı verilir.",
    "AAP (2018) kılavuzu 28 gün–18 yaş arası akut/yatan hastalarda hiponatremi riskini azaltmak için izotonik idame (%0,9 NaCl / 154 mEq/L) önermektedir.",
    "%3 NaCl yüksek riskli hipertonik çözeltidir; yalnızca endikasyon dahilinde, çift doğrulama ve yakın serum Na izlemiyle kullanılmalıdır.",
    "Potasyum fosfat (Kaliphos) kalsiyum ve magnezyum içeren çözeltilerle geçimsizdir (çökelme riski); ayrı damar yolundan uygulanmalıdır. NaHCO₃ kimyasal geçimsizlik ve pH etkileri ayrıca değerlendirilmelidir.",
    "Damar yolu uyum sınıflaması (Periferik / Santral / Uyumsuz) klasik eşiklere dayanan karar destek göstergesidir; tek başına damar yolu önerisi değildir.",
  ],
  references: [
    {
      citation:
        "Holliday, M. A., & Segar, W. E. (1957). The maintenance need for water in parenteral fluid therapy. Pediatrics, 19(5), 823–832.",
      year: 1957,
      doi: "10.1542/peds.19.5.823",
      pmid: "13431307",
    },
    {
      citation:
        "Costeff, H. (1966). A simple empirical formula for calculating approximate surface area in children. Archives of Disease in Childhood, 41(220), 681–683.",
      year: 1966,
      doi: "10.1136/adc.41.220.681",
      pmid: "5927924",
      url: "https://pmc.ncbi.nlm.nih.gov/articles/PMC2019700/",
      urlLabel: "PMC2019700 (Tam Metin)",
      accessedDate: "20.12.2026",
    },
    {
      citation:
        "Feld, L. G., Neuspiel, D. R., Foster, B. A., Leu, M. G., Garber, M. D., Austin, K., Basu, R. K., Conway, E. E., Jr., Fehr, J. J., Hawkins, C., Kaplan, R. L., Rowe, E. V., Waseem, M., Moritz, M. L., & Subcommittee on Fluid and Electrolyte Therapy. (2018). Clinical practice guideline: Maintenance intravenous fluids in children. Pediatrics, 142(6), Article e20183083.",
      year: 2018,
      doi: "10.1542/peds.2018-3083",
      pmid: "30478247",
      url: "https://publications.aap.org/pediatrics/article/142/6/e20183083/37385",
      urlLabel: "AAP 2018",
    },
    {
      citation:
        "Royal Children's Hospital Melbourne. (2026, January). Intravenous fluids [Clinical practice guideline].",
      year: 2026,
      url: "https://www.rch.org.au/clinicalguide/guideline_index/Intravenous_Fluids/",
      urlLabel: "RCH IV Sıvı",
      accessedDate: "20.12.2026",
    },
    {
      citation:
        "Royal Children's Hospital Melbourne. (2024, October). Hypokalaemia [Clinical practice guideline]. (IV potasyum sınırları: 2–4 mmol/kg/gün, 0,2 mmol/kg/sa, en fazla 10 mmol/sa, periferik en fazla 40 mmol/L).",
      year: 2024,
      url: "https://www.rch.org.au/clinicalguide/guideline_index/Hypokalaemia/",
      urlLabel: "RCH Kılavuzu",
      accessedDate: "20.12.2026",
    },
    {
      citation:
        "Royal Children's Hospital Melbourne. Hypophosphataemia [Clinical practice guideline]. (Pediatrik IV fosfat sınırları: en fazla 2 mmol/kg/gün, en fazla 70 mmol/gün, en fazla 0,2 mmol/kg/sa).",
      url: "https://www.rch.org.au/clinicalguide/guideline_index/Hypophosphataemia/",
      urlLabel: "RCH Fosfat Kılavuzu",
      accessedDate: "21.12.2026",
    },
    {
      citation:
        "Boullata, J. I., Gilbert, K., Sacks, G., Labossiere, R. J., Crill, C., Goday, P., Kumpf, V. J., Mattox, T. W., Plogsted, S., Holcombe, B., & American Society for Parenteral and Enteral Nutrition. (2014). A.S.P.E.N. clinical guidelines: Parenteral nutrition ordering, order review, compounding, labeling, and dispensing. JPEN, 38(3), 334–377.",
      year: 2014,
      doi: "10.1177/0148607114521833",
      pmid: "24531708",
    },
    {
      citation:
        "Kolaček, S., Puntis, J. W. L., Hojsak, I., & ESPGHAN/ESPEN/ESPR/CSPEN Working Group on Pediatric Parenteral Nutrition. (2018). Guidelines on pediatric parenteral nutrition: Venous access. Clinical Nutrition, 37(6 Pt B), 2379–2391.",
      year: 2018,
      doi: "10.1016/j.clnu.2018.06.952",
      pmid: "30055869",
    },
    {
      citation:
        "Mesotten, D., Joosten, K., van Kempen, A., Verbruggen, S., & ESPGHAN/ESPEN/ESPR/CSPEN Working Group on Pediatric Parenteral Nutrition. (2018). Guidelines on pediatric parenteral nutrition: Carbohydrates. Clinical Nutrition, 37(6 Pt B), 2337–2343.",
      year: 2018,
      doi: "10.1016/j.clnu.2018.06.947",
      pmid: "30037708",
    },
    {
      citation:
        "Nickel, B., Gorski, L., Kleidon, T., Kyes, A., DeVries, M., Keogh, S., Meyer, B., Sarver, M. J., Crickman, R., Ong, J., Clare, S., & Hagle, M. E. (2024). Infusion therapy standards of practice, 9th edition. Journal of Infusion Nursing, 47(1S, Suppl. 1), S1–S285.",
      year: 2024,
      doi: "10.1097/NAN.0000000000000532",
      pmid: "38211609",
    },
    {
      citation:
        "Türkiye İlaç ve Tıbbi Cihaz Kurumu. (2019). POLİFLEKS %0,9 İZOTONİK SODYUM KLORÜR I.V. infüzyon için çözelti [Kısa ürün bilgisi (KÜB)]. Polifarma, Ruhsat 200/44 (Na 154 mEq/L).",
      year: 2019,
      url: "https://titck.gov.tr/storage/Archive/2019/kubKtAttachments/uygun-k%C3%BCb.pdf_8ee59987-3d27-4fbe-9681-391a744e0c5e.pdf",
      urlLabel: "TİTCK KÜB (PDF)",
      accessedDate: "19.12.2026",
    },
    {
      citation:
        "Türkiye İlaç ve Tıbbi Cihaz Kurumu. (2019). POTASYUM KLORÜR 75 mg/1 mL enjeksiyonluk çözelti [Kısa ürün bilgisi (KÜB)]. Drogsan, Ruhsat 161/87 (10 mL = 10 mEq K⁺; 1 mEq/mL).",
      year: 2019,
      url: "https://titck.gov.tr/storage/Archive/2019/kubKtAttachments/Potasyum%20Klor%C3%BCr%2075%20mg1%20ml%20enjeksiyonluk%20%C3%A7%C3%B6zelti%20-k%C3%BCb.pdf_bab43ee6-8b24-4632-99c5-4b308b9aefb5.pdf",
      urlLabel: "TİTCK KÜB (PDF)",
      accessedDate: "19.12.2026",
    },
    {
      citation:
        "Türkiye İlaç ve Tıbbi Cihaz Kurumu. (2024). PRO-FLEKS %5 DEKSTROZ ÇÖZELTİSİ [Kısa ürün bilgisi (KÜB)]. Çetinkaya, Ruhsat 2014/571 (susuz dekstroz 50 g/L).",
      year: 2024,
      url: "https://titck.gov.tr/storage/Archive/2024/kubKtAttachments/Ek5TemizProFleks5DekstrozzeltisiKB_ad2cf6a8-d268-4c30-b23c-2afed20b4795.pdf",
      urlLabel: "TİTCK KÜB (PDF)",
      accessedDate: "19.12.2026",
    },
    {
      citation:
        "B. Braun Medikal Dış Ticaret A.Ş. Enjeksiyonluk Potasyum Fosfat (Kaliphos, 20 mL ampul) [Kullanma talimatı / KÜB özeti]. (1 mL = 1 mmol K⁺ ve 0,6 mmol PO₄; teorik 1.600 mOsm/L).",
      url: "https://pdf.ilacprospektusu.com/1309-enjeksiyonluk-potasyum-fosfat-20ml-kt.pdf",
      urlLabel: "Kaliphos KT (PDF)",
      accessedDate: "21.12.2026",
    },
  ],
  validate: (raw) =>
    validateInputs(inputs, raw, (canonical) => {
      const otherFluids = (canonical.otherFluids as number | null) ?? 0;
      const otherKDaily = canonical.otherKDaily as number | null;
      const otherKRate = canonical.otherKRate as number | null;

      if (otherFluids > 0 && otherKDaily !== null && otherKRate !== null) {
        if ((otherKDaily === 0 && otherKRate > 0) || (otherKDaily > 0 && otherKRate === 0)) {
          const msg = "Ayrı sıvı günlük K ve en yüksek ek K hızı değerlerinden biri 0 iken diğeri 0'dan büyük olamaz.";
          return { fieldErrors: { otherKDaily: msg, otherKRate: msg } };
        }
        if (otherKDaily > otherKRate * 24 + 1e-9) {
          const msg = `Ayrı sıvı günlük K (${formatTrClean(otherKDaily, 2)} mEq/24 sa), en yüksek ek hız × 24 (${formatTrClean(otherKRate * 24, 2)} mEq) değerinden büyük olamaz.`;
          return { fieldErrors: { otherKDaily: msg, otherKRate: msg } };
        }
      }

      const targetGih = canonical.targetGih as number;
      const preset = canonical.naTargetPreset as string;
      const customNa = (canonical.targetNaMeqL as number | null) ?? null;
      const resolvedTargetNa = resolveTargetNaMeqL(preset, customNa);

      if (targetGih <= 0 && resolvedTargetNa <= 0) {
        return {
          formError: "Hedef GİH ve hedef Na aynı anda 0 olamaz (stok havuzunda steril su bulunmamaktadır).",
        };
      }

      const weightKg = canonical.weight as number;
      const method = canonical.fluidMethod as FluidTargetMethod;
      const fluidPerM2 = (canonical.fluidPerM2 as number | null) ?? null;
      const fluidPerKg = (canonical.fluidPerKg as number | null) ?? null;
      const target = resolveTargetDailyFluid(weightKg, method, fluidPerM2, fluidPerKg);
      const targetBagVolumeMl = target.targetDailyMl - otherFluids;

      if (targetBagVolumeMl <= 0) {
        return {
          formError: `Ayrı verilen diğer sıvılar (${formatTrClean(otherFluids, 0)} mL) hedef günlük sıvıya (${formatTrClean(target.targetDailyMl, 0)} mL) ulaştığı veya aştığı için mayi hacmi kalmadı.`,
        };
      }

      const additives = computeAdditiveVolumes({
        weightKg,
        targetBagVolumeMl,
        kMode: canonical.kMode as FluidCalcKMode,
        kMeqPerL: (canonical.kMeqPerL as number | null) ?? null,
        kMeqPerKgDay: (canonical.kMeqPerKg as number | null) ?? null,
        kpo4Mode: canonical.kpo4Mode as FluidCalcKpo4Mode,
        kpo4MmolPerKgDay: (canonical.kpo4MmolPerKg as number | null) ?? null,
        kpo4Ml: (canonical.kpo4Volume as number | null) ?? null,
        bicarbForm: canonical.bicarbForm as FluidCalcBicarbForm,
        bicarbMeq: (canonical.bicarbMeq as number | null) ?? null,
      });

      if (additives.totalAdditiveMl >= targetBagVolumeMl - 1e-9) {
        return {
          formError: `Girilen ek elektrolit hacimleri toplamı (${formatTrClean(additives.totalAdditiveMl, 1)} mL), toplam mayi hacmine (${formatTrClean(targetBagVolumeMl, 0)} mL) ulaştı veya aştı.`,
        };
      }

      return null;
    }),
  compute: (canonical) => {
    const ageDays = (canonical.age as number | null) ?? null;
    const weightKg = canonical.weight as number;
    const method = canonical.fluidMethod as FluidTargetMethod;
    const fluidPerM2 = (canonical.fluidPerM2 as number | null) ?? null;
    const fluidPerKg = (canonical.fluidPerKg as number | null) ?? null;
    const otherFluidsMl = (canonical.otherFluids as number | null) ?? 0;
    const infusionHours = canonical.infusionHours as number;
    const targetGihMgKgMin = canonical.targetGih as number;
    const targetNaMeqL = resolveTargetNaMeqL(
      canonical.naTargetPreset as string,
      (canonical.targetNaMeqL as number | null) ?? null
    );
    const na3Policy = canonical.allowNa3 as Na3Policy;
    const kMode = canonical.kMode as FluidCalcKMode;
    const kMeqPerL = (canonical.kMeqPerL as number | null) ?? null;
    const kMeqPerKgDay = (canonical.kMeqPerKg as number | null) ?? null;
    const kpo4Mode = canonical.kpo4Mode as FluidCalcKpo4Mode;
    const kpo4MmolPerKgDay = (canonical.kpo4MmolPerKg as number | null) ?? null;
    const kpo4Ml = (canonical.kpo4Volume as number | null) ?? null;
    const bicarbForm = canonical.bicarbForm as FluidCalcBicarbForm;
    const bicarbMeq = (canonical.bicarbMeq as number | null) ?? null;
    const otherKDailyMeq = (canonical.otherKDaily as number | null) ?? null;
    const otherKRateMeqH = (canonical.otherKRate as number | null) ?? null;

    const out = calculateInverseFluid({
      ageDays,
      weightKg,
      method,
      fluidPerM2,
      fluidPerKg,
      otherFluidsMl,
      infusionHours,
      targetGihMgKgMin,
      targetNaMeqL,
      na3Policy,
      kMode,
      kMeqPerL,
      kMeqPerKgDay,
      kpo4Mode,
      kpo4MmolPerKgDay,
      kpo4Ml,
      bicarbForm,
      bicarbMeq,
      otherKDailyMeq,
      otherKRateMeqH,
    });

    const { check, deviations, recipeLines } = out;
    const weightText = formatTrClean(weightKg, 2);
    const hoursText = formatTrClean(infusionHours, 1);
    const bagText = formatTrClean(check.bagVolumeMl, 1);
    const targetDailyText = formatTrClean(out.targetDailyMl, 0);
    const otherText = formatTrClean(otherFluidsMl, 0);
    const rateText = formatTrFixed(check.infusionRateMlH, 1);
    const naConcText = formatTrFixed(check.naConcMeqL, 1);
    const targetNaText = formatTrClean(targetNaMeqL, 1);
    const gihInfText = formatTrFixed(check.infusionGihMgKgMin, 1);
    const gihAvgText = formatTrFixed(check.avg24hGihMgKgMin, 1);
    const targetGihText = formatTrClean(targetGihMgKgMin, 1);
    const dexPctText = formatTrFixed(check.dextrosePct, 1);
    const kConcText = formatTrFixed(check.kConcMeqL, 1);
    const osmText = formatTrFixed(check.osmolarityMosmL, 0);
    const isShortInfusion = infusionHours < 24 - 1e-9;
    const accessLabel = vascularAccessLabel(check.vascularAccess.overall);
    const nearestRefShort = check.nearestNaRef ? check.nearestNaRef.label : "Sodyumsuz";

    // Metrik kartları (4 kompakt özet kart)
    const metrics: OutputMetric[] = [
      {
        id: "bagVolume",
        label: "Mayi Hacmi ve Hız",
        valueText: bagText,
        unit: "mL",
        sublabel: `${rateText} mL/sa · ${hoursText} sa`,
        primary: true,
        tone: "info",
      },
      {
        id: "actualGih",
        label: "Gerçekleşen GİH",
        valueText: gihInfText,
        unit: "mg/kg/dk",
        sublabel: `%${dexPctText} Dekstroz · Hedef ${targetGihText}`,
        primary: true,
      },
      {
        id: "actualNa",
        label: "Gerçekleşen Na",
        valueText: naConcText,
        unit: "mEq/L",
        sublabel: `Hedef ${targetNaText} · ${nearestRefShort}`,
      },
      {
        id: "vascularAccess",
        label: "Damar Yolu Uyumu",
        valueText: accessLabel,
        sublabel: `~${osmText} mOsm/L`,
        tone: vascularAccessTone(check.vascularAccess.overall),
      },
    ];

    // Klinik güvenlik uyarıları
    const warnings: ClinicalWarning[] = [];

    if (check.kLimits.daily.status === "exceeded") {
      const val = check.kLimits.daily.combinedValue ?? check.kLimits.daily.bagValue;
      warnings.push({
        id: "k_daily_limit_exceeded",
        severity: "critical",
        title: "Günlük potasyum limiti aşıldı (> 4 mEq/kg/gün)",
        message: `Hesaplanan günlük K dozu ${formatTrFixed(val, 1)} mEq/kg/gün (referans üst sınır: ${formatTrClean(POTASSIUM_LIMITS.maxDailyMeqPerKg, 1)} mEq/kg/gün).`,
        includeInCopy: true,
      });
    }
    if (check.kLimits.weightRate.status === "exceeded") {
      const val = check.kLimits.weightRate.combinedValue ?? check.kLimits.weightRate.bagValue;
      warnings.push({
        id: "k_weight_rate_exceeded",
        severity: "critical",
        title: "Kilo bazlı potasyum hız limiti aşıldı (> 0,2 mEq/kg/sa)",
        message: `Hesaplanan K infüzyon hızı ${formatTrFixed(val, 2)} mEq/kg/sa (referans üst sınır: ${formatTrClean(POTASSIUM_LIMITS.maxWeightRateMeqPerKgH, 2)} mEq/kg/sa).`,
        includeInCopy: true,
      });
    }
    if (check.kLimits.absRate.status === "exceeded") {
      const val = check.kLimits.absRate.combinedValue ?? check.kLimits.absRate.bagValue;
      warnings.push({
        id: "k_abs_rate_exceeded",
        severity: "critical",
        title: "Mutlak potasyum hız limiti aşıldı (> 10 mEq/sa)",
        message: `Hesaplanan mutlak K infüzyon hızı ${formatTrFixed(val, 1)} mEq/sa (referans üst sınır: ${formatTrClean(POTASSIUM_LIMITS.maxAbsRateMeqPerH, 1)} mEq/sa).`,
        includeInCopy: true,
      });
    }
    if (check.po4Limits.dailyPerKg.exceeded) {
      warnings.push({
        id: "po4_daily_limit_exceeded",
        severity: "critical",
        title: "Günlük fosfat limiti aşıldı (> 2 mmol/kg/gün)",
        message: `Hesaplanan günlük PO₄ dozu ${formatTrFixed(check.po4DailyPerKgMmolKgDay, 2)} mmol/kg/gün (referans üst sınır: ${formatTrClean(PHOSPHATE_LIMITS.maxDailyMmolPerKg, 1)} mmol/kg/gün).`,
        includeInCopy: true,
      });
    }
    if (check.po4Limits.dailyAbs.exceeded) {
      warnings.push({
        id: "po4_abs_daily_limit_exceeded",
        severity: "critical",
        title: "Mutlak günlük fosfat limiti aşıldı (> 70 mmol/gün)",
        message: `Hesaplanan toplam PO₄ ${formatTrClean(check.po4Mmol, 1)} mmol (referans üst sınır: ${formatTrClean(PHOSPHATE_LIMITS.maxDailyAbsMmol, 0)} mmol/gün).`,
        includeInCopy: true,
      });
    }
    if (check.po4Limits.weightRate.exceeded) {
      warnings.push({
        id: "po4_weight_rate_exceeded",
        severity: "critical",
        title: "Fosfat infüzyon hız limiti aşıldı (> 0,2 mmol/kg/sa)",
        message: `Hesaplanan PO₄ infüzyon hızı ${formatTrFixed(check.po4RatePerKgMmolKgH, 2)} mmol/kg/sa (referans üst sınır: ${formatTrClean(PHOSPHATE_LIMITS.maxWeightRateMmolPerKgH, 2)} mmol/kg/sa).`,
        includeInCopy: true,
      });
    }
    if (check.vascularAccess.overall === "incompatible") {
      warnings.push({
        id: "vascular_incompatible_dextrose",
        severity: "critical",
        title: "Damar yolu uyumu: Uyumsuz (Dekstroz > %22,5)",
        message: `Dekstroz derişimi %${dexPctText} olup standart eşik üstündedir (> %22,5); hazırlanmadan önce bileşim ve damar yolu yeniden doğrulanmalıdır.`,
        includeInCopy: true,
      });
    } else if (check.vascularAccess.overall === "central") {
      const reasons: string[] = [];
      if (check.vascularAccess.dextrose === "central") reasons.push(`Dekstroz %${dexPctText} (> %12,5)`);
      if (check.vascularAccess.osmolarity === "central") reasons.push(`Ozmolarite ~${osmText} mOsm/L (> 900)`);
      if (check.vascularAccess.potassium === "central") reasons.push(`K ${kConcText} mEq/L (> 40)`);
      warnings.push({
        id: "vascular_central_required",
        severity: "warning",
        title: "Santral damar yolu gerektirir",
        message: `Periferik ven eşiği aşıldı (${reasons.join(", ")}). Santral venöz erişim ve uygun monitörizasyon değerlendirilmelidir.`,
        includeInCopy: true,
      });
    }

    if (out.ageBand === "neonate") {
      warnings.push({
        id: "neonate_protocol_required",
        severity: "warning",
        title: "Yenidoğan (< 28 gün) uyarısı",
        message:
          "28 gün altı yenidoğanlarda postnatal gün ve gestasyonel yaşa özgü yenidoğan sıvı ve elektrolit protokolü esas alınmalıdır.",
        includeInCopy: true,
      });
    }

    if (check.hasAnyK) {
      warnings.push({
        id: "urine_output_required",
        severity: "warning",
        title: "İdrar çıkışı doğrulaması zorunludur (potasyumlu mayi)",
        message:
          "Bu mayi potasyum içermektedir. Hastanın yeterli idrar çıkışı (≥ 1 mL/kg/sa) ve böbrek fonksiyonları doğrulanmadan potasyumlu infüzyon başlatılmamalıdır.",
        includeInCopy: true,
      });
    }
    if (out.hasDoubleKSource) {
      warnings.push({
        id: "double_potassium_source",
        severity: "warning",
        title: "Çift potasyum kaynağı (KCl + KPO₄)",
        message: `Reçetede hem KCl (${formatTrClean(out.components.kVolumeMl, 1)} mL) hem KPO₄ (${formatTrClean(out.components.kpo4Ml, 1)} mL) yer almaktadır; toplam K yükü ${kConcText} mEq/L (${formatTrFixed(check.bagKDailyPerKgMeqKgDay, 2)} mEq/kg/gün) olarak birleştirildi.`,
        includeInCopy: true,
      });
    }
    if (out.usedNa3) {
      warnings.push({
        id: "na3_hypertonic_used",
        severity: "warning",
        title: "%3 NaCl (hipertonik tuz) kullanıldı",
        message: `Mikst mayi yaklaşımıyla Na gereksinimi en az hacimde karşılanmak üzere ${formatTrClean(out.components.na3Ml, 1)} mL %3 NaCl eklendi. Yüksek riskli hipertonik çözelti hazırlığında çift doğrulama ve yakın serum Na izlemi yapılmalıdır.`,
        includeInCopy: true,
      });
    }

    if (deviations.bicarbExceedsTargetNa) {
      warnings.push({
        id: "bicarb_exceeds_target_na",
        severity: "warning",
        title: "NaHCO₃ kaynaklı Na hedefi aşıyor",
        message: `Eklenen NaHCO₃ tek başına ${formatTrFixed(out.bicarbNaMeq, 1)} mEq Na sağladığından (hedef: ${formatTrFixed(out.targetNaMeq, 1)} mEq) reçeteye ek NaCl konulmadı.`,
      });
    }
    if (deviations.sterileWaterUnavailableForZeroGih) {
      warnings.push({
        id: "zero_gih_no_sterile_water",
        severity: "warning",
        title: "Steril su olmadığından dekstrozsuz hipotonik hedefe ulaşılamadı",
        message: `GİH = 0 ve Na ${targetNaText} mEq/L hedefi stokta steril su bulunmadığından birebir sağlanamadı; kalan hacim %0,9 NaCl ile dolduruldu (gerçekleşen Na: ${naConcText} mEq/L).`,
      });
    }
    if (deviations.dextroseFloorReached) {
      warnings.push({
        id: "dextrose_floor_reached",
        severity: "warning",
        title: "En düşük stok %5 Dekstroz tabanına ulaşıldı",
        message: `Hedef GİH (${targetGihText} mg/kg/dk) kalan dekstroz hacmi için %5 Dekstroz tabanının altında kaldığından tüm dekstroz payı %5 Dekstroz olarak verildi (gerçekleşen GİH: ${gihInfText} mg/kg/dk).`,
      });
    }
    if (deviations.dextroseCeilingReached) {
      warnings.push({
        id: "dextrose_ceiling_reached",
        severity: "warning",
        title: "En yüksek stok %50 Dekstroz tavanı aşıldı",
        message: `Hedef GİH (${targetGihText} mg/kg/dk) %50 Dekstroz ile dahi bu hacme sığmadığından tüm kalan hacim %50 Dekstroz olarak verildi (gerçekleşen GİH: ${gihInfText} mg/kg/dk).`,
      });
    }
    if (deviations.na3DisabledShortfall) {
      warnings.push({
        id: "na3_disabled_shortfall",
        severity: "warning",
        title: "%3 NaCl kapalı olduğu için hedef Na'ya ulaşılamadı",
        message: `GİH korunarak kalan hacim %0,9 NaCl ile dolduruldu (gerçekleşen Na: ${naConcText} mEq/L, hedef: ${targetNaText} mEq/L). Hedef Na için "%3 NaCl bazlı — Mikst mayi" seçeneğini açabilirsiniz.`,
      });
    }
    if (deviations.physicalCapacityShortfall) {
      warnings.push({
        id: "physical_capacity_shortfall",
        severity: "warning",
        title: "Fiziksel stok sınırı nedeniyle hedef Na ve GİH birlikte sığmadı",
        message: `%3 NaCl ve %50 Dekstroz birlikte kullanılsa dahi hedef Na (${targetNaText} mEq/L) ve GİH (${targetGihText} mg/kg/dk) bu hacimde aynı anda sağlanamadı (gerçekleşen Na: ${naConcText} mEq/L, GİH: ${gihInfText} mg/kg/dk).`,
      });
    }
    if (check.hasAnyK && check.hasMissingOtherK) {
      warnings.push({
        id: "other_k_missing",
        severity: "warning",
        title: "Ayrı sıvı potasyum verisi eksik",
        message:
          "Ayrı verilen diğer sıvılar girildiğinden, birleşik potasyum limit değerlendirmesi için ayrı sıvı günlük K ve en yüksek ek K hızı alanları doldurulmalıdır (yoksa 0 girin).",
      });
    }
    if (out.ageBand !== "neonate" && check.naConcMeqL < 130 - 1e-6) {
      warnings.push({
        id: "hypotonic_fluid_aap",
        severity: "warning",
        title: "Hipotonik mayi uyarısı (AAP 2018)",
        message: `Gerçekleşen Na (${naConcText} mEq/L) hipotoniktir. 28 gün–18 yaş arası akut/yatan çocuklarda hiponatremi riski nedeniyle izotonik idame (%0,9 NaCl / 154 mEq/L) önerilmektedir.`,
      });
    }
    if (targetGihMgKgMin <= 0) {
      warnings.push({
        id: "no_dextrose_warning",
        severity: "warning",
        title: "Dekstrozsuz mayi (hipoglisemi riski)",
        message:
          "Hedef GİH 0 mg/kg/dk seçildiğinden mayide dekstroz bulunmamaktadır; oral alımı olmayan veya yetersiz hastalarda kan şekeri izlemi yapılmalıdır.",
        includeInCopy: true,
      });
    }

    // Tablolar
    const recipeRows = recipeLines.map((line) => [
      line.label,
      formatTrClean(line.volumeMl, 1),
      formatTrFixed(line.per500Ml, 1),
      line.contributionText,
    ]);
    recipeRows.push([
      "Toplam",
      bagText,
      formatTrFixed(
        recipeLines.reduce((sum, l) => sum + l.per500Ml, 0),
        1
      ),
      `${rateText} mL/sa (${hoursText} sa)`,
    ]);

    const tables: OutputTable[] = [
      {
        caption: "Hazırlama reçetesi (Toplam mayi ve 500 mL şişe)",
        columns: ["Bileşen", "Toplam mayi (mL)", "500 mL şişe (mL)", "Katkı"],
        rows: recipeRows,
        highlightRows: [recipeRows.length - 1],
      },
      {
        caption: "Hedef ve gerçekleşen özeti",
        columns: ["Ölçüt", "Hedef", "Gerçekleşen"],
        rows: [
          [
            "Günlük sıvı hedefi",
            `${targetDailyText} mL`,
            `${formatTrClean(check.totalDailyMl, 1)} / ${formatTrClean(FLUID_CHECK_MAX_DAILY_ML, 0)} mL`,
          ],
          ["Mayi hacmi", `${formatTrClean(out.targetBagVolumeMl, 1)} mL`, `${bagText} mL`],
          ["İnfüzyon hızı", `${hoursText} sa`, `${rateText} mL/sa`],
          [
            isShortInfusion ? "İnfüzyon GİH (24 sa ort.)" : "Glukoz İnfüzyon Hızı (GİH)",
            `${targetGihText} mg/kg/dk`,
            isShortInfusion ? `${gihInfText} (${gihAvgText}) mg/kg/dk` : `${gihInfText} mg/kg/dk`,
          ],
          [
            "Sodyum (Na⁺)",
            `${targetNaText} mEq/L`,
            `${naConcText} mEq/L (${formatSignedFixedTr(out.naDiffMeqL, 1)} mEq/L)`,
          ],
          [
            "Dekstroz %",
            deviations.dexPairLabel ?? "Dekstrozsuz",
            `%${dexPctText} (${formatTrClean(check.glucoseG, 1)} g)`,
          ],
          ["Tahmini ozmolarite", "—", `~${osmText} mOsm/L`],
        ],
      },
    ];

    if (check.hasAnyK) {
      const kLimitRows = (
        [
          ["Günlük K dozu", check.kLimits.daily, "mEq/kg/gün", 1],
          ["Kilo bazlı K hızı", check.kLimits.weightRate, "mEq/kg/sa", 2],
          ["Mutlak K hızı", check.kLimits.absRate, "mEq/sa", 1],
        ] as const
      ).map(([label, lim, unit, dec]) => {
        const valueText =
          lim.combinedValue !== null
            ? `${formatTrFixed(lim.combinedValue, dec)} ${unit}`
            : `${formatTrFixed(lim.bagValue, dec)} ${unit} (yalnız mayi)`;
        return [label, `${formatTrClean(lim.limit, 2)} ${unit}`, valueText, potassiumStatusLabel(lim.status)];
      });
      tables.push({
        caption: "Potasyum referans limitleri",
        columns: ["Referans limit", "Üst sınır", "Hesaplanan", "Durum"],
        rows: kLimitRows,
      });
    }

    if (check.hasAnyPo4) {
      tables.push({
        caption: "Fosfat özeti ve referans limitleri (yalnız mayi içi)",
        columns: ["Ölçüt", "Referans üst sınır", "Hesaplanan", "Durum"],
        rows: [
          [
            "Toplam fosfat (günlük sınır)",
            `≤ ${formatTrClean(PHOSPHATE_LIMITS.maxDailyAbsMmol, 0)} mmol/gün`,
            `${formatTrClean(check.po4Mmol, 1)} mmol (${formatTrFixed(check.po4ConcMmolL, 1)} mmol/L)`,
            check.po4Limits.dailyAbs.exceeded ? "Aşıyor" : "Sınır içinde",
          ],
          [
            "Günlük fosfat dozu",
            `≤ ${formatTrClean(PHOSPHATE_LIMITS.maxDailyMmolPerKg, 1)} mmol/kg/gün`,
            `${formatTrFixed(check.po4DailyPerKgMmolKgDay, 2)} mmol/kg/gün`,
            check.po4Limits.dailyPerKg.exceeded ? "Aşıyor" : "Sınır içinde",
          ],
          [
            "Fosfat infüzyon hızı",
            `≤ ${formatTrClean(PHOSPHATE_LIMITS.maxWeightRateMmolPerKgH, 2)} mmol/kg/sa`,
            `${formatTrFixed(check.po4RatePerKgMmolKgH, 2)} mmol/kg/sa`,
            check.po4Limits.weightRate.exceeded ? "Aşıyor" : "Sınır içinde",
          ],
        ],
      });
    }

    tables.push({
      caption: "Damar yolu uyumu",
      columns: ["Ölçüt", "Değer", "Sınıf"],
      rows: [
        ["Dekstroz %", `%${dexPctText}`, vascularAccessLabel(check.vascularAccess.dextrose)],
        ["Tahmini ozmolarite", `~${osmText} mOsm/L`, vascularAccessLabel(check.vascularAccess.osmolarity)],
        ["K konsantrasyonu", `${kConcText} mEq/L`, vascularAccessLabel(check.vascularAccess.potassium)],
        ["Sonuç", "En kötü sınıf", accessLabel],
      ],
    });

    // Değerlendirme notu
    const notes: string[] = [ageGuidanceText(out.ageBand)];
    if (check.hco3Meq > 0) {
      notes.push("NaHCO₃ eklenmiştir; kimyasal geçimsizlik, pH değişimi ve çökelme riski değerlendirilmemiştir.");
    }
    if (check.hasAnyPo4) {
      notes.push(
        "Potasyum fosfat (Kaliphos) kalsiyum ve magnezyum içeren çözeltilerle çökelme riski nedeniyle aynı hattan verilmemelidir."
      );
    }
    if (otherFluidsMl > 0) {
      notes.push("Ayrı verilen sıvıların Na, glukoz ve ozmolaritesi hesaba dahil değildir.");
    }
    if (out.bsaCapped) {
      notes.push(
        `Costeff VYA (${formatTrFixed(out.rawBsaM2, 2)} m²) güvenlik tavanı gereği 2 m² olarak sınırlandırıldı.`
      );
    }
    if (out.targetDailyCapped) {
      notes.push(
        `Ham günlük sıvı hedefi (${formatTrClean(out.rawTargetDailyMl, 0)} mL) 4.000 mL tavanıyla sınırlandırıldı.`
      );
    }
    notes.push(
      "Damar yolu sınıflaması klasik eşiklere dayanan karar destek göstergesidir; tek başına damar yolu önerisi değildir."
    );

    // HBYS kopyalama özeti
    const gihHeaderText = isShortInfusion
      ? `GİH ${gihInfText} mg/kg/dk (24 sa ort. ${gihAvgText})`
      : `GİH ${gihInfText} mg/kg/dk`;

    const bagParts = recipeLines.map((l) => `${SHORT_COMPONENT_NAMES[l.id]} ${formatTrClean(l.volumeMl, 1)} mL`);
    const bottle500Parts = recipeLines.map((l) => `${SHORT_COMPONENT_NAMES[l.id]} ${formatTrFixed(l.per500Ml, 1)} mL`);

    const summaryLines: string[] = [
      `Mayi Hesaplama (${weightText} kg, ${bagText} mL / ${hoursText} sa, ${rateText} mL/sa, ${gihHeaderText}, %${dexPctText} Dekstroz, Na ${naConcText} mEq/L, ~${osmText} mOsm/L, Damar yolu: ${accessLabel}):`,
      `Bileşenler (${bagText} mL): ${bagParts.join(" + ")}`,
      `Hazırlama (500 mL şişe): ${bottle500Parts.join(" + ")}`,
    ];
    if (otherFluidsMl > 0) {
      summaryLines.push(`Ayrı sıvı: ${otherText} mL/24 sa (Na, glukoz ve ozmolarite hesaba dahil değildir)`);
    }

    // Canlı 5 adımlı çözüm (Referans sekmesi)
    const methodLabel =
      method === "holliday_segar"
        ? `Holliday-Segar (${weightText} kg)`
        : method === "bsa"
          ? `VYA ${formatTrFixed(out.effectiveBsaM2, 2)} m² × ${formatTrClean(fluidPerM2 ?? 1500, 0)} mL/m²/gün`
          : `${weightText} kg × ${formatTrClean(fluidPerKg ?? 100, 0)} mL/kg/gün`;

    const additiveTotal =
      out.components.kVolumeMl + out.components.kpo4Ml + out.components.bicarb42Ml + out.components.bicarb84Ml;

    const steps: CalculationStep[] = [
      {
        label: "Adım 1 — Hedef Günlük Sıvı ve Mayi Hacmi",
        expression:
          otherFluidsMl > 0 ? `${methodLabel} = ${targetDailyText} mL − Ayrı sıvı ${otherText} mL` : methodLabel,
        resultText: `${formatTrClean(out.targetBagVolumeMl, 1)} mL (${rateText} mL/sa)`,
      },
      {
        label: "Adım 2 — Sabit Elektrolitler, Hedef Glukoz ve Net Na",
        expression: `Ek elektrolit: ${formatTrClean(additiveTotal, 1)} mL · Glukoz: ${targetGihText} × ${weightText} × ${hoursText} × 60 ÷ 1.000 · Na: ${formatTrFixed(out.targetNaMeq, 1)} − ${formatTrFixed(out.bicarbNaMeq, 1)} (NaHCO₃)`,
        resultText: `${formatTrFixed(out.targetGlucoseG, 1)} g glukoz · ${formatTrFixed(out.netNaMeqNeeded, 1)} mEq net Na`,
      },
      {
        label: "Adım 3 — NaCl Çözümü (Mikst Mayi / %3 NaCl bazlı)",
        expression:
          out.usedNa3 && out.components.na09Ml > 0
            ? `%3 NaCl ${formatTrClean(out.components.na3Ml, 1)} mL + %0,9 NaCl ${formatTrClean(out.components.na09Ml, 1)} mL (%5 D tabanını korumak için dengelendi)`
            : out.usedNa3
              ? `%3 NaCl ${formatTrClean(out.components.na3Ml, 1)} mL (en az Na hacmi)`
              : `%0,9 NaCl ${formatTrClean(out.components.na09Ml, 1)} mL (%3 NaCl kullanılmadı)`,
        resultText: `Na ${naConcText} mEq/L (${formatSignedTr(out.naDiffMeqL, 1)} fark)`,
      },
      {
        label: "Adım 4 — Dekstroz Çaprazlaması (Alligation)",
        expression:
          deviations.requiredDexSegmentPct !== null
            ? `Gereken ara derişim %${formatTrFixed(deviations.requiredDexSegmentPct, 1)} → ${deviations.dexPairLabel}`
            : "Dekstrozsuz mayi (GİH = 0)",
        resultText: `%${dexPctText} final (${formatTrClean(check.glucoseG, 1)} g)`,
      },
      {
        label: `Adım 5 — ${CALCULATOR_CODES.fluid_check} Motoru ile Doğrulama ve Ozmolarite`,
        expression: `Mayi ${bagText} mL · GİH ${gihInfText} mg/kg/dk · K ${kConcText} mEq/L · ~${osmText} mOsm/L`,
        resultText: `Damar yolu: ${accessLabel}`,
      },
    ];

    return {
      metrics,
      interpretation: {
        title: `Damar yolu uyumu: ${accessLabel}`,
        text: notes.join(" "),
        tone: vascularAccessTone(check.vascularAccess.overall),
      },
      sourceNote: "Kaynak: Holliday-Segar (1957) · AAP (2018) · RCH · ESPGHAN/ASPEN (2014–2018) · INS (2024)",
      tables,
      warnings,
      steps,
      summaryLine: summaryLines.join("\n"),
    };
  },
};
