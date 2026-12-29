import { CALCULATOR_CODES } from "@shared/constants";
import {
  AKSU_2006_GROUPS,
  BAYRAM_2019_GROUPS,
  BERKEL_1994_GROUPS,
  IG_MARKERS,
  IG_SOURCE_META,
  TEZCAN_1996_GROUPS,
  type IgMarkerId,
  type IgRangeBasis,
  type IgSourceId,
} from "../data/immunoglobulinsData";
import { evaluateImmunoglobulins } from "../formulas/immunoglobulins";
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

const IG_AGE_UNITS: UnitOption[] = [
  { id: "years", label: "yıl", toCanonical: (v) => v, fromCanonical: (v) => v },
  { id: "months", label: "ay", toCanonical: (v) => v / 12, fromCanonical: (v) => v * 12 },
  { id: "days", label: "gün", toCanonical: (v) => v / 365.25, fromCanonical: (v) => v * 365.25 },
];

const IG_CONC_UNITS: UnitOption[] = [
  { id: "mg_dl", label: "mg/dL", toCanonical: (v) => v, fromCanonical: (v) => v },
  { id: "g_l", label: "g/L", toCanonical: (v) => v * 100, fromCanonical: (v) => v / 100 },
];

type IgPanelId = "basic" | "subclasses" | "all";

function getActiveSource(raw: RawInputValues): IgSourceId {
  const v = raw.referenceSource?.raw;
  if (v === "aksu_2006" || v === "tezcan_1996" || v === "berkel_1994") return v;
  return "bayram_2019";
}

const inputs: InputFieldDef[] = [
  {
    kind: "select",
    id: "referenceSource",
    label: "Değerlendirme kaynağı (Makale)",
    required: true,
    defaultValue: "bayram_2019",
    hint: "Seçilen makalenin kendi yaş aralıkları ve referans sınırları esas alınır",
    options: [
      { value: "bayram_2019", label: "Bayram 2019 (TR) (önerilen)" },
      { value: "aksu_2006", label: "Aksu 2006 (TR)" },
      { value: "tezcan_1996", label: "Tezcan 1996 (TR)" },
      { value: "berkel_1994", label: "Berkel 1994 (IgG1–3)" },
    ],
  },
  {
    kind: "select",
    id: "rangeBasis",
    label: "Değerlendirme aralığı",
    required: true,
    defaultValue: "min_max",
    hint: "Min–Maks sağlıklı birey aralığıdır; %95 GA grup ortalamasının dar güven aralığıdır",
    options: [
      { value: "min_max", label: "Min–Maks (önerilen)" },
      { value: "ci95", label: "%95 GA (ortalama — bireysel önerilmez)" },
    ],
    visibleWhen: (raw) => {
      const s = getActiveSource(raw);
      return s === "bayram_2019" || s === "aksu_2006";
    },
  },
  {
    kind: "select",
    id: "sampleType",
    label: "Örnek türü",
    required: true,
    defaultValue: "peripheral",
    options: [
      { value: "peripheral", label: "Periferik kan" },
      { value: "cord", label: "Kord serumu" },
    ],
    visibleWhen: (raw) => getActiveSource(raw) === "berkel_1994",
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
    visibleWhen: (raw) => !(getActiveSource(raw) === "berkel_1994" && raw.sampleType?.raw === "cord"),
  },
  {
    kind: "number",
    id: "age",
    label: "Yaş",
    required: true,
    placeholder: "ör. 4",
    hint: "Yıl, ay veya gün seçilebilir (Bayram: 0–18 yaş; Aksu/Berkel: 0–erişkin; Tezcan: ≥1 ay)",
    canonicalUnit: "yıl",
    units: IG_AGE_UNITS,
    defaultUnitId: "years",
    hardMin: 0,
    hardMax: 100,
    visibleWhen: (raw) =>
      !(getActiveSource(raw) === "berkel_1994" && raw.sampleType?.raw === "cord") &&
      (raw.ageMode?.raw || "direct") === "direct",
  },
  {
    kind: "date",
    id: "birthDate",
    label: "Doğum tarihi",
    required: true,
    visibleWhen: (raw) =>
      !(getActiveSource(raw) === "berkel_1994" && raw.sampleType?.raw === "cord") && raw.ageMode?.raw === "dates",
  },
  {
    kind: "date",
    id: "examDate",
    label: "Örnek / Muayene tarihi",
    required: true,
    defaultToday: true,
    hint: "Varsayılan bugündür; doğum tarihinden önce olamaz",
    visibleWhen: (raw) =>
      !(getActiveSource(raw) === "berkel_1994" && raw.sampleType?.raw === "cord") && raw.ageMode?.raw === "dates",
  },
  {
    kind: "select",
    id: "panel",
    label: "Değerlendirilecek panel",
    required: true,
    defaultValue: "all",
    options: [
      { value: "all", label: "Tümü" },
      { value: "basic", label: "Temel Ig (G, A, M)" },
      { value: "subclasses", label: "IgG Alt Grupları" },
    ],
    visibleWhen: (raw) => getActiveSource(raw) !== "berkel_1994",
  },
  ...IG_MARKERS.map((m): InputFieldDef => ({
    kind: "number",
    id: m.id,
    label: `Hasta ${m.label}`,
    required: false,
    placeholder: m.placeholder,
    canonicalUnit: "mg/dL",
    units: IG_CONC_UNITS,
    defaultUnitId: "mg_dl",
    hardMin: 0,
    hardMax: 15000,
  })),
];

function formatCalendarAgeDisplay(cal: CalendarAge): string {
  if (cal.totalDays < 31) return `${cal.totalDays} gün`;
  if (cal.completedYears < 1) {
    return cal.remainingDays > 0 ? `${cal.remainingMonths} ay ${cal.remainingDays} gün` : `${cal.remainingMonths} ay`;
  }
  return cal.remainingMonths > 0 ? `${cal.completedYears} yıl ${cal.remainingMonths} ay` : `${cal.completedYears} yıl`;
}

function formatDirectAgeDisplay(totalDays: number, ageYearsDecimal: number): string {
  if (totalDays < 31 - BOUND_EPSILON) return `${Math.round(totalDays)} gün`;
  if (ageYearsDecimal < 1 - BOUND_EPSILON) return `${formatTrClean(ageYearsDecimal * 12, 1)} ay`;
  return `${formatTrClean(ageYearsDecimal, 2)} yıl`;
}

function fmtIgValue(value: number): string {
  return formatTrClean(value, value < 20 ? 2 : 1);
}

function fmtRange(low: number, high: number, decimals = 1): string {
  return `${formatTrClean(low, decimals)}–${formatTrClean(high, decimals)}`;
}

function buildFullAgeReferenceTables(
  sourceId: IgSourceId,
  rangeBasis: IgRangeBasis,
  activeGroupId: string,
  panel: IgPanelId
): OutputTable[] {
  const tables: OutputTable[] = [];

  if (sourceId === "bayram_2019" || sourceId === "aksu_2006") {
    const groups = sourceId === "bayram_2019" ? BAYRAM_2019_GROUPS : AKSU_2006_GROUPS;
    const sourceLabel = IG_SOURCE_META[sourceId].shortLabel;
    const basisLabel = rangeBasis === "min_max" ? "Min–Maks" : "%95 GA";

    const formatCell = (
      entry: { min: number; max: number; ciLow: number; ciHigh: number; erratumNote?: string } | undefined
    ): string => {
      if (!entry) return "—";
      if (rangeBasis === "min_max") return fmtRange(entry.min, entry.max, 1);
      return `${fmtRange(entry.ciLow, entry.ciHigh, 1)}${entry.erratumNote ? "†" : ""}`;
    };

    if (panel !== "subclasses") {
      const activeIdx = groups.findIndex((g) => g.id === activeGroupId);
      tables.push({
        caption: `${sourceLabel} — Yaşa Göre Serum IgG, IgA, IgM Normal Değerleri (${basisLabel}, mg/dL; seçili grup ★ ile işaretli)`,
        columns: ["Yaş Grubu", "IgG", "IgA", "IgM"],
        rows: groups.map((g) => [
          `${g.label}${g.id === activeGroupId ? " ★" : ""}`,
          formatCell(g.values.igg),
          formatCell(g.values.iga),
          formatCell(g.values.igm),
        ]),
        ...(activeIdx >= 0 ? { highlightRows: [activeIdx] } : {}),
      });
    }

    if (panel !== "basic") {
      const subGroups = groups.filter((g) => g.values.igg1 || g.values.igg2 || g.values.igg3 || g.values.igg4);
      const activeSubIdx = subGroups.findIndex((g) => g.id === activeGroupId);
      tables.push({
        caption: `${sourceLabel} — Yaşa Göre IgG Alt Grupları Normal Değerleri (${basisLabel}, mg/dL; seçili grup ★ ile işaretli)`,
        columns: ["Yaş Grubu", "IgG1", "IgG2", "IgG3", "IgG4"],
        rows: subGroups.map((g) => [
          `${g.label}${g.id === activeGroupId ? " ★" : ""}`,
          formatCell(g.values.igg1),
          formatCell(g.values.igg2),
          formatCell(g.values.igg3),
          formatCell(g.values.igg4),
        ]),
        ...(activeSubIdx >= 0 ? { highlightRows: [activeSubIdx] } : {}),
      });
    }
    return tables;
  }

  if (sourceId === "tezcan_1996") {
    const activeIdx = TEZCAN_1996_GROUPS.findIndex((g) => g.id === activeGroupId);
    if (panel !== "subclasses") {
      tables.push({
        caption: "Tezcan (1996) — Yaşa Göre IgG, IgA, IgM Normal Değerleri (±2 SD, mg/dL; seçili grup ★ ile işaretli)",
        columns: ["Yaş Grubu", "IgG (±2 SD)", "IgA (±2 SD)", "IgM (±2 SD)"],
        rows: TEZCAN_1996_GROUPS.map((g) => [
          `${g.label}${g.id === "1_2m" ? " (±1 SD)" : ""}${g.id === activeGroupId ? " ★" : ""}`,
          g.values.igg ? fmtRange(g.values.igg.sd2Low, g.values.igg.sd2High, 1) : "—",
          g.values.iga ? fmtRange(g.values.iga.sd2Low, g.values.iga.sd2High, 1) : "—",
          g.values.igm ? fmtRange(g.values.igm.sd2Low, g.values.igm.sd2High, 1) : "—",
        ]),
        ...(activeIdx >= 0 ? { highlightRows: [activeIdx] } : {}),
      });
    }
    if (panel !== "basic") {
      tables.push({
        caption:
          "Tezcan (1996) / Hacettepe — Yaşa Göre IgG1–IgG3 Normal Değerleri (±2 SD, mg/dL; seçili grup ★ ile işaretli)",
        columns: ["Yaş Grubu", "IgG1 (±2 SD)", "IgG2 (±2 SD)", "IgG3 (±2 SD)"],
        rows: TEZCAN_1996_GROUPS.map((g) => [
          `${g.label}${g.id === "1_2m" ? " (±1 SD)" : ""}${g.id === activeGroupId ? " ★" : ""}`,
          g.values.igg1 ? fmtRange(g.values.igg1.sd2Low, g.values.igg1.sd2High, 1) : "—",
          g.values.igg2 ? fmtRange(g.values.igg2.sd2Low, g.values.igg2.sd2High, 1) : "—",
          g.values.igg3 ? fmtRange(g.values.igg3.sd2Low, g.values.igg3.sd2High, 1) : "—",
        ]),
        ...(activeIdx >= 0 ? { highlightRows: [activeIdx] } : {}),
      });
    }
    return tables;
  }

  // Berkel & Tezcan (1994)
  const activeBerkelIdx = BERKEL_1994_GROUPS.findIndex((g) => g.id === activeGroupId);
  tables.push({
    caption: "Berkel & Tezcan (1994) — Yaşa Göre IgG1–IgG3 Normal Değerleri (RID, mg/dL; seçili grup ★ ile işaretli)",
    columns: ["Yaş Grubu", "IgG1", "IgG2", "IgG3"],
    rows: BERKEL_1994_GROUPS.map((g) => [
      `${g.label}${g.id === activeGroupId ? " ★" : ""}`,
      g.values.igg1
        ? `${formatTrClean(g.values.igg1.geoMean, 0)} (${fmtRange(g.values.igg1.min, g.values.igg1.max, 0)})`
        : "—",
      g.values.igg2
        ? `${formatTrClean(g.values.igg2.geoMean, 0)} (${fmtRange(g.values.igg2.min, g.values.igg2.max, 0)})`
        : "—",
      g.values.igg3
        ? `${formatTrClean(g.values.igg3.geoMean, 0)} (${fmtRange(g.values.igg3.min, g.values.igg3.max, 0)})`
        : "—",
    ]),
    ...(activeBerkelIdx >= 0 ? { highlightRows: [activeBerkelIdx] } : {}),
  });
  return tables;
}

export const immunoglobulinsTool: CalculatorDefinition = {
  id: "immunoglobulins",
  code: CALCULATOR_CODES.immunoglobulins,
  title: "Serum İmmünoglobulinler ve IgG Alt Grupları",
  shortTitle: "İmmünoglobulinler & IgG1–4",
  category: "immunology",
  categoryLabel: "İmmünoloji",
  summary:
    "Hasta IgG, IgA, IgM ve IgG1–IgG4 sonuçlarını seçilen Türkiye referans makalesinin (Bayram 2019, Aksu 2006, Tezcan 1996, Berkel 1994) yaşa özgü normal değerleriyle değerlendirir.",
  keywords: [
    "immünoloji",
    "immunoloji",
    "immünoglobulin",
    "immunglobulin",
    "igg",
    "iga",
    "igm",
    "igg1",
    "igg2",
    "igg3",
    "igg4",
    "alt grup",
    "subclass",
    "hipogamaglobulinemi",
    "primer immün yetmezlik",
    "bayram",
    "aksu",
    "tezcan",
    "berkel",
    "normal değer",
  ],
  inputs,
  formulaSummary: [
    "Değerlendirme, kullanıcının seçtiği birincil makalenin kendi yaş aralıkları üzerinden yaş yuvarlaması yapılmadan gerçekleştirilir.",
    "Bayram (2019) ve Aksu (2006) nefelometrik çalışmalardır; tabloda hem gözlenen bireysel aralık (Min–Maks) hem grup ortalamasının %95 güven aralığı (%95 GA) birlikte sunulur.",
    "Tezcan (1996) Hacettepe birleşik tablosunda değerlendirme ±2 SD sınırlarına göre yapılır; < −3 SD ve > +3 SD değerleri belirgin sapma olarak işaretlenir.",
    "Berkel & Tezcan (1994) RID çalışmasındaki orijinal g/L değerleri 1 g/L = 100 mg/dL dönüşümüyle mg/dL cinsinden sunulur.",
  ],
  validityAndLimits: [
    "Serum immünoglobulin düzeyleri laboratuvar yöntemine (nefelometri, türbidimetri, RID), kite ve popülasyona göre farklılık gösterebilir; sonuçlar ölçüm yapan laboratuvarın referans aralığı ve klinik bulgularla birlikte yorumlanmalıdır.",
    "Bayram (2019) çalışması 0–18 yaş aralığını kapsar ve IgG alt grupları (IgG1–IgG4) yalnızca 2 yaş üstünde (>24 ay) çalışılmıştır.",
    "Tezcan (1996) tablosu 1–2 ay grubundan başlar (0–30 gün yenidoğan satırı ve IgG4 verisi içermez); yenidoğan dönemi için Bayram (2019), Aksu (2006) veya IgG1–3 için Berkel (1994) seçilmelidir.",
    "İlk 6 ayda maternal transplasental IgG geçişi ve ardından fizyolojik hipogamaglobulinemi dönemi dikkate alınmalıdır.",
    "Selektif IgA eksikliği 4 yaşından büyük çocuklarda, izole IgG4 eksikliği ise 10 yaşından büyük çocuklarda değerlendirilmelidir (Bayram et al., 2019; Bonilla et al., 2015).",
    "Bayram (2019) Tablo 5 (0–30 gün IgM %95 GA üst sınırı '5.18' → 25,18) ve Tablo 6 (9–11 yaş IgG1 maks '153' → 1530) orijinal baskı dizgi hataları şeffaf dipnotla düzeltilmiştir.",
  ],
  references: [
    {
      citation:
        "Bayram RO, Özdemir H, Emsen A, Türk Dağı H, Artaç H. Reference ranges for serum immunoglobulin (IgG, IgA, and IgM) and IgG subclass levels in healthy children. Turk J Med Sci. 2019;49(2):497–505.",
      year: 2019,
      doi: "10.3906/sag-1807-282",
      url: "https://www.ncbi.nlm.nih.gov/pmc/articles/PMC7018341/",
      urlLabel: "PMC7018341",
    },
    {
      citation:
        "Aksu G, Genel F, Koturoğlu G, Kurugöl Z, Kütükçüler N. Serum immunoglobulin (IgG, IgM, IgA) and IgG subclass concentrations in healthy children: a study using nephelometric technique. Turk J Pediatr. 2006;48(1):19–24.",
      year: 2006,
      pmid: "16562781",
    },
    {
      citation:
        "Tezcan İ, Berkel Aİ, Ersoy F, Sanal Ö. Sağlıklı Türk çocukları ve erişkinlerde türbidimetrik yöntemle bakılan serum immünglobülin düzeyleri. Çocuk Sağlığı ve Hastalıkları Dergisi. 1996;39(4):649–656.",
      year: 1996,
    },
    {
      citation:
        "Berkel Aİ, Tezcan İ, Ersoy F, Sanal Ö. Serum immunoglobulin G subclass values in healthy Turkish children and adults. Turk J Pediatr. 1994;36(3):197–204.",
      year: 1994,
      pmid: "7817415",
    },
  ],
  validate: (raw) =>
    validateInputs(inputs, raw, (canonical) => {
      const source = canonical.referenceSource as IgSourceId;
      const isCord = source === "berkel_1994" && canonical.sampleType === "cord";
      const ageMode = isCord ? "cord" : (canonical.ageMode as string);
      const fieldErrors: Record<string, string> = {};

      let totalDays = 0;
      if (ageMode === "direct") {
        const ageYears = canonical.age as number;
        totalDays = resolveDirectAge(ageYears).totalDays;
        if (source === "bayram_2019" && ageYears >= 19 - BOUND_EPSILON) {
          fieldErrors.age = "Bayram (2019) referansı 0 gün – 18 yaş aralığını kapsar.";
          return { fieldErrors };
        }
        if (source === "tezcan_1996" && totalDays < 30 - BOUND_EPSILON) {
          fieldErrors.age =
            "Tezcan (1996) tablosu 1–2 ay (≥30 gün) itibarıyla başlar; yenidoğan için Bayram (2019) veya Aksu (2006) seçin.";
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
        totalDays = cal.totalDays;
        if (source === "bayram_2019" && cal.completedYears >= 19) {
          fieldErrors.examDate = "Bayram (2019) referansı 0 gün – 18 yaş aralığını kapsar.";
          return { fieldErrors };
        }
        if (source === "tezcan_1996" && cal.totalDays < 30) {
          fieldErrors.examDate =
            "Tezcan (1996) tablosu ≥30 gün itibarıyla başlar; yenidoğan için Bayram (2019) veya Aksu (2006) seçin.";
          return { fieldErrors };
        }
      }

      const panel: IgPanelId = source === "berkel_1994" ? "subclasses" : ((canonical.panel as IgPanelId) ?? "all");
      const activeMarkers = IG_MARKERS.filter((m) => {
        if (!IG_SOURCE_META[source].supportedMarkers.includes(m.id)) return false;
        if (panel === "basic") return m.group === "basic";
        if (panel === "subclasses") return m.group === "subclass";
        return true;
      });
      const hasAnyActiveValue = activeMarkers.some((m) => typeof canonical[m.id] === "number");
      if (!hasAnyActiveValue) {
        const hasAnyOtherValue = IG_MARKERS.some((m) => typeof canonical[m.id] === "number");
        return {
          incomplete: hasAnyOtherValue
            ? "Girilen laboratuvar değerleri seçili kaynak veya panel kapsamı dışındadır. Paneli/kaynağı değiştirin veya bu kapsama ait en az bir değer girin."
            : "Değerlendirme ve yaşa özgü referans karşılaştırması için en az bir hasta immünoglobulin veya IgG alt grubu sonucu girin.",
        };
      }

      return null;
    }),
  compute: (canonical) => {
    const source = canonical.referenceSource as IgSourceId;
    const rangeBasis = (canonical.rangeBasis as IgRangeBasis | null) ?? "min_max";
    const isCord = source === "berkel_1994" && canonical.sampleType === "cord";
    const ageMode = isCord ? "cord" : (canonical.ageMode as string);
    const panel: IgPanelId = source === "berkel_1994" ? "subclasses" : ((canonical.panel as IgPanelId) ?? "all");

    let totalDays = 0;
    let ageDisplay = "Kord serumu";
    let ageStepExpression = "Kord serumu";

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

    const activeMarkers = IG_MARKERS.filter((m) => {
      if (!IG_SOURCE_META[source].supportedMarkers.includes(m.id)) return false;
      if (panel === "basic") return m.group === "basic";
      if (panel === "subclasses") return m.group === "subclass";
      return true;
    }).map((m) => m.id);

    const patientValues: Partial<Record<IgMarkerId, number | null>> = {};
    for (const m of IG_MARKERS) {
      const v = canonical[m.id];
      patientValues[m.id] = typeof v === "number" ? v : null;
    }

    const evalRes = evaluateImmunoglobulins({
      sourceId: source,
      rangeBasis,
      totalDays,
      isCord,
      markerIds: activeMarkers,
      patientValues,
    })!;

    const warnings: ClinicalWarning[] = [];

    if (!isCord && totalDays < 183) {
      warnings.push({
        id: "ig_maternal_transfer",
        severity: "info",
        title: "İlk 6 ay — Maternal IgG geçişi ve fizyolojik düşüş dönemi",
        message:
          "Yenidoğan döneminde maternal transplasental IgG yüksek, 3–6. aylarda ise fizyolojik dip düzeyindedir; seri izlem klinik ile birlikte değerlendirilmelidir.",
        includeInCopy: false,
      });
    }

    if (source === "bayram_2019" && totalDays < Math.round(25 * 30.4375)) {
      const enteredSubclass = (["igg1", "igg2", "igg3", "igg4"] as const).some((k) => patientValues[k] !== null);
      if (enteredSubclass || panel !== "basic") {
        warnings.push({
          id: "bayram_no_subclass_under_2y",
          severity: "info",
          title: "Bayram (2019) — ≤24 ay IgG alt grubu verisi yok",
          message:
            "Bayram ve ark. (2019) çalışmasında IgG1–IgG4 yalnızca 2 yaş üstünde çalışılmıştır. 0–24 ay IgG alt grupları için Aksu (2006) veya Berkel (1994) kaynağını seçebilirsiniz.",
          includeInCopy: false,
        });
      }
    }

    if (rangeBasis === "ci95" && (source === "bayram_2019" || source === "aksu_2006")) {
      warnings.push({
        id: "ig_ci95_narrow",
        severity: "info",
        title: "%95 GA (grup ortalaması) modu aktif",
        message:
          "Bayram (2019) ve Aksu (2006) yayınlarındaki %95 GA sütunu bireysel referans aralığı değil grup ortalamasının güven aralığıdır; klinik taramada gözlenen bireysel aralık (Min–Maks) birlikte değerlendirilmelidir.",
        includeInCopy: false,
      });
    }

    if (
      patientValues.iga !== null &&
      patientValues.iga !== undefined &&
      !isCord &&
      totalDays < Math.round(4 * 365.25)
    ) {
      const igaRow = evalRes.rows.find((r) => r.markerId === "iga");
      if (igaRow && (igaRow.status === "low" || igaRow.status === "severe_low" || patientValues.iga < 7)) {
        warnings.push({
          id: "ig_iga_under_4y",
          severity: "info",
          title: "<4 yaş düşük IgA — geçici olgunlaşma gecikmesi",
          message:
            "Selektif IgA eksikliği tanısı 4 yaşından büyük çocuklarda (tipik olarak IgA < 7 mg/dL) kesinleştirilir.",
          includeInCopy: false,
        });
      }
    }

    if (
      patientValues.igg4 !== null &&
      patientValues.igg4 !== undefined &&
      !isCord &&
      totalDays < Math.round(10 * 365.25)
    ) {
      warnings.push({
        id: "ig_igg4_under_10y",
        severity: "info",
        title: "<10 yaş IgG4 yorumlama uyarısı",
        message:
          "Sağlıklı küçük çocuklarda IgG4 düzeyleri çok düşük/ölçülemez olabilir; 10 yaş altında izole IgG4 eksikliği tanısı konulmamalıdır (Bayram et al., 2019).",
        includeInCopy: false,
      });
    }

    const lowMarkers = evalRes.rows.filter(
      (r) => r.valueMgDl !== null && (r.status === "low" || r.status === "severe_low")
    );
    const severeLowMarkers = evalRes.rows.filter((r) => r.valueMgDl !== null && r.status === "severe_low");
    const veryLowIgG =
      patientValues.igg !== null &&
      patientValues.igg !== undefined &&
      patientValues.igg < 200 &&
      (totalDays >= 183 || patientValues.igg < 150);

    if (severeLowMarkers.length > 0 || veryLowIgG) {
      warnings.push({
        id: "ig_severe_low",
        severity: "critical",
        title: "Belirgin immünoglobulin düşüklüğü",
        message: `${
          severeLowMarkers.length > 0
            ? severeLowMarkers.map((r) => `${r.label} (${fmtIgValue(r.valueMgDl!)} mg/dL)`).join(", ")
            : `IgG (${fmtIgValue(patientValues.igg!)} mg/dL)`
        } yaşa göre belirgin düşük saptandı; antikor eksikliği / primer immün yetmezlik açısından çocuk immünoloji değerlendirmesi önerilir.`,
        includeInCopy: true,
      });
    } else if (lowMarkers.length > 0) {
      warnings.push({
        id: "ig_low_detected",
        severity: "warning",
        title: "Yaşa göre düşük immünoglobulin değeri",
        message: `${lowMarkers.map((r) => `${r.label} (${fmtIgValue(r.valueMgDl!)} mg/dL)`).join(", ")} seçili kaynağın (${evalRes.sourceShortLabel}, ${evalRes.ageGroupLabel}) alt sınırının altındadır.`,
        includeInCopy: true,
      });
    }

    const metrics: OutputMetric[] = [
      {
        id: "activeGroup",
        label: "Aktif Kaynak ve Yaş Grubu",
        valueText: evalRes.ageGroupLabel,
        sublabel: `${evalRes.sourceShortLabel} · Yaş: ${ageDisplay} · ${evalRes.rangeBasisLabel}`,
        primary: true,
        tone: evalRes.abnormalCount > 0 ? "warning" : "info",
      },
      ...evalRes.rows
        .filter((r) => r.valueMgDl !== null)
        .map((r): OutputMetric => ({
          id: `metric_${r.markerId}`,
          label: `${r.label} — ${r.statusLabel}`,
          valueText: fmtIgValue(r.valueMgDl!),
          unit: "mg/dL",
          sublabel: `Ref (${evalRes.ageGroupLabel}): ${r.primaryRangeText} mg/dL${r.note ? ` · ${r.note}` : ""}`,
          tone: r.tone,
        })),
    ];

    const isNephelometric = source === "bayram_2019" || source === "aksu_2006";
    const evalTableColumns = isNephelometric
      ? [
          "Parametre",
          "Hasta (mg/dL)",
          "Durum",
          rangeBasis === "min_max" ? "Min–Maks ★" : "%95 GA ★",
          rangeBasis === "min_max" ? "%95 GA (ort.)" : "Min–Maks",
          "Geom. Ort. ± SD",
        ]
      : source === "tezcan_1996"
        ? [
            "Parametre",
            "Hasta (mg/dL)",
            "Durum",
            evalRes.ageGroupId === "1_2m" ? "±1 SD ★" : "±2 SD ★",
            "±3 SD",
            "Ortalama",
          ]
        : ["Parametre", "Hasta (mg/dL)", "Durum", "Aralık (mg/dL) ★", "Aralık (g/L)", "Geom. Ort."];

    const evaluationTable: OutputTable = {
      caption: `${evalRes.sourceShortLabel} — ${evalRes.ageGroupLabel} Hasta Değerlendirmesi (girilen parametreler ★ ile işaretli)`,
      columns: evalTableColumns,
      rows: evalRes.rows.map((r) => [
        `${r.label}${r.valueMgDl !== null ? " ★" : ""}`,
        r.valueMgDl !== null ? fmtIgValue(r.valueMgDl) : "—",
        r.statusLabel,
        r.primaryRangeText,
        r.secondaryRangeText,
        r.centerText,
      ]),
      highlightRows: evalRes.rows.flatMap((r, idx) => (r.valueMgDl !== null ? [idx] : [])),
      highlightColumns: [3],
    };

    const fullAgeTables = buildFullAgeReferenceTables(source, rangeBasis, evalRes.ageGroupId, panel);

    const steps: CalculationStep[] = [
      {
        label: "Adım 1 — Hasta Yaşı ve Kaynak Seçimi",
        expression: `${ageStepExpression} · ${evalRes.sourceFullLabel}`,
        resultText: evalRes.ageGroupLabel,
      },
      {
        label: "Adım 2 — Değerlendirme Aralığı",
        expression: evalRes.rangeBasisLabel,
        resultText: `${evalRes.enteredCount} parametre girildi`,
      },
      ...evalRes.rows
        .filter((r) => r.valueMgDl !== null)
        .map((r, idx) => ({
          label: `Adım ${idx + 3} — ${r.label} Karşılaştırması`,
          expression: `${fmtIgValue(r.valueMgDl!)} mg/dL vs referans ${r.primaryRangeText} mg/dL (${evalRes.ageGroupLabel})`,
          resultText: r.statusLabel,
        })),
    ];

    const interpretationTextParts = [
      `${evalRes.sourceFullLabel} (${evalRes.ageGroupLabel} grubu, ${evalRes.rangeBasisLabel}) esas alınarak ${evalRes.enteredCount} parametre değerlendirildi; ${
        evalRes.abnormalCount === 0
          ? "girilen tüm değerler seçili referans aralığı içindedir."
          : `${evalRes.abnormalCount} parametre referans aralığı dışındadır.`
      }`,
      ...evalRes.errataNotes.map((n) => `† ${n}`),
    ];

    const enteredSummaryParts = evalRes.rows
      .filter((r) => r.valueMgDl !== null)
      .map(
        (r) => `${r.label} ${fmtIgValue(r.valueMgDl!)} mg/dL (${r.statusLabel}; ref ${r.primaryRangeText} mg/dL)`
      );

    const summaryLine = `İmmünoglobulin Değerlendirmesi (Yaş: ${ageDisplay}, ${evalRes.sourceShortLabel} [${evalRes.ageGroupLabel}, ${evalRes.rangeBasisLabel}]): ${enteredSummaryParts.join("; ")}`;

    return {
      metrics,
      tables: [evaluationTable, ...fullAgeTables],
      interpretation: {
        title: "Değerlendirme özeti ve kaynak notu",
        text: interpretationTextParts.join(" "),
        tone: evalRes.abnormalCount > 0 ? "warning" : "info",
      },
      warnings,
      steps,
      summaryLine,
    };
  },
};
