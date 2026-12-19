import {
  MAINTENANCE_ADULT_CAP_ML,
  MAINTENANCE_PERIPHERAL_K_MAX_MEQ_L,
  MAINTENANCE_SOLUTIONS,
  POTASSIUM_LIMITS,
  evaluateMaintenanceFluid,
  type MaintenanceKMode,
  type MaintenanceSolutionId,
  type MaintenanceVolumeMethod,
} from "../formulas/fluids";
import type { CalculationStep, CalculatorDefinition, ClinicalWarning, OutputTable } from "../types";
import { WEIGHT_UNITS, formatTrClean, formatTrFixed } from "../units";
import { validateInputs } from "../validate";

const inputs: CalculatorDefinition["inputs"] = [
  {
    kind: "number",
    id: "weight",
    label: "Vücut ağırlığı",
    required: true,
    placeholder: "ör. 15",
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
    id: "volumeMethod",
    label: "Total hacim yöntemi",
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
    hint: "Costeff VYA tavanı 2 m²; sert sınır: > 0 ve ≤ 5.000 mL/m²/gün",
    canonicalUnit: "mL/m²/gün",
    hardMin: 0,
    exclusiveMin: true,
    hardMax: 5000,
    visibleWhen: (raw) => raw.volumeMethod?.raw === "bsa",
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
    visibleWhen: (raw) => raw.volumeMethod?.raw === "kg",
  },
  {
    kind: "select",
    id: "solutionId",
    label: "Mayi içeriği (jenerik ürün)",
    required: true,
    defaultValue: "d5_ns",
    hint: "Hazır potasyum içeren solüsyonların (RL, İzolyte) K⁺ değeri toplama otomatik eklenir.",
    options: MAINTENANCE_SOLUTIONS.map((s) => ({ value: s.id, label: s.label })),
  },
  {
    kind: "segmented",
    id: "kMode",
    label: "Eklenen potasyum (%7,5 KCl)",
    required: true,
    defaultValue: "none",
    hint: "1 mL %7,5 KCl = 1 mEq K⁺. Eklenen KCl baz mayi hacmi üzerine ilave edilir.",
    options: [
      { value: "none", label: "Yok (ekleme)" },
      { value: "meq_l", label: "mEq/L" },
      { value: "cc_kg", label: "cc/kg/gün" },
    ],
  },
  {
    kind: "number",
    id: "kMeqPerL",
    label: "Eklenen KCl konsantrasyonu",
    required: true,
    placeholder: "ör. 20",
    hint: "Sert sınır: > 0 ve ≤ 80 mEq/L (periferik üst sınır ≤ 40 mEq/L)",
    canonicalUnit: "mEq/L",
    hardMin: 0,
    exclusiveMin: true,
    hardMax: 80,
    visibleWhen: (raw) => raw.kMode?.raw === "meq_l",
  },
  {
    kind: "number",
    id: "kCcPerKg",
    label: "Eklenen KCl dozu",
    required: true,
    placeholder: "ör. 2",
    hint: "Sert sınır: > 0 ve ≤ 6 cc/kg/gün (1 cc = 1 mEq; referans üst sınır ≤ 4 mEq/kg/gün)",
    canonicalUnit: "cc/kg/gün",
    hardMin: 0,
    exclusiveMin: true,
    hardMax: 6,
    visibleWhen: (raw) => raw.kMode?.raw === "cc_kg",
  },
];

export const ivMaintenanceFluidTool: CalculatorDefinition = {
  id: "iv_maintenance_fluid",
  code: "SIVI-01",
  title: "İdame Mayi Planlayıcı",
  shortTitle: "İdame Mayi",
  category: "fluids",
  categoryLabel: "Sıvı ve Elektrolit",
  summary:
    "Holliday-Segar, yüzey alanı veya kilo tabanlı günlük idame hacmi, hazır jenerik mayi seçimi, isteğe bağlı KCl ve HBYS order özeti.",
  keywords: [
    "idame",
    "mayi",
    "sıvı",
    "holliday",
    "segar",
    "4-2-1",
    "100-50-20",
    "infüzyon",
    "dekstroz",
    "sf",
    "izotonik",
    "izolyte",
    "ringer",
    "potasyum",
    "kcl",
    "gih",
  ],
  inputs,
  formulaSummary: [
    "Holliday-Segar (100-50-20): ilk 10 kg × 100 + 10–20 kg × 50 + > 20 kg × 20 mL/24 sa.",
    "VYA tabanlı: Costeff VYA (tavan 2 m²) × girilen mL/m²/gün; Kilo tabanlı: W_kg × girilen mL/kg/gün.",
    "Saatlik infüzyon hızı = Günlük mayi hacmi (mL) ÷ 24 sa; Glukoz İnfüzyon Hızı (GİH) = Glukoz (g) × 1000 ÷ (W_kg × 1440).",
    "Potasyum (%7,5 KCl = 1 mEq/mL): hazır solüsyondaki K⁺ + eklenen KCl (mEq/L veya cc/kg/gün); güvenlik limitleri ≤ 4 mEq/kg/gün, ≤ 0,2 mEq/kg/sa, ≤ 10 mEq/sa, periferik ≤ 40 mEq/L.",
  ],
  validityAndLimits: [
    "28 gün–18 yaş arası çocuklarda idame IV sıvı planlaması içindir; 28 gün altı yenidoğanlarda uygulanmaz.",
    "AAP (2018) kılavuzu 28 gün–18 yaş arası çocuklarda hastane kaynaklı hiponatremi riskini azaltmak için izotonik idame solüsyonlarını (%5D + %0,9 NaCl gibi) önerir.",
    "Potasyumlu infüzyon başlatılmadan önce yeterli idrar çıkışı (≥ 1 mL/kg/sa), böbrek fonksiyonu ve serum elektrolitleri mutlaka doğrulanmalıdır.",
    "Hazır K⁺ içeren dengeli solüsyonlarda (Ringer Laktat, İzolyte P/M/S) eklenen KCl toplam potasyum yükünü artırır; çift potasyum riski ayrıca değerlendirilmelidir.",
  ],
  references: [
    {
      citation:
        "Holliday MA, Segar WE. The maintenance need for water in parenteral fluid therapy. Pediatrics. 1957;19(5):823–832.",
      year: 1957,
      pmid: "13431307",
    },
    {
      citation:
        "Feld LG, Neuspiel DR, Foster BA, et al. Clinical Practice Guideline: Maintenance Intravenous Fluids in Children. Pediatrics. 2018;142(6):e20183083.",
      year: 2018,
      doi: "10.1542/peds.2018-3083",
      pmid: "30478247",
    },
    {
      citation:
        "Costeff H. A simple empirical formula for calculating approximate surface area in children. Arch Dis Child. 1966;41(220):681–683.",
      year: 1966,
      doi: "10.1136/adc.41.220.681",
      pmid: "5927926",
    },
    {
      citation:
        "Royal Children's Hospital (RCH) Clinical Practice Guidelines: Hypokalaemia (IV daily potassium limit).",
      year: 2024,
      url: "https://www.rch.org.au/clinicalguide/guideline_index/Hypokalaemia/",
    },
    {
      citation: "Royal Children's Hospital (RCH) Paediatric Injectable Guidelines: Potassium Chloride.",
      year: 2024,
      url: "https://www.rch.org.au/paediatric-injectable-guidelines/",
    },
  ],
  validate: (raw) => validateInputs(inputs, raw),
  compute: (canonical) => {
    const weightKg = canonical.weight as number;
    const volumeMethod = canonical.volumeMethod as MaintenanceVolumeMethod;
    const fluidPerM2 = canonical.fluidPerM2 as number | null;
    const fluidPerKg = canonical.fluidPerKg as number | null;
    const solutionId = canonical.solutionId as MaintenanceSolutionId;
    const kMode = canonical.kMode as MaintenanceKMode;
    const kMeqPerL = canonical.kMeqPerL as number | null;
    const kCcPerKg = canonical.kCcPerKg as number | null;

    const res = evaluateMaintenanceFluid({
      weightKg,
      volumeMethod,
      fluidPerM2,
      fluidPerKg,
      solutionId,
      kMode,
      kMeqPerL,
      kCcPerKg,
    });

    const { solution } = res;
    const weightText = formatTrClean(weightKg, 2);
    const dailyText = formatTrFixed(res.dailyMl, 0);
    const hourlyText = formatTrFixed(res.hourlyMl, 1);
    const naDailyText = formatTrFixed(res.naMeqDaily, 1);
    const naPerKgText = formatTrFixed(res.naMeqPerKgDay, 1);
    const gihText = formatTrFixed(res.gihMgKgMin, 2);
    const addedKText = formatTrFixed(res.addedKVolumeMl, 1);
    const per500Text = formatTrFixed(res.addedKPer500Ml, 1);
    const kConcText = formatTrFixed(res.totalKConcMeqL, 1);
    const kDailyKgText = formatTrFixed(res.kDailyPerKg, 2);
    const kRateKgText = formatTrFixed(res.kRatePerKgMeqKgH, 3);
    const kRateAbsText = formatTrFixed(res.kRateAbsMeqH, 2);

    const warnings: ClinicalWarning[] = [];

    if (res.exceedsDailyLimit) {
      warnings.push({
        id: "k_daily_limit_exceeded",
        severity: "critical",
        title: `Günlük potasyum limiti aşıldı (> ${POTASSIUM_LIMITS.maxDailyMeqPerKg} mEq/kg/gün)`,
        message: `Hesaplanan toplam potasyum ${kDailyKgText} mEq/kg/gün olup referans günlük üst sınırı aşmaktadır.`,
        includeInCopy: true,
      });
    }
    if (res.exceedsWeightRateLimit) {
      warnings.push({
        id: "k_weight_rate_exceeded",
        severity: "critical",
        title: `Kilo bazlı potasyum hız limiti aşıldı (> ${formatTrClean(POTASSIUM_LIMITS.maxWeightRateMeqPerKgH, 1)} mEq/kg/sa)`,
        message: `Hesaplanan hız ${kRateKgText} mEq/kg/sa olup kilo bazlı güvenli üst sınırı aşmaktadır.`,
        includeInCopy: true,
      });
    }
    if (res.exceedsAbsRateLimit) {
      warnings.push({
        id: "k_abs_rate_exceeded",
        severity: "critical",
        title: `Mutlak potasyum hız limiti aşıldı (> ${POTASSIUM_LIMITS.maxAbsRateMeqPerH} mEq/sa)`,
        message: `Hesaplanan hız ${kRateAbsText} mEq/sa olup mutlak üst sınırı aşmaktadır.`,
        includeInCopy: true,
      });
    }
    if (res.hasDoubleK) {
      warnings.push({
        id: "double_potassium",
        severity: "warning",
        title: "Çift potasyum uyarısı (hazır K⁺ + eklenen KCl)",
        message: `${solution.shortOrderName} zaten ${formatTrClean(solution.baseKMeqL, 1)} mEq/L hazır K⁺ içerir. Eklenen KCl ile toplam konsantrasyon ${kConcText} mEq/L olmuştur.`,
        includeInCopy: true,
      });
    }
    if (res.requiresCentralLine) {
      warnings.push({
        id: "k_central_conc",
        severity: "warning",
        title: `Santral damar yolu gereksinimi (K > ${MAINTENANCE_PERIPHERAL_K_MAX_MEQ_L} mEq/L)`,
        message: `Toplam potasyum konsantrasyonu ${kConcText} mEq/L olup periferik ven üst sınırını (40 mEq/L) aşmaktadır; santral venöz yol ve EKG monitörizasyonu gerekir.`,
        includeInCopy: true,
      });
    }

    // Zorunlu idrar çıkışı uyarısı (her çıktıda görünür).
    if (res.hasAnyK) {
      warnings.push({
        id: "urine_output_required",
        severity: "warning",
        title: "İdrar çıkışı doğrulaması zorunludur (potasyumlu mayi)",
        message:
          "Bu mayi potasyum içermektedir. Hastanın yeterli idrar çıkışı (≥ 1 mL/kg/sa) ve böbrek fonksiyonları doğrulanmadan potasyumlu infüzyon başlatılmamalıdır.",
        includeInCopy: true,
      });
    } else {
      warnings.push({
        id: "urine_output_check",
        severity: "info",
        title: "İdrar çıkışı ve potasyum kontrolü",
        message:
          "Mayi potasyumsuz planlanmıştır. Hastanın yeterli idrar çıkışı gözlendikten ve serum elektrolitleri değerlendirildikten sonra idame potasyum gereksinimi gözden geçirilmelidir.",
      });
    }

    if (solution.isHypotonic) {
      warnings.push({
        id: "hypotonic_fluid_warning",
        severity: "warning",
        title: "Hipotonik mayi uyarısı (AAP 2018)",
        message: `${solution.shortOrderName} hipotoniktir. 28 gün–18 yaş arası çocuklarda akut/yatan hastalarda hiponatremi riski nedeniyle izotonik idame (%5 Dekstroz + %0,9 NaCl gibi) önerilmektedir.`,
      });
    }
    if (weightKg < 3) {
      warnings.push({
        id: "maintenance_under_3kg",
        severity: "warning",
        title: "3 kg altı yenidoğan uyarısı",
        message:
          "3 kg altındaki yenidoğanlarda (özellikle ilk haftada) postnatal gün ve gestasyonel yaşa özgü yenidoğan sıvı protokolü uygulanmalıdır.",
      });
    }
    if (res.dailyMl > MAINTENANCE_ADULT_CAP_ML) {
      warnings.push({
        id: "maintenance_adult_cap",
        severity: "warning",
        title: "Erişkin tavanı (> 2.400 mL/24 sa) aşıldı",
        message:
          "Günlük idame 2.400 mL/24 sa (100 mL/sa) erişkin tavanını aşmaktadır; çoğu klinik protokolde üst sınır olarak 2.400 mL/gün uygulanır.",
      });
    }

    const methodLabel =
      volumeMethod === "holliday_segar"
        ? "Holliday-Segar"
        : volumeMethod === "bsa"
          ? `VYA ${formatTrClean(fluidPerM2 ?? 1500, 0)} mL/m²`
          : `${formatTrClean(fluidPerKg ?? 100, 0)} mL/kg`;

    const hourlySublabel =
      volumeMethod === "holliday_segar"
        ? `4-2-1 pratik kuralı: ${formatTrFixed(res.hsBreakdown!.rule421HourlyMl, 1)} mL/sa`
        : volumeMethod === "bsa"
          ? `Costeff VYA: ${formatTrFixed(res.effectiveBsaM2!, 2)} m²${res.bsaCapped ? " (2 m² tavanı)" : ""}`
          : `Kilo tabanlı: ${formatTrClean(fluidPerKg ?? 100, 0)} mL/kg/gün`;

    const glucoseTag = solution.dextrosePct > 0 ? `GİH: ${gihText} mg/kg/dk` : "Dekstrozsuz";

    let summaryLine: string;
    if (res.addedKVolumeMl > 0) {
      summaryLine = [
        `İdame Mayi (${weightText} kg, ${methodLabel}): ${solution.shortOrderName} ${dailyText} mL + %7,5 KCl ${addedKText} mL (toplam K: ${kConcText} mEq/L, ${kDailyKgText} mEq/kg/gün) — ${hourlyText} mL/sa IV infüzyon. (${glucoseTag})`,
        `Hazırlama (500 mL şişe): 500 mL ${solution.shortOrderName} içine ${per500Text} mL %7,5 KCl (1 mEq/mL).`,
      ].join("\n");
    } else if (solution.baseKMeqL > 0) {
      summaryLine = `İdame Mayi (${weightText} kg, ${methodLabel}): ${solution.shortOrderName} — ${dailyText} mL/24 sa (${hourlyText} mL/sa) IV infüzyon. (Hazır K: ${formatTrClean(solution.baseKMeqL, 1)} mEq/L / ${kDailyKgText} mEq/kg/gün, Na: ${solution.naMeqL} mEq/L, ${glucoseTag})`;
    } else {
      summaryLine = `İdame Mayi (${weightText} kg, ${methodLabel}): ${solution.shortOrderName} — ${dailyText} mL/24 sa (${hourlyText} mL/sa) IV infüzyon. (Na: ${solution.naMeqL} mEq/L, ${glucoseTag})`;
    }

    const tables: OutputTable[] = [
      {
        caption: "Mayi bileşimi ve elektrolit özeti",
        columns: ["Parametre", "Değer"],
        rows: [
          ["Seçilen mayi", solution.shortOrderName],
          ["Sodyum (Na⁺)", `${solution.naMeqL} mEq/L (${naDailyText} mEq/gün · ${naPerKgText} mEq/kg/gün)`],
          [
            "Dekstroz ve GİH",
            solution.dextrosePct > 0
              ? `%${formatTrClean(solution.dextrosePct, 2)} · GİH ${gihText} mg/kg/dk (${formatTrFixed(res.glucoseGDaily, 1)} g/gün)`
              : "Dekstrozsuz (0 g/gün)",
          ],
          [
            "Hazır solüsyon K⁺",
            solution.baseKMeqL > 0
              ? `${formatTrClean(solution.baseKMeqL, 1)} mEq/L (${formatTrFixed(res.baseKMeq, 1)} mEq/gün)`
              : "Yok (0 mEq/L)",
          ],
        ],
      },
    ];

    if (res.hasAnyK) {
      const kRows: string[][] = [];
      if (res.addedKVolumeMl > 0) {
        kRows.push([
          "Eklenen %7,5 KCl (1 mEq/mL)",
          `${addedKText} mL/24 sa (${per500Text} mL / 500 mL şişe)`,
          res.hasDoubleK ? "Hazır K⁺ üzerine eklendi" : "Hazırlama",
        ]);
      }
      kRows.push(
        [
          "Toplam K konsantrasyonu",
          `${kConcText} mEq/L`,
          res.requiresCentralLine ? "Santral (> 40)" : "Periferik (≤ 40)",
        ],
        [
          "Günlük K dozu",
          `${kDailyKgText} mEq/kg/gün`,
          res.exceedsDailyLimit
            ? `Aşıyor (> ${POTASSIUM_LIMITS.maxDailyMeqPerKg})`
            : `Sınır içinde (≤ ${POTASSIUM_LIMITS.maxDailyMeqPerKg})`,
        ],
        [
          "Kilo bazlı K hızı",
          `${kRateKgText} mEq/kg/sa`,
          res.exceedsWeightRateLimit
            ? `Aşıyor (> ${formatTrClean(POTASSIUM_LIMITS.maxWeightRateMeqPerKgH, 1)})`
            : `Sınır içinde (≤ ${formatTrClean(POTASSIUM_LIMITS.maxWeightRateMeqPerKgH, 1)})`,
        ],
        [
          "Mutlak K hızı",
          `${kRateAbsText} mEq/sa`,
          res.exceedsAbsRateLimit
            ? `Aşıyor (> ${POTASSIUM_LIMITS.maxAbsRateMeqPerH})`
            : `Sınır içinde (≤ ${POTASSIUM_LIMITS.maxAbsRateMeqPerH})`,
        ]
      );
      tables.push({
        caption: "Potasyum hazırlama ve güvenlik limitleri",
        columns: ["Parametre", "Değer", "Durum / Sınır"],
        rows: kRows,
      });
    }

    if (res.hsBreakdown) {
      tables.push({
        caption: "Holliday-Segar ağırlık dilimleri",
        columns: ["Ağırlık dilimi", "Dilim ağırlığı (kg)", "Katsayı (mL/kg/gün)", "Dilim hacmi (mL/24 sa)"],
        rows: [
          ["0–10 kg", formatTrClean(res.hsBreakdown.tier1Kg, 2), "100", formatTrFixed(res.hsBreakdown.tier1Ml, 0)],
          ["10–20 kg", formatTrClean(res.hsBreakdown.tier2Kg, 2), "50", formatTrFixed(res.hsBreakdown.tier2Ml, 0)],
          ["> 20 kg", formatTrClean(res.hsBreakdown.tier3Kg, 2), "20", formatTrFixed(res.hsBreakdown.tier3Ml, 0)],
        ],
      });
    }

    const steps: CalculationStep[] = [];
    if (res.hsBreakdown) {
      steps.push({
        label: "Adım 1 — Holliday-Segar Günlük Hacim",
        expression: `(${formatTrClean(res.hsBreakdown.tier1Kg, 2)}×100) + (${formatTrClean(res.hsBreakdown.tier2Kg, 2)}×50) + (${formatTrClean(res.hsBreakdown.tier3Kg, 2)}×20)`,
        resultText: `${dailyText} mL/24 sa (${hourlyText} mL/sa)`,
      });
    } else if (volumeMethod === "bsa") {
      steps.push({
        label: "Adım 1 — Costeff VYA ve Günlük Hacim",
        expression: `${formatTrFixed(res.effectiveBsaM2!, 2)} m² × ${formatTrClean(fluidPerM2 ?? 1500, 0)} mL/m²`,
        resultText: `${dailyText} mL/24 sa (${hourlyText} mL/sa)`,
      });
    } else {
      steps.push({
        label: "Adım 1 — Kilo Tabanlı Günlük Hacim",
        expression: `${weightText} kg × ${formatTrClean(fluidPerKg ?? 100, 0)} mL/kg`,
        resultText: `${dailyText} mL/24 sa (${hourlyText} mL/sa)`,
      });
    }

    steps.push({
      label: "Adım 2 — Sodyum ve Glukoz İnfüzyon Hızı (GİH)",
      expression:
        solution.dextrosePct > 0
          ? `Na: ${dailyText} mL × ${solution.naMeqL} mEq/L · GİH: ${formatTrFixed(res.glucoseGDaily, 1)} g × 1000 ÷ (${weightText} × 1440)`
          : `Na: ${dailyText} mL × ${solution.naMeqL} mEq/L · Dekstrozsuz`,
      resultText:
        solution.dextrosePct > 0
          ? `${naDailyText} mEq Na/gün · GİH ${gihText} mg/kg/dk`
          : `${naDailyText} mEq Na/gün · 0 mg/kg/dk`,
    });

    if (res.hasAnyK) {
      steps.push({
        label: "Adım 3 — Toplam Potasyum ve Güvenlik Hızı",
        expression: `Hazır ${formatTrFixed(res.baseKMeq, 1)} mEq + Eklenen ${formatTrFixed(res.addedKMeq, 1)} mEq = ${formatTrFixed(res.totalKMeq, 1)} mEq/24 sa`,
        resultText: `${kConcText} mEq/L · ${kDailyKgText} mEq/kg/gün · ${kRateKgText} mEq/kg/sa`,
      });
    }

    const interpretationNote = res.bsaCapped
      ? `28 gün altı yenidoğanlarda ağırlıktan bağımsız olarak uygulanmaz; yenidoğan sıvı protokolü esas alınmalıdır. Costeff VYA ${formatTrFixed(res.rawBsaM2!, 2)} m² hesaplandı ve tavan kuralı gereği 2 m² olarak sınırlandırıldı.`
      : "28 gün altı yenidoğanlarda ağırlıktan bağımsız olarak uygulanmaz; yenidoğan sıvı protokolü esas alınmalıdır.";

    return {
      layout: "summary_first",
      metrics: [
        {
          id: "dailyMl",
          label: "24 Saatlik Mayi Hacmi",
          valueText: dailyText,
          unit: "mL/24 sa",
          sublabel: methodLabel,
          primary: true,
          tone: "info",
          copyText: `${dailyText} mL/24 sa`,
        },
        {
          id: "hourlyMl",
          label: "Saatlik İnfüzyon Hızı",
          valueText: hourlyText,
          unit: "mL/sa",
          sublabel: hourlySublabel,
          primary: true,
          copyText: `${hourlyText} mL/sa`,
        },
      ],
      interpretation: {
        title: "Yaş grubu kısıtı",
        text: interpretationNote,
        tone: "info",
      },
      tables,
      warnings,
      steps,
      summaryLine,
    };
  },
};
