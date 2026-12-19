import {
  FLUID_CHECK_MAX_DAILY_ML,
  POTASSIUM_LIMITS,
  evaluateFluidCheck,
  type FluidTargetMethod,
  type PotassiumLimitStatus,
  type VascularAccessClass,
} from "../formulas/fluidCheck";
import type { CalculatorDefinition, ClinicalWarning, OutputTable, RawInputValues } from "../types";
import { WEIGHT_UNITS, formatTrClean, formatTrFixed, parseDecimalInput } from "../units";
import { validateInputs } from "../validate";

const BAG_FIELD_IDS = [
  "na09",
  "na3",
  "bicarb42",
  "bicarb84",
  "kVolume",
  "dex5",
  "dex10",
  "dex20",
  "dex30",
  "dex50",
] as const;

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
    kind: "segmented",
    id: "fluidMethod",
    label: "Hedef sıvı yöntemi",
    required: true,
    defaultValue: "holliday_segar",
    options: [
      { value: "holliday_segar", label: "Holliday-Segar" },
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
    id: "otherFluids",
    label: "Ayrı verilen diğer sıvılar",
    required: false,
    placeholder: "0",
    hint: "İsteğe bağlı; toplam 4.000 mL sınırına eklenir (≥ 0 mL/24 sa)",
    canonicalUnit: "mL/24 sa",
    hardMin: 0,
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
  },
  {
    kind: "number",
    id: "na3",
    label: "%3 NaCl (513 mEq/L)",
    required: false,
    placeholder: "0",
    canonicalUnit: "mL",
    hardMin: 0,
  },
  {
    kind: "number",
    id: "bicarb42",
    label: "%4,2 NaHCO₃ (0,5 mEq/mL)",
    required: false,
    placeholder: "0",
    canonicalUnit: "mL",
    hardMin: 0,
  },
  {
    kind: "number",
    id: "bicarb84",
    label: "%8,4 NaHCO₃ (1 mEq/mL)",
    required: false,
    placeholder: "0",
    canonicalUnit: "mL",
    hardMin: 0,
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
  },
  {
    kind: "number",
    id: "dex5",
    label: "%5 Dekstroz",
    required: false,
    placeholder: "0",
    canonicalUnit: "mL",
    hardMin: 0,
  },
  {
    kind: "number",
    id: "dex10",
    label: "%10 Dekstroz",
    required: false,
    placeholder: "0",
    canonicalUnit: "mL",
    hardMin: 0,
  },
  {
    kind: "number",
    id: "dex20",
    label: "%20 Dekstroz",
    required: false,
    placeholder: "0",
    canonicalUnit: "mL",
    hardMin: 0,
  },
  {
    kind: "number",
    id: "dex30",
    label: "%30 Dekstroz",
    required: false,
    placeholder: "0",
    canonicalUnit: "mL",
    hardMin: 0,
  },
  {
    kind: "number",
    id: "dex50",
    label: "%50 Dekstroz",
    required: false,
    placeholder: "0",
    canonicalUnit: "mL",
    hardMin: 0,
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
  code: "SIVI-03",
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
    "Mayi hacmi = girilen 10 solüsyonun toplamı (mL); toplam günlük sıvı = mayi + ayrı sıvı (≤ 4.000 mL sert sınır).",
    "Na (mEq) = (%0,9 NaCl × 0,154) + (%3 NaCl × 0,513) + (%4,2 NaHCO₃ × 0,5) + (%8,4 NaHCO₃ × 1); HCO₃ (mEq) = (%4,2 NaHCO₃ × 0,5) + (%8,4 NaHCO₃ × 1).",
    "K (mEq) = KCl %7,5 × 1; hız = K ÷ infüzyon süresi; kilo hızı = hız ÷ W; günlük doz = K ÷ W. Sabit limitler: 4 mEq/kg/gün, 0,2 mEq/kg/sa, 10 mEq/sa.",
    "Glukoz (g) = %5×0,05 + %10×0,10 + %20×0,20 + %30×0,30 + %50×0,50; Dekstroz % = Glukoz × 100 ÷ mayi; İnfüzyon GİH (mg/kg/dk) = Glukoz × 1.000 ÷ (W × süre × 60); 24 sa ortalama GİH = Glukoz × 1.000 ÷ (W × 1.440).",
    "Tahmini ozmolarite (mOsm/L) = [2 × (Na + K) + (Glukoz × 1.000 ÷ 198,17)] × 1.000 ÷ mayi (dekstroz monohidrat MA 198,17 g/mol; elektrolitler tam ayrışmış kabul edilir).",
  ],
  validityAndLimits: [
    "Bu araç yalnızca hazırlanan mayinin bileşim ve referans limit kontrolüdür; reçete üreteci, doz önerisi veya klinik onay aracı değildir.",
    "28 gün altı yenidoğanlarda yenidoğan sıvı protokolü esas alınmalıdır.",
    "KCl ampul gücü varsayılan olarak %7,5 (1 mEq/mL) kabul edilmiştir; hazırlık öncesi kullanılan gerçek ampul konsantrasyonu doğrulanmalıdır.",
    "Sodyum, glukoz ve tahmini ozmolarite yalnızca girilen mayi içi bileşenlerden hesaplanır; ayrı verilen sıvılar bu değerlere dahil değildir.",
    "NaHCO₃ eklendiğinde kimyasal geçimsizlik, pH ve çökelme riski değerlendirilmemiştir; serum elektrolitleri, böbrek fonksiyonu, idrar çıkışı ve damar yolu geçimliliği ayrıca doğrulanmalıdır.",
    "Damar yolu uyum sınıflaması (Periferik / Santral / Uyumsuz) klasik eşiklere dayanan karar destek göstergesidir; tek başına damar yolu önerisi değildir.",
  ],
  references: [
    {
      citation: "Royal Children's Hospital (RCH) Melbourne. Clinical Practice Guidelines: Hypokalaemia.",
      year: 2024,
      url: "https://www.rch.org.au/clinicalguide/guideline_index/Hypokalaemia/",
    },
    {
      citation: "Royal Children's Hospital (RCH) Melbourne. Paediatric Injectable Guidelines: Potassium Chloride.",
      year: 2024,
    },
    {
      citation:
        "DailyMed (U.S. National Library of Medicine). Sodium Bicarbonate Injection; Dextrose Monohydrate Injection.",
      year: 2024,
      url: "https://dailymed.nlm.nih.gov/",
    },
    {
      citation:
        "Holliday MA, Segar WE. The maintenance need for water in parenteral fluid therapy. Pediatrics. 1957;19(5):823–832.",
      year: 1957,
      pmid: "13431307",
    },
    {
      citation:
        "Costeff H. A simple empirical formula for calculating approximate surface area in children. Arch Dis Child. 1966;41(220):681–683.",
      year: 1966,
      doi: "10.1136/adc.41.220.681",
      pmid: "5927926",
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
    const nearestRefSublabel = res.nearestNaRef
      ? `${res.nearestNaRef.label} (${formatSignedFixedTr(res.nearestNaRef.diffMeqL, 1)} mEq/L)`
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
      `Mayi Kontrolü (${weightText} kg, ${bagText} mL / ${hoursText} sa, ${rateText} mL/sa, ${gihHeaderText}, %${dexPctText} Dekstroz, ~${osmText} mOsm/L) içeren mayi şu bileşenlerle hazırlanmıştır:`,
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

    if (kVolumeMl > 0) {
      summaryLines.push(`K: KCl %7,5 (1 mEq/mL) ${formatTrClean(kVolumeMl, 1)} mL (${kConcText} mEq/L)`);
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

    const dexSublabel = isShortInfusion
      ? `GİH ${gihInfText} mg/kg/dk (24 sa ort. ${gihAvgText}) · ~${osmText} mOsm/L`
      : `GİH ${gihInfText} mg/kg/dk · ~${osmText} mOsm/L`;

    return {
      metrics: [
        {
          id: "infusionRate",
          label: "Mayi İnfüzyon Hızı",
          valueText: rateText,
          unit: "mL/sa",
          sublabel: `Mayi ${bagText} mL / Hedef ${targetText} mL, ${hoursText} sa`,
          primary: true,
          tone: "info",
          copyText: `${rateText} mL/sa`,
        },
        {
          id: "sodiumConc",
          label: "Son Sodyum (Na)",
          valueText: naConcText,
          unit: "mEq/L",
          sublabel: nearestRefSublabel,
          primary: true,
          tone: "info",
          copyText: `${naConcText} mEq/L`,
        },
        {
          id: "potassiumConc",
          label: "Son Potasyum (K)",
          valueText: kConcText,
          unit: "mEq/L",
          sublabel: `${kRateKgText} mEq/kg/sa · ${kDailyKgText} mEq/kg/gün`,
          primary: true,
          tone:
            res.kLimits.daily.status === "exceeded" ||
            res.kLimits.weightRate.status === "exceeded" ||
            res.kLimits.absRate.status === "exceeded"
              ? "critical"
              : "info",
          copyText: `${kConcText} mEq/L`,
        },
        {
          id: "dextroseOsm",
          label: "Dekstroz % ve Ozmolarite",
          valueText: `%${dexPctText}`,
          sublabel: dexSublabel,
          primary: true,
          tone: vascularAccessTone(res.vascularAccess.overall),
          copyText: `%${dexPctText} (~${osmText} mOsm/L)`,
        },
      ],
      interpretation: {
        title: `Damar yolu uyumu: ${vascularAccessLabel(res.vascularAccess.overall)}`,
        text: interpretationNotes.join(" "),
        tone: vascularAccessTone(res.vascularAccess.overall),
      },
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
          label: "Adım 4 — Potasyum ve Hızlar",
          expression: `K = ${formatTrClean(res.bagKMeq, 1)} mEq ÷ ${hoursText} sa ÷ ${weightText} kg`,
          resultText: `${kConcText} mEq/L · ${kRateKgText} mEq/kg/sa · ${kDailyKgText} mEq/kg/gün`,
        },
        {
          label: "Adım 5 — Glukoz, GİH ve Ozmolarite",
          expression: `Glukoz = ${formatTrClean(res.glucoseG, 1)} g; [2 × (${formatTrFixed(res.naMeq, 1)} + ${formatTrClean(res.bagKMeq, 1)}) + (${formatTrClean(res.glucoseG, 1)} × 1.000 ÷ 198,17)] × 1.000 ÷ ${bagText}`,
          resultText: isShortInfusion
            ? `%${dexPctText} · GİH ${gihInfText} (24 sa ort. ${gihAvgText}) mg/kg/dk · ~${osmText} mOsm/L`
            : `%${dexPctText} · GİH ${gihInfText} mg/kg/dk · ~${osmText} mOsm/L`,
        },
      ],
      summaryLine: summaryLines.join("\n"),
    };
  },
};
