import { describe, expect, it } from "vitest";
import {
  AKSU_2006_GROUPS,
  BAYRAM_2019_GROUPS,
  BERKEL_1994_GROUPS,
  TEZCAN_1996_GROUPS,
} from "@/lib/pediatrics/data/immunoglobulinsData";
import { ALL_LYMPH_MARKERS, LYMPH_SOURCES } from "@/lib/pediatrics/data/lymphocyteSubsetsData";
import {
  evaluateImmunoglobulins,
  selectAksuGroup,
  selectBayramGroup,
  selectBerkelGroup,
  selectTezcanGroup,
} from "@/lib/pediatrics/formulas/immunoglobulins";
import { evaluateLymphocyteSubsets, selectLymphAgeIndex } from "@/lib/pediatrics/formulas/lymphocyteSubsets";
import { createInitialRawInputs, getCalculatorById } from "@/lib/pediatrics/registry";

describe("İmmünoloji veri bütünlüğü ve birincil kaynak doğrulaması", () => {
  it("tüm immünoglobulin kaynaklarında alt sınır <= üst sınır kuralı korunur", () => {
    for (const g of [...BAYRAM_2019_GROUPS, ...AKSU_2006_GROUPS]) {
      for (const entry of Object.values(g.values)) {
        if (!entry) continue;
        expect(entry.min).toBeLessThanOrEqual(entry.max);
        expect(entry.ciLow).toBeLessThanOrEqual(entry.ciHigh);
      }
    }
    for (const g of TEZCAN_1996_GROUPS) {
      for (const entry of Object.values(g.values)) {
        if (!entry) continue;
        expect(entry.sd2Low).toBeLessThanOrEqual(entry.sd2High);
        if (entry.sd3Low !== undefined) {
          expect(entry.sd3Low).toBeLessThanOrEqual(entry.sd2Low);
        }
        if (entry.sd3High !== undefined && !entry.erratumInvalidSd3High) {
          expect(entry.sd3High).toBeGreaterThanOrEqual(entry.sd2High);
        }
        if (entry.sd3Low !== undefined && entry.sd3High !== undefined) {
          expect(entry.sd3Low).toBeLessThanOrEqual(entry.sd3High);
        }
      }
    }
    for (const g of BERKEL_1994_GROUPS) {
      for (const entry of Object.values(g.values)) {
        if (!entry) continue;
        expect(entry.min).toBeLessThanOrEqual(entry.max);
      }
    }
  });

  it("tüm lenfosit belirteçleri kaynağının yaş grubu sayısıyla 1-1 eşleşir ve geçerli aralıklarda low < high ile low <= med <= high taşır", () => {
    for (const m of ALL_LYMPH_MARKERS) {
      const expectedLen = LYMPH_SOURCES[m.sourceId].ageGroups.length;
      expect(m.byAge).toHaveLength(expectedLen);
      for (const rg of m.byAge) {
        if (!rg.erratumInvalidRange) {
          expect(rg.low).toBeLessThan(rg.high);
          expect(rg.med).toBeGreaterThanOrEqual(rg.low);
          expect(rg.med).toBeLessThanOrEqual(rg.high);
        }
      }
    }
  });
});

describe("İMM-01 — İmmünoglobulinler & IgG Alt Grupları", () => {
  it("her kaynak için kendi gerçek yaş sınırlarını yuvarlamadan eşleştirir", () => {
    expect(selectBayramGroup(7)?.id).toBe("0_30d");
    expect(selectBayramGroup(31)?.id).toBe("1_3m");
    expect(selectBayramGroup(Math.round(18 * 365.25))?.id).toBe("16_18y");
    expect(selectBayramGroup(Math.round(20 * 365.25))).toBeNull();

    expect(selectAksuGroup(10)?.id).toBe("0_30d");
    expect(selectAksuGroup(60)?.id).toBe("1_5m");
    expect(selectAksuGroup(Math.round(25 * 365.25))?.id).toBe("gt_16y");

    expect(selectTezcanGroup(15)).toBeNull();
    expect(selectTezcanGroup(45)?.id).toBe("1_2m");
    expect(selectTezcanGroup(61)?.id).toBe("61d_5m");
    expect(selectTezcanGroup(Math.round(7.5 * 365.25))?.id).toBe("7_8y");

    expect(selectBerkelGroup(0, true)?.id).toBe("cord");
    expect(selectBerkelGroup(10)?.id).toBe("0_30d");
    expect(selectBerkelGroup(45)?.id).toBe("31_60d");
    expect(selectBerkelGroup(Math.round(22 * 365.25))?.id).toBe("adults");
  });

  it("Bayram 2019 Min–Maks ve %95 GA değerlendirme modlarını doğru ayırır", () => {
    // 7 yaş IgG: Min–Maks 483–1580, %95 GA 919.52–1110.35
    const minMax = evaluateImmunoglobulins({
      sourceId: "bayram_2019",
      rangeBasis: "min_max",
      totalDays: Math.round(7 * 365.25),
      markerIds: ["igg"],
      patientValues: { igg: 850 },
    })!;
    expect(minMax.ageGroupId).toBe("6_8y");
    expect(minMax.rows[0].status).toBe("normal");
    expect(minMax.rows[0].note).toContain("%95 GA");

    const ci95 = evaluateImmunoglobulins({
      sourceId: "bayram_2019",
      rangeBasis: "ci95",
      totalDays: Math.round(7 * 365.25),
      markerIds: ["igg"],
      patientValues: { igg: 850 },
    })!;
    expect(ci95.rows[0].status).toBe("low");
    expect(ci95.rows[0].note).toContain("Min–Maks");
  });

  it("Tezcan 1996 < −3 SD belirgin düşüklüğü kritik işaretler ve Berkel 1994 kord serumunu değerlendirir", () => {
    // 7–8 yaş Tezcan IgG: ±2 SD 764–2134, ±3 SD 591–2760
    const res = evaluateImmunoglobulins({
      sourceId: "tezcan_1996",
      rangeBasis: "min_max",
      totalDays: Math.round(7 * 365.25),
      markerIds: ["igg", "iga", "igm"],
      patientValues: { igg: 500, iga: 120, igm: null },
    })!;
    expect(res.rows[0].status).toBe("severe_low");
    expect(res.rows[1].status).toBe("normal");

    // Tezcan 1996 15–16 yaş IgG (+3 SD 2165 < +2 SD 2197 basım tutarsızlığı): 2180 normal, 2250 yüksek (severe_high değil)
    const tez15 = evaluateImmunoglobulins({
      sourceId: "tezcan_1996",
      rangeBasis: "min_max",
      totalDays: Math.round(15.5 * 365.25),
      markerIds: ["igg"],
      patientValues: { igg: 2180 },
    })!;
    expect(tez15.rows[0].status).toBe("normal");
    expect(tez15.errataNotes.some((n) => n.includes("2.165"))).toBe(true);

    const tez15High = evaluateImmunoglobulins({
      sourceId: "tezcan_1996",
      rangeBasis: "min_max",
      totalDays: Math.round(15.5 * 365.25),
      markerIds: ["igg"],
      patientValues: { igg: 2250 },
    })!;
    expect(tez15High.rows[0].status).toBe("high");

    // Berkel 1994 kord serumu IgG1: 610–1400 mg/dL
    const cord = evaluateImmunoglobulins({
      sourceId: "berkel_1994",
      rangeBasis: "min_max",
      totalDays: 0,
      isCord: true,
      markerIds: ["igg1", "igg2", "igg3"],
      patientValues: { igg1: 950, igg2: 100, igg3: null },
    })!;
    expect(cord.ageGroupId).toBe("cord");
    expect(cord.rows[0].status).toBe("normal");
    expect(cord.rows[1].status).toBe("low");
  });

  it("araç doğrulaması: g/L → mg/dL dönüşümü, eksik değerde sessiz incomplete, Tezcan <30 gün ve Bayram >18 yaş engeli", () => {
    const tool = getCalculatorById("immunoglobulins")!;

    // 7 Ig laboratuvar hücresi panelden bağımsız daima açıktır (visibleWhen yok)
    for (const markerId of ["igg", "iga", "igm", "igg1", "igg2", "igg3", "igg4"]) {
      expect(tool.inputs.find((f) => f.id === markerId)?.visibleWhen).toBeUndefined();
    }

    // Hasta değeri yok → sessiz incomplete
    const init = createInitialRawInputs(tool, "2026-12-21");
    init.age = { raw: "4", unitId: "years" };
    const noVal = tool.validate(init);
    expect(noVal.ok).toBe(false);
    if (!noVal.ok) {
      expect(noVal.incomplete).toBeTruthy();
      expect(Object.keys(noVal.fieldErrors)).toHaveLength(0);
    }

    // g/L birim dönüşümü: 8.5 g/L = 850 mg/dL + düşük IgG4 (< 20 mg/dL) 2 ondalık + HBYS aralığı ve mg/dL
    init.igg = { raw: "8,5", unitId: "g_l" };
    init.igg4 = { raw: "6,25", unitId: "mg_dl" };
    const okRes = tool.validate(init);
    expect(okRes.ok).toBe(true);
    if (okRes.ok) {
      expect(okRes.canonical.igg).toBeCloseTo(850, 5);
      const out = tool.compute(okRes.canonical);
      expect(out.tables?.length).toBeGreaterThanOrEqual(2);
      expect(out.tables![0].highlightRows).toEqual([0, 6]);
      expect(out.tables![0].highlightColumns).toEqual([3]);
      expect(out.tables![1].highlightRows).toEqual([6]);
      expect(out.tables![2].highlightRows).toEqual([1]);
      expect(out.tables![1].rows.some((row) => row[0].includes("★"))).toBe(true);
      expect(out.summaryLine).toContain("850 mg/dL");
      expect(out.summaryLine).toContain("IgG4 6,25 mg/dL");
      expect(out.summaryLine).toContain("Min–Maks");
      expect(out.summaryLine).toMatch(/ref .+ mg\/dL/);
    }

    // Tezcan < 30 gün engeli
    const tezRaw = createInitialRawInputs(tool, "2026-12-21");
    tezRaw.referenceSource = { raw: "tezcan_1996" };
    tezRaw.age = { raw: "10", unitId: "days" };
    tezRaw.igg = { raw: "900", unitId: "mg_dl" };
    const tezInvalid = tool.validate(tezRaw);
    expect(tezInvalid.ok).toBe(false);
    if (!tezInvalid.ok) expect(tezInvalid.fieldErrors.age).toContain("Tezcan (1996)");

    // Bayram > 18 yaş engeli
    const bayRaw = createInitialRawInputs(tool, "2026-12-21");
    bayRaw.referenceSource = { raw: "bayram_2019" };
    bayRaw.age = { raw: "22", unitId: "years" };
    bayRaw.igg = { raw: "1100", unitId: "mg_dl" };
    const bayInvalid = tool.validate(bayRaw);
    expect(bayInvalid.ok).toBe(false);
    if (!bayInvalid.ok) expect(bayInvalid.fieldErrors.age).toContain("Bayram (2019)");
  });
});

describe("İMM-02 — Lenfosit Alt Grupları", () => {
  it("Besci 2021, Garcia-Prat 2019 ve Shearer 2003 yaş sınırlarını doğru eşleştirir", () => {
    expect(selectLymphAgeIndex("besci_2021", 0, true)).toBe(0);
    expect(selectLymphAgeIndex("besci_2021", 39)).toBe(1);
    expect(selectLymphAgeIndex("besci_2021", 40)).toBe(2);
    expect(selectLymphAgeIndex("besci_2021", 180)).toBe(2);
    expect(selectLymphAgeIndex("besci_2021", 181)).toBe(3);
    expect(selectLymphAgeIndex("besci_2021", Math.round(25 * 365.25))).toBe(9);

    expect(selectLymphAgeIndex("garcia_prat_2019", 60)).toBe(0);
    expect(selectLymphAgeIndex("garcia_prat_2019", Math.round(3 * 365.25))).toBe(1);
    expect(selectLymphAgeIndex("garcia_prat_2019", Math.round(14 * 365.25))).toBe(5);
    expect(selectLymphAgeIndex("garcia_prat_2019", Math.round(20 * 365.25))).toBeNull();

    expect(selectLymphAgeIndex("shearer_2003", 91)).toBe(0);
    expect(selectLymphAgeIndex("shearer_2003", 92)).toBe(1);
    expect(selectLymphAgeIndex("shearer_2003", 182)).toBe(1);
    expect(selectLymphAgeIndex("shearer_2003", 183)).toBe(2);
    expect(selectLymphAgeIndex("shearer_2003", 364)).toBe(2);
    expect(selectLymphAgeIndex("shearer_2003", 365)).toBe(3);
  });

  it("Garcia-Prat 2019 orijinal baskı tutarsızlığı olan hücrede yanlış alarm üretmez", () => {
    // 0–2 yaş CD4+ EM mutlak P10=700 > P90=300
    const res = evaluateLymphocyteSubsets({
      sourceId: "garcia_prat_2019",
      panelId: "t_subpop",
      unitFilter: "abs",
      totalDays: 365,
      patientValues: { g_cd4_em_abs: 200 },
    })!;
    const emRow = res.rows.find((r) => r.marker.id === "g_cd4_em_abs")!;
    expect(emRow.status).toBe("erratum");
    expect(res.errataNotes.length).toBeGreaterThanOrEqual(1);

    // Yuvarlama nedeniyle çöken 0–0 /µL (Treg) ve medyan dışarıda (Th17) satırları yanlış alarm üretmez
    const tregRes = evaluateLymphocyteSubsets({
      sourceId: "garcia_prat_2019",
      panelId: "t_helper_reg",
      unitFilter: "abs",
      totalDays: Math.round(10 * 365.25),
      patientValues: { g_treg_abs: 20, g_th17_abs: 70, g_th2_abs: 100 },
    })!;
    expect(tregRes.rows.find((r) => r.marker.id === "g_treg_abs")?.status).toBe("erratum");
    expect(tregRes.rows.find((r) => r.marker.id === "g_th17_abs")?.status).toBe("erratum");
    expect(tregRes.rows.find((r) => r.marker.id === "g_th2_abs")?.status).toBe("erratum");
    expect(tregRes.abnormalCount).toBe(0);
  });

  it("SCID (CD3+ < 300/µL), DNT yüksekliği ve ×10⁹/L → /µL dönüşümünü doğru işler", () => {
    const tool = getCalculatorById("lymphocyte_subsets")!;

    // Besci 2021 mutlak sayı: 0,25 ×10⁹/L = 250 /µL → SCID kritik uyarısı
    const raw = createInitialRawInputs(tool, "2026-12-21");
    raw.age = { raw: "2", unitId: "months" };
    raw.measureUnit = { raw: "abs" };
    raw.b_cd3_abs = { raw: "0,25", unitId: "e9_l" };
    const val = tool.validate(raw);
    expect(val.ok).toBe(true);
    if (val.ok) {
      expect(val.canonical.b_cd3_abs).toBeCloseTo(250, 5);
      const out = tool.compute(val.canonical);
      expect(out.warnings.some((w) => w.id === "lymph_scid_alert" && w.severity === "critical")).toBe(true);
      expect(out.tables).toHaveLength(2);
      expect(out.tables![0].highlightRows).toEqual([1]);
      expect(out.tables![1].highlightRows).toEqual([2]);
      expect(out.tables![1].rows.some((row) => row[0].includes("★"))).toBe(true);
    }

    // Besci 2021 Diğer Hücreler: DNT %6 → ALPS uyarısı
    const dntRaw = createInitialRawInputs(tool, "2026-12-21");
    dntRaw.age = { raw: "4", unitId: "years" };
    dntRaw.besciPanel = { raw: "other_cells" };
    dntRaw.b_dnt_pct = { raw: "6" };
    const dntVal = tool.validate(dntRaw);
    expect(dntVal.ok).toBe(true);
    if (dntVal.ok) {
      const out = tool.compute(dntVal.canonical);
      expect(out.warnings.some((w) => w.id === "lymph_high_dnt")).toBe(true);
    }
  });
});
