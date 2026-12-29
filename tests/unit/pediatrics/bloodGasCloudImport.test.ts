import { describe, expect, it } from "vitest";
import { REGION } from "@shared/constants";
import { ExtractBloodGasFromImageRequest, ExtractBloodGasFromImageResponse } from "@shared/schemas";
import { parseSecurityConfig } from "@shared/security";
import { sanitizeExtractedBloodGasItems } from "../../../functions/src/bloodGasImportService";

const VALID_JPEG_BASE64 = Buffer.concat([
  Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10, 0x4a, 0x46, 0x49, 0x46, 0x00, 0x01]),
  Buffer.alloc(120, 0xbb),
]).toString("base64");

describe("GEN-08 Kan Gazı bulut görsel okuma bayrağı ve sözleşmesi", () => {
  it("enableCloudBloodGasImport varsayılan olarak kapalıdır ve enableCloudCbcImport'tan bağımsızdır", () => {
    expect(parseSecurityConfig(null).enableCloudBloodGasImport).toBe(false);
    expect(parseSecurityConfig({ enableCloudCbcImport: true }).enableCloudBloodGasImport).toBe(false);
    expect(parseSecurityConfig({ enableCloudBloodGasImport: "true" }).enableCloudBloodGasImport).toBe(false);
    expect(parseSecurityConfig({ enableCloudBloodGasImport: true })).toMatchObject({
      enableCloudCbcImport: false,
      enableCloudBloodGasImport: true,
    });
  });

  it("istek ve yanıt şemaları kimliksizleştirme teyidini ve 16 parametrelik izin listesini zorlar", () => {
    expect(
      ExtractBloodGasFromImageRequest.safeParse({
        imageBase64: VALID_JPEG_BASE64,
        mimeType: "image/jpeg",
        deidentificationConfirmed: true,
      }).success
    ).toBe(true);

    expect(
      ExtractBloodGasFromImageRequest.safeParse({
        imageBase64: VALID_JPEG_BASE64,
        mimeType: "image/jpeg",
        deidentificationConfirmed: false,
      }).success
    ).toBe(false);

    expect(
      ExtractBloodGasFromImageResponse.safeParse({
        items: [
          { paramId: "ph", value: 7.31, unitId: null, unitInferred: false, confidence: "high" },
          { paramId: "be", value: -8.4, unitId: null, unitInferred: false, confidence: "high" },
          { paramId: "pco2", value: 32, unitId: "mmhg", unitInferred: false, confidence: "high" },
        ],
        model: "gemini-3-flash-preview",
        region: REGION,
      }).success
    ).toBe(true);

    expect(
      ExtractBloodGasFromImageResponse.safeParse({
        items: [{ paramId: "patientName", value: 1, unitInferred: false, confidence: "high" }],
        model: "gemini-3-flash-preview",
        region: REGION,
      }).success
    ).toBe(false);
  });

  it("sanitizeExtractedBloodGasItems izin dışı alanları atar, negatif BE'yi korur, sıkı sayı kontrolü ve orta yol birim kuralı uygular", () => {
    const sanitized = sanitizeExtractedBloodGasItems([
      { paramId: "tco2", value: 25, unitInferred: false, confidence: "high" },
      { paramId: "sampleType", value: 1, unitInferred: false, confidence: "high" },
      { paramId: "be", value: -11.4, unitId: "mmol_l", unitInferred: false, confidence: "high" },
      // Çakışan birimsiz aralıklar (pCO₂ ≤ 14, Glukoz < 30): sessiz kPa/mmol/L çevrimi yapılmaz, unitId null kalır
      { paramId: "pco2", value: 5.2, unitId: null, unitInferred: true, confidence: "high" },
      { paramId: "glucose", value: 25, unitId: null, unitInferred: true, confidence: "high" },
      // Açık Türkiye aralığı: birim yoksa standart birim atanır (unitInferred: true)
      { paramId: "albumin", value: 38, unitId: null, unitInferred: false, confidence: "high" },
      { paramId: "ph", value: 7.28, unitId: null, unitInferred: false, confidence: "medium" },
      { paramId: "ph", value: 7.29, unitId: null, unitInferred: false, confidence: "high" },
      { paramId: "na", value: 999, unitId: null, unitInferred: false, confidence: "high" },
      // Strict sayı kontrolü: null, "", false sessizce 0'a çevrilmez
      { paramId: "lactate", value: null, unitId: "mmol_l", unitInferred: false, confidence: "high" },
      { paramId: "k", value: "", unitId: null, unitInferred: false, confidence: "high" },
      { paramId: "cohb", value: false, unitId: null, unitInferred: false, confidence: "high" },
    ]);

    expect(sanitized.map((i) => i.paramId)).toEqual(["ph", "pco2", "be", "albumin", "glucose"]);
    expect(sanitized.find((i) => i.paramId === "ph")).toMatchObject({ value: 7.29, confidence: "high" });
    expect(sanitized.find((i) => i.paramId === "pco2")).toMatchObject({
      value: 5.2,
      unitId: null,
      unitInferred: true,
      confidence: "medium",
    });
    expect(sanitized.find((i) => i.paramId === "glucose")).toMatchObject({
      value: 25,
      unitId: null,
      unitInferred: true,
      confidence: "medium",
    });
    expect(sanitized.find((i) => i.paramId === "be")).toMatchObject({ value: -11.4, unitId: null, confidence: "high" });
    expect(sanitized.find((i) => i.paramId === "albumin")).toMatchObject({
      value: 38,
      unitId: "g_l",
      unitInferred: true,
    });
  });
});
