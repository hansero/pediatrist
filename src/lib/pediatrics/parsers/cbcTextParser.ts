import type { CbcGroupId, CbcParamId } from "../data/caliperCbc2020";
import { formatTrClean, parseDecimalInput } from "../units";

export interface CbcImportUnitOption {
  id: string;
  label: string;
  toCanonical: (value: number) => number;
}

export interface CbcImportParamMeta {
  id: CbcParamId;
  label: string;
  group: CbcGroupId;
  canonicalUnit: string;
  defaultUnitId?: string;
  units?: readonly CbcImportUnitOption[];
  hardMin: number;
  hardMax: number;
}

const HB_UNITS: readonly CbcImportUnitOption[] = [
  { id: "g_dl", label: "g/dL", toCanonical: (v) => v },
  { id: "g_l", label: "g/L", toCanonical: (v) => v / 10 },
];

const HCT_UNITS: readonly CbcImportUnitOption[] = [
  { id: "pct", label: "%", toCanonical: (v) => v },
  { id: "l_l", label: "L/L", toCanonical: (v) => v * 100 },
];

const CELL_COUNT_UNITS: readonly CbcImportUnitOption[] = [
  { id: "e9_l", label: "10⁹/L", toCanonical: (v) => v },
  { id: "per_ul", label: "/µL", toCanonical: (v) => v / 1000 },
];

/** GEN-05 (pediatric_cbc) 21 standart parametresi — giriş formu sırasıyla. */
export const CBC_IMPORT_PARAM_META: readonly CbcImportParamMeta[] = [
  {
    id: "hb",
    label: "Hemoglobin (Hb)",
    group: "rbc",
    canonicalUnit: "g/dL",
    defaultUnitId: "g_dl",
    units: HB_UNITS,
    hardMin: 0,
    hardMax: 30,
  },
  {
    id: "hct",
    label: "Hematokrit (Hct)",
    group: "rbc",
    canonicalUnit: "%",
    defaultUnitId: "pct",
    units: HCT_UNITS,
    hardMin: 0,
    hardMax: 90,
  },
  { id: "rbc", label: "RBC", group: "rbc", canonicalUnit: "10¹²/L", hardMin: 0, hardMax: 15 },
  { id: "mcv", label: "MCV", group: "rbc", canonicalUnit: "fL", hardMin: 0, hardMax: 200 },
  { id: "mch", label: "MCH", group: "rbc", canonicalUnit: "pg", hardMin: 0, hardMax: 100 },
  {
    id: "mchc",
    label: "MCHC",
    group: "rbc",
    canonicalUnit: "g/dL",
    defaultUnitId: "g_dl",
    units: HB_UNITS,
    hardMin: 0,
    hardMax: 60,
  },
  { id: "rdw", label: "RDW-CV", group: "rbc", canonicalUnit: "%", hardMin: 0, hardMax: 100 },
  { id: "rdwSd", label: "RDW-SD", group: "rbc", canonicalUnit: "fL", hardMin: 0, hardMax: 150 },
  {
    id: "plt",
    label: "Trombosit (PLT)",
    group: "platelet",
    canonicalUnit: "10⁹/L",
    defaultUnitId: "e9_l",
    units: CELL_COUNT_UNITS,
    hardMin: 0,
    hardMax: 5000,
  },
  { id: "mpv", label: "MPV", group: "platelet", canonicalUnit: "fL", hardMin: 0, hardMax: 40 },
  {
    id: "wbc",
    label: "Lökosit (WBC)",
    group: "wbc",
    canonicalUnit: "10⁹/L",
    defaultUnitId: "e9_l",
    units: CELL_COUNT_UNITS,
    hardMin: 0,
    hardMax: 5000,
  },
  {
    id: "neutAbs",
    label: "Nötrofil (#)",
    group: "wbc",
    canonicalUnit: "10⁹/L",
    defaultUnitId: "e9_l",
    units: CELL_COUNT_UNITS,
    hardMin: 0,
    hardMax: 5000,
  },
  { id: "neutPct", label: "Nötrofil (%)", group: "wbc", canonicalUnit: "%", hardMin: 0, hardMax: 100 },
  {
    id: "lymphAbs",
    label: "Lenfosit (#)",
    group: "wbc",
    canonicalUnit: "10⁹/L",
    defaultUnitId: "e9_l",
    units: CELL_COUNT_UNITS,
    hardMin: 0,
    hardMax: 5000,
  },
  { id: "lymphPct", label: "Lenfosit (%)", group: "wbc", canonicalUnit: "%", hardMin: 0, hardMax: 100 },
  {
    id: "monoAbs",
    label: "Monosit (#)",
    group: "wbc",
    canonicalUnit: "10⁹/L",
    defaultUnitId: "e9_l",
    units: CELL_COUNT_UNITS,
    hardMin: 0,
    hardMax: 1000,
  },
  { id: "monoPct", label: "Monosit (%)", group: "wbc", canonicalUnit: "%", hardMin: 0, hardMax: 100 },
  {
    id: "eosAbs",
    label: "Eozinofil (#)",
    group: "wbc",
    canonicalUnit: "10⁹/L",
    defaultUnitId: "e9_l",
    units: CELL_COUNT_UNITS,
    hardMin: 0,
    hardMax: 500,
  },
  { id: "eosPct", label: "Eozinofil (%)", group: "wbc", canonicalUnit: "%", hardMin: 0, hardMax: 100 },
  {
    id: "basoAbs",
    label: "Bazofil (#)",
    group: "wbc",
    canonicalUnit: "10⁹/L",
    defaultUnitId: "e9_l",
    units: CELL_COUNT_UNITS,
    hardMin: 0,
    hardMax: 200,
  },
  { id: "basoPct", label: "Bazofil (%)", group: "wbc", canonicalUnit: "%", hardMin: 0, hardMax: 100 },
];

export const CBC_IMPORT_PARAM_MAP: ReadonlyMap<CbcParamId, CbcImportParamMeta> = new Map(
  CBC_IMPORT_PARAM_META.map((item) => [item.id, item])
);

const PARAM_ORDER: ReadonlyMap<CbcParamId, number> = new Map(CBC_IMPORT_PARAM_META.map((item, idx) => [item.id, idx]));

export interface ParsedCbcCandidate {
  paramId: CbcParamId;
  /** Form girdisi için hazırlanmış sayısal metin (örn. "12,4" veya "185000"). */
  rawValue: string;
  /** Seçili `unitId` birimindeki sayısal değer. */
  numericValue: number;
  /** Çok birimli alanlar için GEN-05 `unitId` değeri (`g_dl`, `g_l`, `pct`, `l_l`, `e9_l`, `per_ul`). */
  unitId?: string;
  /** Görüntülenecek birim etiketi. */
  unitLabel: string;
  /** Metinde açık birim bulunmayıp varsayılan veya büyüklük sezgisiyle belirlendiyse `true`. */
  unitInferred: boolean;
  /** Eşleşme güveni: etiket+birim açıksa `high`, tahmin/sezgi gerekiyorsa `medium`. */
  confidence: "high" | "medium";
  /** Eşleşen kaynak satır (kısa özet, yalnızca laboratuvar parametresi). */
  sourceLine: string;
  /** Aynı parametre metinde birden fazla kez geçtiyse toplam görülme sayısı. */
  occurrenceCount: number;
}

export interface CbcTextParseResult {
  candidates: ParsedCbcCandidate[];
  unmatchedLines: string[];
}

export interface CbcImportConsistencyWarning {
  id: string;
  title: string;
  message: string;
}

type DiffBase = "neut" | "lymph" | "mono" | "eos" | "baso";

type LabelMatchTarget = { kind: "exact"; paramId: CbcParamId } | { kind: "diff_ambiguous"; base: DiffBase };

interface LabelRule {
  target: LabelMatchTarget;
  /** Satır başlangıcında eşleşecek normalleştirilmiş düzenli ifade (en spesifik önce). */
  pattern: RegExp;
}

const TR_CHAR_MAP: Record<string, string> = {
  ç: "c",
  ğ: "g",
  ı: "i",
  ö: "o",
  ş: "s",
  ü: "u",
  â: "a",
  î: "i",
  û: "u",
};

function foldTr(text: string): string {
  return text
    .toLocaleLowerCase("tr-TR")
    .replace(/[çğıöşüâîû]/g, (c) => TR_CHAR_MAP[c] ?? c)
    .replace(/[μµ]/g, "u")
    .replace(/[–—−]/g, "-");
}

/**
 * Etiket eşleştirme kuralları — her zaman daha uzun / spesifik belirteç önce yer alır
 * (RDW-SD > RDW, MCHC > MCH, NEU# / NEU% > NEU vb.).
 */
const LABEL_RULES: readonly LabelRule[] = [
  // Eritrosit
  {
    target: { kind: "exact", paramId: "rdwSd" },
    pattern: /^(?:rdw[\s._-]*sd|rdwsd)(?:\s*\([^)]*\)){0,2}(?=[\s:;=|\t#%]|$)/,
  },
  {
    target: { kind: "exact", paramId: "rdw" },
    pattern:
      /^(?:rdw[\s._-]*cv|rdwcv|rdw|eritrosit\s+dagilim\s+genisligi(?:\s*\(?rdw(?:-cv)?\)?)?)(?:\s*\([^)]*\)){0,2}(?=[\s:;=|\t%]|$)/,
  },
  {
    target: { kind: "exact", paramId: "mchc" },
    pattern:
      /^(?:mchc|ort(?:alama|\.)?\s*eritrosit\s+h(?:emoglobin|b)\s+kons(?:antrasyonu|\.)?)(?:\s*\([^)]*\)){0,2}(?=[\s:;=|\t]|$)/,
  },
  {
    target: { kind: "exact", paramId: "mch" },
    pattern: /^(?:mch|ort(?:alama|\.)?\s*eritrosit\s+h(?:emoglobini?|b))(?:\s*\([^)]*\)){0,2}(?=[\s:;=|\t]|$)/,
  },
  {
    target: { kind: "exact", paramId: "mcv" },
    pattern: /^(?:mcv|ort(?:alama|\.)?\s*eritrosit\s+hacmi)(?:\s*\([^)]*\)){0,2}(?=[\s:;=|\t]|$)/,
  },
  {
    target: { kind: "exact", paramId: "hb" },
    pattern: /^(?:hemoglobin|haemoglobin|hgb|hb)(?:\s*\([^)]*\)){0,2}(?=[\s:;=|\t]|$)/,
  },
  {
    target: { kind: "exact", paramId: "hct" },
    pattern: /^(?:hematokrit|hematocrit|hct)(?:\s*\([^)]*\)){0,2}(?=[\s:;=|\t%]|$)/,
  },
  {
    target: { kind: "exact", paramId: "rbc" },
    pattern:
      /^(?:rbc|eritrosit(?:\s+sayisi)?|erythrocyte(?:s)?|red\s+blood\s+cell(?:s)?|alyuvar)(?:\s*\([^)]*\)){0,2}(?=[\s:;=|\t#]|$)/,
  },

  // Trombosit
  {
    target: { kind: "exact", paramId: "mpv" },
    pattern: /^(?:mpv|ort(?:alama|\.)?\s*trombosit\s+hacmi)(?:\s*\([^)]*\)){0,2}(?=[\s:;=|\t]|$)/,
  },
  {
    target: { kind: "exact", paramId: "plt" },
    pattern: /^(?:plt|trombosit(?:\s+sayisi)?|platelet(?:s)?)(?:\s*\([^)]*\)){0,2}(?=[\s:;=|\t#]|$)/,
  },

  // Lökosit
  {
    target: { kind: "exact", paramId: "wbc" },
    pattern:
      /^(?:wbc|lokosit(?:\s+sayisi)?|leukocyte(?:s)?|white\s+blood\s+cell(?:s)?|akyuvar)(?:\s*\([^)]*\)){0,2}(?=[\s:;=|\t#]|$)/,
  },

  // Nötrofil — açık # ve % (önek ve sonek) önce
  {
    target: { kind: "exact", paramId: "neutAbs" },
    pattern:
      /^(?:mutlak\s+notrofil(?:\s+sayisi)?|absolute\s+neutrophil(?:\s+count)?|neutrophil\s+count|notrofil\s+sayisi|anc|#\s*(?:notrofil|neutrophils?|neut|neu|ne|pmnl?)|(?:notrofil|neutrophils?|neut|neu|ne|pmnl?)\s*(?:#|\(#\)|\((?:mutlak|abs|sayi)\)|\s+(?:abs|mutlak|sayi)))(?:\s*\([^)]*\)){0,2}(?=[\s:;=|\t]|$)/,
  },
  {
    target: { kind: "exact", paramId: "neutPct" },
    pattern:
      /^(?:notrofil\s+(?:yuzdesi|orani)|%\s*(?:notrofil|neutrophils?|neut|neu|ne|pmnl?)|(?:notrofil|neutrophils?|neut|neu|ne|pmnl?)\s*(?:%|\(%\)|\((?:yuzde|oran)\)))(?:\s*\([^)]*\)){0,2}(?=[\s:;=|\t]|$)/,
  },
  {
    target: { kind: "diff_ambiguous", base: "neut" },
    pattern: /^(?:notrofil|neutrophils?|neut|neu|pmnl?)(?:\s*\([^)]*\)){0,2}(?=[\s:;=|\t]|$)/,
  },

  // Lenfosit — açık # ve % (önek ve sonek) önce
  {
    target: { kind: "exact", paramId: "lymphAbs" },
    pattern:
      /^(?:mutlak\s+lenfosit(?:\s+sayisi)?|absolute\s+lymphocyte(?:\s+count)?|lymphocyte\s+count|lenfosit\s+sayisi|alc|#\s*(?:lenfosit|lymphocytes?|lymph|lym|ly)|(?:lenfosit|lymphocytes?|lymph|lym|ly)\s*(?:#|\(#\)|\((?:mutlak|abs|sayi)\)|\s+(?:abs|mutlak|sayi)))(?:\s*\([^)]*\)){0,2}(?=[\s:;=|\t]|$)/,
  },
  {
    target: { kind: "exact", paramId: "lymphPct" },
    pattern:
      /^(?:lenfosit\s+(?:yuzdesi|orani)|%\s*(?:lenfosit|lymphocytes?|lymph|lym|ly)|(?:lenfosit|lymphocytes?|lymph|lym|ly)\s*(?:%|\(%\)|\((?:yuzde|oran)\)))(?:\s*\([^)]*\)){0,2}(?=[\s:;=|\t]|$)/,
  },
  {
    target: { kind: "diff_ambiguous", base: "lymph" },
    pattern: /^(?:lenfosit|lymphocytes?|lymph|lym)(?:\s*\([^)]*\)){0,2}(?=[\s:;=|\t]|$)/,
  },

  // Monosit — açık # ve % (önek ve sonek) önce
  {
    target: { kind: "exact", paramId: "monoAbs" },
    pattern:
      /^(?:mutlak\s+monosit(?:\s+sayisi)?|absolute\s+monocyte(?:\s+count)?|monocyte\s+count|monosit\s+sayisi|amc|#\s*(?:monosit|monocytes?|mono|mon|mo)|(?:monosit|monocytes?|mono|mon|mo)\s*(?:#|\(#\)|\((?:mutlak|abs|sayi)\)|\s+(?:abs|mutlak|sayi)))(?:\s*\([^)]*\)){0,2}(?=[\s:;=|\t]|$)/,
  },
  {
    target: { kind: "exact", paramId: "monoPct" },
    pattern:
      /^(?:monosit\s+(?:yuzdesi|orani)|%\s*(?:monosit|monocytes?|mono|mon|mo)|(?:monosit|monocytes?|mono|mon|mo)\s*(?:%|\(%\)|\((?:yuzde|oran)\)))(?:\s*\([^)]*\)){0,2}(?=[\s:;=|\t]|$)/,
  },
  {
    target: { kind: "diff_ambiguous", base: "mono" },
    pattern: /^(?:monosit|monocytes?|mono|mon)(?:\s*\([^)]*\)){0,2}(?=[\s:;=|\t]|$)/,
  },

  // Eozinofil — açık # ve % (önek ve sonek) önce
  {
    target: { kind: "exact", paramId: "eosAbs" },
    pattern:
      /^(?:mutlak\s+eozinofil(?:\s+sayisi)?|absolute\s+eosinophil(?:\s+count)?|eosinophil\s+count|eozinofil\s+sayisi|aec|#\s*(?:eozinofil|eosinophils?|eos|eo)|(?:eozinofil|eosinophils?|eos|eo)\s*(?:#|\(#\)|\((?:mutlak|abs|sayi)\)|\s+(?:abs|mutlak|sayi)))(?:\s*\([^)]*\)){0,2}(?=[\s:;=|\t]|$)/,
  },
  {
    target: { kind: "exact", paramId: "eosPct" },
    pattern:
      /^(?:eozinofil\s+(?:yuzdesi|orani)|%\s*(?:eozinofil|eosinophils?|eos|eo)|(?:eozinofil|eosinophils?|eos|eo)\s*(?:%|\(%\)|\((?:yuzde|oran)\)))(?:\s*\([^)]*\)){0,2}(?=[\s:;=|\t]|$)/,
  },
  {
    target: { kind: "diff_ambiguous", base: "eos" },
    pattern: /^(?:eozinofil|eosinophils?|eos)(?:\s*\([^)]*\)){0,2}(?=[\s:;=|\t]|$)/,
  },

  // Bazofil — açık # ve % (önek ve sonek) önce
  {
    target: { kind: "exact", paramId: "basoAbs" },
    pattern:
      /^(?:mutlak\s+bazofil(?:\s+sayisi)?|absolute\s+basophil(?:\s+count)?|basophil\s+count|bazofil\s+sayisi|#\s*(?:bazofil|basophils?|baso|bas|ba)|(?:bazofil|basophils?|baso|bas|ba)\s*(?:#|\(#\)|\((?:mutlak|abs|sayi)\)|\s+(?:abs|mutlak|sayi)))(?:\s*\([^)]*\)){0,2}(?=[\s:;=|\t]|$)/,
  },
  {
    target: { kind: "exact", paramId: "basoPct" },
    pattern:
      /^(?:bazofil\s+(?:yuzdesi|orani)|%\s*(?:bazofil|basophils?|baso|bas|ba)|(?:bazofil|basophils?|baso|bas|ba)\s*(?:%|\(%\)|\((?:yuzde|oran)\)))(?:\s*\([^)]*\)){0,2}(?=[\s:;=|\t]|$)/,
  },
  {
    target: { kind: "diff_ambiguous", base: "baso" },
    pattern: /^(?:bazofil|basophils?|baso|bas)(?:\s*\([^)]*\)){0,2}(?=[\s:;=|\t]|$)/,
  },
];

/** Kesinlikle GEN-05 CBC parametresi olmayan satır önekleri (yanlış eşleşme önleme). */
const EXCLUDED_LINE_PREFIX =
  /^(?:[%#]?\s*nrbc|[%#]?\s*ig(?=[#%\s(]|$)|hba1c|hbsag|hbv|hbf|hba2|anti[\s-]*hb|pct(?=[(\s:;=|\t]|$)|pdw(?=[(\s:;=|\t]|$)|p-?lcr|ipf(?=[(\s:;=|\t]|$)|nlo(?=[(\s:;=|\t]|$)|ret(?=[#%\s(]|$)|retikulosit|mrv(?=[(\s:;=|\t]|$)|irf(?=[(\s:;=|\t]|$)|mscv(?=[(\s:;=|\t]|$)|ad\s*soyad|hasta\s+adi|tc\s*kimlik|tckn|dogum\s+tarihi|cinsiyet|yas\b|protokol|barkod|ornek\s+no|numune|isteyen|doktor|hastane|tarih\b|saat\b|sonuc\s+tarihi)/;

/** İki sütunlu tablo eşleştirmesinde satır hizasını korumak için tanınan kapsam dışı hemogram satırları. */
const NON_CBC_HEMOGRAM_LABEL =
  /^(?:[%#]?\s*(?:ig|nrbc)(?:\s*[#%])?|pct|pdw|p-?lcr|ipf|nlo|ret(?:\s*[#%])?|mrv|irf|mscv)(?:\s*\([^)]*\)){0,2}$/;

/** İki sütunlu tablolarda etiket ile değer sütunu arasına girebilen başlık satırları. */
const COLUMN_HEADER_NOISE =
  /^(?:tetkik(?:\s+adi)?|parametre|test(?:\s+adi)?|yontem|sonuc|deger|birim|referans(?:\s+araligi)?)$/;

type DetectedUnit =
  | { kind: "g_dl" }
  | { kind: "g_l" }
  | { kind: "pct" }
  | { kind: "l_l" }
  | { kind: "e9_l" }
  | { kind: "per_ul" }
  | { kind: "fl" }
  | { kind: "pg" }
  | { kind: "e12_l" };

const UNIT_PATTERNS: ReadonlyArray<{ kind: DetectedUnit["kind"]; pattern: RegExp }> = [
  // Hücre sayımı — 10^9/L ve 10^3/µL (OCR varyasyonları dahil)
  {
    kind: "e9_l",
    pattern:
      /^(?:x?\s*10\s*(?:\^|\*|e)?\s*(?:9|⁹)\s*\/\s*l\b|x?\s*10\s*(?:\^|\*|e)?\s*(?:3|³)\s*\/\s*(?:u|p)?l\b|x?\s*10\s*(?:\^|\*|e)?\s*(?:3|³)\s*\/\s*mm\s*[3³]?\b|109\s*\/\s*l\b|103\s*\/\s*(?:u|p)?l\b|103\s*\/\s*mm\s*[3³]?\b|e9\s*\/\s*l\b|e3\s*\/\s*ul\b|k\s*\/\s*(?:u|p)?l\b|k\s*\/\s*mm\s*[3³]?\b|bin\s*\/\s*(?:u|p)?l\b|bin\s*\/\s*mm\s*[3³]?\b)/,
  },
  // Eritrosit 10^12/L ve 10^6/µL
  {
    kind: "e12_l",
    pattern:
      /^(?:x?\s*10\s*(?:\^|\*|e)?\s*(?:12|¹²)\s*\/\s*l\b|x?\s*10\s*(?:\^|\*|e)?\s*(?:6|⁶)\s*\/\s*(?:u|p)?l\b|1012\s*\/\s*l\b|106\s*\/\s*(?:u|p)?l\b|m\s*\/\s*(?:u|p)?l\b|milyon\s*\/\s*(?:u|p)?l\b|t\s*\/\s*l\b)/,
  },
  // g/dL ve g/L
  {
    kind: "g_dl",
    pattern: /^(?:gr?|gm)\s*\/\s*(?:dl|100\s*ml)\b/,
  },
  {
    kind: "g_l",
    pattern: /^(?:gr?|gm)\s*\/\s*l\b/,
  },
  // /µL ve /mm³
  {
    kind: "per_ul",
    pattern:
      /^(?:(?:1|adet|hucre|cells?)\s*\/\s*(?:ul|mm\s*[3³]|cmm)\b|\/\s*(?:ul|mm\s*[3³]|cmm)\b|(?:mm\s*[3³]|cmm|ul)\b)/,
  },
  // L/L
  {
    kind: "l_l",
    pattern: /^(?:l\s*\/\s*l|oran|ratio)\b/,
  },
  // %
  {
    kind: "pct",
    pattern: /^(?:%|pct\b|yuzde\b)/,
  },
  // fL ve pg (ör. "pg/eritro" dahil)
  {
    kind: "fl",
    pattern: /^fl\b/,
  },
  {
    kind: "pg",
    pattern: /^pg(?:\s*\/\s*[a-z]+)?\b/,
  },
];

function matchUnitExact(candidateFolded: string): DetectedUnit["kind"] | null {
  const cleaned = candidateFolded.trim();
  if (!cleaned) return null;
  for (const { kind, pattern } of UNIT_PATTERNS) {
    const m = pattern.exec(cleaned);
    if (m && m[0].length === cleaned.length) return kind;
  }
  return null;
}

function matchUnitAtStart(restFolded: string): DetectedUnit["kind"] | null {
  const base = restFolded.replace(/^[\s:;=|,[\]()`"'↑↓▲▼*+]+/, "").trim();
  if (!base) return null;

  // Önce doğrudan birim eşleştirmeyi dene (ör. "L/L" içindeki "L" düşük bayrağıyla karışmasın)
  for (const { kind, pattern } of UNIT_PATTERNS) {
    if (pattern.test(base)) return kind;
  }

  // Eşleşmediyse baştaki tekil bayrakları (H, L, Y, D, high, low) atlayıp tekrar dene
  const withoutFlag = base
    .replace(/^(?:[hlyd](?!\s*\/)|high|low|yuksek|dusuk|normal)\b[\s:;=|,[\]()*↑↓▲▼]*/i, "")
    .trim();
  if (!withoutFlag || withoutFlag === base) return null;

  for (const { kind, pattern } of UNIT_PATTERNS) {
    if (pattern.test(withoutFlag)) return kind;
  }
  return null;
}

/**
 * Değerden sonraki satır kuyruğunda önce hemen bitişik birimi, yoksa referans aralığının
 * ardındaki en sağ birim sütununu (ör. `N(6 - 9.5) 10^9/L`, `L(11.5 - 14.5) g/dL`) arar.
 */
function detectUnitInTail(tailFolded: string): DetectedUnit["kind"] | null {
  const direct = matchUnitAtStart(tailFolded);
  if (direct) return direct;

  // Satır sonundaki 1 veya 2 belirteci tam birim olarak kontrol et
  const tokens = tailFolded
    .replace(/[,;|]+/g, " ")
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  if (tokens.length === 0) return null;

  const last1 = tokens[tokens.length - 1];
  const m1 = matchUnitExact(last1);
  if (m1) return m1;

  if (tokens.length >= 2) {
    const last2 = `${tokens[tokens.length - 2]} ${last1}`;
    const m2 = matchUnitExact(last2);
    if (m2) return m2;
  }

  return null;
}

/**
 * Sayısal belirteci (ondalık virgül/nokta ve `/µL` binlik ayırıcısı dahil) ayrıştırır.
 */
function parseNumericToken(token: string, treatThreeDigitsAsThousands: boolean): number | null {
  const cleaned = token.trim();
  if (!cleaned) return null;

  // Hem nokta hem virgül varsa son görülen ondalık ayırıcıdır (örn. 185.000,5 veya 185,000.5)
  if (cleaned.includes(".") && cleaned.includes(",")) {
    const lastDot = cleaned.lastIndexOf(".");
    const lastComma = cleaned.lastIndexOf(",");
    const normalized = lastComma > lastDot ? cleaned.replace(/\./g, "").replace(",", ".") : cleaned.replace(/,/g, "");
    const n = Number(normalized);
    return Number.isFinite(n) ? n : null;
  }

  // Birden fazla aynı ayırıcı varsa (örn. 1.250.000) hepsi binlik ayırıcıdır
  const dotCount = (cleaned.match(/\./g) ?? []).length;
  const commaCount = (cleaned.match(/,/g) ?? []).length;
  if (dotCount > 1 || commaCount > 1) {
    const n = Number(cleaned.replace(/[.,]/g, ""));
    return Number.isFinite(n) ? n : null;
  }

  // Tek ayırıcı + tam 3 rakam (örn. 185.000 veya 7.200)
  if (treatThreeDigitsAsThousands && /^\d{1,3}[.,]\d{3}$/.test(cleaned)) {
    const n = Number(cleaned.replace(/[.,]/g, ""));
    return Number.isFinite(n) ? n : null;
  }

  return parseDecimalInput(cleaned);
}

/** Metindeki ilk hasta değerini ve hemen arkasındaki birim bölgesini çıkarır. */
function extractFirstValueAndTail(afterLabel: string): { numberToken: string; tail: string } | null {
  // Etiket sonrası ayırıcı ve tek harfli bayrakları (`:`, `=`, `H`, `L`, `*`, `↑`, `↓`) temizle
  const trimmed = afterLabel
    .replace(/^[\s:;=|\t()[\]↑↓▲▼*]+/, "")
    .replace(/^(?:[hlyd]|high|low|yuksek|dusuk)\b[\s:;=|\t*↑↓▲▼]*/i, "")
    .trim();

  // İlk sayısal değeri yakala (referans aralığındaki ikinci sayıya geçmeden dur)
  const match = /^(\d+(?:[.,]\d+)*)(.*)$/.exec(trimmed);
  if (!match) return null;
  return { numberToken: match[1], tail: match[2] ?? "" };
}

function isStandaloneValueLine(line: string): boolean {
  const folded = foldTr(line).trim();
  if (!folded) return false;
  // Referans aralığı satırını ("11,5 - 15,5" veya "4.5-10.5") hasta değeri sanma
  if (/^\d+(?:[.,]\d+)?\s*-\s*\d+(?:[.,]\d+)?/.test(folded)) return false;
  return /^(?:(?:[hlyd]|high|low|yuksek|dusuk)\s+)?[↑↓▲▼*]?\s*\d+(?:[.,]\d+)*(?:\s*(?:[hlyd*↑↓▲▼]|%|[a-z0-9/^³⁹µμ.*]+))?$/i.test(
    folded
  );
}

function isStandaloneUnitLine(line: string): boolean {
  const folded = foldTr(line).trim();
  if (!folded || folded.length > 24) return false;
  if (/^\d+(?:[.,]\d+)?\s*-/.test(folded)) return false;
  return matchUnitAtStart(folded) !== null;
}

function diffIds(base: DiffBase): { absId: CbcParamId; pctId: CbcParamId } {
  switch (base) {
    case "neut":
      return { absId: "neutAbs", pctId: "neutPct" };
    case "lymph":
      return { absId: "lymphAbs", pctId: "lymphPct" };
    case "mono":
      return { absId: "monoAbs", pctId: "monoPct" };
    case "eos":
      return { absId: "eosAbs", pctId: "eosPct" };
    case "baso":
      return { absId: "basoAbs", pctId: "basoPct" };
  }
}

function isCellCountParam(id: CbcParamId): boolean {
  return (
    id === "plt" ||
    id === "wbc" ||
    id === "neutAbs" ||
    id === "lymphAbs" ||
    id === "monoAbs" ||
    id === "eosAbs" ||
    id === "basoAbs"
  );
}

function resolveUnitAndValue(
  paramId: CbcParamId,
  numberToken: string,
  detectedUnit: DetectedUnit["kind"] | null
): { numericValue: number; unitId?: string; unitLabel: string; unitInferred: boolean } | null {
  const meta = CBC_IMPORT_PARAM_MAP.get(paramId);
  if (!meta) return null;

  // Çok birimli: Hb ve MCHC (g/dL | g/L)
  if (paramId === "hb" || paramId === "mchc") {
    const val = parseNumericToken(numberToken, false);
    if (val === null || val < 0) return null;
    if (detectedUnit === "g_dl") {
      return { numericValue: val, unitId: "g_dl", unitLabel: "g/dL", unitInferred: false };
    }
    if (detectedUnit === "g_l") {
      return { numericValue: val, unitId: "g_l", unitLabel: "g/L", unitInferred: false };
    }
    const threshold = paramId === "hb" ? 30 : 60;
    const inferredId = val > threshold ? "g_l" : "g_dl";
    return {
      numericValue: val,
      unitId: inferredId,
      unitLabel: inferredId === "g_l" ? "g/L" : "g/dL",
      unitInferred: true,
    };
  }

  // Çok birimli: Hct (% | L/L)
  if (paramId === "hct") {
    const val = parseNumericToken(numberToken, false);
    if (val === null || val < 0) return null;
    if (detectedUnit === "pct") {
      return { numericValue: val, unitId: "pct", unitLabel: "%", unitInferred: false };
    }
    if (detectedUnit === "l_l") {
      return { numericValue: val, unitId: "l_l", unitLabel: "L/L", unitInferred: false };
    }
    const inferredId = val > 0 && val <= 1 ? "l_l" : "pct";
    return {
      numericValue: val,
      unitId: inferredId,
      unitLabel: inferredId === "l_l" ? "L/L" : "%",
      unitInferred: true,
    };
  }

  // Çok birimli: Hücre sayımları (10⁹/L | /µL)
  if (isCellCountParam(paramId)) {
    // Sysmex/Avrupa raporlarında G/L (Giga/L) = 10⁹/L
    if (detectedUnit === "e9_l" || detectedUnit === "g_l") {
      const val = parseNumericToken(numberToken, false);
      if (val === null || val < 0) return null;
      return { numericValue: val, unitId: "e9_l", unitLabel: "10⁹/L", unitInferred: false };
    }
    if (detectedUnit === "per_ul") {
      const val = parseNumericToken(numberToken, true);
      if (val === null || val < 0) return null;
      return { numericValue: val, unitId: "per_ul", unitLabel: "/µL", unitInferred: false };
    }
    // Birim yok: önce binlik ayırıcı (örn. 185.000) veya büyük tam sayı kontrolü
    const asDecimal = parseNumericToken(numberToken, false);
    if (asDecimal === null || asDecimal < 0) return null;

    // Örneğin "185.000" (noktalı 3 hane ve tam kısmı >= 10) -> kanonik olarak 185 10⁹/L ile eşdeğerdir,
    // ama kullanıcı "280000" veya "8500" girdiyse /µL olarak tahmin et.
    const threshold = paramId === "plt" ? 2000 : paramId === "wbc" ? 500 : 200;
    const inferredId = asDecimal > threshold ? "per_ul" : "e9_l";
    return {
      numericValue: asDecimal,
      unitId: inferredId,
      unitLabel: inferredId === "per_ul" ? "/µL" : "10⁹/L",
      unitInferred: true,
    };
  }

  // Tek birimli alanlar (RBC, MCV, MCH, RDW, RDW-SD, MPV, *Pct)
  const val = parseNumericToken(numberToken, false);
  if (val === null || val < 0) return null;
  const expectedUnitKind: DetectedUnit["kind"] | null =
    paramId === "rbc"
      ? "e12_l"
      : paramId === "mcv" || paramId === "rdwSd" || paramId === "mpv"
        ? "fl"
        : paramId === "mch"
          ? "pg"
          : "pct";
  const unitMatched = detectedUnit !== null && detectedUnit === expectedUnitKind;
  return {
    numericValue: val,
    unitId: undefined,
    unitLabel: meta.canonicalUnit,
    unitInferred: !unitMatched,
  };
}

function formatCandidateRawValue(value: number, unitId?: string): string {
  if (unitId === "per_ul") {
    return Number.isInteger(value) ? String(value) : formatTrClean(value, 2);
  }
  return formatTrClean(value, 3);
}

/** Tek bir mantıksal parçayı (`"Hb: 12,4 g/dL"`) ayrıştırmaya çalışır. */
function parseSegment(segment: string, foundMap: Map<CbcParamId, ParsedCbcCandidate>): ParsedCbcCandidate | null {
  const trimmed = segment.trim();
  if (!trimmed) return null;

  const folded = foldTr(trimmed);
  if (EXCLUDED_LINE_PREFIX.test(folded)) return null;

  let matchedRule: LabelRule | null = null;
  let matchLen = 0;

  for (const rule of LABEL_RULES) {
    const m = rule.pattern.exec(folded);
    if (m) {
      matchedRule = rule;
      matchLen = m[0].length;
      break;
    }
  }
  if (!matchedRule) return null;

  const afterLabel = trimmed.slice(matchLen);
  const extracted = extractFirstValueAndTail(afterLabel);
  if (!extracted) return null;

  const tailFolded = foldTr(extracted.tail);
  const detectedUnit = detectUnitInTail(tailFolded);

  let paramId: CbcParamId;
  let forceMediumConfidence = false;

  if (matchedRule.target.kind === "exact") {
    paramId = matchedRule.target.paramId;
  } else {
    const { absId, pctId } = diffIds(matchedRule.target.base);
    if (detectedUnit === "pct") {
      paramId = pctId;
    } else if (detectedUnit === "e9_l" || detectedUnit === "per_ul" || detectedUnit === "g_l") {
      paramId = absId;
    } else {
      // Etiket belirsiz ve birim yok: sayısal büyüklük ve mevcut duruma göre ayır
      const probe = parseNumericToken(extracted.numberToken, false);
      if (probe === null) return null;
      forceMediumConfidence = true;
      if (probe > 100) {
        paramId = absId;
      } else if ((matchedRule.target.base === "neut" || matchedRule.target.base === "lymph") && probe >= 15) {
        paramId = pctId;
      } else if (!foundMap.has(absId)) {
        paramId = absId;
      } else if (!foundMap.has(pctId)) {
        paramId = pctId;
      } else {
        paramId = absId;
      }
    }
  }

  // Çok birimli bir alanda açıkça çelişen birim gelirse (örn. Nötrofil # satırında % varsa) yok sayma,
  // ama kesinlikle sayısal değerin kanonik sınır aralığının makul katlarında olmasını kontrol et
  const resolved = resolveUnitAndValue(paramId, extracted.numberToken, detectedUnit);
  if (!resolved) return null;

  const meta = CBC_IMPORT_PARAM_MAP.get(paramId)!;
  const canonicalVal = resolved.unitId
    ? (meta.units?.find((u) => u.id === resolved.unitId)?.toCanonical(resolved.numericValue) ?? resolved.numericValue)
    : resolved.numericValue;

  // Aşırı saçma/tarih/kimlik sayısı kaçaklarını ele (sert sınırın %150'si üstü veya negatif)
  if (canonicalVal < 0 || canonicalVal > meta.hardMax * 1.5) return null;

  return {
    paramId,
    rawValue: formatCandidateRawValue(resolved.numericValue, resolved.unitId),
    numericValue: resolved.numericValue,
    unitId: resolved.unitId,
    unitLabel: resolved.unitLabel,
    unitInferred: resolved.unitInferred,
    confidence: !resolved.unitInferred && !forceMediumConfidence ? "high" : "medium",
    sourceLine: trimmed.slice(0, 120),
    occurrenceCount: 1,
  };
}

/**
 * Tek satırda noktalı virgül veya virgülle ayrılmış çoklu `Etiket: Değer` girişlerini böler
 * (ondalık virgül olan `12,4` yapısını bozmadan).
 */
function splitInlineSegments(line: string): string[] {
  const bySemicolon = line
    .split(/[;|\n]+/)
    .map((s) => s.trim())
    .filter(Boolean);
  const segments: string[] = [];
  for (const part of bySemicolon) {
    // Yalnızca virgülden sonra harf (veya %/# + harf) ile başlayan yeni bir parametre adı geliyorsa böl
    const subParts = part.split(/,\s+(?=[%#]?[A-Za-zÇĞİÖŞÜçğıöşü]{2,})/);
    for (const sub of subParts) {
      const cleaned = sub.trim();
      if (cleaned) segments.push(cleaned);
    }
  }
  return segments;
}

function isHemogramLabelOnlyLine(line: string): boolean {
  if (/\d/.test(line)) return false;
  const folded = foldTr(line).trim();
  if (!folded) return false;
  if (NON_CBC_HEMOGRAM_LABEL.test(folded)) return true;
  if (EXCLUDED_LINE_PREFIX.test(folded)) return false;
  return LABEL_RULES.some((r) => {
    const m = r.pattern.exec(folded);
    return Boolean(m && m[0].length === folded.length);
  });
}

/**
 * İki sütunlu tablolarda (önce tüm etiket sütunu, ardından eşit sayıda tüm değer sütunu)
 * yalnızca sayı birebir eşit olduğunda güvenli 1-1 eşleştirme yapar.
 */
function mergeSplitColumnBlocks(lines: readonly string[]): string[] {
  const result: string[] = [];
  let i = 0;

  while (i < lines.length) {
    if (!isHemogramLabelOnlyLine(lines[i])) {
      result.push(lines[i]);
      i += 1;
      continue;
    }

    // Ardışık etiket-only bloğunu topla
    let labelEnd = i;
    while (labelEnd < lines.length && isHemogramLabelOnlyLine(lines[labelEnd])) {
      labelEnd += 1;
    }
    const labelCount = labelEnd - i;

    if (labelCount >= 3) {
      // Arada en fazla 3 tablo başlık satırı (Yöntem / Sonuç / Birim) olabilir
      let valStart = labelEnd;
      let skippedHeaders = 0;
      while (
        valStart < lines.length &&
        skippedHeaders < 3 &&
        COLUMN_HEADER_NOISE.test(foldTr(lines[valStart]).trim())
      ) {
        valStart += 1;
        skippedHeaders += 1;
      }

      let valEnd = valStart;
      while (valEnd < lines.length && isStandaloneValueLine(lines[valEnd])) {
        valEnd += 1;
      }

      if (valEnd - valStart === labelCount) {
        for (let k = 0; k < labelCount; k += 1) {
          result.push(`${lines[i + k]} ${lines[valStart + k]}`);
        }
        i = valEnd;
        continue;
      }
    }

    for (let k = i; k < labelEnd; k += 1) {
      result.push(lines[k]);
    }
    i = labelEnd;
  }

  return result;
}

/**
 * Ham CBC metnini (HBYS, e-Nabız, Beckman Coulter, Sysmex veya OCR çıktısı)
 * deterministik olarak GEN-05'in 21 standart parametresine ayrıştırır.
 *
 * Hasta adı, TCKN, yaş, cinsiyet veya tarih gibi kişisel verileri ASLA ayrıştırmaz.
 */
export function parseCbcText(rawText: string): CbcTextParseResult {
  const initialLines = rawText
    .replace(/\r\n?/g, "\n")
    .split("\n")
    .map((l) => l.trim())
    .filter((l) => l.length > 0);

  const rawLines = mergeSplitColumnBlocks(initialLines);

  // Çok satırlı (dikey hücreli e-Nabız/PDF) blokları mantıksal satırlara birleştir
  const logicalLines: string[] = [];
  for (let i = 0; i < rawLines.length; i += 1) {
    const current = rawLines[i];
    const currentFolded = foldTr(current);

    // Eğer satır yalnızca etiket içeriyorsa (sayı içermiyorsa) ve sonraki satır tekil sayıysa birleştir
    const hasDigit = /\d/.test(current);
    const matchesAnyLabel =
      !hasDigit && !EXCLUDED_LINE_PREFIX.test(currentFolded) && LABEL_RULES.some((r) => r.pattern.test(currentFolded));

    if (matchesAnyLabel && i + 1 < rawLines.length && isStandaloneValueLine(rawLines[i + 1])) {
      let combined = `${current} ${rawLines[i + 1]}`;
      i += 1;
      if (i + 1 < rawLines.length && isStandaloneUnitLine(rawLines[i + 1])) {
        combined = `${combined} ${rawLines[i + 1]}`;
        i += 1;
      }
      logicalLines.push(combined);
      continue;
    }

    logicalLines.push(current);
  }

  const foundMap = new Map<CbcParamId, ParsedCbcCandidate>();
  const unmatchedLines: string[] = [];

  for (const line of logicalLines) {
    const segments = splitInlineSegments(line);
    let lineMatchedAny = false;

    for (const seg of segments) {
      const candidate = parseSegment(seg, foundMap);
      if (!candidate) continue;
      lineMatchedAny = true;

      const existing = foundMap.get(candidate.paramId);
      if (!existing) {
        foundMap.set(candidate.paramId, candidate);
      } else {
        // Daha yüksek güvenilirlikli eşleşme varsa güncelle, sayacı koru
        const nextCount = existing.occurrenceCount + 1;
        if (existing.confidence === "medium" && candidate.confidence === "high") {
          foundMap.set(candidate.paramId, { ...candidate, occurrenceCount: nextCount });
        } else {
          foundMap.set(candidate.paramId, { ...existing, occurrenceCount: nextCount });
        }
      }
    }

    if (!lineMatchedAny) {
      unmatchedLines.push(line);
    }
  }

  const candidates = Array.from(foundMap.values()).sort(
    (a, b) => (PARAM_ORDER.get(a.paramId) ?? 99) - (PARAM_ORDER.get(b.paramId) ?? 99)
  );

  return { candidates, unmatchedLines };
}

export interface CbcImportCheckRow {
  paramId: CbcParamId;
  selected: boolean;
  rawValue: string;
  unitId?: string;
}

/**
 * Onay tablosundaki seçili satırlar üzerinde aktarım öncesi canlı `# / %` ve formül tutarlılığı
 * ön kontrolü (GEN-05 motorundaki eşiklerle birebir uyumludur).
 */
export function checkImportedCbcConsistency(rows: readonly CbcImportCheckRow[]): CbcImportConsistencyWarning[] {
  const canonical = new Map<CbcParamId, number>();

  for (const row of rows) {
    if (!row.selected) continue;
    const meta = CBC_IMPORT_PARAM_MAP.get(row.paramId);
    if (!meta) continue;
    const parsed = parseDecimalInput(row.rawValue);
    if (parsed === null || parsed < 0) continue;
    const unit = row.unitId ? meta.units?.find((u) => u.id === row.unitId) : undefined;
    canonical.set(row.paramId, unit ? unit.toCanonical(parsed) : parsed);
  }

  const warnings: CbcImportConsistencyWarning[] = [];
  const wbc = canonical.get("wbc");

  const diffPairs: ReadonlyArray<{ label: string; absId: CbcParamId; pctId: CbcParamId }> = [
    { label: "Nötrofil", absId: "neutAbs", pctId: "neutPct" },
    { label: "Lenfosit", absId: "lymphAbs", pctId: "lymphPct" },
    { label: "Monosit", absId: "monoAbs", pctId: "monoPct" },
    { label: "Eozinofil", absId: "eosAbs", pctId: "eosPct" },
    { label: "Bazofil", absId: "basoAbs", pctId: "basoPct" },
  ];

  // 1) Yüzde toplamı kontrolü (5 yüzde de seçiliyse)
  const pctValues = diffPairs.map((p) => canonical.get(p.pctId));
  if (pctValues.every((v): v is number => v !== undefined)) {
    const sum = pctValues.reduce((a, b) => a + b, 0);
    if (sum < 95 - 1e-9 || sum > 105 + 1e-9) {
      warnings.push({
        id: "import_pct_sum",
        title: "Formül yüzdeleri toplamı uyumsuz",
        message: `Seçili 5 lökosit yüzdesinin toplamı %${formatTrClean(sum, 1)} (beklenen: %95–%105). Birim veya ondalık okumasını kontrol edin.`,
      });
    }
  }

  // 2) WBC × % / 100 ile # uyumu ve # > WBC kontrolü
  if (wbc !== undefined && wbc > 0) {
    const mismatches: string[] = [];
    const exceeds: string[] = [];

    for (const pair of diffPairs) {
      const absVal = canonical.get(pair.absId);
      const pctVal = canonical.get(pair.pctId);

      if (absVal !== undefined && pctVal !== undefined) {
        const expected = (wbc * pctVal) / 100;
        const tol = Math.max(0.15 * expected, 0.15);
        if (Math.abs(absVal - expected) > tol + 1e-9) {
          mismatches.push(
            `${pair.label}: girilen ${formatTrClean(absVal, 2)} ×10⁹/L, beklenen ~${formatTrClean(expected, 2)} ×10⁹/L (%${formatTrClean(pctVal, 1)})`
          );
        }
      }

      if (absVal !== undefined && absVal > wbc + 0.2 + 1e-9) {
        exceeds.push(`${pair.label} (${formatTrClean(absVal, 2)} > WBC ${formatTrClean(wbc, 2)})`);
      }
    }

    if (mismatches.length > 0) {
      warnings.push({
        id: "import_abs_pct_mismatch",
        title: "Mutlak (#) ve yüzde (%) değerleri arasında tutarsızlık",
        message: `WBC ${formatTrClean(wbc, 2)} ×10⁹/L için: ${mismatches.join("; ")}. Birim seçimini (10⁹/L vs /µL) ve ondalık ayırıcıyı doğrulayın.`,
      });
    }

    if (exceeds.length > 0) {
      warnings.push({
        id: "import_abs_exceeds_wbc",
        title: "Alt grup mutlak sayısı toplam WBC'yi aşıyor",
        message: `${exceeds.join(", ")}. Birimlerin (10⁹/L veya /µL) tutarlı olduğunu kontrol edin.`,
      });
    }
  }

  return warnings;
}
