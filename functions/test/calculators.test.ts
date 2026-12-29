import { getFirestore } from "firebase-admin/firestore";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { updateCalculatorConfig, updateCalculatorFavorites } from "../src/calculatorsService";
import { bloodGasVertexCaller, extractBloodGasFromImage } from "../src/bloodGasImportService";
import { cbcVertexCaller, extractCbcFromImage } from "../src/cbcImportService";
import { CALCULATOR_IDS, LIMITS, REGION } from "../src/shared/constants";
import { CALLABLES } from "../src/shared/schemas";
import {
  asAdmin,
  asMember,
  auditActions,
  callableRequest,
  createMember,
  errorOf,
  resetEmulators,
  setSecurityConfig,
} from "./helpers";

const config = async (id: string) => (await getFirestore().doc(`calculators_config/${id}`).get()).data();
const memberDoc = async (uid: string) => (await getFirestore().doc(`users/${uid}`).get()).data();

describe("updateCalculatorConfig (F7.4)", () => {
  beforeEach(async () => {
    await resetEmulators();
    await createMember("admin", "admin", "active");
    await createMember("r1", "user", "active");
  });

  it("admin protokol notunu kaydeder (kim, ne zaman), denetim kaydı düşer; boş not dokümanı siler", async () => {
    const res = await updateCalculatorConfig.run(
      callableRequest(
        { calculatorId: "iv_maintenance_fluid", protocolNote: "  Kurum sıvı protokolüne bakın.  " },
        asAdmin()
      )
    );
    expect(CALLABLES.updateCalculatorConfig.response.parse(res)).toEqual({ saved: true, cleared: false });
    const saved = await config("iv_maintenance_fluid");
    expect(saved).toMatchObject({
      calculatorId: "iv_maintenance_fluid",
      protocolNote: "Kurum sıvı protokolüne bakın.",
      updatedBy: "admin",
      updatedByName: "Prof. Dr. Test admin",
    });
    expect(saved?.updatedAt).toBeDefined();
    expect(await auditActions()).toContain("CALCULATOR_NOTE_UPDATED");

    const cleared = await updateCalculatorConfig.run(
      callableRequest({ calculatorId: "iv_maintenance_fluid", protocolNote: "   " }, asAdmin())
    );
    expect(cleared).toEqual({ saved: true, cleared: true });
    expect(await config("iv_maintenance_fluid")).toBeUndefined();
    expect(await auditActions()).toContain("CALCULATOR_NOTE_CLEARED");
  });

  it("hekim yazamaz; katalogda olmayan hesaplayıcı ve uzun not reddedilir", async () => {
    expect(
      (
        await errorOf(
          updateCalculatorConfig.run(
            callableRequest({ calculatorId: "iv_maintenance_fluid", protocolNote: "x" }, asMember("r1"))
          )
        )
      ).code
    ).toBe("permission-denied");
    const unknown = await errorOf(
      updateCalculatorConfig.run(callableRequest({ calculatorId: "calc_yok", protocolNote: "x" }, asAdmin()))
    );
    expect(unknown).toMatchObject({ code: "invalid-argument" });
    expect(unknown.message).toContain("Hesaplayıcı bulunamadı.");
    const long = await errorOf(
      updateCalculatorConfig.run(
        callableRequest({ calculatorId: "iv_maintenance_fluid", protocolNote: "a".repeat(2001) }, asAdmin())
      )
    );
    expect(long).toMatchObject({ code: "invalid-argument" });
    expect(await config("iv_maintenance_fluid")).toBeUndefined();
    expect(await auditActions()).not.toContain("CALCULATOR_NOTE_UPDATED");
  });
});

describe("updateCalculatorFavorites (F16.1)", () => {
  beforeEach(async () => {
    await resetEmulators();
    await createMember("admin", "admin", "active");
    await createMember("r1", "user", "active");
    await createMember("r2", "user", "active");
    await createMember("p1", "user", "pending");
    await createMember("s1", "user", "suspended");
  });

  it("aktif hekim ve admin kendi favorilerini sırayla tekilleştirerek kaydeder ve temizler; başkasını ve denetim kaydını etkilemez", async () => {
    const first = CALCULATOR_IDS[0];
    const second = CALCULATOR_IDS[1];
    const res = await updateCalculatorFavorites.run(
      callableRequest({ favoriteIds: [first, second, first] }, asMember("r1"))
    );
    expect(CALLABLES.updateCalculatorFavorites.response.parse(res)).toEqual({ favoriteIds: [first, second] });
    expect((await memberDoc("r1"))?.favoriteCalculators).toEqual([first, second]);
    expect((await memberDoc("r2"))?.favoriteCalculators).toBeUndefined();

    const adminRes = await updateCalculatorFavorites.run(callableRequest({ favoriteIds: [second] }, asAdmin()));
    expect(CALLABLES.updateCalculatorFavorites.response.parse(adminRes)).toEqual({ favoriteIds: [second] });
    expect((await memberDoc("admin"))?.favoriteCalculators).toEqual([second]);

    const cleared = await updateCalculatorFavorites.run(callableRequest({ favoriteIds: [] }, asMember("r1")));
    expect(CALLABLES.updateCalculatorFavorites.response.parse(cleared)).toEqual({ favoriteIds: [] });
    expect((await memberDoc("r1"))?.favoriteCalculators).toEqual([]);
    expect(await auditActions()).toEqual([]);
  });

  it("oturumsuz, bekleyen veya askıdaki kullanıcı ile geçersiz kimlik ve sınır aşımı reddedilir", async () => {
    const valid = [CALCULATOR_IDS[0]];
    expect((await errorOf(updateCalculatorFavorites.run(callableRequest({ favoriteIds: valid })))).code).toBe(
      "unauthenticated"
    );
    expect(
      (await errorOf(updateCalculatorFavorites.run(callableRequest({ favoriteIds: valid }, asMember("p1"))))).code
    ).toBe("permission-denied");
    expect(
      (await errorOf(updateCalculatorFavorites.run(callableRequest({ favoriteIds: valid }, asMember("s1"))))).code
    ).toBe("permission-denied");

    const invalidId = await errorOf(
      updateCalculatorFavorites.run(callableRequest({ favoriteIds: ["calc_yok"] }, asMember("r1")))
    );
    expect(invalidId).toMatchObject({ code: "invalid-argument" });
    expect(invalidId.message).toContain("Geçersiz hesaplayıcı kimliği.");

    const tooMany = Array.from({ length: LIMITS.maxFavoriteCalculators + 1 }, () => CALCULATOR_IDS[0]);
    const overLimit = await errorOf(
      updateCalculatorFavorites.run(callableRequest({ favoriteIds: tooMany }, asMember("r1")))
    );
    expect(overLimit).toMatchObject({ code: "invalid-argument" });
    expect(overLimit.message).toContain(`En fazla ${LIMITS.maxFavoriteCalculators} favori seçilebilir.`);

    // D31: Hesaplayıcılar paneli kapatılmış üye favori güncelleyemez.
    await getFirestore()
      .doc("users/r1")
      .update({ panelAccess: { calculators: false } });
    expect(
      (await errorOf(updateCalculatorFavorites.run(callableRequest({ favoriteIds: valid }, asMember("r1"))))).code
    ).toBe("permission-denied");
  });

  it("fluid_check kimliği protokol notu ve favori işlemlerinde kabul edilir", async () => {
    expect(CALCULATOR_IDS).toContain("fluid_check");
    const saved = await updateCalculatorConfig.run(
      callableRequest({ calculatorId: "fluid_check", protocolNote: "Kurum mayi protokolü." }, asAdmin())
    );
    expect(saved).toEqual({ saved: true, cleared: false });
    expect((await config("fluid_check"))?.protocolNote).toBe("Kurum mayi protokolü.");

    const fav = await updateCalculatorFavorites.run(callableRequest({ favoriteIds: ["fluid_check"] }, asMember("r1")));
    expect(fav).toEqual({ favoriteIds: ["fluid_check"] });
  });

  it("bsa_haycock ve ckid_u25_egfr kimlikleri protokol notu ve favori işlemlerinde kabul edilir", async () => {
    expect(CALCULATOR_IDS).toContain("bsa_haycock");
    expect(CALCULATOR_IDS).toContain("ckid_u25_egfr");

    const savedHaycock = await updateCalculatorConfig.run(
      callableRequest({ calculatorId: "bsa_haycock", protocolNote: "Eko Z-skoru protokolü." }, asAdmin())
    );
    expect(savedHaycock).toEqual({ saved: true, cleared: false });
    expect((await config("bsa_haycock"))?.protocolNote).toBe("Eko Z-skoru protokolü.");

    const savedCkid = await updateCalculatorConfig.run(
      callableRequest({ calculatorId: "ckid_u25_egfr", protocolNote: "CKiD U25 protokolü." }, asAdmin())
    );
    expect(savedCkid).toEqual({ saved: true, cleared: false });
    expect((await config("ckid_u25_egfr"))?.protocolNote).toBe("CKiD U25 protokolü.");

    const fav = await updateCalculatorFavorites.run(
      callableRequest({ favoriteIds: ["bsa_haycock", "ckid_u25_egfr"] }, asMember("r1"))
    );
    expect(fav).toEqual({ favoriteIds: ["bsa_haycock", "ckid_u25_egfr"] });
  });

  it("pediatric_bp kimliği protokol notu ve favori işlemlerinde kabul edilir", async () => {
    expect(CALCULATOR_IDS).toContain("pediatric_bp");
    const saved = await updateCalculatorConfig.run(
      callableRequest({ calculatorId: "pediatric_bp", protocolNote: "AAP 2017 KB protokolü." }, asAdmin())
    );
    expect(saved).toEqual({ saved: true, cleared: false });
    expect((await config("pediatric_bp"))?.protocolNote).toBe("AAP 2017 KB protokolü.");

    const fav = await updateCalculatorFavorites.run(callableRequest({ favoriteIds: ["pediatric_bp"] }, asMember("r1")));
    expect(fav).toEqual({ favoriteIds: ["pediatric_bp"] });
  });

  it("vital_signs kimliği protokol notu ve favori işlemlerinde kabul edilir", async () => {
    expect(CALCULATOR_IDS).toContain("vital_signs");
    const saved = await updateCalculatorConfig.run(
      callableRequest({ calculatorId: "vital_signs", protocolNote: "PALS 2025 vital protokolü." }, asAdmin())
    );
    expect(saved).toEqual({ saved: true, cleared: false });
    expect((await config("vital_signs"))?.protocolNote).toBe("PALS 2025 vital protokolü.");

    const fav = await updateCalculatorFavorites.run(callableRequest({ favoriteIds: ["vital_signs"] }, asMember("r1")));
    expect(fav).toEqual({ favoriteIds: ["vital_signs"] });
  });

  it("wbc_counter kimliği protokol notu ve favori işlemlerinde kabul edilir", async () => {
    expect(CALCULATOR_IDS).toContain("wbc_counter");
    const saved = await updateCalculatorConfig.run(
      callableRequest({ calculatorId: "wbc_counter", protocolNote: "Periferik yayma protokolü." }, asAdmin())
    );
    expect(saved).toEqual({ saved: true, cleared: false });
    expect((await config("wbc_counter"))?.protocolNote).toBe("Periferik yayma protokolü.");

    const fav = await updateCalculatorFavorites.run(callableRequest({ favoriteIds: ["wbc_counter"] }, asMember("r1")));
    expect(fav).toEqual({ favoriteIds: ["wbc_counter"] });
  });

  it("arşivlenmiş yenidoğan kimlikleri (corrected_age, apgar_score) katalogdan çıkarılmıştır ve reddedilir", async () => {
    expect(CALCULATOR_IDS).not.toContain("corrected_age");
    expect(CALCULATOR_IDS).not.toContain("apgar_score");

    for (const archivedId of ["corrected_age", "apgar_score"]) {
      expect(
        (
          await errorOf(
            updateCalculatorConfig.run(callableRequest({ calculatorId: archivedId, protocolNote: "not" }, asAdmin()))
          )
        ).code
      ).toBe("invalid-argument");
      expect(
        (await errorOf(updateCalculatorFavorites.run(callableRequest({ favoriteIds: [archivedId] }, asMember("r1")))))
          .code
      ).toBe("invalid-argument");
    }
  });
});

describe("extractCbcFromImage (Seçenek C — Vertex AI europe-west1)", () => {
  const originalInvoke = cbcVertexCaller.invoke;
  const validJpegBase64 = Buffer.concat([
    Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10, 0x4a, 0x46, 0x49, 0x46, 0x00, 0x01]),
    Buffer.alloc(120, 0xab),
  ]).toString("base64");

  beforeEach(async () => {
    await resetEmulators();
    await createMember("r1", "user", "active");
    cbcVertexCaller.invoke = async () => ({
      items: [
        { paramId: "hb", value: 12.4, unitId: "g_dl", unitInferred: false, confidence: "high" },
        { paramId: "patientName", value: 99, unitId: null, unitInferred: false, confidence: "high" },
        { paramId: "plt", value: 185000, unitId: null, unitInferred: true, confidence: "high" },
      ],
    });
  });

  afterEach(() => {
    cbcVertexCaller.invoke = originalInvoke;
  });

  it("config/security.enableCloudCbcImport kapalıyken reddedilir; açıkken yalnızca 21 izinli parametreyi döner ve içeriksiz denetim kaydı düşer", async () => {
    const blocked = await errorOf(
      extractCbcFromImage.run(
        callableRequest(
          { imageBase64: validJpegBase64, mimeType: "image/jpeg", deidentificationConfirmed: true },
          asMember("r1")
        )
      )
    );
    expect(blocked.code).toBe("failed-precondition");

    await setSecurityConfig({ enableCloudCbcImport: true });
    const res = await extractCbcFromImage.run(
      callableRequest(
        { imageBase64: validJpegBase64, mimeType: "image/jpeg", deidentificationConfirmed: true },
        asMember("r1")
      )
    );
    const parsed = CALLABLES.extractCbcFromImage.response.parse(res);
    expect(parsed.region).toBe(REGION);
    expect(parsed.items.map((i) => i.paramId)).toEqual(["hb", "plt"]);

    const auditSnap = await getFirestore()
      .collection("audit_logs")
      .where("action", "==", "CBC_CLOUD_IMPORT_USED")
      .get();
    expect(auditSnap.size).toBe(1);
    const meta = auditSnap.docs[0].data().metadata as Record<string, unknown>;
    expect(meta).toMatchObject({ itemCount: 2, mimeType: "image/jpeg", region: REGION });
    expect(JSON.stringify(auditSnap.docs[0].data())).not.toContain(validJpegBase64);
  });

  it("sahte MIME sihirli baytlarını, panel yetkisi kapalı üyeyi ve hız sınırı aşımını reddeder", async () => {
    await setSecurityConfig({ enableCloudCbcImport: true });

    const fakeBytes = Buffer.from("not-a-real-jpeg-image-payload-".repeat(6), "ascii").toString("base64");
    const badMagic = await errorOf(
      extractCbcFromImage.run(
        callableRequest(
          { imageBase64: fakeBytes, mimeType: "image/jpeg", deidentificationConfirmed: true },
          asMember("r1")
        )
      )
    );
    expect(badMagic.code).toBe("invalid-argument");

    // 5 istek sınırını aşan 6. istek reddedilir (cbcCloudImportMinute)
    for (let i = 0; i < 5; i += 1) {
      await extractCbcFromImage.run(
        callableRequest(
          { imageBase64: validJpegBase64, mimeType: "image/jpeg", deidentificationConfirmed: true },
          asMember("r1")
        )
      );
    }
    const limited = await errorOf(
      extractCbcFromImage.run(
        callableRequest(
          { imageBase64: validJpegBase64, mimeType: "image/jpeg", deidentificationConfirmed: true },
          asMember("r1")
        )
      )
    );
    expect(limited.code).toBe("resource-exhausted");
    expect(await auditActions()).toContain("RATE_LIMIT_EXCEEDED");

    await getFirestore()
      .doc("users/r1")
      .update({ panelAccess: { calculators: false } });
    const denied = await errorOf(
      extractCbcFromImage.run(
        callableRequest(
          { imageBase64: validJpegBase64, mimeType: "image/jpeg", deidentificationConfirmed: true },
          asMember("r1")
        )
      )
    );
    expect(denied.code).toBe("permission-denied");
  });
});

describe("extractBloodGasFromImage (GEN-08 Seçenek C)", () => {
  const validJpegBase64 = Buffer.concat([
    Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10, 0x4a, 0x46, 0x49, 0x46, 0x00, 0x01]),
    Buffer.alloc(120, 0xaa),
  ]).toString("base64");
  const originalInvoke = bloodGasVertexCaller.invoke;

  beforeEach(async () => {
    await resetEmulators();
    await createMember("r1", "user", "active");
    bloodGasVertexCaller.invoke = async () => ({
      items: [
        { paramId: "ph", value: 7.26, unitId: null, unitInferred: false, confidence: "high" },
        { paramId: "pco2", value: 26, unitId: "mmhg", unitInferred: false, confidence: "high" },
        { paramId: "hco3", value: 11.5, unitId: null, unitInferred: false, confidence: "high" },
        { paramId: "be", value: -14.2, unitId: null, unitInferred: false, confidence: "high" },
        { paramId: "tco2", value: 13.0, unitId: null, unitInferred: false, confidence: "high" },
      ],
    });
  });

  afterEach(() => {
    bloodGasVertexCaller.invoke = originalInvoke;
  });

  it("ayrı enableCloudBloodGasImport bayrağı olmadan (CBC bayrağı açık olsa bile) reddedilir; açıkken 16 izinli parametreyi döner", async () => {
    await setSecurityConfig({ enableCloudCbcImport: true, enableCloudBloodGasImport: false });
    const blocked = await errorOf(
      extractBloodGasFromImage.run(
        callableRequest(
          { imageBase64: validJpegBase64, mimeType: "image/jpeg", deidentificationConfirmed: true },
          asMember("r1")
        )
      )
    );
    expect(blocked.code).toBe("failed-precondition");

    await setSecurityConfig({ enableCloudBloodGasImport: true });
    const res = await extractBloodGasFromImage.run(
      callableRequest(
        { imageBase64: validJpegBase64, mimeType: "image/jpeg", deidentificationConfirmed: true },
        asMember("r1")
      )
    );
    const parsed = CALLABLES.extractBloodGasFromImage.response.parse(res);
    expect(parsed.region).toBe(REGION);
    expect(parsed.items.map((i) => i.paramId)).toEqual(["ph", "pco2", "hco3", "be"]);

    const auditSnap = await getFirestore()
      .collection("audit_logs")
      .where("action", "==", "BLOOD_GAS_CLOUD_IMPORT_USED")
      .get();
    expect(auditSnap.size).toBe(1);
    expect(auditSnap.docs[0].data().metadata).toMatchObject({ itemCount: 4, mimeType: "image/jpeg", region: REGION });
    expect(JSON.stringify(auditSnap.docs[0].data())).not.toContain(validJpegBase64);
  });

  it("sahte MIME baytlarını kota tüketmeden reddeder ve hız sınırı aşımını engeller", async () => {
    await setSecurityConfig({ enableCloudBloodGasImport: true });

    const fakeBytes = Buffer.from("not-a-real-jpeg-image-payload-".repeat(6), "ascii").toString("base64");
    for (let i = 0; i < 6; i += 1) {
      const badMagic = await errorOf(
        extractBloodGasFromImage.run(
          callableRequest(
            { imageBase64: fakeBytes, mimeType: "image/jpeg", deidentificationConfirmed: true },
            asMember("r1")
          )
        )
      );
      expect(badMagic.code).toBe("invalid-argument");
    }

    // Sahte istekler kota tüketmediği için 5 geçerli istek sorunsuz geçer; 6. istek hız sınırına takılır
    for (let i = 0; i < 5; i += 1) {
      await extractBloodGasFromImage.run(
        callableRequest(
          { imageBase64: validJpegBase64, mimeType: "image/jpeg", deidentificationConfirmed: true },
          asMember("r1")
        )
      );
    }
    const limited = await errorOf(
      extractBloodGasFromImage.run(
        callableRequest(
          { imageBase64: validJpegBase64, mimeType: "image/jpeg", deidentificationConfirmed: true },
          asMember("r1")
        )
      )
    );
    expect(limited.code).toBe("resource-exhausted");
  });
});
