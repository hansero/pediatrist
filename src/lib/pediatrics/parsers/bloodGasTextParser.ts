import {
  BLOOD_GAS_UNIT_FACTORS,
  resolveUnitlessBloodGasUnit,
  type BloodGasImportParamId,
  type BloodGasImportUnitId,
} from "@shared/constants";
import { calculateHhHco3, calculateHhPh } from "../formulas/bloodGasNomogram";
import { formatTrClean, formatTrFixed, parseDecimalInput } from "../units";

const {
  kpaToMmhg: KPA_TO_MMHG,
  glucoseMmolToMgdl: GLUCOSE_MMOL_TO_MGDL,
  lactateMgdlToMmol: LACTATE_MGDL_TO_MMOL,
  icaMgdlToMmol: ICA_MGDL_TO_MMOL,
} = BLOOD_GAS_UNIT_FACTORS;

export interface BloodGasImportUnitOption {
  id: BloodGasImportUnitId;
  label: string;
  toCanonical: (value: number) => number;
}

export interface BloodGasImportParamMeta {
  id: BloodGasImportParamId;
  label: string;
  canonicalUnit: string;
  defaultUnitId?: BloodGasImportUnitId;
  units?: readonly BloodGasImportUnitOption[];
  hardMin: number;
  hardMax: number;
  decimals: number;
}

const PRESSURE_UNITS: readonly BloodGasImportUnitOption[] = [
  { id: "mmhg", label: "mmHg", toCanonical: (v) => v },
  { id: "kpa", label: "kPa", toCanonical: (v) => v * KPA_TO_MMHG },
];

const ALBUMIN_UNITS: readonly BloodGasImportUnitOption[] = [
  { id: "g_dl", label: "g/dL", toCanonical: (v) => v },
  { id: "g_l", label: "g/L", toCanonical: (v) => v / 10 },
];

const LACTATE_UNITS: readonly BloodGasImportUnitOption[] = [
  { id: "mmol_l", label: "mmol/L", toCanonical: (v) => v },
  { id: "mg_dl", label: "mg/dL", toCanonical: (v) => v * LACTATE_MGDL_TO_MMOL },
];

const GLUCOSE_UNITS: readonly BloodGasImportUnitOption[] = [
  { id: "mg_dl", label: "mg/dL", toCanonical: (v) => v },
  { id: "mmol_l", label: "mmol/L", toCanonical: (v) => v * GLUCOSE_MMOL_TO_MGDL },
];

const ICA_UNITS: readonly BloodGasImportUnitOption[] = [
  { id: "mmol_l", label: "mmol/L", toCanonical: (v) => v },
  { id: "mg_dl", label: "mg/dL", toCanonical: (v) => v * ICA_MGDL_TO_MMOL },
];

const FIO2_UNITS: readonly BloodGasImportUnitOption[] = [
  { id: "pct", label: "%", toCanonical: (v) => v / 100 },
  { id: "ratio", label: "oran", toCanonical: (v) => v },
];

/** GEN-06 (blood_gas_analysis) 16 izinli kan gazı parametresi — form sırasıyla. */
export const BLOOD_GAS_IMPORT_PARAM_META: readonly BloodGasImportParamMeta[] = [
  { id: "ph", label: "pH", canonicalUnit: "", hardMin: 6.5, hardMax: 8.0, decimals: 3 },
  {
    id: "pco2",
    label: "pCO₂",
    canonicalUnit: "mmHg",
    defaultUnitId: "mmhg",
    units: PRESSURE_UNITS,
    hardMin: 5,
    hardMax: 180,
    decimals: 1,
  },
  { id: "hco3", label: "HCO₃⁻ (aktüel)", canonicalUnit: "mmol/L", hardMin: 1, hardMax: 70, decimals: 1 },
  { id: "be", label: "Baz fazlası (BE)", canonicalUnit: "mmol/L", hardMin: -40, hardMax: 40, decimals: 1 },
  { id: "na", label: "Sodyum (Na⁺)", canonicalUnit: "mmol/L", hardMin: 100, hardMax: 200, decimals: 1 },
  { id: "cl", label: "Klorür (Cl⁻)", canonicalUnit: "mmol/L", hardMin: 60, hardMax: 150, decimals: 1 },
  { id: "k", label: "Potasyum (K⁺)", canonicalUnit: "mmol/L", hardMin: 1.0, hardMax: 12.0, decimals: 2 },
  {
    id: "ica",
    label: "İyonize Ca²⁺ (iCa)",
    canonicalUnit: "mmol/L",
    defaultUnitId: "mmol_l",
    units: ICA_UNITS,
    hardMin: 0.3,
    hardMax: 3.0,
    decimals: 2,
  },
  {
    id: "albumin",
    label: "Albümin",
    canonicalUnit: "g/dL",
    defaultUnitId: "g_dl",
    units: ALBUMIN_UNITS,
    hardMin: 0.5,
    hardMax: 8.0,
    decimals: 1,
  },
  {
    id: "lactate",
    label: "Laktat",
    canonicalUnit: "mmol/L",
    defaultUnitId: "mmol_l",
    units: LACTATE_UNITS,
    hardMin: 0,
    hardMax: 35,
    decimals: 2,
  },
  {
    id: "glucose",
    label: "Glukoz",
    canonicalUnit: "mg/dL",
    defaultUnitId: "mg_dl",
    units: GLUCOSE_UNITS,
    hardMin: 5,
    hardMax: 2000,
    decimals: 0,
  },
  {
    id: "po2",
    label: "pO₂",
    canonicalUnit: "mmHg",
    defaultUnitId: "mmhg",
    units: PRESSURE_UNITS,
    hardMin: 5,
    hardMax: 700,
    decimals: 1,
  },
  { id: "so2", label: "sO₂", canonicalUnit: "%", hardMin: 0, hardMax: 100, decimals: 1 },
  {
    id: "fio2",
    label: "FiO₂",
    canonicalUnit: "oran",
    defaultUnitId: "pct",
    units: FIO2_UNITS,
    hardMin: 0.21,
    hardMax: 1.0,
    decimals: 2,
  },
  { id: "cohb", label: "COHb", canonicalUnit: "%", hardMin: 0, hardMax: 80, decimals: 1 },
  { id: "methb", label: "MetHb", canonicalUnit: "%", hardMin: 0, hardMax: 80, decimals: 1 },
];

export const BLOOD_GAS_IMPORT_PARAM_MAP: ReadonlyMap<BloodGasImportParamId, BloodGasImportParamMeta> = new Map(
  BLOOD_GAS_IMPORT_PARAM_META.map((item) => [item.id, item])
);

const PARAM_ORDER: ReadonlyMap<BloodGasImportParamId, number> = new Map(
  BLOOD_GAS_IMPORT_PARAM_META.map((item, idx) => [item.id, idx])
);

export interface ParsedBloodGasCandidate {
  paramId: BloodGasImportParamId;
  rawValue: string;
  unitId?: BloodGasImportUnitId;
  unitInferred: boolean;
  /** Birim metinde yok ve sayısal değer iki farklı birim arasında çakışıyor (örn. pCO₂ ≤ 14, Glukoz < 30). */
  unitAmbiguous?: boolean;
  confidence: "high" | "medium";
  occurrenceCount: number;
  priority: number;
}

export interface ParsedBloodGasTextResult {
  candidates: ParsedBloodGasCandidate[];
  unmatchedLines: string[];
}

interface AliasRule {
  paramId: BloodGasImportParamId;
  /** Yüksek öncelik: ör. standart pH (2) > pH(T) (1); BE(B) (2) > BE(ecf) (1). */
  priority: number;
  confidenceOverride?: "medium";
  pattern: RegExp;
}

/**
 * Türk HBYS / e-Nabız ve 5 büyük kan gazı cihazı (Radiometer ABL, Siemens RAPIDPoint,
 * Roche cobas b, IL GEM Premier, Nova StatProfile) etiket eşleştirme kuralları.
 *
 * Çakışma korumaları:
 * - tCO2 / ctCO2 → ASLA pCO2 olmaz
 * - HCO3(std) / cHCO3-(P,st) / SBC → ASLA aktüel HCO3 olmaz
 * - Total Ca → iCa (iyonize Ca) olarak zorlanmaz
 * - pH(T) yalnızca standart pH yoksa medium güvenle alınır
 */
const EXCLUDED_LINE_PATTERNS: readonly RegExp[] = [
  /(?:^|[\s|:=])(?:ctco2|tco2|total\s*co2|toplam\s*co2)(?=$|[\s:=|])/i,
  /(?:^|[\s|:=])(?:sbc|c?hco3-?\s*\(\s*(?:std|p\s*,\s*st)\s*\)|hco3std|standart\s*bikarbonat|standard\s*bicarbonate)(?=$|[\s:=|])/i,
  /(?:^|[\s|:=])(?:p50|a-?a\s*do2|pao2\s*\/\s*fio2|anion\s*gap|anyon\s*gap|hba1c|bilirubin|tbil|ctbil|thb|cthb|hct|hematokrit|hb|hemoglobin|osm|mosm)(?=$|[\s:=|])/i,
  /(?:^|[\s|:=])(?:hasta|ad\s*soyad|tckn|tc\s*kimlik|protokol|doğum|dogum|cinsiyet|yaş|yas|barkod|tarih|saat)(?=$|[\s:=|])/i,
];

const ALIAS_RULES: readonly AliasRule[] = [
  // pH: sıcaklık düzeltmeli pH(T) önce eşlenir (aksi halde ^pH öneki pH(T)'yi yutar)
  { paramId: "ph", priority: 1, confidenceOverride: "medium", pattern: /^p\s*h\s*\(\s*t\s*\)(?=\s|[:=\t|]|$)/i },
  {
    paramId: "ph",
    priority: 2,
    pattern: /^(?:kan\s+gaz[ıi]\s+)?p\s*h(?:\s*\(\s*37(?:\s*°?\s*c)?\s*\))?(?=\s|[:=\t|]|$)/i,
  },
  // pCO2: pCO2(T) önce eşlenir
  { paramId: "pco2", priority: 1, confidenceOverride: "medium", pattern: /^p\s*co\s*2\s*\(\s*t\s*\)(?=\s|[:=\t|]|$)/i },
  {
    paramId: "pco2",
    priority: 2,
    pattern:
      /^(?:p\s*[avc]?\s*co\s*2|parsiyel\s*karbondioksit|karbondioksit\s*bas[ıi]nc[ıi])(?:\s*\(\s*37\s*\))?(?=\s|[:=\t|]|$)/i,
  },
  // HCO3 aktüel
  {
    paramId: "hco3",
    priority: 2,
    pattern:
      /^(?:c\s*hco\s*3-?\s*\(\s*p\s*\)|hco\s*3-?\s*(?:\(\s*act(?:ual)?\s*\)|akt[üu]el)?|akt[üu]el\s*bikarbonat|bikarbonat|bicarbonate)(?=\s|[:=\t|]|$)/i,
  },
  // BE (BE(B) / ABE öncelikli, BE(ecf) / SBE ikincil)
  {
    paramId: "be",
    priority: 2,
    pattern: /^(?:c\s*base\s*\(\s*b\s*\)|be\s*\(\s*b\s*\)|abe|baz\s*fazlas[ıi]|base\s*excess|be)(?=\s|[:=\t|]|$)/i,
  },
  {
    paramId: "be",
    priority: 1,
    pattern: /^(?:c\s*base\s*\(\s*ecf\s*\)|be\s*\(\s*ecf\s*\)|beecf|sbe)(?=\s|[:=\t|]|$)/i,
  },
  // Elektrolitler
  { paramId: "na", priority: 2, pattern: /^(?:c\s*na\+?|na\+|sodyum|sodium|na)(?=\s|[:=\t|]|$)/i },
  { paramId: "cl", priority: 2, pattern: /^(?:c\s*cl-?|cl-|klor[üu]r|klor|chloride|cl)(?=\s|[:=\t|]|$)/i },
  { paramId: "k", priority: 2, pattern: /^(?:c\s*k\+?|k\+|potasyum|potassium|k)(?=\s|[:=\t|]|$)/i },
  {
    paramId: "ica",
    priority: 2,
    pattern:
      /^(?:c\s*ca\s*2\+|ca\s*\+\+|ca\s*2\+|i\s*ca|iyonize\s*kalsiyum|ionized\s*calcium|serbest\s*kalsiyum)(?=\s|[:=\t|]|$)/i,
  },
  { paramId: "albumin", priority: 2, pattern: /^(?:alb[üu]min|albumin|alb)(?=\s|[:=\t|]|$)/i },
  // Metabolik
  { paramId: "lactate", priority: 2, pattern: /^(?:c\s*lac|laktat|lactate|lac)(?=\s|[:=\t|]|$)/i },
  { paramId: "glucose", priority: 2, pattern: /^(?:c\s*glu|glukoz|glikoz|glucose|glu)(?=\s|[:=\t|]|$)/i },
  // Oksijenasyon & Dishemoglobin: pO2(T) önce eşlenir
  { paramId: "po2", priority: 1, confidenceOverride: "medium", pattern: /^p\s*o\s*2\s*\(\s*t\s*\)(?=\s|[:=\t|]|$)/i },
  {
    paramId: "po2",
    priority: 2,
    pattern: /^(?:p\s*[avc]?\s*o\s*2|parsiyel\s*oksijen)(?:\s*\(\s*37\s*\))?(?=\s|[:=\t|]|$)/i,
  },
  {
    paramId: "so2",
    priority: 2,
    pattern:
      /^(?:s\s*[avc]?\s*o\s*2c?|f\s*o\s*2\s*hb|o2\s*sat(?:[üu]rasyonu?)?|oksijen\s*sat[üu]rasyonu)(?=\s|[:=\t|]|$)/i,
  },
  { paramId: "fio2", priority: 2, pattern: /^(?:f\s*i\s*o\s*2|inspire\s*oksijen)(?=\s|[:=\t|]|$)/i },
  { paramId: "cohb", priority: 2, pattern: /^(?:f\s*cohb|cohb|karboksihemoglobin)(?=\s|[:=\t|]|$)/i },
  { paramId: "methb", priority: 2, pattern: /^(?:f\s*methb|methb|methemoglobin)(?=\s|[:=\t|]|$)/i },
];

function normalizeLine(line: string): string {
  return line
    .replace(/\u00a0/g, " ")
    .replace(/[₂]/g, "2")
    .replace(/[₃]/g, "3")
    .replace(/[⁺]/g, "+")
    .replace(/[⁻−–—]/g, "-")
    .trim();
}

function detectUnit(paramId: BloodGasImportParamId, tail: string): BloodGasImportUnitId | undefined {
  const lower = tail.toLocaleLowerCase("tr-TR");
  if (paramId === "pco2" || paramId === "po2") {
    if (/\bkpa\b/.test(lower)) return "kpa";
    if (/\bmm\s*hg\b|\btorr\b/.test(lower)) return "mmhg";
    return undefined;
  }
  if (paramId === "albumin") {
    if (/\bg\s*\/\s*l\b/.test(lower)) return "g_l";
    if (/\bg\s*\/\s*dl\b/.test(lower)) return "g_dl";
    return undefined;
  }
  if (paramId === "lactate" || paramId === "glucose" || paramId === "ica") {
    if (/\bmg\s*\/\s*dl\b/.test(lower)) return "mg_dl";
    if (/\bmmol\s*\/\s*l\b|\bmeq\s*\/\s*l\b/.test(lower)) return "mmol_l";
    return undefined;
  }
  if (paramId === "fio2") {
    if (/%|yüzde/.test(lower)) return "pct";
    return undefined;
  }
  return undefined;
}

/**
 * Satırın kalan bölümünden referans aralıklarını (`7,35 - 7,45`, `(35-45 mmHg)`, `(-2)-(+2)`) ayıklayıp ilk geçerli hasta değerini çıkarır.
 */
function extractFirstValue(tail: string, allowNegative: boolean): { value: number; afterNumber: string } | null {
  // Referans aralığı parantezlerini (içinde birim olsa bile) sil
  const cleaned = tail
    .replace(/\(\s*[+-]?\d+(?:[.,]\d+)?\s*[-–~]\s*[+-]?\d+(?:[.,]\d+)?[^)]*\)/g, " ")
    .replace(/\[\s*[+-]?\d+(?:[.,]\d+)?\s*[-–~]\s*[+-]?\d+(?:[.,]\d+)?[^\]]*\]/g, " ");

  const re = allowNegative ? /([+-]\s*\d+(?:[.,]\d+)?|\d+(?:[.,]\d+)?)/ : /(\d+(?:[.,]\d+)?)/;
  const match = re.exec(cleaned);
  if (!match) return null;

  const rawNum = match[1];
  const parsed = parseDecimalInput(rawNum.replace(/\s+/g, ""));
  if (parsed === null || !Number.isFinite(parsed)) return null;

  const afterNumber = cleaned.slice(match.index + rawNum.length);
  return { value: parsed, afterNumber };
}

/**
 * HBYS / e-Nabız veya kan gazı cihaz çıktısı metnini %100 yerel tarayıcı belleğinde ayrıştırır.
 */
export function parseBloodGasText(rawText: string): ParsedBloodGasTextResult {
  const lines = rawText.split(/\r?\n/);
  const found = new Map<BloodGasImportParamId, ParsedBloodGasCandidate>();
  const unmatchedLines: string[] = [];

  for (const originalLine of lines) {
    const line = normalizeLine(originalLine);
    if (!line) continue;

    if (EXCLUDED_LINE_PATTERNS.some((re) => re.test(line))) {
      unmatchedLines.push(originalLine);
      continue;
    }

    let matchedRule: AliasRule | null = null;
    let labelEndIndex = 0;

    for (const rule of ALIAS_RULES) {
      const m = rule.pattern.exec(line);
      if (m) {
        matchedRule = rule;
        labelEndIndex = m[0].length;
        break;
      }
    }

    if (!matchedRule) {
      unmatchedLines.push(originalLine);
      continue;
    }

    const tail = line.slice(labelEndIndex).replace(/^[\s:=|]+/, "");
    const allowNegative = matchedRule.paramId === "be";
    const extracted = extractFirstValue(tail, allowNegative);
    if (!extracted) {
      unmatchedLines.push(originalLine);
      continue;
    }

    const meta = BLOOD_GAS_IMPORT_PARAM_MAP.get(matchedRule.paramId)!;
    const explicitUnit = meta.units ? detectUnit(matchedRule.paramId, extracted.afterNumber) : undefined;
    const unitResolution =
      meta.units && !explicitUnit ? resolveUnitlessBloodGasUnit(matchedRule.paramId, extracted.value) : null;
    const unitId = meta.units ? (explicitUnit ?? unitResolution?.unitId) : undefined;
    const unitInferred = Boolean(meta.units && !explicitUnit);
    const unitAmbiguous = Boolean(unitResolution?.ambiguous);

    // Kesin fizyolojik sınır kontrolü (1.25× gevşekliği kaldırıldı); belirsiz birimde en az bir geçerli birim olmalı
    const inRange =
      unitAmbiguous && meta.units
        ? meta.units.some((u) => {
            const v = u.toCanonical(extracted.value);
            return v >= meta.hardMin - 1e-6 && v <= meta.hardMax + 1e-6;
          })
        : (() => {
            const unitObj = unitId ? meta.units?.find((u) => u.id === unitId) : undefined;
            const canonicalVal = unitObj ? unitObj.toCanonical(extracted.value) : extracted.value;
            return canonicalVal >= meta.hardMin - 1e-6 && canonicalVal <= meta.hardMax + 1e-6;
          })();

    if (!inRange) {
      unmatchedLines.push(originalLine);
      continue;
    }

    const confidence: "high" | "medium" =
      matchedRule.confidenceOverride === "medium" || unitInferred || unitAmbiguous ? "medium" : "high";

    const candidate: ParsedBloodGasCandidate = {
      paramId: matchedRule.paramId,
      rawValue: formatTrClean(extracted.value, Math.max(meta.decimals, 2)),
      ...(unitId ? { unitId } : {}),
      unitInferred,
      ...(unitAmbiguous ? { unitAmbiguous: true } : {}),
      confidence,
      occurrenceCount: 1,
      priority: matchedRule.priority,
    };

    const existing = found.get(matchedRule.paramId);
    if (!existing) {
      found.set(matchedRule.paramId, candidate);
    } else {
      const nextCount = existing.occurrenceCount + 1;
      if (candidate.priority > existing.priority) {
        found.set(matchedRule.paramId, { ...candidate, occurrenceCount: nextCount });
      } else {
        found.set(matchedRule.paramId, { ...existing, occurrenceCount: nextCount });
      }
    }
  }

  const candidates = Array.from(found.values()).sort(
    (a, b) => (PARAM_ORDER.get(a.paramId) ?? 99) - (PARAM_ORDER.get(b.paramId) ?? 99)
  );

  return { candidates, unmatchedLines };
}

export interface ImportedBloodGasConsistencyWarning {
  id: string;
  title: string;
  message: string;
}

/**
 * Hızlı Aktar onay tablosunda canlı Henderson-Hasselbalch (pH–pCO₂–HCO₃⁻) ön kontrolü.
 * Aktarımdan önce OCR/yazım hatası veya SBC↔HCO₃⁻ karışıklığını yakalar.
 */
export function checkImportedBloodGasConsistency(
  rows: ReadonlyArray<{
    paramId: BloodGasImportParamId;
    selected: boolean;
    rawValue: string;
    unitId?: BloodGasImportUnitId;
  }>
): ImportedBloodGasConsistencyWarning[] {
  const canonical = new Map<BloodGasImportParamId, number>();
  for (const row of rows) {
    if (!row.selected) continue;
    const meta = BLOOD_GAS_IMPORT_PARAM_MAP.get(row.paramId);
    if (!meta) continue;
    const parsed = parseDecimalInput(row.rawValue);
    if (parsed === null) continue;
    const unitObj = row.unitId ? meta.units?.find((u) => u.id === row.unitId) : undefined;
    canonical.set(row.paramId, unitObj ? unitObj.toCanonical(parsed) : parsed);
  }

  const warnings: ImportedBloodGasConsistencyWarning[] = [];
  const ph = canonical.get("ph");
  const pco2 = canonical.get("pco2");
  const hco3 = canonical.get("hco3");

  if (ph !== undefined && pco2 !== undefined && hco3 !== undefined && pco2 > 0 && hco3 > 0) {
    const expectedHco3 = calculateHhHco3(ph, pco2);
    const expectedPh = calculateHhPh(hco3, pco2);
    if (Math.abs(hco3 - expectedHco3) > 2.5 || Math.abs(ph - expectedPh) > 0.04) {
      warnings.push({
        id: "bg_import_hh_mismatch",
        title: "Henderson-Hasselbalch tutarlılık uyarısı",
        message: `pH ${formatTrFixed(ph, 3)} ve pCO₂ ${formatTrFixed(pco2, 1)} mmHg ile beklenen HCO₃⁻ ≈ ${formatTrFixed(expectedHco3, 1)} mmol/L iken okunan HCO₃⁻ ${formatTrFixed(hco3, 1)} mmol/L. Birimi (mmHg ↔ kPa) veya aktüel/standart HCO₃⁻ değerini aktarımdan önce kontrol edin.`,
      });
    }
  }

  return warnings;
}
