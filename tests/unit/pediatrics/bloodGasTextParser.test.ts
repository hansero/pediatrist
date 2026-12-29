import { describe, expect, it } from "vitest";
import { checkImportedBloodGasConsistency, parseBloodGasText } from "@/lib/pediatrics/parsers/bloodGasTextParser";

describe("bloodGasTextParser — Türk HBYS ve kan gazı cihaz çıktıları", () => {
  it("Radiometer ABL / HBYS çıktısını ayrıştırır; tCO₂, SBC ve hasta kimlik satırlarını dışlar", () => {
    const sample = [
      "Hasta Adı Soyadı: Ahmet Yılmaz",
      "TCKN: 12345678901   Protokol: 2026-991",
      "pH\t7,26\t(7,35-7,45)\tL",
      "pH(T)\t7,25",
      "pCO2\t26,0\tmmHg\t(35-45)\tL",
      "tCO2\t13,2\tmmol/L",
      "cHCO3-(P)\t11,5\tmmol/L\t(22-26)",
      "cHCO3-(P,st)\t14,2\tmmol/L",
      "SBC\t14,2\tmmol/L",
      "cBase(B)\t-14,1\tmmol/L\t(-2)-(+2)",
      "cBase(Ecf)\t-15,0\tmmol/L",
      "cNa+\t135\tmmol/L",
      "cCl-\t101\tmmol/L",
      "cK+\t4,9\tmmol/L",
      "cCa2+\t1,18\tmmol/L",
      "cLac\t3,2\tmmol/L",
      "cGlu\t380\tmg/dL",
      "pO2\t92,0\tmmHg",
      "sO2\t97,4\t%",
      "FiO2\t21\t%",
      "FCOHb\t1,2\t%",
      "FMetHb\t0,6\t%",
    ].join("\n");

    const parsed = parseBloodGasText(sample);
    const byId = new Map(parsed.candidates.map((c) => [c.paramId, c]));

    expect(byId.get("ph")?.rawValue).toBe("7,26");
    expect(byId.get("ph")?.confidence).toBe("high");
    expect(byId.get("pco2")).toMatchObject({ rawValue: "26", unitId: "mmhg", confidence: "high" });
    expect(byId.get("hco3")?.rawValue).toBe("11,5");
    expect(byId.get("be")?.rawValue).toBe("-14,1");
    expect(byId.get("na")?.rawValue).toBe("135");
    expect(byId.get("cl")?.rawValue).toBe("101");
    expect(byId.get("k")?.rawValue).toBe("4,9");
    expect(byId.get("ica")).toMatchObject({ rawValue: "1,18", unitId: "mmol_l" });
    expect(byId.get("lactate")).toMatchObject({ rawValue: "3,2", unitId: "mmol_l" });
    expect(byId.get("glucose")).toMatchObject({ rawValue: "380", unitId: "mg_dl" });
    expect(byId.get("po2")).toMatchObject({ rawValue: "92", unitId: "mmhg" });
    expect(byId.get("so2")?.rawValue).toBe("97,4");
    expect(byId.get("fio2")).toMatchObject({ rawValue: "21", unitId: "pct" });
    expect(byId.get("cohb")?.rawValue).toBe("1,2");
    expect(byId.get("methb")?.rawValue).toBe("0,6");
    expect(parsed.unmatchedLines.some((l) => l.includes("tCO2"))).toBe(true);
    expect(parsed.unmatchedLines.some((l) => l.includes("SBC"))).toBe(true);
    expect(parsed.unmatchedLines.some((l) => l.includes("TCKN"))).toBe(true);
  });

  it("kPa basınç, mmol/L glukoz ve g/L albümin birimlerini tanır; yalnızca pH(T) varsa medium güven verir", () => {
    const sample = [
      "pH(T): 7.38",
      "PaCO2: 5.3 kPa",
      "HCO3(act): 23.4 mmol/L",
      "Glukoz: 6.2 mmol/L",
      "Albümin: 42 g/L",
    ].join("\n");

    const parsed = parseBloodGasText(sample);
    const byId = new Map(parsed.candidates.map((c) => [c.paramId, c]));

    expect(byId.get("ph")).toMatchObject({ rawValue: "7,38", confidence: "medium" });
    expect(byId.get("pco2")).toMatchObject({ rawValue: "5,3", unitId: "kpa", unitInferred: false });
    expect(byId.get("glucose")).toMatchObject({ rawValue: "6,2", unitId: "mmol_l" });
    expect(byId.get("albumin")).toMatchObject({ rawValue: "42", unitId: "g_l" });
  });

  it("onay tablosunda canlı Henderson-Hasselbalch uyumsuzluğunu yakalar", () => {
    const ok = checkImportedBloodGasConsistency([
      { paramId: "ph", selected: true, rawValue: "7,40" },
      { paramId: "pco2", selected: true, rawValue: "40", unitId: "mmhg" },
      { paramId: "hco3", selected: true, rawValue: "24" },
    ]);
    expect(ok).toEqual([]);

    const bad = checkImportedBloodGasConsistency([
      { paramId: "ph", selected: true, rawValue: "7,40" },
      { paramId: "pco2", selected: true, rawValue: "40", unitId: "mmhg" },
      { paramId: "hco3", selected: true, rawValue: "14" },
    ]);
    expect(bad).toHaveLength(1);
    expect(bad[0].id).toBe("bg_import_hh_mismatch");
  });

  it("Pratik Orta Yol: çakışan birimsiz değerleri sessizce dönüştürmez (unitAmbiguous), açık Türkiye aralıklarını standart birimle işaretler", () => {
    const sample = [
      "pCO2 12",
      "pO2 18",
      "Glukoz 25",
      "Laktat 10",
      "iCa 2,5",
      "BE - 5,4",
      "HCO3-(P,st) 19,5 mmol/L",
      "Yaş: 4",
    ].join("\n");

    const parsed = parseBloodGasText(sample);
    const byId = new Map(parsed.candidates.map((c) => [c.paramId, c]));

    expect(byId.get("pco2")).toMatchObject({ rawValue: "12", unitAmbiguous: true, unitInferred: true });
    expect(byId.get("pco2")?.unitId).toBeUndefined();
    expect(byId.get("po2")).toMatchObject({ rawValue: "18", unitAmbiguous: true, unitInferred: true });
    expect(byId.get("po2")?.unitId).toBeUndefined();
    expect(byId.get("glucose")).toMatchObject({ rawValue: "25", unitAmbiguous: true, unitInferred: true });
    expect(byId.get("glucose")?.unitId).toBeUndefined();
    expect(byId.get("lactate")).toMatchObject({ rawValue: "10", unitAmbiguous: true, unitInferred: true });
    expect(byId.get("lactate")?.unitId).toBeUndefined();
    expect(byId.get("ica")).toMatchObject({ rawValue: "2,5", unitAmbiguous: true, unitInferred: true });
    expect(byId.get("ica")?.unitId).toBeUndefined();
    // Boşluklu negatif BE ayrıştırılır; HCO3-(P,st) ve Türkçe Yaş satırı dışlanır
    expect(byId.get("be")?.rawValue).toBe("-5,4");
    expect(byId.get("hco3")).toBeUndefined();
    expect(parsed.unmatchedLines.some((l) => l.includes("Yaş"))).toBe(true);

    // Açık Türkiye aralıkları: sessiz kPa/mmol/L çevrimi yok, mmHg/mg/dL varsayılır (unitAmbiguous yok)
    const trSample = ["pCO2 42 (35-45 mmHg)", "Glukoz 110", "Laktat 1,8"].join("\n");
    const trParsed = parseBloodGasText(trSample);
    const trById = new Map(trParsed.candidates.map((c) => [c.paramId, c]));
    expect(trById.get("pco2")).toMatchObject({ rawValue: "42", unitId: "mmhg", unitInferred: true });
    expect(trById.get("pco2")?.unitAmbiguous).toBeUndefined();
    expect(trById.get("glucose")).toMatchObject({ rawValue: "110", unitId: "mg_dl", unitInferred: true });
    expect(trById.get("lactate")).toMatchObject({ rawValue: "1,8", unitId: "mmol_l", unitInferred: true });
  });
});
