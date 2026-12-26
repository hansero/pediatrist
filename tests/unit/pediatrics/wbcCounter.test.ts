import { describe, expect, it } from "vitest";
import {
  WBC_MILESTONES,
  evaluateWbcCounter,
  sanitizeOtherCellLabel,
  type WbcCounts,
} from "@/lib/pediatrics/formulas/wbcCounter";
import { formatClinicalCopySummary, getCalculatorById } from "@/lib/pediatrics/registry";
import type { RawInputValues } from "@/lib/pediatrics/types";

function zeroCounts(overrides: Partial<WbcCounts> = {}): WbcCounts {
  return {
    stab: 0,
    seg: 0,
    lym: 0,
    baso: 0,
    eos: 0,
    mono: 0,
    other1: 0,
    other2: 0,
    nrbc: 0,
    ...overrides,
  };
}

function buildRaw(
  overrides: Partial<Record<keyof WbcCounts, number>> = {},
  extra: Partial<RawInputValues> = {}
): RawInputValues {
  const counts = zeroCounts(overrides);
  const raw: RawInputValues = {
    nrbcMode: { raw: "excluded" },
    wbc: { raw: "", unitId: "per_ul" },
  };
  for (const [k, v] of Object.entries(counts)) {
    raw[k] = { raw: String(v) };
  }
  return { ...raw, ...extra } as RawInputValues;
}

describe("Periferik Yayma — WBC Counter (GEN-07) motor ve doğrulama testleri", () => {
  it("Math.floor mutlak sayı hesabını kaynak uygulama senaryolarıyla birebir doğrular", () => {
    // Senaryo 1: WBC=12500, N=121 (Stab 2, Seg 73, Lym 38, Eos 3, Mono 5)
    const s1 = evaluateWbcCounter({
      counts: zeroCounts({ stab: 2, seg: 73, lym: 38, eos: 3, mono: 5 }),
      nrbcMode: "included",
      wbcPerUl: 12500,
    });
    expect(s1.activeTotal).toBe(121);
    expect(s1.byId.get("stab")!.ratioPct).toBeCloseTo(1.653, 2);
    expect(s1.byId.get("stab")!.absPerUl).toBe(206);
    expect(s1.byId.get("seg")!.absPerUl).toBe(7541);
    expect(s1.byId.get("lym")!.absPerUl).toBe(3925);
    expect(s1.byId.get("eos")!.absPerUl).toBe(309);
    expect(s1.byId.get("mono")!.absPerUl).toBe(516);
    expect(s1.ancPerUl).toBe(7747);

    // Senaryo 2: WBC=21460, N=146 (Stab 7, Seg 94, Lym 12, Eos 10, Mono 23)
    const s2 = evaluateWbcCounter({
      counts: zeroCounts({ stab: 7, seg: 94, lym: 12, eos: 10, mono: 23 }),
      nrbcMode: "included",
      wbcPerUl: 21460,
    });
    expect(s2.activeTotal).toBe(146);
    expect(s2.byId.get("stab")!.absPerUl).toBe(1028);
    expect(s2.byId.get("seg")!.absPerUl).toBe(13816);
    expect(s2.byId.get("lym")!.absPerUl).toBe(1763);
    expect(s2.byId.get("eos")!.absPerUl).toBe(1469);
    expect(s2.byId.get("mono")!.absPerUl).toBe(3380);
  });

  it("pediatrik standart nRBC Hariç modunda nRBC/100 WBC ve Düzeltilmiş WBC hesaplar", () => {
    const res = evaluateWbcCounter({
      counts: zeroCounts({ seg: 60, lym: 40, nrbc: 25 }),
      nrbcMode: "excluded",
      wbcPerUl: 20000,
    });

    expect(res.activeTotal).toBe(100);
    expect(res.wbcCounted).toBe(100);
    expect(res.nrbcCounted).toBe(25);
    expect(res.nrbcPer100Wbc).toBeCloseTo(25, 4);
    expect(res.correctedWbcPerUl).toBe(16000);
    expect(res.byId.get("seg")!.ratioPct).toBeCloseTo(60, 4);
    expect(res.byId.get("seg")!.absPerUl).toBe(9600);
    expect(res.byId.get("lym")!.ratioPct).toBeCloseTo(40, 4);
    expect(res.byId.get("lym")!.absPerUl).toBe(6400);
    expect(res.byId.get("nrbc")!.ratioPct).toBeNull();
    expect(res.byId.get("nrbc")!.absPerUl).toBe(4000);
    expect(res.flags.significantNrbc).toBe(true);

    // nRBC Dahil moduna geçildiğinde payda 125 olur, lökosit mutlak sayıları tutarlı kalır
    const included = evaluateWbcCounter({
      counts: zeroCounts({ seg: 60, lym: 40, nrbc: 25 }),
      nrbcMode: "included",
      wbcPerUl: 20000,
    });
    expect(included.activeTotal).toBe(125);
    expect(included.byId.get("seg")!.ratioPct).toBeCloseTo(48, 4);
    expect(included.byId.get("nrbc")!.ratioPct).toBeCloseTo(20, 4);
    expect(included.byId.get("seg")!.absPerUl).toBe(9600);
    expect(included.byId.get("lym")!.absPerUl).toBe(6400);
  });

  it("klinik güvenlik uyarılarını (eksik sayım, ağır nötropeni, sola kayma, nRBC, diğer hücre) üretir", () => {
    const tool = getCalculatorById("wbc_counter")!;

    // 1) Eksik sayım (<100)
    const lowVal = tool.validate(buildRaw({ seg: 30, lym: 20 }));
    expect(lowVal.ok).toBe(true);
    if (lowVal.ok) {
      const res = tool.compute(lowVal.canonical);
      expect(res.warnings.some((w) => w.id === "wbc_low_count")).toBe(true);
      expect(res.visuals?.[0]?.kind).toBe("donut");
    }

    // 2) Ağır nötropeni (ANC < 500) + 10⁹/L birim dönüşümü + HBYS özetine kritik uyarı eklenmesi
    const neutVal = tool.validate(
      buildRaw({ seg: 8, stab: 2, lym: 85, mono: 5 }, { wbc: { raw: "3,5", unitId: "e9_l" } })
    );
    expect(neutVal.ok).toBe(true);
    if (neutVal.ok) {
      const res = tool.compute(neutVal.canonical);
      expect(res.warnings.some((w) => w.id === "wbc_severe_neutropenia" && w.severity === "critical")).toBe(true);
      expect(res.warnings.some((w) => w.id === "wbc_left_shift")).toBe(true); // I/T = 2/10 = 0.20
      const copy = formatClinicalCopySummary(res);
      expect(copy).toContain("ANC: 350 /µL");
      expect(copy).toContain("[UYARI: Ağır nötropeni");
    }

    // 3) Özel Diğer 1 etiketi (Blast) ve bilgi uyarısı
    const blastVal = tool.validate(buildRaw({ seg: 40, lym: 45, other1: 15 }, { other1Label: { raw: "Blast" } }));
    expect(blastVal.ok).toBe(true);
    if (blastVal.ok) {
      const res = tool.compute(blastVal.canonical);
      expect(res.warnings.some((w) => w.id === "wbc_other_cells")).toBe(true);
      expect(res.summaryLine).toContain("Blast %15,0");
    }
  });

  it("doğrulama: sıfır sayım ve yalnızca nRBC (hariç modunda) için sessiz eksik girdi döner; geçersiz WBC reddedilir", () => {
    const tool = getCalculatorById("wbc_counter")!;

    const empty = tool.validate(buildRaw());
    expect(empty.ok).toBe(false);
    if (!empty.ok) {
      expect(empty.incomplete).toBeTruthy();
      expect(Object.keys(empty.fieldErrors)).toHaveLength(0);
    }

    const onlyNrbcExcluded = tool.validate(buildRaw({ nrbc: 5 }, { nrbcMode: { raw: "excluded" } }));
    expect(onlyNrbcExcluded.ok).toBe(false);
    if (!onlyNrbcExcluded.ok) {
      expect(onlyNrbcExcluded.incomplete).toContain("nRBC Hariç");
    }

    const onlyNrbcIncluded = tool.validate(buildRaw({ nrbc: 5 }, { nrbcMode: { raw: "included" } }));
    expect(onlyNrbcIncluded.ok).toBe(true);

    const badWbc = tool.validate(buildRaw({ seg: 10 }, { wbc: { raw: "0", unitId: "per_ul" } }));
    expect(badWbc.ok).toBe(false);
    if (!badWbc.ok) {
      expect(badWbc.fieldErrors.wbc).toBeTruthy();
    }

    expect(sanitizeOtherCellLabel("  Atipik   Lenfosit ", "Diğer 1")).toBe("Atipik Lenfosit");
    expect(sanitizeOtherCellLabel("   ", "Diğer 1")).toBe("Diğer 1");
    expect(WBC_MILESTONES).toEqual([50, 100, 200]);
  });
});
