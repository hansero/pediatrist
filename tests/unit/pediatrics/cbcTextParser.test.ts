import { describe, expect, it } from "vitest";
import { checkImportedCbcConsistency, parseCbcText } from "@/lib/pediatrics/parsers/cbcTextParser";

describe("parseCbcText (GEN-05 Hızlı Aktar metin ayrıştırıcı)", () => {
  it("standart HBYS sekme/boşluk tablosundan 21 CBC parametresini ayırır ve referans aralıklarını yok sayar", () => {
    const sample = [
      "Hasta Adı Soyadı: AYŞE ÖRNEK",
      "TC Kimlik No: 12345678901",
      "Yaş: 8 yıl   Cinsiyet: Kız",
      "Doğum Tarihi: 12.05.2018",
      "Hemoglobin (HGB)\t12,4\tg/dL\t11,5 - 14,5",
      "Hematokrit (HCT)\t37,8\t%\t34,0 - 44,0",
      "RBC\t4,62\t10^6/uL\t4,0 - 5,2",
      "MCV\t81,8\tfL\t77,4 - 89,9",
      "MCH\t26,8\tpg\t25,4 - 30,8",
      "MCHC\t32,8\tg/dL\t32,3 - 35,0",
      "RDW-CV\t13,1\t%\t12,2 - 15,2",
      "RDW-SD\t39,4\tfL\t35,9 - 43,3",
      "Trombosit (PLT)\t285\t10^3/uL\t212 - 480",
      "MPV\t8,4\tfL\t7,3 - 10,7",
      "WBC\t7,20\t10^3/uL\t4,2 - 10,2",
      "NEU#\t3,80\t10^3/uL\t1,5 - 6,4",
      "NEU%\t52,8\t%\t35 - 70",
      "LYM#\t2,60\t10^3/uL\t1,2 - 4,7",
      "LYM%\t36,1\t%\t20 - 55",
      "MON#\t0,50\t10^3/uL\t0,2 - 0,9",
      "MON%\t6,9\t%\t3 - 12",
      "EOS#\t0,25\t10^3/uL\t0,0 - 0,5",
      "EOS%\t3,5\t%\t0 - 7",
      "BAS#\t0,05\t10^3/uL\t0,0 - 0,1",
      "BAS%\t0,7\t%\t0 - 1,5",
    ].join("\n");

    const res = parseCbcText(sample);
    expect(res.candidates).toHaveLength(21);

    const byId = new Map(res.candidates.map((c) => [c.paramId, c]));
    expect(byId.get("hb")).toMatchObject({
      numericValue: 12.4,
      unitId: "g_dl",
      unitInferred: false,
      confidence: "high",
    });
    expect(byId.get("hct")).toMatchObject({ numericValue: 37.8, unitId: "pct", unitInferred: false });
    expect(byId.get("rdw")).toMatchObject({ numericValue: 13.1, unitInferred: false });
    expect(byId.get("rdwSd")).toMatchObject({ numericValue: 39.4, unitInferred: false });
    expect(byId.get("plt")).toMatchObject({ numericValue: 285, unitId: "e9_l", unitInferred: false });
    expect(byId.get("wbc")).toMatchObject({ numericValue: 7.2, unitId: "e9_l", unitInferred: false });
    expect(byId.get("neutAbs")).toMatchObject({ numericValue: 3.8, unitId: "e9_l", unitInferred: false });
    expect(byId.get("neutPct")).toMatchObject({ numericValue: 52.8, unitInferred: false });
    expect(byId.get("basoAbs")).toMatchObject({ numericValue: 0.05, unitId: "e9_l", unitInferred: false });

    // PII satırları hiçbir parametreyle eşleşmez
    expect(res.unmatchedLines.some((l) => l.includes("TC Kimlik"))).toBe(true);
    expect(res.unmatchedLines.some((l) => l.includes("Cinsiyet"))).toBe(true);
  });

  it("etiketsiz Nötrofil / Lenfosit satırlarında birimden # ve % ayrımını doğru yapar", () => {
    const sample = [
      "Lökosit  H  11,5  10^3/µL  4,2 - 10,2",
      "Nötrofil    62,0  %        40 - 70",
      "Nötrofil    7,13  10^3/µL  1,5 - 6,4",
      "Lenfosit    28,0  %        20 - 50",
      "Lenfosit    3,22  K/uL     1,2 - 4,7",
    ].join("\n");

    const res = parseCbcText(sample);
    const byId = new Map(res.candidates.map((c) => [c.paramId, c]));
    expect(byId.get("wbc")).toMatchObject({ numericValue: 11.5, unitId: "e9_l", unitInferred: false });
    expect(byId.get("neutPct")).toMatchObject({ numericValue: 62, unitInferred: false });
    expect(byId.get("neutAbs")).toMatchObject({ numericValue: 7.13, unitId: "e9_l", unitInferred: false });
    expect(byId.get("lymphPct")).toMatchObject({ numericValue: 28, unitInferred: false });
    expect(byId.get("lymphAbs")).toMatchObject({ numericValue: 3.22, unitId: "e9_l", unitInferred: false });
  });

  it("çok satırlı e-Nabız dikey hücre düzenini ve SI/binlik birimleri (/µL, g/L, L/L) doğru ayrıştırır", () => {
    const sample = [
      "Hemoglobin",
      "L 92",
      "g/L",
      "115 - 155",
      "Hematokrit",
      "0,29",
      "L/L",
      "Trombosit",
      "185.000",
      "/µL",
      "Lökosit",
      "7.200",
      "/mm3",
      "Mutlak Nötrofil",
      "450",
      "/uL",
    ].join("\n");

    const res = parseCbcText(sample);
    const byId = new Map(res.candidates.map((c) => [c.paramId, c]));
    expect(byId.get("hb")).toMatchObject({ numericValue: 92, unitId: "g_l", unitInferred: false });
    expect(byId.get("hct")).toMatchObject({ numericValue: 0.29, unitId: "l_l", unitInferred: false });
    expect(byId.get("plt")).toMatchObject({
      numericValue: 185000,
      unitId: "per_ul",
      unitInferred: false,
      rawValue: "185000",
    });
    expect(byId.get("wbc")).toMatchObject({
      numericValue: 7200,
      unitId: "per_ul",
      unitInferred: false,
      rawValue: "7200",
    });
    expect(byId.get("neutAbs")).toMatchObject({
      numericValue: 450,
      unitId: "per_ul",
      unitInferred: false,
      rawValue: "450",
    });
  });

  it("birim yazılmamış metinde büyüklük sezgisiyle birimi tahmin eder ve unitInferred=true işaretler", () => {
    const sample = "Hb: 128, Hct: 0,38, WBC: 8500, PLT: 320000, MCV: 80";
    const res = parseCbcText(sample);
    const byId = new Map(res.candidates.map((c) => [c.paramId, c]));

    expect(byId.get("hb")).toMatchObject({
      numericValue: 128,
      unitId: "g_l",
      unitInferred: true,
      confidence: "medium",
    });
    expect(byId.get("hct")).toMatchObject({ numericValue: 0.38, unitId: "l_l", unitInferred: true });
    expect(byId.get("wbc")).toMatchObject({ numericValue: 8500, unitId: "per_ul", unitInferred: true });
    expect(byId.get("plt")).toMatchObject({ numericValue: 320000, unitId: "per_ul", unitInferred: true });
    expect(byId.get("mcv")).toMatchObject({ numericValue: 80, unitInferred: true });
  });

  it("CBC dışı benzer kısaltmaları (NRBC, HbA1c, HBsAg, PCT, PDW, RET, MRV) yanlış eşleştirmez", () => {
    const sample = [
      "NRBC# 0,02 10^3/uL",
      "NRBC% 0,3 %",
      "HbA1c 5,4 %",
      "HBsAg 0,12 Negatif",
      "PCT 0,24 %",
      "PDW 12,5 fL",
      "RET% 1,2 %",
      "MRV 102 fL",
      "Hb 11,8 g/dL",
    ].join("\n");

    const res = parseCbcText(sample);
    expect(res.candidates.map((c) => c.paramId)).toEqual(["hb"]);
    expect(res.candidates[0].numericValue).toBe(11.8);
  });

  it("OCR üstsimge bozulmalarını (103/uL, 109/L) ve H/L/↑/↓ bayraklarını tanır", () => {
    const sample = [
      "WBC  ↑ 14,2  103/uL  4,2-10,2",
      "PLT  ↓ 110   109/L   170-380",
      "MCHC H 36,1  g/dL    32,3-35,0",
      "MCH  L 24,0  pg      25,4-30,8",
    ].join("\n");

    const res = parseCbcText(sample);
    const byId = new Map(res.candidates.map((c) => [c.paramId, c]));
    expect(byId.get("wbc")).toMatchObject({ numericValue: 14.2, unitId: "e9_l", unitInferred: false });
    expect(byId.get("plt")).toMatchObject({ numericValue: 110, unitId: "e9_l", unitInferred: false });
    expect(byId.get("mchc")).toMatchObject({ numericValue: 36.1, unitId: "g_dl", unitInferred: false });
    expect(byId.get("mch")).toMatchObject({ numericValue: 24, unitInferred: false });
  });

  it("Türkiye HBYS (Acil) parantez eklerini, baştaki %NEU/%LYM öneklerini ve referans sonrasındaki birimleri ayrıştırır", () => {
    const sample = [
      "WBC(Acil)\t6,22\tN(6 - 9.5)\t10^9/L",
      "RBC (Acil)\t3,55\t↓\tL(4 - 5.3)\t10^12/L",
      "PLT (Acil)\t215\tN(150 - 450)\t10^9/L",
      "HGB (Acil)\t10,3\t↓\tL(11.5 - 14.5)\tg/dL",
      "HCT (Acil)\t29,7\t↓\tL(33 - 43)\t%",
      "MCV (Acil)\t84\tN(76 - 90)\tfL",
      "MCH (Acil)\t29,0\tN(25 - 31)\tpg/eritro",
      "MCHC (Acil)\t34,7\tN(32 - 34.7)\tg/dL",
      "RDW-CV (Acil)\t13,0\tN(11.5 - 15)\t%",
      "RDW-SD (Acil)\t40,6\tN(35.1 - 41.7)\tfL",
      "%NEU (Acil)\t29,5\tN(22.4 - 69)\t%",
      "%LYM (Acil)\t59,0\t↑\tH(12.2 - 47.1)\t%",
      "%MON (Acil)\t6,8\tN(4.2 - 12.2)\t%",
      "%EOS (Acil)\t4,5\t↑\tH(0.4 - 1)\t%",
      "%BAS (Acil)\t0,2\tN(0 - 0.6)\t%",
      "%IG (Acil)\t0,6\tN(0 - 0.8)\t%",
      "%NRBC (Acil)\t0,0\tN(0 - 0)\t%",
      "NEU# (Acil)\t1,84\tN(1.54 - 7.92)\t10^9/L",
      "LYM# (Acil)\t3,67\tN(1.13 - 5.52)\t10^9/L",
      "MON# (Acil)\t0,42\tN(0.19 - 0.94)\t10^9/L",
      "EOS# (Acil)\t0,28\tN(0.03 - 0.53)\t10^9/L",
      "BAS# (Acil)\t0,01\tN(0.01 - 0.06)\t10^9/L",
      "IG# (Acil)\t0,04\tN(0 - 0.06)\t10^9/L",
      "NRBC # (Acil)\t0,00\tN(0 - 0.32)\t10^9/L",
      "MPV (Acil)\t11,2\t↑\tH(9 - 11)\tfL",
      "PCT (Acil)\t0,241\tN(0 - 1)\t%",
      "PDW (Acil)\t16,2\tN(15.5 - 16.7)\tfL",
      "NLO (Acil)\t0,5\tN(<3)",
    ].join("\n");

    const res = parseCbcText(sample);
    expect(res.candidates).toHaveLength(21);
    const byId = new Map(res.candidates.map((c) => [c.paramId, c]));
    expect(byId.get("wbc")).toMatchObject({ numericValue: 6.22, unitId: "e9_l", unitInferred: false });
    expect(byId.get("rbc")).toMatchObject({ numericValue: 3.55, unitInferred: false });
    expect(byId.get("hb")).toMatchObject({ numericValue: 10.3, unitId: "g_dl", unitInferred: false });
    expect(byId.get("hct")).toMatchObject({ numericValue: 29.7, unitId: "pct", unitInferred: false });
    expect(byId.get("mch")).toMatchObject({ numericValue: 29, unitInferred: false });
    expect(byId.get("neutPct")).toMatchObject({ numericValue: 29.5, unitInferred: false });
    expect(byId.get("lymphPct")).toMatchObject({ numericValue: 59, unitInferred: false });
    expect(byId.get("neutAbs")).toMatchObject({ numericValue: 1.84, unitId: "e9_l", unitInferred: false });
    expect(byId.get("mpv")).toMatchObject({ numericValue: 11.2, unitInferred: false });
  });

  it("iki sütunlu ayrık bloklarda (önce tüm etiketler, sonra eşit sayıda tüm sonuçlar) satırları birebir eşleştirir", () => {
    const sample = [
      "Tetkik Adı",
      "WBC(Acil)",
      "RBC (Acil)",
      "PLT (Acil)",
      "HGB (Acil)",
      "HCT (Acil)",
      "%NEU (Acil)",
      "%IG (Acil)",
      "%NRBC (Acil)",
      "Yöntem",
      "Sonuç",
      "12,48",
      "4,08",
      "210",
      "11,8",
      "33,7",
      "93,1",
      "0,7",
      "0,0",
    ].join("\n");

    const res = parseCbcText(sample);
    expect(res.candidates.map((c) => c.paramId)).toEqual(["hb", "hct", "rbc", "plt", "wbc", "neutPct"]);
    const byId = new Map(res.candidates.map((c) => [c.paramId, c]));
    expect(byId.get("wbc")).toMatchObject({ numericValue: 12.48, unitId: "e9_l", unitInferred: true });
    expect(byId.get("hb")).toMatchObject({ numericValue: 11.8, unitId: "g_dl", unitInferred: true });
    expect(byId.get("neutPct")).toMatchObject({ numericValue: 93.1, unitInferred: true });
  });
});

describe("checkImportedCbcConsistency (onay tablosu canlı ön kontrolü)", () => {
  it("WBC 3000 (/µL), Nötrofil %50 ve Nötrofil # 100 (/µL) tutarsızlığını yakalar", () => {
    const warnings = checkImportedCbcConsistency([
      { paramId: "wbc", selected: true, rawValue: "3000", unitId: "per_ul" },
      { paramId: "neutPct", selected: true, rawValue: "50" },
      { paramId: "neutAbs", selected: true, rawValue: "100", unitId: "per_ul" },
    ]);
    expect(warnings.some((w) => w.id === "import_abs_pct_mismatch")).toBe(true);
  });

  it("seçimi kaldırılan hatalı satırı ön kontrolden dışlar ve tutarlı değerlerde uyarı üretmez", () => {
    const warnings = checkImportedCbcConsistency([
      { paramId: "wbc", selected: true, rawValue: "7,2", unitId: "e9_l" },
      { paramId: "neutPct", selected: true, rawValue: "52", unitId: undefined },
      { paramId: "neutAbs", selected: true, rawValue: "3,74", unitId: "e9_l" },
      { paramId: "lymphAbs", selected: false, rawValue: "99", unitId: "e9_l" },
    ]);
    expect(warnings).toHaveLength(0);
  });
});
