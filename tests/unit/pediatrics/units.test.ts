import { describe, expect, it } from "vitest";
import {
  AGE_UNITS,
  CREATININE_UNITS,
  WEIGHT_UNITS,
  diffDaysUtc,
  formatGaNotation,
  formatMonthsAndDays,
  formatTrClean,
  formatTrFixed,
  formatTrNumber,
  formatWeeksAndDays,
  normalizeTrSearch,
  parseDecimalInput,
  parseIsoDateUtc,
} from "@/lib/pediatrics/units";

describe("parseDecimalInput", () => {
  it("Türkçe virgül ve uluslararası nokta ondalık ayırıcılarını kabul eder", () => {
    expect(parseDecimalInput("12,5")).toBe(12.5);
    expect(parseDecimalInput("12.5")).toBe(12.5);
    expect(parseDecimalInput("  0,54 ")).toBe(0.54);
    expect(parseDecimalInput(",5")).toBe(0.5);
    expect(parseDecimalInput(".5")).toBe(0.5);
    expect(parseDecimalInput("-3,2")).toBe(-3.2);
    expect(parseDecimalInput("0")).toBe(0);
  });

  it("geçersiz veya belirsiz sayı biçimlerini reddeder", () => {
    for (const bad of ["", "   ", "12,5,3", "1.234,5", "abc", "NaN", "Infinity", "1e5", "12,", "12."]) {
      expect(parseDecimalInput(bad)).toBeNull();
    }
  });
});

describe("Türkçe sayı biçimleme ve birim dönüşümleri", () => {
  it("tr-TR yerel biçiminde binlik ayırıcı ve virgül üretir, -0'ı normalize eder", () => {
    expect(formatTrFixed(0.5392, 2)).toBe("0,54");
    expect(formatTrFixed(1250, 0)).toBe("1.250");
    expect(formatTrClean(12.5, 2)).toBe("12,5");
    expect(formatTrNumber(-0, { minDecimals: 0, maxDecimals: 2 })).toBe("0");
    expect(formatTrNumber(-0.0001, { minDecimals: 1, maxDecimals: 2 })).toBe("0,0");
  });

  it("ağırlık, kreatinin ve yaş birim dönüşümlerini doğru hesaplar", () => {
    const gUnit = WEIGHT_UNITS.find((u) => u.id === "g")!;
    expect(gUnit.toCanonical(3500)).toBeCloseTo(3.5, 6);
    expect(gUnit.fromCanonical!(3.5)).toBeCloseTo(3500, 6);

    const umolUnit = CREATININE_UNITS.find((u) => u.id === "umol_l")!;
    expect(umolUnit.toCanonical(53.04)).toBeCloseTo(0.6, 6);
    expect(umolUnit.toCanonical(2652)).toBeCloseTo(30, 6);
    expect(umolUnit.fromCanonical!(0.6)).toBeCloseTo(53.04, 6);

    const monthUnit = AGE_UNITS.find((u) => u.id === "months")!;
    expect(monthUnit.toCanonical(18)).toBeCloseTo(1.5, 6);
    expect(monthUnit.fromCanonical!(1.5)).toBeCloseTo(18, 6);
  });
});

describe("UTC tarih ve yaş biçimleme yardımcıları", () => {
  it("geçersiz takvim tarihlerini reddeder ve yaz saati geçişinde tam gün farkı hesaplar", () => {
    expect(parseIsoDateUtc("2025-02-30")).toBeNull();
    expect(parseIsoDateUtc("2024-02-29")).not.toBeNull();
    expect(parseIsoDateUtc("2025-02-29")).toBeNull();
    expect(parseIsoDateUtc("2025-13-01")).toBeNull();
    expect(parseIsoDateUtc("not-a-date")).toBeNull();

    // Mart sonu ve Ekim sonu DST penceresinde de tam gün farkı değişmez
    expect(diffDaysUtc("2025-03-01", "2025-04-01")).toBe(31);
    expect(diffDaysUtc("2025-01-01", "2025-01-01")).toBe(0);
    expect(diffDaysUtc("2025-05-10", "2025-05-01")).toBe(-9);
  });

  it("hafta+gün, GA notasyonu, ay+gün ve Türkçe arama normalizasyonu", () => {
    expect(formatWeeksAndDays(36)).toBe("5 hf 1 gün");
    expect(formatWeeksAndDays(84)).toBe("12 hf");
    expect(formatWeeksAndDays(5)).toBe("5 gün");
    expect(formatGaNotation(316)).toBe("45+1");
    expect(formatGaNotation(257)).toBe("36+5");
    expect(formatMonthsAndDays(61)).toBe("2 ay");
    expect(formatMonthsAndDays(120)).toBe("3 ay 29 gün");
    expect(normalizeTrSearch("  İSTANBUL / Şok — Prematüre  ")).toBe("istanbul / sok — premature");
  });
});
