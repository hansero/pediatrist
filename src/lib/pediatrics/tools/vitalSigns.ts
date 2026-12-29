import { CALCULATOR_CODES } from "@shared/constants";
import { PALS_2025_VITAL_GROUPS } from "../data/palsVitals2025";
import {
  calculateCalendarAge,
  evaluatePediatricVitalLimits,
  resolveDirectAge,
  type CalendarAge,
  type PediatricSex,
} from "../formulas/vitalSigns";
import type {
  CalculationStep,
  CalculatorDefinition,
  ClinicalWarning,
  OutputMetric,
  OutputTable,
  UnitOption,
} from "../types";
import { formatTrClean, formatTrFixed } from "../units";
import { validateInputs } from "../validate";

const BOUND_EPSILON = 1e-9;

const VITAL_AGE_UNITS: UnitOption[] = [
  { id: "years", label: "yıl", toCanonical: (v) => v, fromCanonical: (v) => v },
  { id: "months", label: "ay", toCanonical: (v) => v / 12, fromCanonical: (v) => v * 12 },
  { id: "days", label: "gün", toCanonical: (v) => v / 365.25, fromCanonical: (v) => v * 365.25 },
];

const inputs: CalculatorDefinition["inputs"] = [
  {
    kind: "segmented",
    id: "sex",
    label: "Cinsiyet",
    required: true,
    hint: "Kan basıncı 95. persentil (medyan boy) değeri için kullanılır",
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
    hint: "Sert sınır: 0 gün – <18 yaş (yıl, ay veya gün seçilebilir)",
    canonicalUnit: "yıl",
    units: VITAL_AGE_UNITS,
    defaultUnitId: "years",
    hardMin: 0,
    hardMax: 18,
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
    hint: "Varsayılan bugündür; doğum tarihinden önce olamaz",
    visibleWhen: (raw) => raw.ageMode?.raw === "dates",
  },
];

function formatCalendarAgeDisplay(cal: CalendarAge): string {
  if (cal.totalDays < 28) {
    return `${cal.totalDays} gün`;
  }
  if (cal.completedYears < 1) {
    return cal.remainingDays > 0 ? `${cal.remainingMonths} ay ${cal.remainingDays} gün` : `${cal.remainingMonths} ay`;
  }
  return cal.remainingMonths > 0 ? `${cal.completedYears} yıl ${cal.remainingMonths} ay` : `${cal.completedYears} yıl`;
}

function formatDirectAgeDisplay(totalDays: number, ageYearsDecimal: number): string {
  if (totalDays < 28 - BOUND_EPSILON) {
    return `${Math.round(totalDays)} gün`;
  }
  if (ageYearsDecimal < 1 - BOUND_EPSILON) {
    return `${formatTrClean(ageYearsDecimal * 12, 1)} ay`;
  }
  return `${formatTrClean(ageYearsDecimal, 2)} yıl`;
}

export const vitalSignsTool: CalculatorDefinition = {
  id: "vital_signs",
  code: CALCULATOR_CODES.vital_signs,
  title: "Vital Bulgu Sınırları (PALS 2025)",
  shortTitle: "Vital Sınırlar",
  category: "anthropometry",
  categoryLabel: "Genel",
  summary:
    "0 gün–<18 yaş için AHA/AAP PALS 2025 nabız, solunum hızı, hipotansiyon eşiği ve AAP 2017 medyan boy KB 95. persentil sınırları.",
  keywords: [
    "vital",
    "nabız",
    "kalp hızı",
    "solunum",
    "hipotansiyon",
    "kan basıncı",
    "tansiyon",
    "pals",
    "sınır",
    "normal değer",
    "yaş hesapla",
    "yenidoğan",
    "süt çocuğu",
  ],
  inputs,
  formulaSummary: [
    "AHA/AAP PALS 2025 yaş grupları (tamamlanan yaşa göre): Yenidoğan (<28 gün), Süt Çocuğu (28 gün–<1 yaş), Oyun Çocuğu (1–<3 yaş), Okul Öncesi (3–<6 yaş), Okul Çağı (6–<12 yaş), Adolesan (12–<18 yaş).",
    "Hipotansiyon SKB (5. persentil): <28 gün → <60 mmHg; 28 gün–<1 yaş → <70 mmHg; 1–9 yaş → <70 + (2 × tamamlanan yaş) mmHg; ≥10 yaş → <90 mmHg.",
    `KB üst sınırı (95. persentil): 1–<18 yaş için ${CALCULATOR_CODES.pediatric_bp} (AAP 2017 Tablo 4/5) ile aynı yuvarlama kuralı (≥0,5 bir üst yaş satırı) ve seçilen cinsiyetin medyan (50. persentil) boy sütunu kullanılır; ≥13 yaşta sabit Evre 1 HT eşiği 130/80 mmHg'dir.`,
    "Tarih modunda doğum ve muayene tarihleri arasındaki tam takvim yaşı (UTC) hesaplanır.",
  ],
  validityAndLimits: [
    "Nabız aralıkları uyanık ve sakin durumdaki sağlıklı çocuklar içindir; ateş, ağrı, ağlama veya uyku değerleri değiştirebilir.",
    "Yenidoğan (<28 gün) solunum hızı NRP/WHO/Nelson klinik standardı uyarınca 30–60 soluk/dk olarak gösterilmiştir (bazı AHA PALS özet kartlarında 30–53 soluk/dk olarak yer alır).",
    "PALS 2025 referans tablosu 12–15 yaş adolesan grubunda sona erer; 16–17 yaş hastalar adolesan sınırları içinde gösterilir.",
    "AAP 2017 kan basıncı persentil tabloları 1 yaş altını kapsamaz (<1 yaşta KB üst sınırı '—' olarak gösterilir).",
    `KB üst sınırı medyan (P50) boy için verilmiştir; kısa veya uzun boylu çocuklarda ve Evre 1–2 HT evrelemesinde boy girdisi olan ${CALCULATOR_CODES.pediatric_bp} aracını kullanın.`,
    "≥13 yaşta AAP 2017 sabit Evre 1 HT eşiği 130/80 mmHg, Evre 2 HT eşiği ≥140/90 mmHg'dir.",
  ],
  references: [
    {
      citation:
        "Lasa, J. J., Dhillon, G. S., Duff, J. P., Hayes, J., Kamath-Rayne, B. D., Levy, A., Mahgoub, M., Morgan, R. W., McCormick, T., Roberts, J. S., Ross, C. E., Schexnayder, S. M., Sweberg, T., Valdés, S. O., & Topjian, A. A. (2025). Part 8: Pediatric Advanced Life Support: 2025 American Heart Association and American Academy of Pediatrics Guidelines for Cardiopulmonary Resuscitation and Emergency Cardiovascular Care. Circulation, 152(16_suppl_2), S479–S537.",
      year: 2025,
      doi: "10.1161/CIR.0000000000001368",
      url: "https://www.ahajournals.org/doi/abs/10.1161/CIR.0000000000001368",
      urlLabel: "Circulation (AHA/AAP PALS 2025)",
      accessedDate: "20.12.2026",
    },
    {
      citation:
        "Flynn, J. T., Kaelber, D. C., Baker-Smith, C. M., Blowey, D., Carroll, A. E., Daniels, S. R., de Ferranti, S. D., Dionne, J. M., Falkner, B., Flinn, S. K., Gidding, S. S., Goodwin, C., Leu, M. G., Powers, M. E., Rea, C., Samuels, J., Simasek, M., Thaker, V. V., Urbina, E. M., & Subcommittee on Screening and Management of High Blood Pressure in Children. (2017). Clinical practice guideline for screening and management of high blood pressure in children and adolescents. Pediatrics, 140(3), e20171904.",
      year: 2017,
      doi: "10.1542/peds.2017-1904",
      pmid: "28827377",
      url: "https://doi.org/10.1542/peds.2017-1904",
      urlLabel: "Pediatrics (AAP 2017 Kılavuzu)",
      accessedDate: "20.12.2026",
    },
  ],
  validate: (raw) =>
    validateInputs(inputs, raw, (canonical) => {
      const fieldErrors: Record<string, string> = {};
      const ageMode = canonical.ageMode as string;
      if (ageMode === "direct") {
        const ageYears = canonical.age as number;
        if (ageYears >= 18 - BOUND_EPSILON) {
          fieldErrors.age = "Yaş 18 yıldan küçük olmalıdır (0 gün – <18 yaş).";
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
      if (cal.completedYears >= 18) {
        fieldErrors.examDate = "Hesaplanan yaş 18 yıldan küçük olmalıdır (0 gün – <18 yaş).";
        return { fieldErrors };
      }
      return null;
    }),
  compute: (canonical) => {
    const sex = canonical.sex as PediatricSex;
    const sexLabel = sex === "male" ? "Erkek" : "Kız";
    const ageMode = canonical.ageMode as string;

    let totalDays: number;
    let completedYears: number;
    let ageYearsDecimal: number;
    let ageDisplay: string;
    let ageStepExpression: string;

    if (ageMode === "dates") {
      const birthDate = canonical.birthDate as string;
      const examDate = canonical.examDate as string;
      const cal = calculateCalendarAge(birthDate, examDate)!;
      totalDays = cal.totalDays;
      completedYears = cal.completedYears;
      ageYearsDecimal = cal.ageYearsDecimal;
      ageDisplay = formatCalendarAgeDisplay(cal);
      ageStepExpression = `${birthDate} → ${examDate} (${cal.totalDays} gün; tamamlanan ${cal.completedYears} yıl ${cal.remainingMonths} ay ${cal.remainingDays} gün)`;
    } else {
      const ageInput = canonical.age as number;
      const resolved = resolveDirectAge(ageInput);
      totalDays = resolved.totalDays;
      completedYears = resolved.completedYears;
      ageYearsDecimal = resolved.ageYearsDecimal;
      ageDisplay = formatDirectAgeDisplay(totalDays, ageYearsDecimal);
      ageStepExpression = `${formatTrClean(ageYearsDecimal, 2)} yıl (tamamlanan yaş: ${completedYears} yıl)`;
    }

    const res = evaluatePediatricVitalLimits({
      sex,
      totalDays,
      completedYears,
      ageYearsDecimal,
    });

    const warnings: ClinicalWarning[] = [];
    if (res.bpP95 === null) {
      warnings.push({
        id: "vitals_bp_under_1",
        severity: "info",
        title: "1 yaş altı KB 95. persentil kapsam dışı",
        message:
          "AAP 2017 kan basıncı persentil tabloları 1–17 yaş için geçerlidir; 1 yaş altında yalnızca PALS hipotansiyon SKB eşiği gösterilir.",
        includeInCopy: false,
      });
    } else if (res.isAdolescentBpRule) {
      warnings.push({
        id: "vitals_bp_adolescent_fixed",
        severity: "info",
        title: "≥13 yaş sabit HT sınırı (130/80 mmHg)",
        message: `AAP 2017'ye göre ≥13 yaşta Evre 1 HT sabit eşiği 130/80 mmHg, Evre 2 HT ≥140/90 mmHg'dir (bilgi amaçlı medyan boy P95: ${res.bpP95.sbp95}/${res.bpP95.dbp95} mmHg; detay için ${CALCULATOR_CODES.pediatric_bp}).`,
        includeInCopy: false,
      });
    }

    if (res.isOverPalsTableAge) {
      warnings.push({
        id: "vitals_pals_over_15",
        severity: "info",
        title: "16–17 yaş — PALS adolesan aralığı uygulandı",
        message:
          "PALS 2025 referans tablosu 12–15 yaş adolesan grubunda sona erer; 16–17 yaş için adolesan sınırları esas alınmıştır.",
        includeInCopy: false,
      });
    }

    const bpHighText = res.bpP95
      ? res.isAdolescentBpRule
        ? "130/80 (sabit)"
        : `${res.bpP95.sbp95}/${res.bpP95.dbp95}`
      : "—";

    const metrics: OutputMetric[] = [
      {
        id: "ageGroup",
        label: "PALS Yaş Grubu",
        valueText: res.group.label,
        sublabel: `Yaş: ${ageDisplay} · ${sexLabel}`,
        primary: true,
        tone: "info",
      },
      {
        id: "heartRate",
        label: "Nabız (uyanık)",
        valueText: `${res.group.hrMin}–${res.group.hrMax}`,
        unit: "atım/dk",
        sublabel: "Uyanık kalp hızı (PALS 2025)",
      },
      {
        id: "respiratoryRate",
        label: "Solunum S.",
        valueText: `${res.group.rrMin}–${res.group.rrMax}`,
        unit: "soluk/dk",
        sublabel:
          res.group.id === "neonate"
            ? "Solunum sayısı (NRP/WHO 30–60; PALS kart 30–53)"
            : "Solunum sayısı (PALS 2025)",
      },
      {
        id: "bloodPressure",
        label: "Kan Basıncı",
        valueText: res.bpP95
          ? res.isAdolescentBpRule
            ? `Hipo < ${res.hypotensionSbp} · HT ≥ 130/80`
            : `Hipo < ${res.hypotensionSbp} · P95 ${bpHighText}`
          : `SKB < ${res.hypotensionSbp}`,
        unit: "mmHg",
        sublabel: res.bpP95
          ? res.isAdolescentBpRule
            ? `≥13 yaş sabit Evre 1 HT (P50 boy P95: ${res.bpP95.sbp95}/${res.bpP95.dbp95})`
            : `Hipotansiyon SKB · P95* (${res.bpP95.tableAge}y, P50 boy)`
          : "Hipotansiyon SKB (<1 yaş P95 yok)",
      },
    ];

    const mainTable: OutputTable = {
      caption: `Vital Sınırları (Yaş = ${ageDisplay} · ${res.group.label} · ${sexLabel})`,
      columns: ["Parametre", "Düşük", "Yüksek*"],
      rows: [
        ["Nabız (uyanık, atım/dk)", String(res.group.hrMin), String(res.group.hrMax)],
        ["Solunum S. (soluk/dk)", String(res.group.rrMin), String(res.group.rrMax)],
        ["Kan Basıncı (mmHg)", `SKB < ${res.hypotensionSbp}`, bpHighText],
      ],
    };

    const activeVitalIdx = PALS_2025_VITAL_GROUPS.findIndex((g) => g.id === res.group.id);
    const referenceTable: OutputTable = {
      caption: "AHA/AAP PALS 2025 Yaş Gruplarına Göre Vital Sınırları (seçili grup ★ ile işaretli)",
      columns: ["Yaş Grubu", "Uyanık Kalp Hızı (atım/dk)", "Solunum Hızı (soluk/dk)", "Hipotansiyon (SKB)"],
      rows: PALS_2025_VITAL_GROUPS.map((g) => [
        `${g.label} (${g.ageRangeLabel})${g.id === res.group.id ? " ★" : ""}`,
        `${g.hrMin}–${g.hrMax}`,
        `${g.rrMin}–${g.rrMax}`,
        g.hypotensionFormulaLabel,
      ]),
      ...(activeVitalIdx >= 0 ? { highlightRows: [activeVitalIdx] } : {}),
    };

    const hypoFormulaText =
      res.totalDays < 28 - BOUND_EPSILON
        ? "Yenidoğan (< 28 gün): sabit < 60 mmHg"
        : res.completedYears < 1
          ? "Süt çocuğu (28 gün–< 1 yaş): sabit < 70 mmHg"
          : res.completedYears < 10
            ? `70 + (2 × ${res.completedYears}) = ${res.hypotensionSbp} mmHg`
            : "≥ 10 yaş: sabit < 90 mmHg";

    const steps: CalculationStep[] = [
      {
        label: "Adım 1 — Yaş Hesabı",
        expression: ageStepExpression,
        resultText: ageDisplay,
      },
      {
        label: "Adım 2 — PALS 2025 Yaş Grubu",
        expression: `${res.group.label} (${res.group.ageRangeLabel}): Nabız ${res.group.hrMin}–${res.group.hrMax}/dk, SS ${res.group.rrMin}–${res.group.rrMax}/dk`,
        resultText: res.group.label,
      },
      {
        label: "Adım 3 — Hipotansiyon SKB Eşiği",
        expression: hypoFormulaText,
        resultText: `SKB < ${res.hypotensionSbp} mmHg`,
      },
      {
        label: `Adım 4 — KB Üst Sınırı (${CALCULATOR_CODES.pediatric_bp} / AAP 2017)`,
        expression: res.bpP95
          ? res.isAdolescentBpRule
            ? `≥13 yaş sabit Evre 1 HT 130/80 mmHg (bilgi amaçlı ${sexLabel}, ${res.bpP95.tableAge} yaş medyan boy ${formatTrFixed(res.bpP95.heightP50Cm, 1)} cm P95: ${res.bpP95.sbp95}/${res.bpP95.dbp95} mmHg)`
            : `${sexLabel}, yuvarlanmış ${res.bpP95.tableAge} yaş satırı, medyan (P50) boy ${formatTrFixed(res.bpP95.heightP50Cm, 1)} cm`
          : "< 1 yaş — AAP 2017 tabloları kapsam dışı",
        resultText: res.bpP95
          ? res.isAdolescentBpRule
            ? "130/80 mmHg (sabit)"
            : `${res.bpP95.sbp95}/${res.bpP95.dbp95} mmHg`
          : "—",
      },
    ];

    const interpretation = {
      title: "*Kan basıncı üst sınırı ve kullanım notu",
      text: res.bpP95
        ? res.isAdolescentBpRule
          ? `*≥13 yaşta AAP 2017 sabit Evre 1 HT eşiği 130/80 mmHg'dir (medyan boy ${formatTrFixed(res.bpP95.heightP50Cm, 1)} cm için P95: ${res.bpP95.sbp95}/${res.bpP95.dbp95} mmHg). Detaylı Evre 1–2 HT değerlendirmesi için ${CALCULATOR_CODES.pediatric_bp} aracını kullanınız.`
          : `*KB için 95. persentil sınırını ifade eder. KB medyan (50. persentil, ${formatTrFixed(res.bpP95.heightP50Cm, 1)} cm) boy persentili için hesaplanmıştır. Evre 1–2 HT değerleri ve boya göre sınıflama için ${CALCULATOR_CODES.pediatric_bp} aracını kullanınız.`
        : `*KB üst sınırı (95. persentil) AAP 2017 tablolarında 1–<18 yaş için tanımlı olduğundan 1 yaş altında '—' gösterilir. Evre 1–2 HT değerlendirmesi için 1 yaş ve üstünde ${CALCULATOR_CODES.pediatric_bp} aracını kullanınız.`,
      tone: "info" as const,
    };

    const summaryLine = `Vital Sınırları (${sexLabel}, ${ageDisplay}, ${res.group.label}): Nabız ${res.group.hrMin}–${res.group.hrMax}/dk, SS ${res.group.rrMin}–${res.group.rrMax}/dk, Hipotansiyon SKB < ${res.hypotensionSbp} mmHg${
      res.bpP95
        ? res.isAdolescentBpRule
          ? `, KB Evre 1 HT ≥ 130/80 mmHg (sabit; P95* ${res.bpP95.sbp95}/${res.bpP95.dbp95} mmHg)`
          : `, KB P95* ${res.bpP95.sbp95}/${res.bpP95.dbp95} mmHg (${res.bpP95.tableAge} yaş, medyan boy ${formatTrFixed(res.bpP95.heightP50Cm, 1)} cm)`
        : ""
    } — PALS 2025 / AAP 2017`;

    return {
      metrics,
      tables: [mainTable, referenceTable],
      interpretation,
      sourceNote: "Kaynak: AHA/AAP PALS 2025 · AAP 2017 (medyan boy P95)",
      warnings,
      steps,
      summaryLine,
    };
  },
};
