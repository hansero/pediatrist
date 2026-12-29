import { CALCULATOR_CODES } from "@shared/constants";
import {
  ALL_LYMPH_MARKERS,
  LYMPH_SOURCES,
  getLymphMarkersFor,
  type LymphPanelId,
  type LymphSourceId,
} from "../data/lymphocyteSubsetsData";
import { evaluateLymphocyteSubsets, formatLymphMedian, formatLymphRange } from "../formulas/lymphocyteSubsets";
import { calculateCalendarAge, resolveDirectAge, type CalendarAge } from "../formulas/vitalSigns";
import type {
  CalculationStep,
  CalculatorDefinition,
  ClinicalWarning,
  InputFieldDef,
  OutputMetric,
  OutputTable,
  RawInputValues,
  UnitOption,
} from "../types";
import { formatTrClean } from "../units";
import { validateInputs } from "../validate";

const BOUND_EPSILON = 1e-9;

const LYMPH_AGE_UNITS: UnitOption[] = [
  { id: "years", label: "yıl", toCanonical: (v) => v, fromCanonical: (v) => v },
  { id: "months", label: "ay", toCanonical: (v) => v / 12, fromCanonical: (v) => v * 12 },
  { id: "days", label: "gün", toCanonical: (v) => v / 365.25, fromCanonical: (v) => v * 365.25 },
];

const ABS_COUNT_UNITS: UnitOption[] = [
  { id: "per_ul", label: "/µL", toCanonical: (v) => v, fromCanonical: (v) => v },
  { id: "e9_l", label: "×10⁹/L", toCanonical: (v) => v * 1000, fromCanonical: (v) => v / 1000 },
];

function getActiveSource(raw: RawInputValues): LymphSourceId {
  const v = raw.referenceSource?.raw;
  if (v === "garcia_prat_2019" || v === "shearer_2003") return v;
  return "besci_2021";
}

function isCordSelected(raw: RawInputValues): boolean {
  return getActiveSource(raw) === "besci_2021" && raw.sampleType?.raw === "cord";
}

function getActivePanel(raw: RawInputValues): LymphPanelId {
  const src = getActiveSource(raw);
  const fieldId = src === "besci_2021" ? "besciPanel" : src === "garcia_prat_2019" ? "garciaPanel" : "shearerPanel";
  const val = raw[fieldId]?.raw as LymphPanelId | undefined;
  const panels = LYMPH_SOURCES[src].panels;
  if (val && panels.some((p) => p.id === val)) return val;
  return panels[0].id;
}

function getActiveUnitFilter(raw: RawInputValues): "pct" | "abs" {
  const src = getActiveSource(raw);
  const panelId = getActivePanel(raw);
  const panelDef = LYMPH_SOURCES[src].panels.find((p) => p.id === panelId) ?? LYMPH_SOURCES[src].panels[0];
  if (panelDef.hasPct && panelDef.hasAbs) {
    return raw.measureUnit?.raw === "abs" ? "abs" : "pct";
  }
  return panelDef.hasPct ? "pct" : "abs";
}

const inputs: InputFieldDef[] = [
  {
    kind: "select",
    id: "referenceSource",
    label: "Değerlendirme kaynağı (Makale)",
    required: true,
    defaultValue: "besci_2021",
    hint: "Seçilen makalenin kendi yaş aralıkları, CD belirteç paneli ve istatistik sınırları kullanılır",
    options: [
      { value: "besci_2021", label: "Besci 2021 (TR) (önerilen)" },
      { value: "garcia_prat_2019", label: "Garcia-Prat 2019" },
      { value: "shearer_2003", label: "Shearer 2003 (P1009)" },
    ],
  },
  {
    kind: "select",
    id: "sampleType",
    label: "Örnek türü",
    required: true,
    defaultValue: "peripheral",
    options: [
      { value: "peripheral", label: "Periferik kan" },
      { value: "cord", label: "Kord kanı" },
    ],
    visibleWhen: (raw) => getActiveSource(raw) === "besci_2021",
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
    visibleWhen: (raw) => !isCordSelected(raw),
  },
  {
    kind: "number",
    id: "age",
    label: "Yaş",
    required: true,
    placeholder: "ör. 3",
    hint: "Yıl, ay veya gün seçilebilir (Besci: 0–50 yaş; Garcia-Prat: 1 ay–18 yaş; Shearer: 0–18 yaş)",
    canonicalUnit: "yıl",
    units: LYMPH_AGE_UNITS,
    defaultUnitId: "years",
    hardMin: 0,
    hardMax: 50,
    visibleWhen: (raw) => !isCordSelected(raw) && (raw.ageMode?.raw || "direct") === "direct",
  },
  {
    kind: "date",
    id: "birthDate",
    label: "Doğum tarihi",
    required: true,
    visibleWhen: (raw) => !isCordSelected(raw) && raw.ageMode?.raw === "dates",
  },
  {
    kind: "date",
    id: "examDate",
    label: "Örnek / Muayene tarihi",
    required: true,
    defaultToday: true,
    hint: "Varsayılan bugündür; doğum tarihinden önce olamaz",
    visibleWhen: (raw) => !isCordSelected(raw) && raw.ageMode?.raw === "dates",
  },
  {
    kind: "select",
    id: "besciPanel",
    label: "Hücre paneli (Besci 2021)",
    required: true,
    defaultValue: "general",
    options: LYMPH_SOURCES.besci_2021.panels.map((p) => ({ value: p.id, label: p.label })),
    visibleWhen: (raw) => getActiveSource(raw) === "besci_2021",
  },
  {
    kind: "select",
    id: "garciaPanel",
    label: "Hücre paneli (Garcia-Prat 2019)",
    required: true,
    defaultValue: "general",
    options: LYMPH_SOURCES.garcia_prat_2019.panels.map((p) => ({ value: p.id, label: p.label })),
    visibleWhen: (raw) => getActiveSource(raw) === "garcia_prat_2019",
  },
  {
    kind: "select",
    id: "shearerPanel",
    label: "Hücre paneli (Shearer 2003)",
    required: true,
    defaultValue: "general",
    options: LYMPH_SOURCES.shearer_2003.panels.map((p) => ({ value: p.id, label: p.label })),
    visibleWhen: (raw) => getActiveSource(raw) === "shearer_2003",
  },
  {
    kind: "select",
    id: "measureUnit",
    label: "Değerlendirme birimi",
    required: true,
    defaultValue: "pct",
    hint: "Aynı panel için yüzde (%) veya mutlak hücre sayısı (/µL ya da ×10⁹/L) seçilebilir",
    options: [
      { value: "pct", label: "Yüzde (%)" },
      { value: "abs", label: "Mutlak sayı (/µL)" },
    ],
    visibleWhen: (raw) => {
      const src = getActiveSource(raw);
      const panelId = getActivePanel(raw);
      const panelDef = LYMPH_SOURCES[src].panels.find((p) => p.id === panelId);
      return Boolean(panelDef && panelDef.hasPct && panelDef.hasAbs);
    },
  },
  ...ALL_LYMPH_MARKERS.map((m): InputFieldDef => {
    const base: InputFieldDef = {
      kind: "number",
      id: m.id,
      label: m.label,
      required: false,
      placeholder: m.placeholder,
      canonicalUnit: m.unitKind === "pct" ? "%" : m.unitKind === "trec" ? "/100 ng DNA" : "/µL",
      ...(m.unitKind === "abs" ? { units: ABS_COUNT_UNITS, defaultUnitId: "per_ul" } : {}),
      hardMin: 0,
      hardMax: m.unitKind === "pct" ? 100 : m.unitKind === "trec" ? 10000 : 100000,
      visibleWhen: (raw) => {
        if (getActiveSource(raw) !== m.sourceId) return false;
        if (getActivePanel(raw) !== m.panelId) return false;
        const unit = getActiveUnitFilter(raw);
        if (m.unitKind === "trec") return unit === "pct";
        return m.unitKind === unit;
      },
    };
    return base;
  }),
];

function formatCalendarAgeDisplay(cal: CalendarAge): string {
  if (cal.totalDays < 40) return `${cal.totalDays} gün`;
  if (cal.completedYears < 1) {
    return cal.remainingDays > 0 ? `${cal.remainingMonths} ay ${cal.remainingDays} gün` : `${cal.remainingMonths} ay`;
  }
  return cal.remainingMonths > 0 ? `${cal.completedYears} yıl ${cal.remainingMonths} ay` : `${cal.completedYears} yıl`;
}

function formatDirectAgeDisplay(totalDays: number, ageYearsDecimal: number): string {
  if (totalDays < 40 - BOUND_EPSILON) return `${Math.round(totalDays)} gün`;
  if (ageYearsDecimal < 1 - BOUND_EPSILON) return `${formatTrClean(ageYearsDecimal * 12, 1)} ay`;
  return `${formatTrClean(ageYearsDecimal, 2)} yıl`;
}

function buildFullAgeReferenceTable(
  sourceId: LymphSourceId,
  panelId: LymphPanelId,
  unitFilter: "pct" | "abs",
  activeAgeIndex: number
): OutputTable {
  const src = LYMPH_SOURCES[sourceId];
  const panelDef = src.panels.find((p) => p.id === panelId) ?? src.panels[0];
  const effectiveUnit: "pct" | "abs" =
    panelDef.hasPct && panelDef.hasAbs ? unitFilter : panelDef.hasPct ? "pct" : "abs";
  const markers = getLymphMarkersFor(sourceId, panelDef.id, effectiveUnit);
  const unitHeading = effectiveUnit === "pct" ? "%" : "hücre/µL";

  return {
    caption: `${src.shortLabel} — ${panelDef.label} Tüm Yaş Grupları Normal Değer Tablosu (${unitHeading}, aralık [medyan]; seçili grup ★ ile işaretli)`,
    columns: ["Yaş Grubu", ...markers.map((m) => m.shortLabel)],
    rows: src.ageGroups.map((g, ageIdx) => [
      `${g.label}${ageIdx === activeAgeIndex ? " ★" : ""}`,
      ...markers.map((m) => {
        const rg = m.byAge[ageIdx];
        return `${formatLymphRange(rg, m.unitKind)} (${formatLymphMedian(rg, m.unitKind)})`;
      }),
    ]),
    highlightRows: activeAgeIndex >= 0 ? [activeAgeIndex] : undefined,
  };
}

export const lymphocyteSubsetsTool: CalculatorDefinition = {
  id: "lymphocyte_subsets",
  code: CALCULATOR_CODES.lymphocyte_subsets,
  title: "Lenfosit Alt Grupları (Akım Sitometri İmmünofenotipleme)",
  shortTitle: "Lenfosit Alt Grupları",
  category: "immunology",
  categoryLabel: "İmmünoloji",
  summary:
    "Periferik kan lenfosit alt grupları (CD3/4/8/19/NK), T/B bellek-naif farklılaşması, TCR, RTE, DNT, Treg ve TREC sonuçlarını seçilen makaleye (Besci 2021, Garcia-Prat 2019, Shearer 2003) göre değerlendirir.",
  keywords: [
    "immünoloji",
    "immunoloji",
    "lenfosit",
    "alt grup",
    "akım sitometri",
    "flow sitometri",
    "immünofenotipleme",
    "cd3",
    "cd4",
    "cd8",
    "cd19",
    "nk",
    "cd16",
    "cd56",
    "t hücresi",
    "b hücresi",
    "naif",
    "bellek",
    "temra",
    "treg",
    "rte",
    "dnt",
    "tcr",
    "trec",
    "class-switched",
    "besci",
    "garcia-prat",
    "shearer",
    "p1009",
    "scid",
    "alps",
  ],
  inputs,
  formulaSummary: [
    "Değerlendirme, seçilen birincil makalenin kendi yaş aralıkları (yaş yuvarlaması olmadan) ve kendi CD belirteç paneli üzerinden yapılır.",
    "Besci ve ark. (2021, Türkiye) medyan ile %95 güven düzeyinde %90 iki yönlü tolerans aralığı (Tiˡᵒ–Tiᵘᵖ) raporlar; kord kanı ve 0 gün–50 yaş aralığını kapsar.",
    "Garcia-Prat ve ark. (2019, HIPC) ve Shearer ve ark. (2003, PACTG P1009) medyan ve 10.–90. persentil (P10–P90) değerlerini raporlar.",
    "Mutlak hücre sayıları kanonik olarak hücre/µL (/mm³) cinsinden değerlendirilir; ×10⁹/L girişi otomatik olarak ×1000 ile hücre/µL birimine dönüştürülür.",
  ],
  validityAndLimits: [
    "Akım sitometri sonuçları laboratuvar, antikor klonu, kapılama (gating) stratejisi ve cihaza göre anlamlı değişkenlik gösterebilir (Shearer et al., 2003); seri izlem mümkünse aynı laboratuvarda yapılmalıdır.",
    "Garcia-Prat (2019) kohortu 1 ay–18 yaş aralığını kapsar; yenidoğan (<30 gün) hastalar 0–2 yaş satırında bilgi uyarısıyla gösterilir. Yenidoğanlar için Besci (2021) veya Shearer (2003) tercih edilmelidir.",
    "Garcia-Prat (2019) Tablo 3'te 0–2 yaş CD4+ EM mutlak, 0–4 yaş CD8+ CM mutlak ve 0–2 yaş Transizyonel B mutlak hücrelerinde orijinal yayında P10 > P90 basım tutarsızlığı bulunduğundan bu hücrelerde otomatik sınıflama devre dışı bırakılır.",
    "Shearer (2003) Tablo III'te 12–18 yaş CD8+CD38+ mutlak P90 değeri orijinal yayında 5,70 (5700/µL) basılmıştır (olası dizgi: 0,57); orijinal basılı değer korunarak dipnotla belirtilmiştir.",
    "Besci (2021) Tablo 5'te 1–≤2 yaş Naif CD4+ (CD4+CD45RA+CD27+) sınırı '51.493' basılmıştır (51,4–93 olarak düzeltildi).",
  ],
  references: [
    {
      citation:
        "Besci Ö, Başer D, Öğülür İ, Berberoğlu AC, Kıykım A, Besci T, Leblebici A, Ellidokuz H, Boran P, Özek E, Haklar G, Özen A, Barış S, Aydıner E. Reference values for T and B lymphocyte subpopulations in Turkish children and adults. Turk J Med Sci. 2021;51(4):1814–1824.",
      year: 2021,
      doi: "10.3906/sag-2010-176",
      url: "https://www.ncbi.nlm.nih.gov/pmc/articles/PMC8569764/",
      urlLabel: "PMC8569764",
    },
    {
      citation:
        "Garcia-Prat M, Álvarez-Sierra D, Aguiló-Cucurull A, Salgado-Perandrés S, Briongos-Sebastian S, Franco-Jarava C, Martin-Nalda A, Colobran R, Montserrat I, Hernández-González M, Pujol-Borrell R, Soler-Palacin P, Martínez-Gallo M. Extended immunophenotyping reference values in a healthy pediatric population. Cytometry B Clin Cytom. 2019;96(3):223–233.",
      year: 2019,
      doi: "10.1002/cyto.b.21728",
      pmid: "30334372",
    },
    {
      citation:
        "Shearer WT, Rosenblatt HM, Gelman RS, Oyomopito R, Plaeger S, Stiehm ER, Wara DW, Douglas SD, Luzuriaga K, McFarland EJ, Yogev R, Rathore MH, Levy W, Graham BL, Spector SA; Pediatric AIDS Clinical Trials Group. Lymphocyte subsets in healthy children from birth through 18 years of age: the Pediatric AIDS Clinical Trials Group P1009 study. J Allergy Clin Immunol. 2003;112(5):973–980.",
      year: 2003,
      doi: "10.1016/j.jaci.2003.07.003",
      pmid: "14610491",
    },
  ],
  validate: (raw) =>
    validateInputs(inputs, raw, (canonical) => {
      const source = canonical.referenceSource as LymphSourceId;
      const isCord = source === "besci_2021" && canonical.sampleType === "cord";
      const fieldErrors: Record<string, string> = {};

      if (!isCord) {
        const ageMode = canonical.ageMode as string;
        if (ageMode === "direct") {
          const ageYears = canonical.age as number;
          if ((source === "garcia_prat_2019" || source === "shearer_2003") && ageYears >= 19 - BOUND_EPSILON) {
            fieldErrors.age = `${LYMPH_SOURCES[source].shortLabel} referansı 18 yaşa kadar (≤18 yaş) geçerlidir; >18 yaş için Besci (2021) seçin.`;
            return { fieldErrors };
          }
        } else if (ageMode === "dates") {
          const birthDate = canonical.birthDate as string;
          const examDate = canonical.examDate as string;
          const cal = calculateCalendarAge(birthDate, examDate);
          if (!cal) {
            fieldErrors.examDate = "Örnek / muayene tarihi doğum tarihinden önce olamaz.";
            return { fieldErrors };
          }
          if (cal.completedYears > 50) {
            fieldErrors.examDate = "Besci (2021) referansı en fazla 50 yaşına kadar tanımlıdır.";
            return { fieldErrors };
          }
          if ((source === "garcia_prat_2019" || source === "shearer_2003") && cal.completedYears >= 19) {
            fieldErrors.examDate = `${LYMPH_SOURCES[source].shortLabel} referansı 18 yaşa kadar geçerlidir; >18 yaş için Besci (2021) seçin.`;
            return { fieldErrors };
          }
        }
      }

      const panelId = getActivePanel(raw);
      const unitFilter = getActiveUnitFilter(raw);
      const visibleMarkers = getLymphMarkersFor(source, panelId, unitFilter);
      const hasAnyValue = visibleMarkers.some((m) => typeof canonical[m.id] === "number");
      if (!hasAnyValue) {
        return {
          incomplete:
            "Değerlendirme ve yaşa özgü referans karşılaştırması için aktif panelde en az bir hasta sonucu girin.",
        };
      }

      return null;
    }),
  compute: (canonical) => {
    const source = canonical.referenceSource as LymphSourceId;
    const isCord = source === "besci_2021" && canonical.sampleType === "cord";
    const ageMode = isCord ? "cord" : (canonical.ageMode as string);

    const panelId: LymphPanelId =
      source === "besci_2021"
        ? (canonical.besciPanel as LymphPanelId)
        : source === "garcia_prat_2019"
          ? (canonical.garciaPanel as LymphPanelId)
          : (canonical.shearerPanel as LymphPanelId);
    const panelDef = LYMPH_SOURCES[source].panels.find((p) => p.id === panelId) ?? LYMPH_SOURCES[source].panels[0];
    const unitFilter: "pct" | "abs" =
      panelDef.hasPct && panelDef.hasAbs
        ? ((canonical.measureUnit as "pct" | "abs") ?? "pct")
        : panelDef.hasPct
          ? "pct"
          : "abs";

    let totalDays = 0;
    let ageDisplay = "Kord kanı";
    let ageStepExpression = "Kord kanı";

    if (ageMode === "dates") {
      const birthDate = canonical.birthDate as string;
      const examDate = canonical.examDate as string;
      const cal = calculateCalendarAge(birthDate, examDate)!;
      totalDays = cal.totalDays;
      ageDisplay = formatCalendarAgeDisplay(cal);
      ageStepExpression = `${birthDate} → ${examDate} (${cal.totalDays} gün; ${ageDisplay})`;
    } else if (ageMode === "direct") {
      const ageYears = canonical.age as number;
      const resolved = resolveDirectAge(ageYears);
      totalDays = resolved.totalDays;
      ageDisplay = formatDirectAgeDisplay(resolved.totalDays, resolved.ageYearsDecimal);
      ageStepExpression = `${ageDisplay} (${Math.round(totalDays)} gün)`;
    }

    const patientValues: Record<string, number | null> = {};
    for (const m of ALL_LYMPH_MARKERS) {
      const v = canonical[m.id];
      patientValues[m.id] = typeof v === "number" ? v : null;
    }

    const evalRes = evaluateLymphocyteSubsets({
      sourceId: source,
      panelId: panelDef.id,
      unitFilter,
      totalDays,
      isCord,
      patientValues,
    })!;

    const warnings: ClinicalWarning[] = [];

    if (source === "garcia_prat_2019" && !isCord && totalDays < 30) {
      warnings.push({
        id: "garcia_neonate_note",
        severity: "info",
        title: "Garcia-Prat (2019) — Yenidoğan (<1 ay) kapsam notu",
        message:
          "Garcia-Prat (2019) kohortu 1 ay–18 yaş çocukları içerir; 0–29 günlük yenidoğanlar için Besci (2021) veya Shearer (2003) kaynağının kullanılması önerilir.",
        includeInCopy: false,
      });
    }

    // Klinik güvenlik uyarıları: Ağır T lenfopenisi (SCID alarmı), belirgin B düşüklüğü, yüksek DNT
    const cd3Abs = patientValues.b_cd3_abs ?? patientValues.g_cd3_abs ?? patientValues.s_cd3_abs;
    if (cd3Abs !== null && cd3Abs !== undefined && cd3Abs < 300) {
      warnings.push({
        id: "lymph_scid_alert",
        severity: "critical",
        title: "Ağır T lenfopenisi (CD3+ < 300/µL)",
        message:
          "CD3+ T lenfosit sayısı < 300/µL saptandı. Özellikle süt çocuklarında ağır kombine immün yetmezlik (SCID) açısından acil çocuk immünoloji değerlendirmesi, canlı aşılardan kaçınılması ve ışınlanmış kan ürünü önlemi gerekir.",
        includeInCopy: true,
      });
    }

    const cd19Abs = patientValues.b_cd19_abs ?? patientValues.g_cd19_abs ?? patientValues.s_cd19_abs;
    const cd19Pct = patientValues.b_cd19_pct ?? patientValues.g_cd19_pct ?? patientValues.s_cd19_pct;
    if (
      (cd19Pct !== null && cd19Pct !== undefined && cd19Pct < 2) ||
      (cd19Abs !== null && cd19Abs !== undefined && cd19Abs < 50)
    ) {
      warnings.push({
        id: "lymph_low_b_cells",
        severity: "warning",
        title: "Belirgin düşük B lenfosit (CD19+)",
        message:
          "CD19+ B hücresi belirgin düşük (< %2 veya < 50/µL); konjenital agammaglobulinemi (örn. XLA/BTK) veya kombine immün yetmezlik açısından değerlendirilmelidir.",
        includeInCopy: true,
      });
    }

    const dntRow = evalRes.rows.find((r) => r.marker.id === "b_dnt_pct");
    if (dntRow && dntRow.value !== null && dntRow.status === "high") {
      warnings.push({
        id: "lymph_high_dnt",
        severity: "warning",
        title: "Artmış DNT (Double Negative T) hücresi",
        message:
          "Yaşa göre yüksek DNT yüzdesi otoimmün lenfoproliferatif sendrom (ALPS) ve immün disregülasyon bozuklukları ayırıcı tanısında önemlidir.",
        includeInCopy: true,
      });
    }

    const lowRows = evalRes.rows.filter((r) => r.status === "low");
    const highRows = evalRes.rows.filter((r) => r.status === "high");
    if (lowRows.length > 0 && !(cd3Abs !== null && cd3Abs !== undefined && cd3Abs < 300)) {
      warnings.push({
        id: "lymph_low_summary",
        severity: "warning",
        title: "Yaşa göre düşük lenfosit alt grubu saptandı",
        message: `${lowRows
          .map(
            (r) =>
              `${r.marker.shortLabel}: ${formatTrClean(r.value!, r.marker.unitKind === "pct" ? 2 : 0)} ${r.unitLabel}`
          )
          .join(
            ", "
          )} seçili kaynağın (${evalRes.sourceShortLabel}, ${evalRes.ageGroup.label}) alt sınırının altındadır.`,
        includeInCopy: true,
      });
    }
    if (highRows.length > 0 && !(dntRow && dntRow.status === "high" && highRows.length === 1)) {
      warnings.push({
        id: "lymph_high_summary",
        severity: "info",
        title: "Yaşa göre yüksek lenfosit alt grubu",
        message: `${highRows
          .map(
            (r) =>
              `${r.marker.shortLabel}: ${formatTrClean(r.value!, r.marker.unitKind === "pct" ? 2 : 0)} ${r.unitLabel}`
          )
          .join(", ")} seçili kaynağın üst sınırının üzerindedir.`,
        includeInCopy: false,
      });
    }

    const metrics: OutputMetric[] = [
      {
        id: "activeGroup",
        label: "Aktif Kaynak ve Yaş Grubu",
        valueText: evalRes.ageGroup.label,
        sublabel: `${evalRes.sourceShortLabel} · ${evalRes.panelLabel} · Yaş: ${ageDisplay}`,
        primary: true,
        tone: evalRes.abnormalCount > 0 ? "warning" : "info",
      },
      ...evalRes.rows
        .filter((r) => r.value !== null)
        .map((r): OutputMetric => ({
          id: `metric_${r.marker.id}`,
          label: `${r.marker.shortLabel} — ${r.statusLabel}`,
          valueText: formatTrClean(r.value!, r.marker.unitKind === "pct" ? 2 : 0),
          unit: r.unitLabel,
          sublabel: `Ref (${evalRes.ageGroup.label}): ${r.rangeText} (med: ${r.medianText})`,
          tone: r.tone,
        })),
    ];

    const evaluationTable: OutputTable = {
      caption: `${evalRes.sourceShortLabel} — ${evalRes.ageGroup.label} (${evalRes.panelLabel}) Hasta Değerlendirmesi (girilen belirteçler ★ ile işaretli)`,
      columns: ["Belirteç", "Hasta", "Durum", "Normal Aralık", "Medyan"],
      rows: evalRes.rows.map((r) => [
        `${r.marker.label}${r.value !== null ? " ★" : ""}`,
        r.value !== null ? `${formatTrClean(r.value, r.marker.unitKind === "pct" ? 2 : 0)} ${r.unitLabel}` : "—",
        r.statusLabel,
        `${r.rangeText} ${r.unitLabel}`,
        `${r.medianText} ${r.unitLabel}`,
      ]),
      highlightRows: evalRes.rows.flatMap((r, idx) => (r.value !== null ? [idx] : [])),
    };

    const fullAgeTable = buildFullAgeReferenceTable(source, panelDef.id, unitFilter, evalRes.ageIndex);

    const steps: CalculationStep[] = [
      {
        label: "Adım 1 — Yaş ve Kaynak Seçimi",
        expression: `${ageStepExpression} · ${evalRes.sourceFullLabel}`,
        resultText: evalRes.ageGroup.label,
      },
      {
        label: "Adım 2 — Panel ve İstatistik Yöntemi",
        expression: `${evalRes.panelLabel} · ${evalRes.statsLabel}`,
        resultText: `${evalRes.enteredCount} belirteç girildi`,
      },
      ...evalRes.rows
        .filter((r) => r.value !== null)
        .map((r, idx) => ({
          label: `Adım ${idx + 3} — ${r.marker.shortLabel}`,
          expression: `${formatTrClean(r.value!, r.marker.unitKind === "pct" ? 2 : 0)} ${r.unitLabel} vs ref ${r.rangeText} (med ${r.medianText})`,
          resultText: r.statusLabel,
        })),
    ];

    const interpretationParts = [
      `${evalRes.sourceFullLabel} (${evalRes.ageGroup.label}, ${evalRes.statsLabel}) esas alınarak ${evalRes.enteredCount} belirteç değerlendirildi; ${
        evalRes.abnormalCount === 0
          ? "girilen tüm sonuçlar seçili referans aralığı içindedir."
          : `${evalRes.abnormalCount} sonuç seçili referans aralığı dışındadır.`
      }`,
      ...evalRes.errataNotes.map((n) => `† ${n}`),
    ];

    const summaryParts = evalRes.rows
      .filter((r) => r.value !== null)
      .map(
        (r) =>
          `${r.marker.shortLabel} ${formatTrClean(r.value!, r.marker.unitKind === "pct" ? 2 : 0)} ${r.unitLabel} (${r.statusLabel}; ref ${r.rangeText}, med ${r.medianText})`
      );

    const summaryLine = `Lenfosit Alt Grupları (Yaş: ${ageDisplay}, ${evalRes.sourceShortLabel} [${evalRes.ageGroup.label}]): ${summaryParts.join("; ")}`;

    return {
      metrics,
      tables: [evaluationTable, fullAgeTable],
      interpretation: {
        title: "Değerlendirme özeti ve kaynak notu",
        text: interpretationParts.join(" "),
        tone: evalRes.abnormalCount > 0 ? "warning" : "info",
      },
      warnings,
      steps,
      summaryLine,
    };
  },
};
