import { CALCULATOR_CODES } from "@shared/constants";
import {
  evaluatePediatricReticulocyte,
  type RetParamEvaluation,
  type RpiClassification,
} from "../formulas/reticulocyte";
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

const RET_AGE_UNITS: UnitOption[] = [
  { id: "years", label: "yıl", toCanonical: (v) => v, fromCanonical: (v) => v },
  { id: "months", label: "ay", toCanonical: (v) => v / 12, fromCanonical: (v) => v * 12 },
  { id: "days", label: "gün", toCanonical: (v) => v / 365.25, fromCanonical: (v) => v * 365.25 },
];

const RET_ABS_UNITS: UnitOption[] = [
  { id: "e9_l", label: "10⁹/L", toCanonical: (v) => v, fromCanonical: (v) => v },
  { id: "e12_l", label: "10¹²/L", toCanonical: (v) => v * 1000, fromCanonical: (v) => v / 1000 },
  { id: "per_ul", label: "/µL", toCanonical: (v) => v / 1000, fromCanonical: (v) => v * 1000 },
];

const IRF_UNITS: UnitOption[] = [
  { id: "ratio", label: "Oran", toCanonical: (v) => v, fromCanonical: (v) => v },
  { id: "pct", label: "%", toCanonical: (v) => v / 100, fromCanonical: (v) => v * 100 },
];

const HCT_UNITS: UnitOption[] = [
  { id: "pct", label: "%", toCanonical: (v) => v, fromCanonical: (v) => v },
  { id: "l_l", label: "L/L", toCanonical: (v) => v * 100, fromCanonical: (v) => v / 100 },
];

const RET_GROUP: InputFieldGroup = { id: "ret_params", label: "Retikülosit parametreleri (isteğe bağlı)", columns: 2 };
const RET_CBC_GROUP: InputFieldGroup = { id: "ret_cbc", label: "RPI ve doğrulama için CBC (isteğe bağlı)", columns: 2 };

const inputs: InputFieldDef[] = [
  {
    kind: "segmented",
    id: "sex",
    label: "Cinsiyet",
    required: true,
    hint: "14–<21 yaş beklenen normal Hct ve RPI hesabı için kullanılır.",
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
    units: RET_AGE_UNITS,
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
  {
    kind: "number",
    id: "retPct",
    label: "Retikülosit (%)",
    required: false,
    placeholder: "ör. 1,2",
    canonicalUnit: "%",
    hardMin: 0,
    hardMax: 50,
    group: RET_GROUP,
    fullWidth: true,
  },
  {
    kind: "number",
    id: "retAbs",
    label: "Retikülosit (#)",
    required: false,
    placeholder: "ör. 55",
    canonicalUnit: "10⁹/L",
    units: RET_ABS_UNITS,
    defaultUnitId: "e9_l",
    hardMin: 0,
    hardMax: 2000,
    group: RET_GROUP,
    fullWidth: true,
  },
  {
    kind: "number",
    id: "mrv",
    label: "MRV",
    required: false,
    placeholder: "ör. 102",
    canonicalUnit: "fL",
    hardMin: 40,
    hardMax: 200,
    group: RET_GROUP,
  },
  {
    kind: "number",
    id: "irf",
    label: "IRF",
    required: false,
    placeholder: "ör. 0,30",
    canonicalUnit: "oran",
    units: IRF_UNITS,
    defaultUnitId: "ratio",
    hardMin: 0,
    hardMax: 1,
    group: RET_GROUP,
  },
  {
    kind: "number",
    id: "hct",
    label: "Hematokrit (Hct)",
    required: false,
    placeholder: "ör. 28",
    canonicalUnit: "%",
    units: HCT_UNITS,
    defaultUnitId: "pct",
    hardMin: 5,
    hardMax: 90,
    group: RET_CBC_GROUP,
  },
  {
    kind: "number",
    id: "rbc",
    label: "RBC",
    required: false,
    placeholder: "ör. 4,5",
    canonicalUnit: "10¹²/L",
    hardMin: 0.5,
    hardMax: 15,
    group: RET_CBC_GROUP,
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

function formatRange(ev: RetParamEvaluation): string {
  const { decimals } = ev.param;
  return `${formatTrFixed(ev.partition.low, decimals)}–${formatTrFixed(ev.partition.high, decimals)}`;
}

function formatGroupLabel(ev: RetParamEvaluation): string {
  return ev.partition.visualInspectionNote ? `${ev.partition.ageLabel}*` : ev.partition.ageLabel;
}

function rpiLabel(cls: RpiClassification): string {
  if (cls === "adequate_marrow") return "Yeterli kemik iliği yanıtı (≥ 2,0)";
  if (cls === "hypoproliferative") return "Hipoproliferatif yanıt (< 2,0)";
  return "Anemik değil (Hct normal aralıkta)";
}

export const pediatricReticulocyteTool: CalculatorDefinition = {
  id: "pediatric_reticulocyte",
  code: CALCULATOR_CODES.pediatric_reticulocyte,
  title: "Retikülosit Değerlendirme (CALIPER 2020)",
  shortTitle: "Retikülosit (CALIPER)",
  category: "anthropometry",
  categoryLabel: "Genel",
  summary:
    "0 gün–<21 yaş için CALIPER 2020 retikülosit (%, #, MRV, IRF) referans aralıkları, Düzeltilmiş Retikülosit % (CRC) ve RPI hesabı.",
  keywords: [
    "retikülosit",
    "ret",
    "rpi",
    "crc",
    "düzeltilmiş retikülosit",
    "irf",
    "mrv",
    "caliper",
    "anemi",
    "hemoliz",
    "kemik iliği",
    "hipoproliferatif",
    "tam kan",
    "cbc",
  ],
  inputs,
  formulaSummary: [
    "CALIPER Hematology Reference Standards (I) — Beckman Coulter DxH 900 (n = 566, 0–<21 yaş): Retikülosit %, Retikülosit #, MRV ve IRF parametrelerinde cinsiyet farkı gözlenmemiştir.",
    "SI birim dönüşümleri: CALIPER mutlak retikülosit 0,0270–0,0902 ×10¹²/L = 27,0–90,2 ×10⁹/L (27.000–90.200 /µL).",
    "Türetilmiş mutlak retikülosit (#) = RBC (10¹²/L) × Retikülosit (%) × 10 (10⁹/L); Ret # boşsa ve RBC ile Ret % girildiyse otomatik hesaplanır.",
    `Düzeltilmiş Retikülosit % (CRC) = Retikülosit % × (Hasta Hct ÷ Yaş/cinsiyete özgü normal Hct orta noktası). Beklenen normal Hct değeri ${CALCULATOR_CODES.pediatric_cbc} (CALIPER Hct) tablosundan alınır.`,
    "Retikülosit Üretim İndeksi (RPI) = CRC ÷ Olgunlaşma süresi (Hillman 1969: Hct ≥ 40 → 1,0; 30–<40 → 1,5; 20–<30 → 2,0; < 20 → 2,5 gün).",
  ],
  validityAndLimits: [
    "CALIPER 2020 retikülosit % ve IRF aralıkları ilk 2 yılı tek havuzda (0–<2 yaş) birleştirir. Yenidoğan ilk günlerinde retikülosit fizyolojik olarak yüksektir (%3–7) ve hızla düşer.",
    "RPI ve olgunlaşma düzeltme faktörleri klasik olarak erişkinlerden uyarlanmıştır; pediatrik yaş gruplarında beklenen normal Hct düzeltmesi ve klinik bağlamla birlikte yorumlanmalıdır.",
    "MRV 8–<10 yaş alt grubu (n = 51) makalede dağılım nedeniyle görsel inceleme ile doğrulanmıştır (tabloda * ile işaretlidir).",
    "Yüksek retikülosit sonuçları NRBC, RBC inklüzyonları, otofloresan ilaçlar, soğuk aglütininler veya paraproteinler nedeniyle yalancı artabilir (Tietz 2023).",
    "Veriler çok-etnikli Kanada kohortu ve Beckman Coulter DxH 900 cihazına aittir; yerel laboratuvar referans aralıklarıyla doğrulanarak kullanılmalıdır.",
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
        "Hillman, R. S. (1969). Characteristics of marrow production and reticulocyte maturation in normal man in response to anemia. Journal of Clinical Investigation, 48(3), 443–453.",
      year: 1969,
      doi: "10.1172/JCI106001",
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

    const res = evaluatePediatricReticulocyte({
      sex,
      ageYearsDecimal,
      totalDays,
      retPct: (canonical.retPct as number | null) ?? null,
      retAbs: (canonical.retAbs as number | null) ?? null,
      mrv: (canonical.mrv as number | null) ?? null,
      irf: (canonical.irf as number | null) ?? null,
      hctPct: (canonical.hct as number | null) ?? null,
      rbc: (canonical.rbc as number | null) ?? null,
    });

    const retPctEval = res.byId.get("retPct")!;
    const retAbsEval = res.byId.get("retAbs")!;
    const mrvEval = res.byId.get("mrv")!;
    const irfEval = res.byId.get("irf")!;
    const { rpiResult, flags } = res;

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
          id: "retPctRef",
          label: "Retikülosit % Referansı",
          valueText: formatRange(retPctEval),
          unit: "%",
          sublabel: retPctEval.partition.ageLabel,
          primary: true,
        },
        {
          id: "retAbsRef",
          label: "Retikülosit # Referansı",
          valueText: formatRange(retAbsEval),
          unit: "10⁹/L",
          sublabel: "0,027–0,090 ×10¹²/L",
        },
        {
          id: "irfMrvRef",
          label: "IRF / MRV Referansı",
          valueText: formatRange(irfEval),
          unit: "oran",
          sublabel: `MRV ${formatRange(mrvEval)} fL`,
        }
      );
    } else {
      if (retPctEval.value !== null) {
        metrics.push({
          id: "retPctVal",
          label: "Retikülosit (%)",
          valueText: formatTrFixed(retPctEval.value, 2),
          unit: "%",
          sublabel: `${retPctEval.statusLabel} (ref. ${formatRange(retPctEval)})`,
          primary: true,
          tone: retPctEval.tone,
        });
      }
      if (retAbsEval.value !== null) {
        metrics.push({
          id: "retAbsVal",
          label: retAbsEval.isDerivedFromRbc ? "Retikülosit (#, hesaplanan)" : "Retikülosit (#)",
          valueText: formatTrFixed(retAbsEval.value, 1),
          unit: "10⁹/L",
          sublabel: `${retAbsEval.statusLabel} (ref. ${formatRange(retAbsEval)})`,
          primary: retPctEval.value === null,
          tone: retAbsEval.tone,
        });
      }
      if (rpiResult) {
        metrics.push({
          id: "rpiVal",
          label: "Retikülosit Üretim İndeksi (RPI)",
          valueText: formatTrFixed(rpiResult.rpi, 2),
          sublabel: `CRC %${formatTrFixed(rpiResult.correctedRetPct, 2)} · ${rpiLabel(rpiResult.classification)}`,
          primary: true,
          tone:
            rpiResult.classification === "hypoproliferative"
              ? "warning"
              : rpiResult.classification === "adequate_marrow"
                ? "success"
                : "info",
        });
      }
      if (irfEval.value !== null && metrics.length < 4) {
        metrics.push({
          id: "irfVal",
          label: "IRF",
          valueText: formatTrFixed(irfEval.value, 2),
          unit: "oran",
          sublabel: `${irfEval.statusLabel} (ref. ${formatRange(irfEval)})`,
          tone: irfEval.tone,
        });
      }
      if (metrics.length === 0 && mrvEval.value !== null) {
        metrics.push({
          id: "mrvVal",
          label: "MRV",
          valueText: formatTrFixed(mrvEval.value, 1),
          unit: "fL",
          sublabel: `${mrvEval.statusLabel} (ref. ${formatRange(mrvEval)})`,
          tone: mrvEval.tone,
        });
      }
    }

    // Tablolar
    const tables: OutputTable[] = [];
    if (!res.isEvaluationMode) {
      tables.push({
        caption: "Retikülosit parametreleri — CALIPER 2020",
        columns: ["Parametre", "Birim", "CALIPER Yaş Grubu", "Referans Aralığı", "n"],
        rows: res.evaluations.map((e) => [
          e.param.label,
          e.param.unit,
          formatGroupLabel(e),
          formatRange(e),
          String(e.partition.n),
        ]),
      });
    } else {
      const highlightRows: number[] = [];
      const rows = res.evaluations.map((e, idx) => {
        if (e.status === "low" || e.status === "high") highlightRows.push(idx);
        const valText =
          e.value !== null
            ? `${formatTrFixed(e.value, e.param.decimals)} ${e.param.unit}${e.isDerivedFromRbc ? " (hesaplanan)" : ""}`
            : "—";
        return [e.param.label, valText, `${formatRange(e)} ${e.param.unit}`, formatGroupLabel(e), e.statusLabel];
      });
      tables.push({
        caption: "Retikülosit parametreleri — Değerlendirme",
        columns: ["Parametre", "Hasta Değeri", "Referans Aralığı", "CALIPER Grubu", "Durum"],
        rows,
        ...(highlightRows.length > 0 ? { highlightRows } : {}),
      });
    }

    if (rpiResult) {
      tables.push({
        caption: "Düzeltilmiş Retikülosit (CRC) ve RPI",
        columns: ["Ölçüt", "Değer"],
        rows: [
          ["Hasta Hct", `%${formatTrFixed(rpiResult.hctPct, 1)}`],
          [
            "Yaşa/cinsiyete özgü normal Hct (CALIPER orta nokta)",
            `%${formatTrFixed(rpiResult.expectedNormalHctPct, 1)} (ref. %${formatTrFixed(rpiResult.hctRefLow, 1)}–${formatTrFixed(rpiResult.hctRefHigh, 1)})`,
          ],
          ["Düzeltilmiş Retikülosit % (CRC)", `%${formatTrFixed(rpiResult.correctedRetPct, 2)}`],
          ["Hillman olgunlaşma süresi", `${formatTrFixed(rpiResult.maturationDays, 1)} gün`],
          ["RPI", formatTrFixed(rpiResult.rpi, 2)],
          ["Klinik yorum", rpiLabel(rpiResult.classification)],
        ],
      });
    }

    // Klinik uyarılar
    const warnings: ClinicalWarning[] = [];

    if (res.isNeonate) {
      warnings.push({
        id: "ret_neonate_warning",
        severity: "warning",
        title: "Yenidoğan (< 28 gün) kısıtı",
        message:
          "Yenidoğan ilk günlerinde retikülosit fizyolojik olarak yüksektir (%3–7) ve hızla düşer. CALIPER 2020 0–<2 yaş aralığını tek havuzda raporlar.",
        includeInCopy: true,
      });
    } else if (res.isEarlyInfant) {
      warnings.push({
        id: "ret_early_infant_note",
        severity: "info",
        title: "Erken süt çocukluğu (28 gün–<6 ay) notu",
        message:
          "Fizyolojik anemi ve eritropoez aktivasyonu nedeniyle ilk 6 ayda retikülosit değerleri dinamik değişir.",
      });
    }

    if (rpiResult?.classification === "adequate_marrow") {
      warnings.push({
        id: "ret_rpi_adequate",
        severity: "info",
        title: "Anemide yeterli kemik iliği yanıtı (RPI ≥ 2,0)",
        message: `RPI ${formatTrFixed(rpiResult.rpi, 2)} olup rejeneratif yanıtı düşündürür (hemoliz, akut kan kaybı veya tedavi yanıtı açısından değerlendirin).`,
      });
    } else if (rpiResult?.classification === "hypoproliferative") {
      warnings.push({
        id: "ret_rpi_hypoproliferative",
        severity: "warning",
        title: "Anemide hipoproliferatif yanıt (RPI < 2,0)",
        message: `RPI ${formatTrFixed(rpiResult.rpi, 2)} olup anemiye göre yetersiz kemik iliği yanıtını düşündürür (beslenme eksikliği, kronik hastalık veya kemik iliği baskılanması açısından değerlendirin).`,
        includeInCopy: true,
      });
    }

    if (flags.earlyMarrowRegeneration) {
      warnings.push({
        id: "ret_early_regeneration",
        severity: "info",
        title: "Erken kemik iliği rejenerasyonu sinyali (Yüksek IRF)",
        message:
          "IRF yüksek iken retikülosit %/# normal veya düşük seyrediyorsa bu bulgu kemik iliği rejenerasyonunun erken başlangıcına işaret edebilir.",
      });
    }

    if (flags.spuriousRetReminder) {
      warnings.push({
        id: "ret_spurious_high_reminder",
        severity: "info",
        title: "Yüksek retikülosit — yalancı artış kontrolü",
        message:
          "NRBC, RBC inklüzyonları, otofloresan ilaçlar, soğuk aglütininler veya paraproteinler otomatik retikülosit sayımını yalancı yükseltebilir (Tietz 2023).",
      });
    }

    if (flags.retAbsPctMismatch) {
      const m = flags.retAbsPctMismatch;
      warnings.push({
        id: "ret_abs_pct_mismatch",
        severity: "warning",
        title: "Veri kalitesi uyarısı: Retikülosit # ve % değerleri RBC ile uyumsuz",
        message: `RBC (${formatTrClean(m.rbc, 2)} ×10¹²/L) × Ret % (${formatTrClean(m.retPct, 2)}) → beklenen ${formatTrFixed(m.expectedAbs, 1)} ×10⁹/L, girilen ${formatTrFixed(m.enteredAbs, 1)} ×10⁹/L — birim (10⁹/L ↔ 10¹²/L ↔ /µL) veya veri girişini kontrol edin.`,
        includeInCopy: false,
      });
    }

    const hasVisualNote = res.evaluations.some((e) => e.partition.visualInspectionNote);
    const interpretationText = [
      `${sexLabel}, ${ageText} için CALIPER 2020 (Beckman Coulter DxH 900) 4 IVD retikülosit parametresi listelenmiştir.`,
      hasVisualNote ? "* MRV (8–<10 yaş) alt grubu makalede görsel inceleme ile doğrulanmıştır." : "",
      "Yerel laboratuvar cihaz referansları ve klinik bulgularla birlikte değerlendirin.",
    ]
      .filter(Boolean)
      .join(" ");

    // HBYS / Epikriz özeti
    let summaryLine: string;
    if (!res.isEvaluationMode) {
      summaryLine = `Retikülosit Referansı (CALIPER 2020 — ${sexLabel}, ${ageText}): Ret % ${formatRange(retPctEval)}, Ret # ${formatRange(retAbsEval)} ×10⁹/L (0,027–0,090 ×10¹²/L), MRV ${formatRange(mrvEval)} fL, IRF ${formatRange(irfEval)}.`;
    } else {
      const parts = res.evaluations
        .filter((e) => e.value !== null)
        .map(
          (e) =>
            `${e.param.shortLabel} ${formatTrFixed(e.value!, e.param.decimals)} ${e.param.unit}${e.isDerivedFromRbc ? " (hesaplanan)" : ""}${e.status !== "normal" ? ` (${e.statusLabel})` : ""}`
        );
      const rpiLine = rpiResult
        ? `CRC: %${formatTrFixed(rpiResult.correctedRetPct, 2)}, RPI: ${formatTrFixed(rpiResult.rpi, 2)} (${rpiLabel(rpiResult.classification)}).`
        : "";
      summaryLine = [
        `Retikülosit Değerlendirmesi (CALIPER 2020 — ${sexLabel}, ${ageText}): ${parts.join(", ")}.`,
        rpiLine,
      ]
        .filter(Boolean)
        .join("\n");
    }

    const steps: CalculationStep[] = [
      {
        label: "Adım 1 — Yaş ve Cinsiyet Eşleştirmesi",
        expression: `Cinsiyet: ${sexLabel} · Yaş: ${ageText} · Normal Hct orta noktası: %${formatTrFixed(res.expectedNormalHctPct, 1)}`,
        resultText: res.isNeonate ? "Yenidoğan kısıtı aktif" : "0–<21 yaş aralığında",
      },
      {
        label: "Adım 2 — CALIPER Retikülosit Aralıkları",
        expression: `Ret % ${formatRange(retPctEval)} · Ret # ${formatRange(retAbsEval)} ×10⁹/L · MRV ${formatRange(mrvEval)} fL · IRF ${formatRange(irfEval)}`,
        resultText: res.enteredCount > 0 ? `${res.abnormalCount} referans dışı` : "Referans modu",
      },
      {
        label: "Adım 3 — CRC ve RPI Hesabı",
        expression: rpiResult
          ? `CRC = ${formatTrFixed(retPctEval.value!, 2)} × (${formatTrFixed(rpiResult.hctPct, 1)} ÷ ${formatTrFixed(rpiResult.expectedNormalHctPct, 1)}) = %${formatTrFixed(rpiResult.correctedRetPct, 2)} ÷ ${formatTrFixed(rpiResult.maturationDays, 1)} gün`
          : "RPI için Retikülosit (%) ve Hct birlikte girilmelidir",
        resultText: rpiResult ? `RPI ${formatTrFixed(rpiResult.rpi, 2)}` : "Hesaplanmadı",
      },
    ];

    return {
      metrics,
      interpretation: {
        title: res.isEvaluationMode
          ? rpiResult
            ? `RPI ${formatTrFixed(rpiResult.rpi, 2)} — ${rpiLabel(rpiResult.classification)}`
            : res.abnormalCount > 0
              ? `Değerlendirme: ${res.abnormalCount} referans dışı parametre`
              : "Değerlendirme: Girilen değerler normal"
          : "CALIPER 2020 retikülosit referans aralıkları",
        text: interpretationText,
        tone:
          rpiResult?.classification === "hypoproliferative" || res.abnormalCount > 0
            ? "warning"
            : res.isEvaluationMode
              ? "success"
              : "info",
      },
      sourceNote: "Kaynak: Tahmasebi ve ark., AJCP 2020 (CALIPER I, DxH 900) · Hillman (1969) · Tietz (2023)",
      tables,
      warnings,
      steps,
      summaryLine,
    };
  },
};
