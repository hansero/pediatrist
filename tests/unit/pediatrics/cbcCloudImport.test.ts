import { describe, expect, it } from "vitest";
import { REGION } from "@shared/constants";
import { ExtractCbcFromImageRequest, ExtractCbcFromImageResponse } from "@shared/schemas";
import { parseSecurityConfig } from "@shared/security";
import {
  buildVertexGenerateContentUrl,
  sanitizeExtractedCbcItems,
  verifyImageMagicBytes,
} from "../../../functions/src/cbcImportService";

const VALID_JPEG_BASE64 = Buffer.concat([
  Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10, 0x4a, 0x46, 0x49, 0x46, 0x00, 0x01]),
  Buffer.alloc(120, 0xaa),
]).toString("base64");

describe("Seçenek C güvenlik bayrağı ve sözleşme (config/security + zod)", () => {
  it("enableCloudCbcImport varsayılan olarak kapalıdır ve yalnızca açıkça true olduğunda açılır", () => {
    expect(parseSecurityConfig(null).enableCloudCbcImport).toBe(false);
    expect(parseSecurityConfig(undefined).enableCloudCbcImport).toBe(false);
    expect(parseSecurityConfig({}).enableCloudCbcImport).toBe(false);
    expect(parseSecurityConfig({ enableCloudCbcImport: false }).enableCloudCbcImport).toBe(false);
    expect(parseSecurityConfig({ enableCloudCbcImport: "true" }).enableCloudCbcImport).toBe(false);
    expect(parseSecurityConfig({ enableCloudCbcImport: 1 }).enableCloudCbcImport).toBe(false);
    expect(parseSecurityConfig({ enableCloudCbcImport: true }).enableCloudCbcImport).toBe(true);
  });

  it("istek şeması kimliksizleştirme teyidi olmadan veya geçersiz MIME/kodlama ile reddeder", () => {
    expect(
      ExtractCbcFromImageRequest.safeParse({
        imageBase64: VALID_JPEG_BASE64,
        mimeType: "image/jpeg",
        deidentificationConfirmed: true,
      }).success
    ).toBe(true);

    expect(
      ExtractCbcFromImageRequest.safeParse({
        imageBase64: VALID_JPEG_BASE64,
        mimeType: "image/jpeg",
        deidentificationConfirmed: false,
      }).success
    ).toBe(false);

    expect(
      ExtractCbcFromImageRequest.safeParse({
        imageBase64: VALID_JPEG_BASE64,
        mimeType: "application/pdf",
        deidentificationConfirmed: true,
      }).success
    ).toBe(false);

    expect(
      ExtractCbcFromImageRequest.safeParse({
        imageBase64: "data:image/jpeg;base64," + VALID_JPEG_BASE64,
        mimeType: "image/jpeg",
        deidentificationConfirmed: true,
      }).success
    ).toBe(false);
  });

  it("yanıt şeması yalnızca 21 izinli parametre ve europe-west1 bölgesini kabul eder", () => {
    expect(
      ExtractCbcFromImageResponse.safeParse({
        items: [{ paramId: "hb", value: 12.4, unitId: "g_dl", unitInferred: false, confidence: "high" }],
        model: "gemini-2.5-flash",
        region: REGION,
      }).success
    ).toBe(true);

    expect(
      ExtractCbcFromImageResponse.safeParse({
        items: [{ paramId: "patientName", value: 1, unitInferred: false, confidence: "high" }],
        model: "gemini-2.5-flash",
        region: REGION,
      }).success
    ).toBe(false);

    expect(
      ExtractCbcFromImageResponse.safeParse({
        items: [],
        model: "gemini-2.5-flash",
        region: "us-central1",
      }).success
    ).toBe(false);
  });
});

describe("verifyImageMagicBytes ve sanitizeExtractedCbcItems", () => {
  it("JPEG, PNG ve WebP sihirli baytlarını doğrular ve sahte başlıkları reddeder", () => {
    const jpeg = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0, 0, 0, 0, 0, 0, 0, 0]);
    const png = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 0]);
    const webp = Buffer.from("RIFF1234WEBPxxxx", "ascii");
    const fake = Buffer.from("<html>not an image</html>", "ascii");

    expect(verifyImageMagicBytes(jpeg, "image/jpeg")).toBe(true);
    expect(verifyImageMagicBytes(png, "image/png")).toBe(true);
    expect(verifyImageMagicBytes(webp, "image/webp")).toBe(true);
    expect(verifyImageMagicBytes(png, "image/jpeg")).toBe(false);
    expect(verifyImageMagicBytes(fake, "image/jpeg")).toBe(false);
  });

  it("izin listesi dışındaki alanları ve sınır dışı değerleri atar; eksik birimleri büyüklükle tamamlar", () => {
    const sanitized = sanitizeExtractedCbcItems([
      { paramId: "patientName", value: 123, unitInferred: false, confidence: "high" },
      { paramId: "nrbc", value: 0.2, unitInferred: false, confidence: "high" },
      { paramId: "plt", value: 185000, unitId: null, unitInferred: true, confidence: "high" },
      { paramId: "hb", value: 125, unitId: null, unitInferred: false, confidence: "high" },
      { paramId: "hct", value: 0.37, unitId: null, unitInferred: true, confidence: "high" },
      { paramId: "mcv", value: 82.4, unitId: "g_dl", unitInferred: false, confidence: "high" },
      // Kanonik sınırın %150 üstü (Hb > 45 g/dL) elenir
      { paramId: "rbc", value: 999, unitId: null, unitInferred: false, confidence: "high" },
      // Tekrarlı parametre: high güven kazanır
      { paramId: "wbc", value: 7.2, unitId: "e9_l", unitInferred: true, confidence: "medium" },
      { paramId: "wbc", value: 7.4, unitId: "e9_l", unitInferred: false, confidence: "high" },
    ]);

    expect(sanitized.map((i) => i.paramId)).toEqual(["hb", "hct", "mcv", "plt", "wbc"]);
    expect(sanitized.find((i) => i.paramId === "hb")).toMatchObject({
      value: 125,
      unitId: "g_l",
      unitInferred: true,
      confidence: "medium",
    });
    expect(sanitized.find((i) => i.paramId === "hct")).toMatchObject({
      value: 0.37,
      unitId: "l_l",
      unitInferred: true,
    });
    expect(sanitized.find((i) => i.paramId === "mcv")).toMatchObject({
      value: 82.4,
      unitId: null,
      confidence: "high",
    });
    expect(sanitized.find((i) => i.paramId === "plt")).toMatchObject({
      value: 185000,
      unitId: "per_ul",
      unitInferred: true,
    });
    expect(sanitized.find((i) => i.paramId === "wbc")).toMatchObject({
      value: 7.4,
      unitId: "e9_l",
      unitInferred: false,
      confidence: "high",
    });
  });

  it("buildVertexGenerateContentUrl global, eu ve bölgesel uç noktaları doğru üretir", () => {
    expect(buildVertexGenerateContentUrl("pediatrist-5d262", "global", "gemini-3-flash-preview")).toBe(
      "https://aiplatform.googleapis.com/v1/projects/pediatrist-5d262/locations/global/publishers/google/models/gemini-3-flash-preview:generateContent"
    );
    expect(buildVertexGenerateContentUrl("pediatrist-5d262", "eu", "gemini-3-flash")).toBe(
      "https://aiplatform.eu.rep.googleapis.com/v1/projects/pediatrist-5d262/locations/eu/publishers/google/models/gemini-3-flash:generateContent"
    );
    expect(buildVertexGenerateContentUrl("pediatrist-5d262", "europe-west1", "gemini-3-flash")).toBe(
      "https://europe-west1-aiplatform.googleapis.com/v1/projects/pediatrist-5d262/locations/europe-west1/publishers/google/models/gemini-3-flash:generateContent"
    );
  });
});
