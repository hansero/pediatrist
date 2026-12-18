import type { UnitOption } from "./types";

const MS_PER_DAY = 86_400_000;
const DAYS_PER_MONTH = 30.4375;

export const CREATININE_UMOL_PER_MG_DL = 88.4;

const TR_SEARCH_MAP: Record<string, string> = {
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

/**
 * Türkçe (`,`) veya uluslararası (`.`) ondalık ayırıcılı sayı girdisini ayrıştırır.
 * Çoklu ayırıcı, bilimsel gösterim, NaN/Infinity ve metinleri reddeder (`null`).
 */
export function parseDecimalInput(raw: string): number | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;
  if (!/^[+-]?(?:\d+(?:[.,]\d+)?|[.,]\d+)$/.test(trimmed)) return null;
  const parsed = Number(trimmed.replace(",", "."));
  return Number.isFinite(parsed) ? parsed : null;
}

/** Sayıyı `tr-TR` yerel ayarlarıyla biçimler; `-0` değerini `0` olarak normalize eder. */
export function formatTrNumber(value: number, options?: { minDecimals?: number; maxDecimals?: number }): string {
  const maxDecimals = options?.maxDecimals ?? 2;
  const minDecimals = Math.min(options?.minDecimals ?? 0, maxDecimals);
  const factor = 10 ** maxDecimals;
  const normalized = Object.is(value, -0) || Math.round(value * factor) === 0 ? 0 : value;
  return new Intl.NumberFormat("tr-TR", {
    minimumFractionDigits: minDecimals,
    maximumFractionDigits: maxDecimals,
  }).format(normalized);
}

/** Sabit ondalık basamak sayısıyla `tr-TR` biçimleme (örn. `0,54`). */
export function formatTrFixed(value: number, decimals: number): string {
  return formatTrNumber(value, { minDecimals: decimals, maxDecimals: decimals });
}

/** Gereksiz sondaki sıfırları gizleyerek en fazla `maxDecimals` basamaklı `tr-TR` biçimleme. */
export function formatTrClean(value: number, maxDecimals = 2): string {
  return formatTrNumber(value, { minDecimals: 0, maxDecimals });
}

export const WEIGHT_UNITS: UnitOption[] = [
  { id: "kg", label: "kg", toCanonical: (v) => v, fromCanonical: (v) => v },
  { id: "g", label: "g", toCanonical: (v) => v / 1000, fromCanonical: (v) => v * 1000 },
];

export const CREATININE_UNITS: UnitOption[] = [
  { id: "mg_dl", label: "mg/dL", toCanonical: (v) => v, fromCanonical: (v) => v },
  {
    id: "umol_l",
    label: "µmol/L",
    toCanonical: (v) => v / CREATININE_UMOL_PER_MG_DL,
    fromCanonical: (v) => v * CREATININE_UMOL_PER_MG_DL,
  },
];

export const AGE_UNITS: UnitOption[] = [
  { id: "years", label: "yıl", toCanonical: (v) => v, fromCanonical: (v) => v },
  { id: "months", label: "ay", toCanonical: (v) => v / 12, fromCanonical: (v) => v * 12 },
];

/** `YYYY-MM-DD` tarihini takvim taşması olmadan UTC gece yarısı `Date` nesnesine çevirir. */
export function parseIsoDateUtc(iso: string): Date | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso.trim());
  if (!match) return null;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  if (month < 1 || month > 12 || day < 1 || day > 31) return null;
  const date = new Date(Date.UTC(year, month - 1, day));
  if (date.getUTCFullYear() !== year || date.getUTCMonth() !== month - 1 || date.getUTCDate() !== day) {
    return null;
  }
  return date;
}

/** İki `YYYY-MM-DD` tarihi arasındaki tam takvim günü farkını UTC üzerinden hesaplar (DST etkisiz). */
export function diffDaysUtc(startIso: string, endIso: string): number | null {
  const start = parseIsoDateUtc(startIso);
  const end = parseIsoDateUtc(endIso);
  if (!start || !end) return null;
  return Math.round((end.getTime() - start.getTime()) / MS_PER_DAY);
}

/** Yerel saat diliminde bugünün `YYYY-MM-DD` gösterimi. */
export function localTodayIso(now: Date = new Date()): string {
  const year = String(now.getFullYear()).padStart(4, "0");
  const month = String(now.getMonth() + 1).padStart(2, "0");
  const day = String(now.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

/** Gün sayısını `"X hf Y gün"` biçiminde yazar (ör. `36` → `"5 hf 1 gün"`, `84` → `"12 hf"`). */
export function formatWeeksAndDays(totalDays: number): string {
  const d = Math.round(totalDays);
  const weeks = Math.trunc(d / 7);
  const days = Math.abs(d % 7);
  if (weeks === 0) return `${d} gün`;
  if (days === 0) return `${weeks} hf`;
  return `${weeks} hf ${days} gün`;
}

/** Gün sayısını gestasyonel/PMY kısa notasyonuyla yazar (ör. `316` → `"45+1"`). */
export function formatGaNotation(totalDays: number): string {
  const d = Math.max(0, Math.round(totalDays));
  const weeks = Math.floor(d / 7);
  const days = d % 7;
  return `${weeks}+${days}`;
}

/** Gün sayısını yaklaşık `"X ay Y gün"` biçiminde yazar (`O-02` özet gösterimi). */
export function formatMonthsAndDays(totalDays: number): string {
  const d = Math.max(0, Math.round(totalDays));
  let months = Math.floor(d / DAYS_PER_MONTH);
  let rem = Math.round(d - months * DAYS_PER_MONTH);
  if (rem >= 30 && (months + 1) * DAYS_PER_MONTH - d <= 0.5) {
    months += 1;
    rem = 0;
  }
  if (months === 0) return `${rem} gün`;
  if (rem === 0) return `${months} ay`;
  return `${months} ay ${rem} gün`;
}

/** Türkçe karakter ve aksan duyarsız arama normalizasyonu (`İ/ı`, `ş/s`, `ü/u` eşleşmesi). */
export function normalizeTrSearch(text: string): string {
  return text
    .trim()
    .toLocaleLowerCase("tr-TR")
    .replace(/[çğıöşüâîû]/g, (c) => TR_SEARCH_MAP[c] ?? c)
    .replace(/\s+/g, " ");
}
