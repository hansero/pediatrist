import { CALCULATOR_CODES } from "@shared/constants";
import {
  FLUID_CHECK_MAX_DAILY_ML,
  MAINTENANCE_ADULT_CAP_ML,
  PHOSPHATE_LIMITS,
  POTASSIUM_LIMITS,
  evaluateFluidCheck,
  type FluidTargetMethod,
  type PotassiumLimitStatus,
  type VascularAccessClass,
} from "../formulas/fluidCheck";
import type {
  CalculatorDefinition,
  ClinicalWarning,
  InputFieldGroup,
  OutputMetric,
  OutputTable,
  RawInputValues,
} from "../types";
import { WEIGHT_UNITS, formatTrClean, formatTrFixed, parseDecimalInput } from "../units";
import { validateInputs } from "../validate";

const BAG_FIELD_IDS = [
  "na09",
  "na3",
  "bicarb42",
  "bicarb84",
  "kVolume",
  "kpo4Volume",
  "dex5",
  "dex10",
  "dex20",
  "dex30",
  "dex50",
] as const;

const NA_GROUP: InputFieldGroup = { id: "na", label: "Sodyum (NaCl)", sharedUnit: "mL", columns: 2 };
const BICARB_GROUP: InputFieldGroup = {
  id: "bicarb",
  label: "Bikarbonat (NaHCO₃)",
  sharedUnit: "mL",
  columns: 2,
  collapsible: true,
  defaultCollapsed: true,
};
const POTASSIUM_GROUP: InputFieldGroup = { id: "potassium", label: "Potasyum", sharedUnit: "mL", columns: 2 };
const DEXTROSE_GROUP: InputFieldGroup = { id: "dextrose", label: "Dekstroz", sharedUnit: "mL", columns: 3 };
const OTHER_FLUIDS_GROUP: InputFieldGroup = {
  id: "other_fluids",
  label: "Ayrı Verilen Ek Sıvılar (isteğe bağlı)",
  columns: 2,
  collapsible: true,
  defaultCollapsed: true,
};

const hasPositiveOtherFluids = (raw: RawInputValues): boolean => {
  const parsed = parseDecimalInput(raw.otherFluids?.raw ?? "");
  return parsed !== null && parsed > 0;
};

const inputs: CalculatorDefinition["inputs"] = [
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
    hint: "VYA tavanı 2 m²; sert sınır: > 0 mL/m²/gün",
    canonicalUnit: "mL/m²/gün",
    hardMin: 0,
    exclusiveMin: true,
    visibleWhen: (raw) => raw.fluidMethod?.raw === "bsa",
  },
  {
    kind: "number",
    id: "fluidPerKg",
    label: "Günlük sıvı hedefi (kilo)",
    required: true,
    defaultValue: "100",
    placeholder: "100",
    hint: "Sert sınır: > 0 mL/kg/gün",
    canonicalUnit: "mL/kg/gün",
    hardMin: 0,
    exclusiveMin: true,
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
    id: "na09",
    label: "%0,9 NaCl (154 mEq/L)",
    required: false,
    placeholder: "0",
    canonicalUnit: "mL",
    hardMin: 0,
    group: NA_GROUP,
  },
  {
    kind: "number",
    id: "na3",
    label: "%3 NaCl (513 mEq/L)",
    required: false,
    placeholder: "0",
    canonicalUnit: "mL",
    hardMin: 0,
    group: NA_GROUP,
  },
  {
    kind: "number",
    id: "bicarb42",
    label: "%4,2 NaHCO₃ (0,5 mEq/mL)",
    required: false,
    placeholder: "0",
    canonicalUnit: "mL",
    hardMin: 0,
    group: BICARB_GROUP,
  },
  {
    kind: "number",
    id: "bicarb84",
    label: "%8,4 NaHCO₃ (1 mEq/mL)",
    required: false,
    placeholder: "0",
    canonicalUnit: "mL",
    hardMin: 0,
    group: BICARB_GROUP,
  },
  {
    kind: "number",
    id: "kVolume",
    label: "KCl %7,5 (1 mEq/mL)",
    required: false,
    placeholder: "0",
    hint: "Kullanılan gerçek ampul gücü doğrulanmalıdır (≥ 0 mL)",
    canonicalUnit: "mL",
    hardMin: 0,
    group: POTASSIUM_GROUP,
  },
  {
    kind: "number",
    id: "kpo4Volume",
    label: "KPO₄ — Kaliphos (1 mEq K⁺ · 0,6 mmol PO₄/mL)",
    required: false,
    placeholder: "0",
    hint: "20 mL ampul = 20 mEq K⁺ + 12 mmol PO₄; gerçek ürün KÜB konsantrasyonu doğrulanmalıdır (≥ 0 mL)",
    canonicalUnit: "mL",
    hardMin: 0,
    group: POTASSIUM_GROUP,
  },
  {
    kind: "number",
    id: "dex5",
    label: "%5 Dekstroz",
    required: false,
    placeholder: "0",
    canonicalUnit: "mL",
    hardMin: 0,
    group: DEXTROSE_GROUP,
  },
  {
    kind: "number",
    id: "dex10",
    label: "%10 Dekstroz",
    required: false,
    placeholder: "0",
    canonicalUnit: "mL",
    hardMin: 0,
    group: DEXTROSE_GROUP,
  },
  {
    kind: "number",
    id: "dex20",
    label: "%20 Dekstroz",
    required: false,
    placeholder: "0",
    canonicalUnit: "mL",
    hardMin: 0,
    group: DEXTROSE_GROUP,
  },
  {
    kind: "number",
    id: "dex30",
    label: "%30 Dekstroz",
    required: false,
    placeholder: "0",
    canonicalUnit: "mL",
    hardMin: 0,
    group: DEXTROSE_GROUP,
  },
  {
    kind: "number",
    id: "dex50",
    label: "%50 Dekstroz",
    required: false,
    placeholder: "0",
    canonicalUnit: "mL",
    hardMin: 0,
    group: DEXTROSE_GROUP,
  },
  {
    kind: "number",
    id: "otherFluids",
    label: "Ayrı verilen diğer sıvılar",
    required: false,
    placeholder: "0",
    hint: "İsteğe bağlı; toplam 4.000 mL sınırına eklenir (≥ 0 mL/24 sa)",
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

export const fluidCheckTool: CalculatorDefinition = {
  id: "fluid_check",
  code: CALCULATOR_CODES.fluid_check,
  title: "Mayi Kontrolü",
  shortTitle: "Mayi Kontrolü",
  category: "fluids",
  categoryLabel: "Sıvı ve Elektrolit",
  summary:
    "Hazırlanan IV mayinin elektrolit, dekstroz, Glukoz İnfüzyon Hızı (GİH), ozmolarite ve referans limit kontrolü.",
  keywords: [
    "mayi",
    "sıvı",
    "kontrol",
    "elektrolit",
    "sodyum",
    "potasyum",
    "kcl",
    "kpo4",
    "kaliphos",
    "fosfat",
    "potasyum fosfat",
    "po4",
    "dekstroz",
    "glukoz",
    "gih",
    "gir",
    "ozmolarite",
    "bikarbonat",
    "sf",
    "izotonik",
  ],
  inputs,
  formulaSummary: [
    "Hedef sıvı: Holliday-Segar (100-50-20), VYA tabanlı (Costeff VYA en fazla 2 m² × mL/m²/gün) veya kilo tabanlı (W × mL/kg/gün); günlük hedef üst sınırı 4.000 mL.",
    "Mayi hacmi = girilen 11 solüsyonun toplamı (mL); toplam günlük sıvı = mayi + ayrı sıvı (≤ 4.000 mL sert sınır).",
    "Na (mEq) = (%0,9 NaCl × 0,154) + (%3 NaCl × 0,513) + (%4,2 NaHCO₃ × 0,5) + (%8,4 NaHCO₃ × 1); HCO₃ (mEq) = (%4,2 NaHCO₃ × 0,5) + (%8,4 NaHCO₃ × 1).",
    "K (mEq) = (KCl %7,5 × 1) + (KPO₄ Kaliphos × 1); hız = K ÷ infüzyon süresi; kilo hızı = hız ÷ W; günlük doz = K ÷ W. Sabit limitler: 4 mEq/kg/gün, 0,2 mEq/kg/sa, 10 mEq/sa.",
    "PO₄ (mmol) = KPO₄ Kaliphos × 0,6 (20 mL ampul = 20 mEq K⁺ + 12 mmol PO₄). Pediatrik referans üst sınırlar (RCH): 2 mmol/kg/gün, 70 mmol/gün, 0,2 mmol/kg/sa.",
    "Glukoz (g) = %5×0,05 + %10×0,10 + %20×0,20 + %30×0,30 + %50×0,50; Dekstroz % = Glukoz × 100 ÷ mayi; İnfüzyon GİH (mg/kg/dk) = Glukoz × 1.000 ÷ (W × süre × 60); 24 sa ortalama GİH = Glukoz × 1.000 ÷ (W × 1.440).",
    "Tahmini ozmolarite (mOsm/L) = [2 × (Na + KCl_K) + KPO₄_K + PO₄ + (Glukoz × 1.000 ÷ 180,16)] × 1.000 ÷ mayi (Kaliphos: 1,6 mOsm/mL; PRO-FLEKS KÜB ile uyumlu ve 900 mOsm/L periferik sınırında koruyucu susuz dekstroz MA 180,16 g/mol — monohidrat MA 198,17 çözeltilerde teorik dekstroz katkısı ~%9 daha düşüktür).",
  ],
  validityAndLimits: [
    "Bu araç yalnızca hazırlanan mayinin bileşim ve referans limit kontrolüdür; reçete üreteci, doz önerisi veya klinik onay aracı değildir.",
    "28 gün altı yenidoğanlarda yenidoğan sıvı protokolü esas alınmalıdır.",
    "KCl ampul gücü varsayılan olarak %7,5 (1 mEq/mL), Enjeksiyonluk Potasyum Fosfat (Kaliphos) gücü 1 mEq K⁺ ve 0,6 mmol PO₄/mL kabul edilmiştir; yurtdışı yüksek konsantrasyonlu (ör. 3 mmol/mL) fosfat preparatlarıyla karıştırılmamalı ve hazırlık öncesi gerçek ampul etiketi doğrulanmalıdır.",
    "Potasyum fosfat kalsiyum ve magnezyum içeren çözeltilerle geçimsizdir (çökelme riski); ayrı damar yolundan uygulanmalıdır.",
    "Sodyum, fosfat, glukoz ve tahmini ozmolarite yalnızca girilen mayi içi bileşenlerden hesaplanır; ayrı verilen sıvılar bu değerlere dahil değildir.",
    "NaHCO₃ eklendiğinde kimyasal geçimsizlik, pH ve çökelme riski değerlendirilmemiştir; serum elektrolitleri (K, Ca, P dahil), böbrek fonksiyonu, idrar çıkışı ve damar yolu geçimliliği ayrıca doğrulanmalıdır.",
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
        "Royal Children's Hospital Melbourne. (2026, January). Intravenous fluids [Clinical practice guideline]. (Holliday-Segar 100-50-20 / 4-2-1 kuralı ve idame sıvı üst sınırları için açık erişimli yardımcı kaynak).",
      year: 2026,
      url: "https://www.rch.org.au/clinicalguide/guideline_index/Intravenous_Fluids/",
      urlLabel: "RCH IV Sıvı",
      accessedDate: "20.12.2026",
    },
    {
      citation:
        "Royal Children's Hospital Melbourne. (2024, October). Hypokalaemia [Clinical practice guideline]. (IV potasyum sınırları: 2–4 mmol/kg/gün, 0,2 mmol/kg/sa, en fazla 10 mmol/sa, periferik en fazla 40 mmol/L; K⁺ için 1 mmol = 1 mEq).",
      year: 2024,
      url: "https://www.rch.org.au/clinicalguide/guideline_index/Hypokalaemia/",
      urlLabel: "RCH Kılavuzu",
      accessedDate: "20.12.2026",
    },
    {
      citation:
        "Royal Children's Hospital Melbourne. (n.d.). Paediatric injectable guidelines: Potassium chloride [Monograph; abonelik gerektirir].",
      url: "https://pig.rch.org.au/",
      urlLabel: "RCH PIG (Abonelik)",
      accessedDate: "20.12.2026",
    },
    {
      citation:
        "Boullata, J. I., Gilbert, K., Sacks, G., Labossiere, R. J., Crill, C., Goday, P., Kumpf, V. J., Mattox, T. W., Plogsted, S., Holcombe, B., & American Society for Parenteral and Enteral Nutrition. (2014). A.S.P.E.N. clinical guidelines: Parenteral nutrition ordering, order review, compounding, labeling, and dispensing. JPEN: Journal of Parenteral and Enteral Nutrition, 38(3), 334–377.",
      year: 2014,
      doi: "10.1177/0148607114521833",
      pmid: "24531708",
    },
    {
      citation:
        "Kolaček, S., Puntis, J. W. L., Hojsak, I., & ESPGHAN/ESPEN/ESPR/CSPEN Working Group on Pediatric Parenteral Nutrition. (2018). ESPGHAN/ESPEN/ESPR/CSPEN guidelines on pediatric parenteral nutrition: Venous access. Clinical Nutrition, 37(6 Pt B), 2379–2391.",
      year: 2018,
      doi: "10.1016/j.clnu.2018.06.952",
      pmid: "30055869",
    },
    {
      citation:
        "Mesotten, D., Joosten, K., van Kempen, A., Verbruggen, S., & ESPGHAN/ESPEN/ESPR/CSPEN Working Group on Pediatric Parenteral Nutrition. (2018). ESPGHAN/ESPEN/ESPR/CSPEN guidelines on pediatric parenteral nutrition: Carbohydrates. Clinical Nutrition, 37(6 Pt B), 2337–2343.",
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
        "Anderson, C. C., Kapoor, S., & Mark, T. E. (Eds.). (2024). The Harriet Lane handbook: A manual for pediatric house officers (23rd ed.). Elsevier.",
      year: 2024,
    },
    {
      citation:
        "Exela Pharma Sciences, LLC. (2026, August 26). Sodium bicarbonate injection, solution [Prescribing information; 4,2%, 7,5% ve 8,4% konsantrasyonları; 84 mg NaHCO₃ = 1 mEq Na⁺ ve 1 mEq HCO₃⁻]. DailyMed, U.S. National Library of Medicine.",
      year: 2026,
      url: "https://dailymed.nlm.nih.gov/dailymed/drugInfo.cfm?setid=f8806ec3-a1c0-47a9-9660-2628dca4623e",
      urlLabel: "DailyMed (FDA Etiket)",
      accessedDate: "20.12.2026",
    },
    {
      citation:
        "United States Pharmacopeia. (n.d.). Dextrose [USP–NF monograph; dekstroz monohidrat MA 198,17 g/mol, susuz MA 180,16 g/mol].",
      url: "https://doi.usp.org/USPNF/USPNF_M24180_06_01.html",
      urlLabel: "USP–NF",
      accessedDate: "19.12.2026",
    },
    {
      citation:
        "National Center for Biotechnology Information. (n.d.). PubChem compound summary for CID 22814120, glucose monohydrate (C₆H₁₄O₇; MA 198,17 g/mol). U.S. National Library of Medicine.",
      url: "https://pubchem.ncbi.nlm.nih.gov/compound/22814120",
      urlLabel: "PubChem (MW 198,17)",
      accessedDate: "20.12.2026",
    },
    {
      citation:
        "Türkiye İlaç ve Tıbbi Cihaz Kurumu. (2019). POTASYUM KLORÜR 75 mg/1 mL enjeksiyonluk çözelti [Kısa ürün bilgisi (KÜB)]. Drogsan, Ruhsat 161/87, onay: 06.12.2019 (10 mL = 10 mEq K⁺; 1 mEq/mL).",
      year: 2019,
      url: "https://titck.gov.tr/storage/Archive/2019/kubKtAttachments/Potasyum%20Klor%C3%BCr%2075%20mg1%20ml%20enjeksiyonluk%20%C3%A7%C3%B6zelti%20-k%C3%BCb.pdf_bab43ee6-8b24-4632-99c5-4b308b9aefb5.pdf",
      urlLabel: "TİTCK KÜB (PDF)",
      accessedDate: "19.12.2026",
    },
    {
      citation:
        "Türkiye İlaç ve Tıbbi Cihaz Kurumu. (2019). POLİFLEKS %0,9 İZOTONİK SODYUM KLORÜR I.V. infüzyon için çözelti [Kısa ürün bilgisi (KÜB)]. Polifarma, Ruhsat 200/44, onay: 04.10.2019 (Na 154 mEq/L).",
      year: 2019,
      url: "https://titck.gov.tr/storage/Archive/2019/kubKtAttachments/uygun-k%C3%BCb.pdf_8ee59987-3d27-4fbe-9681-391a744e0c5e.pdf",
      urlLabel: "TİTCK KÜB (PDF)",
      accessedDate: "19.12.2026",
    },
    {
      citation:
        "Türkiye İlaç ve Tıbbi Cihaz Kurumu. (2024). PRO-FLEKS %5 DEKSTROZ ÇÖZELTİSİ [Kısa ürün bilgisi (KÜB)]. Çetinkaya, Ruhsat 2014/571, onay: 20.02.2024 (susuz dekstroz 50 g/L).",
      year: 2024,
      url: "https://titck.gov.tr/storage/Archive/2024/kubKtAttachments/Ek5TemizProFleks5DekstrozzeltisiKB_ad2cf6a8-d268-4c30-b23c-2afed20b4795.pdf",
      urlLabel: "TİTCK KÜB (PDF)",
      accessedDate: "19.12.2026",
    },
    {
      citation:
        "B. Braun Medikal Dış Ticaret A.Ş. Enjeksiyonluk Potasyum Fosfat (Kaliphos, 20 mL ampul) [Kullanma talimatı / KÜB özeti]. (1,394 g K₂HPO₄ + 0,544 g KH₂PO₄ / 20 mL; 1 mL = 1 mmol K⁺ ve 0,6 mmol PO₄; teorik 1.600 mOsm/L).",
      url: "https://pdf.ilacprospektusu.com/1309-enjeksiyonluk-potasyum-fosfat-20ml-kt.pdf",
      urlLabel: "Kaliphos KT (PDF)",
      accessedDate: "21.12.2026",
    },
    {
      citation:
        "Royal Children's Hospital Melbourne. Hypophosphataemia [Clinical practice guideline]. (Pediatrik IV fosfat sınırları: en fazla 2 mmol/kg/gün, en fazla 70 mmol/gün, en fazla 0,2 mmol/kg/sa).",
      url: "https://www.rch.org.au/clinicalguide/guideline_index/Hypophosphataemia/",
      urlLabel: "RCH Fosfat Kılavuzu",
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

      const bagMl = BAG_FIELD_IDS.reduce((sum, id) => sum + ((canonical[id] as number | null) ?? 0), 0);
      const totalDailyMl = bagMl + otherFluids;
      if (totalDailyMl > FLUID_CHECK_MAX_DAILY_ML + 1e-9) {
        return {
          formError: `Toplam günlük sıvı (mayi + ayrı sıvı = ${formatTrClean(totalDailyMl, 1)} mL), en fazla 4.000 mL sınırını aşmaktadır. Hesaplama güvenlik gereği engellendi.`,
        };
      }

      if (bagMl <= 0) {
        return { incomplete: "Mayi bileşenlerini girin." };
      }

      return null;
    }),
  compute: (canonical) => {
    const weightKg = canonical.weight as number;
    const method = canonical.fluidMethod as FluidTargetMethod;
    const fluidPerM2 = (canonical.fluidPerM2 as number | null) ?? null;
    const fluidPerKg = (canonical.fluidPerKg as number | null) ?? null;
    const otherFluidsMl = (canonical.otherFluids as number | null) ?? 0;
    const infusionHours = canonical.infusionHours as number;
    const na09Ml = (canonical.na09 as number | null) ?? 0;
    const na3Ml = (canonical.na3 as number | null) ?? 0;
    const bicarb42Ml = (canonical.bicarb42 as number | null) ?? 0;
    const bicarb84Ml = (canonical.bicarb84 as number | null) ?? 0;
    const kVolumeMl = (canonical.kVolume as number | null) ?? 0;
    const kpo4Ml = (canonical.kpo4Volume as number | null) ?? 0;
    const dex5Ml = (canonical.dex5 as number | null) ?? 0;
    const dex10Ml = (canonical.dex10 as number | null) ?? 0;
    const dex20Ml = (canonical.dex20 as number | null) ?? 0;
    const dex30Ml = (canonical.dex30 as number | null) ?? 0;
    const dex50Ml = (canonical.dex50 as number | null) ?? 0;
    const otherKDailyMeq = (canonical.otherKDaily as number | null) ?? null;
    const otherKRateMeqH = (canonical.otherKRate as number | null) ?? null;

    const res = evaluateFluidCheck({
      weightKg,
      method,
      fluidPerM2,
      fluidPerKg,
      otherFluidsMl,
      infusionHours,
      na09Ml,
      na3Ml,
      bicarb42Ml,
      bicarb84Ml,
      kVolumeMl,
      kpo4Ml,
      dex5Ml,
      dex10Ml,
      dex20Ml,
      dex30Ml,
      dex50Ml,
      otherKDailyMeq,
      otherKRateMeqH,
    });

    const weightText = formatTrClean(weightKg, 2);
    const hoursText = formatTrClean(infusionHours, 1);
    const bagText = formatTrClean(res.bagVolumeMl, 0);
    const targetText = formatTrClean(res.targetMl, 0);
    const otherText = formatTrClean(otherFluidsMl, 0);
    const totalText = formatTrClean(res.totalDailyMl, 0);
    const remainingText = formatTrClean(res.remainingCapMl, 0);
    const rateText = formatTrFixed(res.infusionRateMlH, 1);
    const naConcText = formatTrFixed(res.naConcMeqL, 1);
    const kConcText = formatTrFixed(res.kConcMeqL, 1);
    const kRateKgText = formatTrFixed(res.bagKRatePerKgMeqKgH, 2);
    const kDailyKgText = formatTrFixed(res.bagKDailyPerKgMeqKgDay, 1);
    const dexPctText = formatTrFixed(res.dextrosePct, 1);
    const gihInfText = formatTrFixed(res.infusionGihMgKgMin, 1);
    const gihAvgText = formatTrFixed(res.avg24hGihMgKgMin, 1);
    const osmText = formatTrFixed(res.osmolarityMosmL, 0);
    const isShortInfusion = infusionHours < 24 - 1e-9;

    const nearestRefText = res.nearestNaRef
      ? `${res.nearestNaRef.label} ${formatTrClean(res.nearestNaRef.concentrationMeqL, 1)} mEq/L`
      : "Sodyum içermez";

    // Klinik güvenlik uyarıları (§5A.8 — uyarı yorgunluğu azaltılmış)
    const warnings: ClinicalWarning[] = [];

    if (res.kLimits.daily.status === "exceeded") {
      const val = res.kLimits.daily.combinedValue ?? res.kLimits.daily.bagValue;
      warnings.push({
        id: "k_daily_limit_exceeded",
        severity: "critical",
        title: "Günlük potasyum limiti aşıldı (> 4 mEq/kg/gün)",
        message: `Hesaplanan günlük K dozu ${formatTrFixed(val, 1)} mEq/kg/gün (referans üst sınır: ${formatTrClean(POTASSIUM_LIMITS.maxDailyMeqPerKg, 1)} mEq/kg/gün).`,
        includeInCopy: true,
      });
    }
    if (res.kLimits.weightRate.status === "exceeded") {
      const val = res.kLimits.weightRate.combinedValue ?? res.kLimits.weightRate.bagValue;
      warnings.push({
        id: "k_weight_rate_exceeded",
        severity: "critical",
        title: "Kilo bazlı potasyum hız limiti aşıldı (> 0,2 mEq/kg/sa)",
        message: `Hesaplanan K infüzyon hızı ${formatTrFixed(val, 2)} mEq/kg/sa (referans üst sınır: ${formatTrClean(POTASSIUM_LIMITS.maxWeightRateMeqPerKgH, 2)} mEq/kg/sa).`,
        includeInCopy: true,
      });
    }
    if (res.kLimits.absRate.status === "exceeded") {
      const val = res.kLimits.absRate.combinedValue ?? res.kLimits.absRate.bagValue;
      warnings.push({
        id: "k_abs_rate_exceeded",
        severity: "critical",
        title: "Mutlak potasyum hız limiti aşıldı (> 10 mEq/sa)",
        message: `Hesaplanan mutlak K infüzyon hızı ${formatTrFixed(val, 1)} mEq/sa (referans üst sınır: ${formatTrClean(POTASSIUM_LIMITS.maxAbsRateMeqPerH, 1)} mEq/sa).`,
        includeInCopy: true,
      });
    }
    if (res.vascularAccess.overall === "incompatible") {
      warnings.push({
        id: "vascular_incompatible_dextrose",
        severity: "critical",
        title: "Damar yolu uyumu: Uyumsuz (Dekstroz > %22,5)",
        message: `Dekstroz derişimi %${dexPctText} olup standart eşik üstündedir (> %22,5); hazırlanmadan önce bileşim ve damar yolu yeniden doğrulanmalıdır.`,
        includeInCopy: true,
      });
    } else if (res.vascularAccess.overall === "central") {
      const reasons: string[] = [];
      if (res.vascularAccess.dextrose === "central") reasons.push(`Dekstroz %${dexPctText} (> %12,5)`);
      if (res.vascularAccess.osmolarity === "central") reasons.push(`Ozmolarite ~${osmText} mOsm/L (> 900)`);
      if (res.vascularAccess.potassium === "central") reasons.push(`K ${kConcText} mEq/L (> 40)`);
      warnings.push({
        id: "vascular_central_required",
        severity: "warning",
        title: "Santral damar yolu gerektirir",
        message: `Periferik ven eşiği aşıldı (${reasons.join(", ")}). Santral venöz erişim ve uygun monitörizasyon değerlendirilmelidir.`,
        includeInCopy: true,
      });
    }
    if (res.hasAnyK) {
      warnings.push({
        id: "urine_output_required",
        severity: "warning",
        title: "İdrar çıkışı doğrulaması zorunludur (potasyumlu mayi)",
        message:
          "Bu mayi potasyum içermektedir. Hastanın yeterli idrar çıkışı (≥ 1 mL/kg/sa) ve böbrek fonksiyonları doğrulanmadan potasyumlu infüzyon başlatılmamalıdır.",
        includeInCopy: true,
      });
    }
    if (res.totalDailyMl > MAINTENANCE_ADULT_CAP_ML + 1e-9) {
      warnings.push({
        id: "maintenance_adult_cap",
        severity: "warning",
        title: "Erişkin idame tavanı (> 2.400 mL/24 sa) aşıldı",
        message: `Toplam günlük sıvı (${totalText} mL) rutin erişkin idame tavanı olan 2.400 mL/24 sa (100 mL/sa) üzerindedir; klinik endikasyonla (ör. defisit/kayıp replasmanı) doğrulanmalıdır.`,
      });
    }
    if (res.po4Limits.dailyPerKg.exceeded) {
      warnings.push({
        id: "po4_daily_limit_exceeded",
        severity: "critical",
        title: "Günlük fosfat limiti aşıldı (> 2 mmol/kg/gün)",
        message: `Hesaplanan günlük PO₄ dozu ${formatTrFixed(res.po4DailyPerKgMmolKgDay, 2)} mmol/kg/gün (referans üst sınır: ${formatTrClean(PHOSPHATE_LIMITS.maxDailyMmolPerKg, 1)} mmol/kg/gün).`,
        includeInCopy: true,
      });
    }
    if (res.po4Limits.dailyAbs.exceeded) {
      warnings.push({
        id: "po4_abs_daily_limit_exceeded",
        severity: "critical",
        title: "Mutlak günlük fosfat limiti aşıldı (> 70 mmol/gün)",
        message: `Hesaplanan toplam PO₄ ${formatTrClean(res.po4Mmol, 1)} mmol (referans üst sınır: ${formatTrClean(PHOSPHATE_LIMITS.maxDailyAbsMmol, 0)} mmol/gün).`,
        includeInCopy: true,
      });
    }
    if (res.po4Limits.weightRate.exceeded) {
      warnings.push({
        id: "po4_weight_rate_exceeded",
        severity: "critical",
        title: "Fosfat infüzyon hız limiti aşıldı (> 0,2 mmol/kg/sa)",
        message: `Hesaplanan PO₄ infüzyon hızı ${formatTrFixed(res.po4RatePerKgMmolKgH, 2)} mmol/kg/sa (referans üst sınır: ${formatTrClean(PHOSPHATE_LIMITS.maxWeightRateMmolPerKgH, 2)} mmol/kg/sa).`,
        includeInCopy: true,
      });
    }

    if (res.hasVolumeMismatch) {
      warnings.push({
        id: "volume_mismatch",
        severity: "warning",
        title: res.otherFluidsReachedTarget
          ? "Ayrı verilen sıvı günlük hedefe ulaştı/aştı"
          : `Hedef günlük sıvıdan fark (${formatSignedTr(res.deltaMl, 1)} mL)`,
        message: res.otherFluidsReachedTarget
          ? `Ayrı verilen sıvı (${otherText} mL) hedef günlük sıvıya (${targetText} mL) ulaştığı veya aştığı için mayi ile toplam ${totalText} mL olmaktadır.`
          : `Toplam günlük sıvı (${totalText} mL), hedeflenen ${targetText} mL değerinden ${formatSignedTr(res.deltaMl, 1)} mL farklıdır. Sonuçlar bilgilendirme amaçlı gösterilmektedir.`,
      });
    }
    if (res.hasAnyK && res.hasMissingOtherK) {
      warnings.push({
        id: "other_k_missing",
        severity: "warning",
        title: "Ayrı sıvı potasyum verisi eksik",
        message:
          "Ayrı verilen diğer sıvılar girildiğinden, birleşik potasyum limit değerlendirmesi için ayrı sıvı günlük K ve en yüksek ek K hızı alanları doldurulmalıdır (yoksa 0 girin).",
      });
    }

    // Yorum metnine taşınan sabit hatırlatmalar (§5A.8 & §5A.6)
    const interpretationNotes: string[] = [];
    if (res.hco3Meq > 0) {
      interpretationNotes.push(
        "NaHCO₃ girilmiştir; kimyasal geçimsizlik, pH değişimi ve çökelme riski değerlendirilmemiştir."
      );
    }
    if (res.hasAnyPo4) {
      interpretationNotes.push(
        "Potasyum fosfat (Kaliphos) girilmiştir; kalsiyum ve magnezyum içeren çözeltilerle çökelme riski nedeniyle aynı hattan verilmemelidir ve serum fosfor, kalsiyum ile potasyum düzeyleri yakından izlenmelidir."
      );
    }
    if (otherFluidsMl > 0) {
      interpretationNotes.push("Ayrı verilen sıvıların Na, glukoz ve ozmolaritesi hesaba dahil değildir.");
    }
    if (res.bsaCapped) {
      interpretationNotes.push(
        `Costeff VYA (${formatTrFixed(res.rawBsaM2, 2)} m²) güvenlik tavanı gereği 2 m² olarak sınırlandırıldı.`
      );
    }
    if (res.targetCapped) {
      interpretationNotes.push(
        `Ham günlük sıvı hedefi (${formatTrClean(res.rawTargetMl, 0)} mL) 4.000 mL tavanıyla sınırlandırıldı.`
      );
    }
    interpretationNotes.push(
      "Damar yolu sınıflaması klasik eşiklere dayanan karar destek göstergesidir; tek başına damar yolu önerisi değildir."
    );
    interpretationNotes.push(
      "28 gün altı yenidoğanlarda yenidoğan sıvı protokolü esas alınmalıdır. Bu araç yalnızca bileşim ve referans limit kontrolüdür; serum elektrolitleri, böbrek fonksiyonu, idrar çıkışı ve geçimlilik ayrıca doğrulanmalıdır."
    );

    const kLimitRows = (
      [
        ["Günlük K dozu", res.kLimits.daily, "mEq/kg/gün", 1],
        ["Kilo bazlı K hızı", res.kLimits.weightRate, "mEq/kg/sa", 2],
        ["Mutlak K hızı", res.kLimits.absRate, "mEq/sa", 1],
      ] as const
    ).map(([label, check, unit, dec]) => {
      const valueText =
        check.combinedValue !== null
          ? `${formatTrFixed(check.combinedValue, dec)} ${unit}`
          : `${formatTrFixed(check.bagValue, dec)} ${unit} (yalnız mayi)`;
      return [label, `${formatTrClean(check.limit, 2)} ${unit}`, valueText, potassiumStatusLabel(check.status)];
    });

    const tables: OutputTable[] = [
      {
        caption: "Toplam günlük sıvı sınırı",
        columns: ["Ölçüt", "Değer"],
        rows: [
          ["Hedef günlük sıvı", `${targetText} mL`],
          ["Mayi hacmi", `${bagText} mL`],
          ["Mayi infüzyon hızı", `${rateText} mL/sa (${hoursText} sa)`],
          ["Ayrı verilen sıvı", `${otherText} mL`],
          ["Toplam / 4.000 mL (kalan pay)", `${totalText} / 4.000 mL (${remainingText} mL)`],
          ["Hedefle fark", `${formatSignedTr(res.deltaMl, 1)} mL`],
        ],
      },
      {
        caption: "Sodyum özeti (yalnız mayi içi)",
        columns: ["Ölçüt", "Değer"],
        rows: [
          ["Toplam Na (mEq)", `${formatTrFixed(res.naMeq, 1)} mEq`],
          ["Na konsantrasyonu (mEq/L)", `${naConcText} mEq/L`],
          [
            "En yakın referans solüsyon ve fark",
            res.nearestNaRef
              ? `${nearestRefText} (${formatSignedFixedTr(res.nearestNaRef.diffMeqL, 1)})`
              : "Sodyum içermez",
          ],
        ],
      },
    ];

    if (res.hasAnyK) {
      tables.push({
        caption: "Potasyum referans limitleri",
        columns: ["Referans limit", "Üst sınır", "Hesaplanan", "Durum"],
        rows: kLimitRows,
      });
    }

    if (res.hasAnyPo4) {
      tables.push({
        caption: "Fosfat özeti ve referans limitleri (yalnız mayi içi)",
        columns: ["Ölçüt", "Referans üst sınır", "Hesaplanan", "Durum"],
        rows: [
          [
            "Toplam fosfat (günlük sınır)",
            `≤ ${formatTrClean(PHOSPHATE_LIMITS.maxDailyAbsMmol, 0)} mmol/gün`,
            `${formatTrClean(res.po4Mmol, 1)} mmol (${formatTrFixed(res.po4ConcMmolL, 1)} mmol/L)`,
            res.po4Limits.dailyAbs.exceeded ? "Aşıyor" : "Sınır içinde",
          ],
          [
            "Günlük fosfat dozu",
            `≤ ${formatTrClean(PHOSPHATE_LIMITS.maxDailyMmolPerKg, 1)} mmol/kg/gün`,
            `${formatTrFixed(res.po4DailyPerKgMmolKgDay, 2)} mmol/kg/gün`,
            res.po4Limits.dailyPerKg.exceeded ? "Aşıyor" : "Sınır içinde",
          ],
          [
            "Fosfat infüzyon hızı",
            `≤ ${formatTrClean(PHOSPHATE_LIMITS.maxWeightRateMmolPerKgH, 2)} mmol/kg/sa`,
            `${formatTrFixed(res.po4RatePerKgMmolKgH, 2)} mmol/kg/sa`,
            res.po4Limits.weightRate.exceeded ? "Aşıyor" : "Sınır içinde",
          ],
        ],
      });
    }

    tables.push({
      caption: "Damar yolu uyumu",
      columns: ["Ölçüt", "Değer", "Sınıf"],
      rows: [
        ["Dekstroz %", `%${dexPctText}`, vascularAccessLabel(res.vascularAccess.dextrose)],
        ["Tahmini ozmolarite", `~${osmText} mOsm/L`, vascularAccessLabel(res.vascularAccess.osmolarity)],
        ["K konsantrasyonu", `${kConcText} mEq/L`, vascularAccessLabel(res.vascularAccess.potassium)],
        ["Sonuç", "En kötü sınıf", vascularAccessLabel(res.vascularAccess.overall)],
      ],
    });

    // HBYS / Epikriz özeti (§5A.9)
    const gihHeaderText = isShortInfusion
      ? `GİH ${gihInfText} mg/kg/dk (24 sa ort. ${gihAvgText})`
      : `GİH ${gihInfText} mg/kg/dk`;

    const summaryLines: string[] = [
      `Mayi Kontrolü (${weightText} kg, ${bagText} mL / ${hoursText} sa, ${rateText} mL/sa, ${gihHeaderText}, %${dexPctText} Dekstroz, ~${osmText} mOsm/L) — Bileşenler:`,
    ];

    const naParts: string[] = [];
    if (na09Ml > 0) naParts.push(`%0,9 NaCl ${formatTrClean(na09Ml, 1)} mL`);
    if (na3Ml > 0) naParts.push(`%3 NaCl ${formatTrClean(na3Ml, 1)} mL`);
    if (naParts.length > 0) {
      summaryLines.push(`Na: ${naParts.join(" + ")} (${naConcText} mEq/L)`);
    } else if (res.naMeq > 0) {
      summaryLines.push(`Na: ${naConcText} mEq/L (NaHCO₃ kaynaklı)`);
    }

    const bicarbParts: string[] = [];
    if (bicarb42Ml > 0) bicarbParts.push(`%4,2 NaHCO₃ ${formatTrClean(bicarb42Ml, 1)} mL`);
    if (bicarb84Ml > 0) bicarbParts.push(`%8,4 NaHCO₃ ${formatTrClean(bicarb84Ml, 1)} mL`);
    if (bicarbParts.length > 0) {
      summaryLines.push(`NaHCO₃: ${bicarbParts.join(" + ")} (${formatTrClean(res.hco3Meq, 1)} mEq)`);
    }

    const kParts: string[] = [];
    if (kVolumeMl > 0) kParts.push(`KCl %7,5 (1 mEq/mL) ${formatTrClean(kVolumeMl, 1)} mL`);
    if (kpo4Ml > 0)
      kParts.push(`Potasyum Fosfat / Kaliphos (1 mEq K⁺, 0,6 mmol PO₄/mL) ${formatTrClean(kpo4Ml, 1)} mL`);
    if (kParts.length > 0) {
      const po4Tag = res.hasAnyPo4
        ? `, PO₄ ${formatTrClean(res.po4Mmol, 1)} mmol (${formatTrFixed(res.po4DailyPerKgMmolKgDay, 2)} mmol/kg/gün)`
        : "";
      summaryLines.push(`K: ${kParts.join(" + ")} (${kConcText} mEq/L${po4Tag})`);
    }

    const dexParts: string[] = [];
    if (dex5Ml > 0) dexParts.push(`%5 Dekstroz ${formatTrClean(dex5Ml, 1)} mL`);
    if (dex10Ml > 0) dexParts.push(`%10 Dekstroz ${formatTrClean(dex10Ml, 1)} mL`);
    if (dex20Ml > 0) dexParts.push(`%20 Dekstroz ${formatTrClean(dex20Ml, 1)} mL`);
    if (dex30Ml > 0) dexParts.push(`%30 Dekstroz ${formatTrClean(dex30Ml, 1)} mL`);
    if (dex50Ml > 0) dexParts.push(`%50 Dekstroz ${formatTrClean(dex50Ml, 1)} mL`);
    if (dexParts.length > 0) {
      summaryLines.push(`Glukoz: ${dexParts.join(" + ")} (${formatTrClean(res.glucoseG, 1)} g)`);
    }

    if (otherFluidsMl > 0) {
      summaryLines.push(`Ayrı sıvı: ${otherText} mL/24 sa (Na, glukoz ve ozmolarite hesaba dahil değildir)`);
    }

    const methodLabel =
      method === "holliday_segar"
        ? `Holliday-Segar(${weightText} kg)`
        : method === "bsa"
          ? `VYA ${formatTrFixed(res.effectiveBsaM2, 2)} m² × ${formatTrClean(fluidPerM2 ?? 1500, 0)} mL/m²/gün`
          : `${weightText} kg × ${formatTrClean(fluidPerKg ?? 100, 0)} mL/kg/gün`;

    const hasExceededKLimit =
      res.kLimits.daily.status === "exceeded" ||
      res.kLimits.weightRate.status === "exceeded" ||
      res.kLimits.absRate.status === "exceeded";

    const metrics: OutputMetric[] = [
      {
        id: "infusion_rate",
        label: "Mayi İnfüzyon Hızı",
        valueText: rateText,
        unit: "mL/sa",
        sublabel: `${bagText} mL / ${hoursText} sa · Hedef ${targetText} mL (${formatSignedTr(res.deltaMl, 0)} mL)`,
        primary: true,
        tone: res.hasVolumeMismatch ? "warning" : "info",
      },
      {
        id: "gih",
        label: "Glukoz İnfüzyon Hızı (GİH)",
        valueText: gihInfText,
        unit: "mg/kg/dk",
        sublabel: isShortInfusion
          ? `24 sa ort. ${gihAvgText} · %${dexPctText} Dekstroz`
          : `%${dexPctText} Dekstroz (${formatTrClean(res.glucoseG, 1)} g)`,
        primary: true,
        tone:
          res.vascularAccess.dextrose === "incompatible"
            ? "critical"
            : res.vascularAccess.dextrose === "central"
              ? "warning"
              : "info",
      },
      {
        id: "osmolarity_access",
        label: "Ozmolarite ve Damar Yolu",
        valueText: `~${osmText}`,
        unit: "mOsm/L",
        sublabel: `Damar yolu uyumu: ${vascularAccessLabel(res.vascularAccess.overall)}`,
        tone: vascularAccessTone(res.vascularAccess.overall),
      },
      {
        id: "na_k_load",
        label: "Sodyum / Potasyum",
        valueText: `${naConcText} / ${kConcText}`,
        unit: "mEq/L",
        sublabel: res.hasAnyK
          ? `K: ${kDailyKgText} mEq/kg/gün · ${kRateKgText} mEq/kg/sa`
          : "Potasyum eklenmedi",
        tone: hasExceededKLimit ? "critical" : res.vascularAccess.potassium === "central" ? "warning" : "info",
      },
    ];

    return {
      metrics,
      interpretation: {
        title: `Damar yolu uyumu: ${vascularAccessLabel(res.vascularAccess.overall)}`,
        text: interpretationNotes.join(" "),
        tone: vascularAccessTone(res.vascularAccess.overall),
      },
      sourceNote: "Kaynak: Holliday-Segar (1957) · RCH · ESPGHAN/ASPEN (2014–2018) · INS (2024)",
      tables,
      warnings,
      steps: [
        {
          label: "Adım 1 — Hedef Günlük Sıvı",
          expression: methodLabel,
          resultText: `${targetText} mL/24 sa`,
        },
        {
          label: "Adım 2 — Toplam Hacim ve İnfüzyon Hızı",
          expression: `Mayi ${bagText} mL ÷ ${hoursText} sa (toplam ${totalText} / 4.000 mL)`,
          resultText: `${rateText} mL/sa`,
        },
        {
          label: "Adım 3 — Sodyum ve Bikarbonat",
          expression: `Na = ${formatTrFixed(res.naMeq, 1)} mEq × 1.000 ÷ ${bagText} mL (HCO₃: ${formatTrClean(res.hco3Meq, 1)} mEq)`,
          resultText: `${naConcText} mEq/L`,
        },
        {
          label: "Adım 4 — Potasyum, Fosfat ve Hızlar",
          expression: res.hasAnyPo4
            ? `K = ${formatTrClean(res.kclKMeq, 1)} (KCl) + ${formatTrClean(res.kpo4KMeq, 1)} (KPO₄) = ${formatTrClean(res.bagKMeq, 1)} mEq ÷ ${hoursText} sa ÷ ${weightText} kg · PO₄ = ${formatTrClean(res.po4Mmol, 1)} mmol`
            : `K = ${formatTrClean(res.bagKMeq, 1)} mEq ÷ ${hoursText} sa ÷ ${weightText} kg`,
          resultText: res.hasAnyPo4
            ? `${kConcText} mEq/L · ${kRateKgText} mEq/kg/sa · ${kDailyKgText} mEq/kg/gün · PO₄ ${formatTrFixed(res.po4DailyPerKgMmolKgDay, 2)} mmol/kg/gün`
            : `${kConcText} mEq/L · ${kRateKgText} mEq/kg/sa · ${kDailyKgText} mEq/kg/gün`,
        },
        {
          label: "Adım 5 — Glukoz, GİH ve Ozmolarite",
          expression: res.hasAnyPo4
            ? `Glukoz = ${formatTrClean(res.glucoseG, 1)} g; [2 × (${formatTrFixed(res.naMeq, 1)} + ${formatTrClean(res.kclKMeq, 1)}) + ${formatTrClean(res.kpo4KMeq, 1)} + ${formatTrClean(res.po4Mmol, 1)} + (${formatTrClean(res.glucoseG, 1)} × 1.000 ÷ 180,16)] × 1.000 ÷ ${bagText}`
            : `Glukoz = ${formatTrClean(res.glucoseG, 1)} g; [2 × (${formatTrFixed(res.naMeq, 1)} + ${formatTrClean(res.bagKMeq, 1)}) + (${formatTrClean(res.glucoseG, 1)} × 1.000 ÷ 180,16)] × 1.000 ÷ ${bagText}`,
          resultText: isShortInfusion
            ? `%${dexPctText} · GİH ${gihInfText} (24 sa ort. ${gihAvgText}) mg/kg/dk · ~${osmText} mOsm/L`
            : `%${dexPctText} · GİH ${gihInfText} mg/kg/dk · ~${osmText} mOsm/L`,
        },
      ],
      summaryLine: summaryLines.join("\n"),
    };
  },
};
