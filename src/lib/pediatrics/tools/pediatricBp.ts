import { CALCULATOR_CODES } from "@shared/constants";
import { BP_HEIGHT_PERCENTILES } from "../data/aapBp2017";
import {
  evaluatePediatricBp,
  type BpThresholds,
  type PediatricBpOutput,
  type PediatricSex,
} from "../formulas/bloodPressure";
import type {
  CalculationStep,
  CalculatorDefinition,
  ClinicalWarning,
  OutputMetric,
  OutputTable,
  OutputVisual,
} from "../types";
import { AGE_UNITS, formatTrClean, formatTrFixed } from "../units";
import { validateInputs } from "../validate";

const inputs: CalculatorDefinition["inputs"] = [
  {
    kind: "segmented",
    id: "sex",
    label: "Cinsiyet",
    required: true,
    options: [
      { value: "male", label: "Erkek" },
      { value: "female", label: "Kız" },
    ],
  },
  {
    kind: "number",
    id: "age",
    label: "Yaş",
    required: true,
    placeholder: "ör. 8",
    hint: "Sert sınır: 1–<18 yaş (12–<216 ay); ondalıklı yaşlar en yakın tam yaşa (≥ 0,5 bir üst yaşa, en çok 17 yaş satırına) yuvarlanır",
    canonicalUnit: "yıl",
    units: AGE_UNITS,
    defaultUnitId: "years",
    hardMin: 1,
    hardMax: 18,
  },
  {
    kind: "number",
    id: "heightCm",
    label: "Boy (isteğe bağlı)",
    required: false,
    placeholder: "ör. 131",
    hint: "Boş bırakılırsa yaş ve cinsiyete göre 50. persentil (medyan) boy varsayılır · Sert sınır: 40–230 cm",
    canonicalUnit: "cm",
    hardMin: 40,
    hardMax: 230,
  },
  {
    kind: "number",
    id: "sbp",
    label: "Sistolik KB (isteğe bağlı)",
    required: false,
    placeholder: "ör. 114",
    hint: "Girilirse AAP 2017 sınıflaması ve görsel skala hesaplanır (40–300 mmHg)",
    canonicalUnit: "mmHg",
    hardMin: 40,
    hardMax: 300,
  },
  {
    kind: "number",
    id: "dbp",
    label: "Diyastolik KB (isteğe bağlı)",
    required: false,
    placeholder: "ör. 74",
    hint: "Girilirse AAP 2017 sınıflaması ve görsel skala hesaplanır (20–200 mmHg)",
    canonicalUnit: "mmHg",
    hardMin: 20,
    hardMax: 200,
  },
];

function formatRangeText(low: number, high: number): string {
  return low === high ? `${low}` : `${low}–${high}`;
}

function buildBpGauge(params: {
  title: string;
  value: number;
  thresholds: BpThresholds;
  note: string;
}): Extract<OutputVisual, { kind: "gauge" }> {
  const { title, value, thresholds, note } = params;
  const minRaw = Math.min(value - 10, thresholds.elevatedMin - 20);
  const maxRaw = Math.max(value + 10, thresholds.stage2Min + 20);
  const min = Math.max(0, Math.floor(minRaw / 10) * 10);
  const max = Math.ceil(maxRaw / 10) * 10;

  const bands: Extract<OutputVisual, { kind: "gauge" }>["bands"] =
    thresholds.elevatedMin < thresholds.stage1Min
      ? [
          { from: min, to: thresholds.elevatedMin, label: `Normal (<${thresholds.elevatedMin})`, tone: "success" },
          {
            from: thresholds.elevatedMin,
            to: thresholds.stage1Min,
            label: `Yüksek (${formatRangeText(thresholds.elevatedMin, thresholds.stage1Min - 1)})`,
            tone: "info",
          },
          {
            from: thresholds.stage1Min,
            to: thresholds.stage2Min,
            label: `Evre 1 (${formatRangeText(thresholds.stage1Min, thresholds.stage2Min - 1)})`,
            tone: "warning",
          },
          { from: thresholds.stage2Min, to: max, label: `Evre 2 (≥${thresholds.stage2Min})`, tone: "critical" },
        ]
      : [
          { from: min, to: thresholds.stage1Min, label: `Normal (<${thresholds.stage1Min})`, tone: "success" },
          {
            from: thresholds.stage1Min,
            to: thresholds.stage2Min,
            label: `Evre 1 (${formatRangeText(thresholds.stage1Min, thresholds.stage2Min - 1)})`,
            tone: "warning",
          },
          { from: thresholds.stage2Min, to: max, label: `Evre 2 (≥${thresholds.stage2Min})`, tone: "critical" },
        ];

  return {
    kind: "gauge",
    title,
    min,
    max,
    value: Math.min(max, Math.max(min, Number(value.toFixed(1)))),
    valueLabel: `${formatTrClean(value, 1)} mmHg`,
    bands,
    note,
  };
}

function buildReferenceRowTable(res: PediatricBpOutput, sexLabel: string): OutputTable {
  const headers = [
    "Persentil",
    ...BP_HEIGHT_PERCENTILES.map((p, idx) => (idx === res.heightColIndex ? `P${p} ★` : `P${p}`)),
  ];

  const rows: string[][] = [
    ["Boy (cm)", ...res.row.heightCm.map((h) => formatTrFixed(h, 1))],
    ["SKB 50.", ...res.row.sbp50.map(String)],
    ["SKB 90.", ...res.row.sbp90.map(String)],
    ["SKB 95.", ...res.row.sbp95.map(String)],
    ["SKB 95. + 12", ...res.row.sbp95.map((v) => String(v + 12))],
    ["DKB 50.", ...res.row.dbp50.map(String)],
    ["DKB 90.", ...res.row.dbp90.map(String)],
    ["DKB 95.", ...res.row.dbp95.map(String)],
    ["DKB 95. + 12", ...res.row.dbp95.map((v) => String(v + 12))],
  ];

  const colNote = res.heightMatchStatus === "assumed_p50" ? "P50 varsayıldı ★" : "seçili sütun ★";
  const caption = res.isAdolescent
    ? `AAP 2017 Tablo ${sexLabel === "Erkek" ? "4" : "5"} — ${sexLabel}, ${res.tableAge} yaş boy persentilleri (Bilgi amaçlı; sınıflamada sabit ≥13 yaş eşikleri geçerlidir · ${colNote})`
    : `AAP 2017 Tablo ${sexLabel === "Erkek" ? "4" : "5"} — ${sexLabel}, ${res.tableAge} yaş boy persentilleri (${colNote})`;

  return { caption, columns: headers, rows, highlightColumns: [res.heightColIndex + 1] };
}

export const pediatricBpTool: CalculatorDefinition = {
  id: "pediatric_bp",
  code: CALCULATOR_CODES.pediatric_bp,
  title: "Pediatrik Kan Basıncı Sınırları (AAP 2017)",
  shortTitle: "Kan Basıncı (AAP 2017)",
  category: "nephrology",
  categoryLabel: "Nefroloji",
  summary: "1–<18 yaş için cinsiyet, yaş ve boya göre AAP 2017 kan basıncı eşikleri, evreleme ve acil sevk kriterleri.",
  keywords: [
    "kan basıncı",
    "tansiyon",
    "hipertansiyon",
    "ht",
    "kb",
    "bp",
    "sistolik",
    "diyastolik",
    "aap",
    "flynn",
    "persentil",
    "evre 1",
    "evre 2",
    "acil",
  ],
  inputs,
  formulaSummary: [
    "1–<13 yaş (AAP 2017 Tablo 3, hangisi düşükse): Normal KB < min(P90, 120/80); Yüksek KB ≥ min(P90, 120/80) ve < min(P95, 130/80); Evre 1 HT ≥ min(P95, 130/80) ve < min(P95+12, 140/90); Evre 2 HT ≥ min(P95+12, 140/90).",
    "≥13 yaş sabit eşikler: Normal KB < 120/< 80; Yüksek KB 120–129/< 80; Evre 1 HT 130–139 veya 80–89; Evre 2 HT ≥ 140 veya ≥ 90 mmHg (boy persentil tablosu bilgi amaçlı gösterilir).",
    "Ondalıklı yaşlar en yakın tam yaş satırına (≥ 0,5 bir üst yaşa) yuvarlanır; kronolojik yaş < 13 ise 1–<13 yaş sınıflama kuralı korunur.",
    "Ölçülen boy (cm), Tablo 4 (erkek) veya Tablo 5 (kız) içindeki 7 boy persentil sütunundan (P5–P95) en yakın olanına eşlenir; eşit mesafede koruyucu (düşük) sütun seçilir. Boy girilmezse yaş ve cinsiyete göre 50. persentil (medyan) boy sütunu varsayılır.",
    "Acil değerlendirme eşiği: <13 yaşta 95. persentilin > 30 mmHg üstü (SKB veya DKB > P95 + 30); ≥13 yaşta > 180/120 mmHg.",
    "Genel kan basıncı sınıfı, girilen sistolik ve diyastolik kategorilerden daha yüksek olanıdır.",
  ],
  validityAndLimits: [
    "AAP 2017 referans tabloları normal kilolu (VKİ < 85. persentil) çocuk ve adölesanlardan türetilmiştir; 1 yaş altı ve yenidoğan dönemi kapsam dışıdır.",
    "Tek bir yüksek ölçüm hipertansiyon tanısı koydurmaz; kesin tanı için uygun manşon boyutuyla oskültasyon yöntemi kullanılarak 3 ayrı vizitte doğrulama gerekir.",
    "Osilometrik cihazla yüksek saptanan ölçümler oskültasyonla doğrulanmalıdır.",
    "Boy girilmediğinde 50. persentil (medyan) sütunu varsayılır; kısa veya uzun boylu çocuklarda doğru eşik için ölçülen boyun girilmesi önerilir. Boy değeri P5 altında veya P95 üstünde kaldığında uç sütuna sabitlenir.",
    "Evre 2 HT düzeyinde sağ kol, sol kol ve 1 bacakta KB ölçümü yapılmalıdır; hasta semptomatikse veya KB > P95 + 30 mmHg (adölesanda > 180/120 mmHg) ise derhal acil servis sevki gerekir.",
  ],
  references: [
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
      const ageYears = canonical.age as number;
      if (ageYears >= 18 - 1e-9) {
        fieldErrors.age = "Yaş 18 yıldan küçük olmalıdır (1–<18 yaş).";
        return { fieldErrors };
      }
      const sbp = canonical.sbp as number | null;
      const dbp = canonical.dbp as number | null;
      if (sbp !== null && dbp !== null && dbp >= sbp) {
        fieldErrors.dbp = "Diyastolik KB, sistolik KB değerinden küçük olmalıdır.";
        return { fieldErrors };
      }
      return null;
    }),
  compute: (canonical) => {
    const sex = canonical.sex as PediatricSex;
    const ageYears = canonical.age as number;
    const heightCm = canonical.heightCm as number | null;
    const sbp = canonical.sbp as number | null;
    const dbp = canonical.dbp as number | null;

    const res = evaluatePediatricBp({ sex, ageYears, heightCm, sbp, dbp });
    const sexLabel = sex === "male" ? "Erkek" : "Kız";
    const ageText = formatTrClean(ageYears, 2);
    const isAssumedP50 = res.heightMatchStatus === "assumed_p50";
    const heightText = heightCm !== null ? formatTrClean(heightCm, 1) : null;
    const heightColText = formatTrFixed(res.heightColCm, 1);
    const heightSummaryLabel = isAssumedP50
      ? `boy girilmedi, P50 ≈ ${heightColText} cm varsayıldı`
      : `${heightText} cm ≈ boy P${res.heightPercentile}`;
    const heightShortNote = isAssumedP50
      ? `boy P50 varsayıldı (${heightColText} cm)`
      : `boy P${res.heightPercentile} (${heightColText} cm)`;
    const hasReading = sbp !== null || dbp !== null;
    const sbpText = sbp !== null ? formatTrClean(sbp, 1) : null;
    const dbpText = dbp !== null ? formatTrClean(dbp, 1) : null;

    const { sbpThresholds, dbpThresholds, percentiles } = res;
    const basisNote = res.isAdolescent ? "Sabit ≥13 yaş eşiği" : "P90/P95 veya sabit eşik (hangisi düşükse)";

    const warnings: ClinicalWarning[] = [];

    if (res.isEmergencyThreshold) {
      const triggers: string[] = [];
      if (res.emergencyTriggeredBy.includes("sbp") && sbpText !== null) {
        triggers.push(`SKB ${sbpText} > ${sbpThresholds.emergencyAbove} mmHg`);
      }
      if (res.emergencyTriggeredBy.includes("dbp") && dbpText !== null) {
        triggers.push(`DKB ${dbpText} > ${dbpThresholds.emergencyAbove} mmHg`);
      }
      const ruleText = res.isAdolescent
        ? "adölesanda > 180/120 mmHg"
        : `95. persentilin > 30 mmHg üstü (> ${sbpThresholds.emergencyAbove}/${dbpThresholds.emergencyAbove} mmHg)`;
      warnings.push({
        id: "bp_emergency_threshold",
        severity: "critical",
        title: "Acil Değerlendirme Eşiği Aşıldı (Acil Servis Sevki)",
        message: `Ölçüm acil eşiği aşmaktadır (${triggers.join(", ")}; kural: ${ruleText}). Hasta derhal acil servis gibi acil bakım birimine sevk edilmelidir.`,
        includeInCopy: true,
      });
    }

    if (res.overallCategory?.id === "stage2") {
      warnings.push({
        id: "bp_stage2_management",
        severity: "critical",
        title: "Evre 2 HT — Ekstremite Ölçümü, İzlem ve Acil Sevk",
        message:
          "1) Sağ kol, sol kol ve 1 bacakta KB ölçümü yapılmalı, yaşam tarzı önerileri verilmeli ve 1 hafta içinde KB tekrarı planlanmalıdır (veya 1 hafta içinde yan dal uzmanına sevk). 2) Tekrarda Evre 2 HT düzeyinde kalırsa ABPM dahil tanısal değerlendirme yapılıp tedavi başlanmalı veya 1 hafta içinde yan dal uzmanına sevk edilmelidir. 3) Hasta semptomatikse veya KB > P95 + 30 mmHg (adölesanda > 180/120 mmHg) ise derhal acil servis (AS) gibi acil bakım birimine sevk edilmelidir.",
        includeInCopy: true,
      });
    } else if (res.overallCategory?.id === "stage1") {
      warnings.push({
        id: "bp_stage1_followup",
        severity: "warning",
        title: "Evre 1 HT — Tek Ölçüm Tanı Koydurmaz",
        message:
          "Asemptomatik hastada yaşam tarzı önerileri verilmeli ve 1–2 hafta içinde oskültasyonla ölçüm tekrarlanmalıdır. Yüksek değerler sürerse üst ve alt ekstremite KB ölçümü yapılmalı ve 3 ay içinde doğrulama/değerlendirme tamamlanmalıdır.",
        includeInCopy: true,
      });
    } else if (res.overallCategory?.id === "elevated") {
      warnings.push({
        id: "bp_elevated_followup",
        severity: "info",
        title: "Yüksek KB — İzlem Önerisi",
        message:
          "Yaşam tarzı önerileri (tuz kısıtlaması, fiziksel aktivite, sağlıklı beslenme) verilerek 6 ay içinde oskültasyonla tekrar ölçüm önerilir.",
        includeInCopy: false,
      });
    }

    if (isAssumedP50) {
      warnings.push({
        id: "bp_height_assumed_p50",
        severity: "info",
        title: "Boy girilmedi — 50. persentil varsayıldı",
        message: `Boy girilmediği için yaş ve cinsiyete göre medyan (50. persentil, ${heightColText} cm) boy esas alınmıştır.`,
        includeInCopy: false,
      });
    } else if (res.heightMatchStatus === "below_p5") {
      warnings.push({
        id: "bp_height_clamped",
        severity: "info",
        title: "Boy 5. persentil altında — P5 sütunu kullanıldı",
        message: `Girilen boy (${heightText} cm), ${res.tableAge} yaş ${sexLabel.toLocaleLowerCase("tr-TR")} tablo alt sınırı olan P5 (${formatTrFixed(res.row.heightCm[0], 1)} cm) altındadır; eşikler P5 sütununa sabitlenmiştir.`,
        includeInCopy: false,
      });
    } else if (res.heightMatchStatus === "above_p95") {
      warnings.push({
        id: "bp_height_clamped",
        severity: "info",
        title: "Boy 95. persentil üstünde — P95 sütunu kullanıldı",
        message: `Girilen boy (${heightText} cm), ${res.tableAge} yaş ${sexLabel.toLocaleLowerCase("tr-TR")} tablo üst sınırı olan P95 (${formatTrFixed(res.row.heightCm[6], 1)} cm) üstündedir; eşikler P95 sütununa sabitlenmiştir.`,
        includeInCopy: false,
      });
    }

    if (!res.isAdolescent && res.tableAge === 13) {
      warnings.push({
        id: "bp_age_boundary_round",
        severity: "info",
        title: "Yaş yuvarlama sınırı (12,5–<13 yaş)",
        message: `Girilen yaş (${ageText} yıl) tablo araması için 13 yaş satırına yuvarlanmıştır; ancak kronolojik yaş < 13 olduğundan AAP Tablo 3 gereği 1–<13 yaş ("hangisi düşükse") sınıflama kuralı uygulanmıştır.`,
        includeInCopy: false,
      });
    }

    if ((sbp !== null) !== (dbp !== null)) {
      warnings.push({
        id: "bp_partial_reading",
        severity: "info",
        title: "Tek bileşenli değerlendirme",
        message:
          "Yalnız tek KB bileşeni girildi; eksiksiz evreleme için sistolik ve diyastolik KB birlikte girilmelidir.",
        includeInCopy: false,
      });
    }

    const metrics: OutputMetric[] = hasReading
      ? [
          {
            id: "bpCategory",
            label: "Genel KB Kategorisi",
            valueText: res.overallCategory!.label,
            sublabel: res.isAdolescent
              ? `Sabit ≥13 yaş eşikleri · Tablo ${res.tableAge}y ${isAssumedP50 ? "P50 varsayıldı" : `P${res.heightPercentile}`}`
              : `${sexLabel}, ${res.tableAge} yaş tablo, ${heightShortNote}`,
            primary: true,
            tone: res.overallCategory!.tone,
          },
          ...(sbpText !== null && res.sbpCategory
            ? [
                {
                  id: "sbpEval",
                  label: "Sistolik KB",
                  valueText: sbpText,
                  unit: "mmHg",
                  sublabel: `${res.sbpCategory.label} · Evre 1 ≥ ${sbpThresholds.stage1Min} / Evre 2 ≥ ${sbpThresholds.stage2Min}`,
                  tone: res.sbpCategory.tone,
                },
              ]
            : []),
          ...(dbpText !== null && res.dbpCategory
            ? [
                {
                  id: "dbpEval",
                  label: "Diyastolik KB",
                  valueText: dbpText,
                  unit: "mmHg",
                  sublabel: `${res.dbpCategory.label} · Evre 1 ≥ ${dbpThresholds.stage1Min} / Evre 2 ≥ ${dbpThresholds.stage2Min}`,
                  tone: res.dbpCategory.tone,
                },
              ]
            : []),
          {
            id: "bpCutoffs",
            label: "Evre 1 HT Eşiği",
            valueText: `${sbpThresholds.stage1Min}/${dbpThresholds.stage1Min}`,
            unit: "mmHg",
            sublabel: `Evre 2: ≥ ${sbpThresholds.stage2Min}/${dbpThresholds.stage2Min} · Acil: > ${sbpThresholds.emergencyAbove}/${dbpThresholds.emergencyAbove} mmHg`,
          },
        ]
      : [
          {
            id: "stage1Threshold",
            label: "Evre 1 HT Eşiği",
            valueText: `${sbpThresholds.stage1Min}/${dbpThresholds.stage1Min}`,
            unit: "mmHg",
            sublabel: res.isAdolescent
              ? `Sabit ≥13 yaş eşiği (Bilgi tablo P95: ${percentiles.sbp95}/${percentiles.dbp95})`
              : `${sexLabel}, ${res.tableAge} yaş, ${heightShortNote}`,
            primary: true,
            tone: "info",
          },
          {
            id: "elevatedThreshold",
            label: "Yüksek KB Sınırı",
            valueText: res.isAdolescent
              ? "120–129 / < 80"
              : `${sbpThresholds.elevatedMin}/${dbpThresholds.elevatedMin}`,
            unit: "mmHg",
            sublabel: res.isAdolescent
              ? "DKB ≥ 80 doğrudan Evre 1 HT"
              : `< ${sbpThresholds.stage1Min}/${dbpThresholds.stage1Min} mmHg altında`,
          },
          {
            id: "stage2Threshold",
            label: "Evre 2 HT Eşiği",
            valueText: `${sbpThresholds.stage2Min}/${dbpThresholds.stage2Min}`,
            unit: "mmHg",
            sublabel: `Acil eşik: > ${sbpThresholds.emergencyAbove}/${dbpThresholds.emergencyAbove} mmHg`,
          },
          {
            id: "p50Reference",
            label: "Tablo P50 Referansı",
            valueText: `${percentiles.sbp50}/${percentiles.dbp50}`,
            unit: "mmHg",
            sublabel: isAssumedP50
              ? `Boy sütunu: P50 varsayıldı (${heightColText} cm)`
              : `Boy sütunu: P${res.heightPercentile} (${heightColText} cm)`,
          },
        ];

    const elevatedSbpText = formatRangeText(sbpThresholds.elevatedMin, sbpThresholds.stage1Min - 1);
    const elevatedDbpText = res.isAdolescent
      ? "< 80"
      : dbpThresholds.elevatedMin < dbpThresholds.stage1Min
        ? formatRangeText(dbpThresholds.elevatedMin, dbpThresholds.stage1Min - 1)
        : "—";

    const thresholdHighlightRows: number[] = [];
    if (hasReading && res.overallCategory) {
      const catRowMap: Record<string, number> = { normal: 0, elevated: 1, stage1: 2, stage2: 3 };
      const idx = catRowMap[res.overallCategory.id];
      if (idx !== undefined) thresholdHighlightRows.push(idx);
      if (res.isEmergencyThreshold) thresholdHighlightRows.push(4);
    }

    const thresholdTable: OutputTable = {
      caption: res.isAdolescent
        ? "AAP 2017 Tablo 3 — Adölesan (≥13 yaş) Kan Basıncı Sınıflama Eşikleri"
        : `AAP 2017 Tablo 3 — ${sexLabel}, ${res.tableAge} yaş (${heightShortNote}) Kan Basıncı Eşikleri`,
      columns: ["Kategori", "Sistolik KB (mmHg)", "Diyastolik KB (mmHg)", "Dayanak"],
      rows: [
        ["Normal KB", `< ${sbpThresholds.elevatedMin}`, `< ${dbpThresholds.elevatedMin}`, basisNote],
        [
          "Yüksek KB",
          elevatedSbpText,
          elevatedDbpText,
          res.isAdolescent ? "120–129 / < 80 mmHg (DKB ≥ 80 Evre 1)" : "≥ min(P90, 120/80) ve < Evre 1",
        ],
        [
          "Evre 1 HT",
          formatRangeText(sbpThresholds.stage1Min, sbpThresholds.stage2Min - 1),
          formatRangeText(dbpThresholds.stage1Min, dbpThresholds.stage2Min - 1),
          res.isAdolescent ? "130–139 veya 80–89 mmHg" : "≥ min(P95, 130/80) ve < Evre 2",
        ],
        [
          "Evre 2 HT",
          `≥ ${sbpThresholds.stage2Min}`,
          `≥ ${dbpThresholds.stage2Min}`,
          res.isAdolescent ? "≥ 140 veya ≥ 90 mmHg" : "≥ min(P95 + 12, 140/90)",
        ],
        [
          "Acil Değerlendirme Eşiği",
          `> ${sbpThresholds.emergencyAbove}`,
          `> ${dbpThresholds.emergencyAbove}`,
          res.isAdolescent ? "Adölesanda > 180/120 mmHg" : "P95 + 30 mmHg üstü",
        ],
      ],
      ...(thresholdHighlightRows.length > 0 ? { highlightRows: thresholdHighlightRows } : {}),
    };

    const tables: OutputTable[] = [thresholdTable, buildReferenceRowTable(res, sexLabel)];

    const visuals: OutputVisual[] = [];
    if (sbp !== null) {
      visuals.push(
        buildBpGauge({
          title: "Sistolik KB evre skalası (mmHg)",
          value: sbp,
          thresholds: sbpThresholds,
          note: `Acil değerlendirme eşiği: SKB > ${sbpThresholds.emergencyAbove} mmHg.`,
        })
      );
    }
    if (dbp !== null) {
      visuals.push(
        buildBpGauge({
          title: "Diyastolik KB evre skalası (mmHg)",
          value: dbp,
          thresholds: dbpThresholds,
          note: res.isAdolescent
            ? `≥13 yaşta DKB ≥ 80 mmHg doğrudan Evre 1 HT kabul edilir. Acil eşik: DKB > ${dbpThresholds.emergencyAbove} mmHg.`
            : `Acil değerlendirme eşiği: DKB > ${dbpThresholds.emergencyAbove} mmHg.`,
        })
      );
    }

    const steps: CalculationStep[] = [
      {
        label: "Adım 1 — Yaş Yuvarlama ve Grup Seçimi",
        expression: `${ageText} yıl → ${res.tableAge} yaş satırı (${res.isAdolescent ? "≥13 yaş adölesan kuralı" : "1–<13 yaş kuralı"})`,
        resultText: `Tablo satırı: ${res.tableAge} yaş`,
      },
      {
        label: "Adım 2 — Boy Persentil Sütunu Eşleşmesi",
        expression: isAssumedP50
          ? `${sexLabel} ${res.tableAge} yaş satırında boy girilmedi → medyan P50 (${heightColText} cm) varsayıldı`
          : `${sexLabel} ${res.tableAge} yaş satırında ${heightText} cm → P${res.heightPercentile} (${heightColText} cm)${
              res.heightMatchStatus === "below_p5"
                ? " [P5 altına sabitlendi]"
                : res.heightMatchStatus === "above_p95"
                  ? " [P95 üstüne sabitlendi]"
                  : ""
            }`,
        resultText: isAssumedP50 ? "P50 (varsayıldı)" : `P${res.heightPercentile}`,
      },
      {
        label: "Adım 3 — Persentiller ve Eşik Kuralı (AAP Tablo 3)",
        expression: res.isAdolescent
          ? `Bilgi tablosu P95: ${percentiles.sbp95}/${percentiles.dbp95} mmHg · Sınıflama sabit: 120/80, 130/80, 140/90`
          : `P90 ${percentiles.sbp90}/${percentiles.dbp90}, P95 ${percentiles.sbp95}/${percentiles.dbp95}, P95+12 ${percentiles.sbp95Plus12}/${percentiles.dbp95Plus12} → min() uygulanır`,
        resultText: `Evre 1 ≥ ${sbpThresholds.stage1Min}/${dbpThresholds.stage1Min}, Evre 2 ≥ ${sbpThresholds.stage2Min}/${dbpThresholds.stage2Min}`,
      },
    ];

    if (hasReading) {
      const compParts: string[] = [];
      if (sbpText !== null && res.sbpCategory) compParts.push(`SKB ${sbpText} → ${res.sbpCategory.label}`);
      if (dbpText !== null && res.dbpCategory) compParts.push(`DKB ${dbpText} → ${res.dbpCategory.label}`);
      steps.push({
        label: "Adım 4 — Ölçüm Evrelemesi ve Acil Eşik Kontrolü",
        expression: `${compParts.join("; ")} · Acil sınır > ${sbpThresholds.emergencyAbove}/${dbpThresholds.emergencyAbove} mmHg`,
        resultText: res.isEmergencyThreshold
          ? `${res.overallCategory!.label} (ACİL EŞİK AŞILDI)`
          : res.overallCategory!.label,
      });
    }

    const readingText =
      sbpText !== null && dbpText !== null
        ? `${sbpText}/${dbpText} mmHg`
        : sbpText !== null
          ? `SKB ${sbpText} mmHg`
          : `DKB ${dbpText} mmHg`;

    const summaryLine = hasReading
      ? `Pediatrik KB (${sexLabel}, ${res.tableAge} yaş, ${heightSummaryLabel}): ${readingText} — ${res.overallCategory!.label} (${[
          sbpText !== null && res.sbpCategory ? `SKB ${res.sbpCategory.label}` : null,
          dbpText !== null && res.dbpCategory ? `DKB ${res.dbpCategory.label}` : null,
        ]
          .filter(Boolean)
          .join(
            ", "
          )}; eşikler Evre 1 ≥ ${sbpThresholds.stage1Min}/${dbpThresholds.stage1Min}, Evre 2 ≥ ${sbpThresholds.stage2Min}/${dbpThresholds.stage2Min} mmHg — AAP 2017)`
      : `Pediatrik KB Sınırları (${sexLabel}, ${res.tableAge} yaş, ${heightSummaryLabel}): Normal < ${sbpThresholds.elevatedMin}/< ${dbpThresholds.elevatedMin}, Yüksek KB ${
          res.isAdolescent ? "120–129 / < 80" : `${elevatedSbpText} / ${elevatedDbpText}`
        }, Evre 1 HT ≥ ${sbpThresholds.stage1Min}/${dbpThresholds.stage1Min}, Evre 2 HT ≥ ${sbpThresholds.stage2Min}/${dbpThresholds.stage2Min} mmHg (Acil > ${sbpThresholds.emergencyAbove}/${dbpThresholds.emergencyAbove} mmHg — AAP 2017)`;

    const interpretation = hasReading
      ? {
          title: `${res.overallCategory!.label}${res.isEmergencyThreshold ? " — ACİL SEVK" : ""}`,
          text: `${res.overallCategory!.description} Kesin tanı için uygun manşonla oskültasyon üzerinden 3 ayrı vizitte doğrulama gerekir.`,
          tone: res.overallCategory!.tone,
        }
      : {
          title: res.isAdolescent
            ? `Adölesan (≥13 yaş) sabit eşikleri ve ${res.tableAge} yaş bilgi tablosu${isAssumedP50 ? " (boy P50 varsayıldı)" : ""}`
            : `${sexLabel}, ${res.tableAge} yaş, ${heightShortNote} eşikleri`,
          text: `${
            isAssumedP50
              ? `Boy girilmediği için yaş ve cinsiyete göre medyan (P50, ${heightColText} cm) boy varsayılmıştır. `
              : ""
          }Sınıflama ve görsel skala için isteğe bağlı sistolik ve/veya diyastolik KB değerlerini girebilirsiniz. Ölçümler uygun manşon boyutuyla oskültasyonla yapılmalıdır.`,
          tone: "info" as const,
        };

    return {
      metrics,
      interpretation,
      sourceNote: "Kaynak: AAP 2017 Pediatrik Hipertansiyon Kılavuzu (Flynn ve ark.)",
      visuals: visuals.length > 0 ? visuals : undefined,
      tables,
      warnings,
      steps,
      summaryLine,
    };
  },
};
