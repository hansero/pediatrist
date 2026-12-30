import { getApp } from "firebase-admin/app";
import { getFirestore } from "firebase-admin/firestore";
import { logger } from "firebase-functions";
import { HttpsError } from "firebase-functions/v2/https";
import { GoogleAuth } from "google-auth-library";
import { writeAuditLog } from "./auditLogger";
import { defineCallable } from "./callable";
import { buildVertexGenerateContentUrl, verifyImageMagicBytes } from "./cbcImportService";
import { CBC_VERTEX_LOCATION, CBC_VERTEX_MODEL } from "./config";
import { enforceRateLimit } from "./rateLimit";
import {
  BLOOD_GAS_IMPORT_PARAM_IDS,
  BLOOD_GAS_UNIT_FACTORS,
  CBC_CLOUD_IMPORT,
  REGION,
  resolveUnitlessBloodGasUnit,
  type BloodGasImportParamId,
  type BloodGasImportUnitId,
  type CbcCloudImageMimeType,
} from "./shared/constants";
import { ExtractBloodGasFromImageResponse } from "./shared/schemas";
import { parseSecurityConfig, SECURITY_CONFIG, type SecurityConfigDoc } from "./shared/security";

/**
 * GEN-06 Kan Gazı Analizi bulut görsel okuma servisi (Seçenek C — Vertex AI).
 *
 * Gizlilik ve KVKK tasarım ilkeleri:
 *  1) Ayrı kurumsal özellik bayrağı ile varsayılan kapalıdır (`config/security.enableCloudBloodGasImport === true`).
 *  2) İstemci görseli kırpıp, döndürüp, EXIF üstverilerini temizledikten ve hekim kimliksizleştirme teyidi
 *     verdikten sonra gönderir; sunucu görseli ASLA Storage, Firestore veya loglara yazmaz (yalnızca RAM).
 *  3) İkili boyut ve sihirli bayt doğrulaması hız sınırı kotası tüketilmeden önce yapılır.
 *  4) Yanıt sıkı 16 kan gazı parametrelik izin listesinden (`sanitizeExtractedBloodGasItems` + `zod`) geçer;
 *     serbest metin, hasta kimliği, örnek türü, yaş veya cinsiyet alanı taşınmaz.
 *  5) Denetim kaydı yalnızca meta bilgi içerir.
 */

const {
  kpaToMmhg: KPA_TO_MMHG,
  glucoseMmolToMgdl: GLUCOSE_MMOL_TO_MGDL,
  lactateMgdlToMmol: LACTATE_MGDL_TO_MMOL,
  icaMgdlToMmol: ICA_MGDL_TO_MMOL,
} = BLOOD_GAS_UNIT_FACTORS;

interface BloodGasParamRule {
  hardMin: number;
  hardMax: number;
  allowedUnits?: readonly BloodGasImportUnitId[];
  toCanonical?: (value: number, unitId: BloodGasImportUnitId) => number;
}

const PRESSURE_RULE = (hardMin: number, hardMax: number): BloodGasParamRule => ({
  hardMin,
  hardMax,
  allowedUnits: ["mmhg", "kpa"],
  toCanonical: (v, u) => (u === "kpa" ? v * KPA_TO_MMHG : v),
});

const PARAM_RULES: Record<BloodGasImportParamId, BloodGasParamRule> = {
  ph: { hardMin: 6.5, hardMax: 8.0 },
  pco2: PRESSURE_RULE(5, 180),
  hco3: { hardMin: 1, hardMax: 70 },
  be: { hardMin: -40, hardMax: 40 },
  na: { hardMin: 100, hardMax: 200 },
  cl: { hardMin: 60, hardMax: 150 },
  k: { hardMin: 1.0, hardMax: 12.0 },
  ica: {
    hardMin: 0.3,
    hardMax: 3.0,
    allowedUnits: ["mmol_l", "mg_dl"],
    toCanonical: (v, u) => (u === "mg_dl" ? v * ICA_MGDL_TO_MMOL : v),
  },
  albumin: {
    hardMin: 0.5,
    hardMax: 8.0,
    allowedUnits: ["g_dl", "g_l"],
    toCanonical: (v, u) => (u === "g_l" ? v / 10 : v),
  },
  lactate: {
    hardMin: 0,
    hardMax: 35,
    allowedUnits: ["mmol_l", "mg_dl"],
    toCanonical: (v, u) => (u === "mg_dl" ? v * LACTATE_MGDL_TO_MMOL : v),
  },
  glucose: {
    hardMin: 5,
    hardMax: 2000,
    allowedUnits: ["mg_dl", "mmol_l"],
    toCanonical: (v, u) => (u === "mmol_l" ? v * GLUCOSE_MMOL_TO_MGDL : v),
  },
  po2: PRESSURE_RULE(5, 700),
  so2: { hardMin: 0, hardMax: 100 },
  fio2: {
    hardMin: 0.21,
    hardMax: 1.0,
    allowedUnits: ["pct", "ratio"],
    toCanonical: (v, u) => (u === "pct" ? v / 100 : v),
  },
  cohb: { hardMin: 0, hardMax: 80 },
  methb: { hardMin: 0, hardMax: 80 },
};

const PARAM_ORDER = new Map<BloodGasImportParamId, number>(BLOOD_GAS_IMPORT_PARAM_IDS.map((id, i) => [id, i]));
const VALID_PARAM_SET = new Set<string>(BLOOD_GAS_IMPORT_PARAM_IDS);

export interface RawVertexBloodGasItem {
  paramId?: unknown;
  value?: unknown;
  unitId?: unknown;
  unitInferred?: unknown;
  confidence?: unknown;
}

export interface SanitizedBloodGasItem {
  paramId: BloodGasImportParamId;
  value: number;
  unitId?: BloodGasImportUnitId | null;
  unitInferred: boolean;
  confidence: "high" | "medium";
}

/**
 * Vertex AI modelinden dönen ham kan gazı öğelerini sıkı 16 parametrelik izin listesi,
 * birim uyumu ve fizyolojik sınır kontrolünden geçirir.
 */
export function sanitizeExtractedBloodGasItems(rawItems: readonly RawVertexBloodGasItem[]): SanitizedBloodGasItem[] {
  const byId = new Map<BloodGasImportParamId, SanitizedBloodGasItem>();

  for (const raw of rawItems) {
    if (!raw || typeof raw !== "object") continue;
    if (typeof raw.paramId !== "string" || !VALID_PARAM_SET.has(raw.paramId)) continue;
    const paramId = raw.paramId as BloodGasImportParamId;
    const rule = PARAM_RULES[paramId];

    if (typeof raw.value !== "number" || !Number.isFinite(raw.value)) continue;
    const numericVal = raw.value;
    if (numericVal < -50 || numericVal > 5000) continue;

    let unitId: BloodGasImportUnitId | null = null;
    let unitInferred = raw.unitInferred === true;
    let unitAmbiguous = false;

    if (rule.allowedUnits) {
      const candidateUnit =
        typeof raw.unitId === "string" && (rule.allowedUnits as readonly string[]).includes(raw.unitId)
          ? (raw.unitId as BloodGasImportUnitId)
          : null;
      if (candidateUnit && !unitInferred) {
        unitId = candidateUnit;
      } else if (candidateUnit && unitInferred) {
        const resolved = resolveUnitlessBloodGasUnit(paramId, numericVal);
        unitAmbiguous = resolved.ambiguous;
        unitId = resolved.ambiguous ? null : (resolved.unitId ?? candidateUnit);
      } else {
        const resolved = resolveUnitlessBloodGasUnit(paramId, numericVal);
        unitAmbiguous = resolved.ambiguous;
        unitId = resolved.ambiguous ? null : (resolved.unitId ?? null);
        unitInferred = true;
      }
    } else {
      unitId = null;
    }

    const inRange =
      unitAmbiguous && rule.allowedUnits && rule.toCanonical
        ? rule.allowedUnits.some((u) => {
            const v = rule.toCanonical!(numericVal, u);
            return v >= rule.hardMin - 1e-6 && v <= rule.hardMax + 1e-6;
          })
        : (() => {
            const canonicalVal = unitId && rule.toCanonical ? rule.toCanonical(numericVal, unitId) : numericVal;
            return canonicalVal >= rule.hardMin - 1e-6 && canonicalVal <= rule.hardMax + 1e-6;
          })();

    if (!inRange) continue;

    const confidence: "high" | "medium" =
      raw.confidence === "high" && !unitInferred && !unitAmbiguous ? "high" : "medium";

    const nextItem: SanitizedBloodGasItem = {
      paramId,
      value: Math.round(numericVal * 1000) / 1000,
      unitId,
      unitInferred,
      confidence,
    };

    const existing = byId.get(paramId);
    if (!existing || (existing.confidence === "medium" && nextItem.confidence === "high")) {
      byId.set(paramId, nextItem);
    }
  }

  return Array.from(byId.values()).sort(
    (a, b) => (PARAM_ORDER.get(a.paramId) ?? 99) - (PARAM_ORDER.get(b.paramId) ?? 99)
  );
}

const VERTEX_SYSTEM_PROMPT = [
  "You are a clinical laboratory table and thermal slip parser for pediatric Blood Gas (ABG/VBG/CBG) results.",
  "Extract ONLY the patient's numeric values and units for the 16 allowed blood gas parameters listed below.",
  "STRICT PRIVACY RULE: NEVER read, echo, or include any patient name, ID number, protocol number, barcode, date, time, age, sex, hospital name, or free text.",
  "STRICT ACCURACY RULES:",
  "- Allowed paramId values ONLY: ph, pco2, hco3, be, na, cl, k, ica, albumin, lactate, glucose, po2, so2, fio2, cohb, methb.",
  "- NEVER map tCO2/ctCO2 (Total CO2) to pco2.",
  "- NEVER map standard bicarbonate (SBC, HCO3(std), cHCO3-(P,st)) to hco3; extract ONLY actual bicarbonate (HCO3-, cHCO3-(P), HCO3(act)).",
  "- Prefer standard 37°C pH/pCO2/pO2 over temperature-corrected pH(T)/pCO2(T)/pO2(T); if only (T) is visible, set confidence='medium'.",
  "- Prefer cBase(B)/BE(B)/ABE for be; use cBase(Ecf)/SBE only if BE(B) is absent. Preserve negative signs for be (e.g. -5.4).",
  "- Extract ionized calcium (iCa, Ca++, cCa2+) ONLY for ica; ignore total serum calcium.",
  "- Ignore reference ranges, H/L flags, arrows, and non-listed tests (tHb, Hct, Bilirubin, Osm, Anion Gap, P50).",
  "- For multi-unit fields, map unitId ONLY to:",
  "  * pco2, po2: 'mmhg' (mmHg, Torr) or 'kpa' (kPa)",
  "  * ica, lactate, glucose: 'mmol_l' (mmol/L, mEq/L) or 'mg_dl' (mg/dL)",
  "  * albumin: 'g_dl' (g/dL) or 'g_l' (g/L)",
  "  * fio2: 'pct' (%) or 'ratio' (0.21-1.00)",
  "  * For single-unit fields (ph, hco3, be, na, cl, k, so2, cohb, methb): set unitId to null.",
  "- Convert Turkish decimal commas (7,32) to JSON numbers (7.32).",
  "- Set unitInferred=true if the unit is not explicitly visible on that row.",
  "- Set confidence='high' only when label, sign, value, and unit are clearly legible; otherwise 'medium'.",
  "- Omit any parameter that is not clearly visible. Do not guess missing values.",
].join("\n");

const VERTEX_RESPONSE_SCHEMA = {
  type: "OBJECT",
  properties: {
    items: {
      type: "ARRAY",
      items: {
        type: "OBJECT",
        properties: {
          paramId: { type: "STRING", enum: [...BLOOD_GAS_IMPORT_PARAM_IDS] },
          value: { type: "NUMBER" },
          unitId: {
            type: "STRING",
            nullable: true,
            enum: ["mmhg", "kpa", "mmol_l", "mg_dl", "g_dl", "g_l", "pct", "ratio"],
          },
          unitInferred: { type: "BOOLEAN" },
          confidence: { type: "STRING", enum: ["high", "medium"] },
        },
        required: ["paramId", "value", "unitInferred", "confidence"],
      },
    },
  },
  required: ["items"],
};

const googleAuth = new GoogleAuth({
  scopes: ["https://www.googleapis.com/auth/cloud-platform"],
});

export interface VertexBloodGasInvokeInput {
  imageBase64: string;
  mimeType: CbcCloudImageMimeType;
  model: string;
  location: string;
}

export interface VertexBloodGasInvokeOutput {
  items: RawVertexBloodGasItem[];
}

function resolveProjectId(): string | null {
  const fromEnv = process.env.GCLOUD_PROJECT || process.env.GOOGLE_CLOUD_PROJECT;
  if (fromEnv && fromEnv.trim()) return fromEnv.trim();
  const fromApp = getApp().options.projectId;
  return typeof fromApp === "string" && fromApp.trim() ? fromApp.trim() : null;
}

function resolveModelName(): string {
  const raw = process.env[CBC_VERTEX_MODEL.name]?.trim();
  if (raw && /^[a-z0-9][a-z0-9._-]{1,63}$/i.test(raw)) return raw;
  return "gemini-3-flash-preview";
}

function resolveVertexLocation(): string {
  const raw = process.env[CBC_VERTEX_LOCATION.name]?.trim();
  if (raw && /^(?:global|eu|us|[a-z]+-[a-z]+\d+)$/i.test(raw)) return raw.toLowerCase();
  return "global";
}

async function defaultInvokeVertexBloodGas(input: VertexBloodGasInvokeInput): Promise<VertexBloodGasInvokeOutput> {
  const projectId = resolveProjectId();
  if (!projectId || projectId.startsWith("demo-")) {
    throw new HttpsError("unavailable", "Bulut görsel okuma servisi yalnızca gerçek Google Cloud projesinde çalışır.");
  }

  let accessToken: string | null | undefined;
  try {
    accessToken = await googleAuth.getAccessToken();
  } catch (err) {
    logger.error("Vertex AI erişim belirteci alınamadı (bloodGas)", {
      code: err instanceof Error ? err.name : "auth_error",
    });
    throw new HttpsError("unavailable", "Görsel okuma servisine bağlanılamadı. Daha sonra tekrar deneyin.");
  }

  if (!accessToken) {
    throw new HttpsError("unavailable", "Görsel okuma servisi yetkilendirilemedi.");
  }

  const endpoint = buildVertexGenerateContentUrl(projectId, input.location, input.model);
  const body = {
    systemInstruction: { parts: [{ text: VERTEX_SYSTEM_PROMPT }] },
    contents: [
      {
        role: "user",
        parts: [
          { inlineData: { mimeType: input.mimeType, data: input.imageBase64 } },
          { text: "Extract only the visible allowed blood gas parameters from this cropped result table or printout." },
        ],
      },
    ],
    generationConfig: {
      temperature: 0,
      maxOutputTokens: 1024,
      responseMimeType: "application/json",
      responseSchema: VERTEX_RESPONSE_SCHEMA,
      thinkingConfig: { thinkingBudget: 0 },
    },
  };

  let res: Response;
  try {
    res = await fetch(endpoint, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${accessToken}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(25_000),
    });
  } catch (err) {
    logger.error("Vertex AI isteği zaman aşımına uğradı veya başarısız oldu (bloodGas)", {
      code: err instanceof Error ? err.name : "network_error",
      region: REGION,
      location: input.location,
      model: input.model,
    });
    throw new HttpsError("unavailable", "Görsel okuma servisi yanıt vermedi. Lütfen tekrar deneyin.");
  }

  if (!res.ok) {
    logger.error("Vertex AI HTTP hatası (bloodGas)", {
      status: res.status,
      region: REGION,
      location: input.location,
      model: input.model,
    });
    if (res.status === 429) {
      throw new HttpsError("resource-exhausted", "Görsel okuma servisi şu an yoğun. Kısa süre sonra tekrar deneyin.");
    }
    throw new HttpsError("unavailable", "Görsel okuma servisi şu an kullanılamıyor. Lütfen tekrar deneyin.");
  }

  const payload = (await res.json()) as {
    candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
  };
  const jsonText = payload.candidates?.[0]?.content?.parts?.[0]?.text;
  if (!jsonText) return { items: [] };

  try {
    const parsed = JSON.parse(jsonText) as { items?: unknown };
    return { items: Array.isArray(parsed.items) ? (parsed.items as RawVertexBloodGasItem[]) : [] };
  } catch {
    logger.warn("Vertex AI yanıtı beklenen yapısal biçimde değildi (bloodGas)", {
      region: REGION,
      location: input.location,
      model: input.model,
    });
    throw new HttpsError("internal", "Görsel okuma çıktısı ayrıştırılamadı. Daha net bir kırpma ile tekrar deneyin.");
  }
}

/** Testlerde Vertex AI çağrısını izole edebilmek için. */
export const bloodGasVertexCaller = {
  invoke: defaultInvokeVertexBloodGas,
};

/**
 * Kırpılmış ve EXIF'ten arındırılmış kan gazı görselini Vertex AI üzerinden
 * 16 standart kan gazı parametresine çevirir (0 bayt depolama, yalnızca RAM).
 */
export const extractBloodGasFromImage = defineCallable(
  "extractBloodGasFromImage",
  "panel:calculators",
  async (data, actor) => {
    // 1) Ayrı kurumsal özellik bayrağı (`config/security.enableCloudBloodGasImport === true`)
    const securitySnap = await getFirestore().collection(SECURITY_CONFIG.collection).doc(SECURITY_CONFIG.doc).get();
    const security = parseSecurityConfig(securitySnap.data() as SecurityConfigDoc | undefined);
    if (!security.enableCloudBloodGasImport) {
      throw new HttpsError(
        "failed-precondition",
        "Kan gazı bulut görsel okuma özelliği bu ortamda kapalıdır. Kurumsal KVKK onayı sonrası etkinleştirilebilir."
      );
    }

    // 2) İkili boyut ve sihirli bayt doğrulaması (RAM içi; hız sınırı kotası tüketilmeden önce)
    const bytes = Buffer.from(data.imageBase64, "base64");
    if (bytes.byteLength === 0 || bytes.byteLength > CBC_CLOUD_IMPORT.maxImageBytes) {
      throw new HttpsError(
        "invalid-argument",
        "Kırpılmış görsel 2 MB sınırını aşıyor. Lütfen yalnızca sonuç tablosunu kırpın."
      );
    }
    if (!verifyImageMagicBytes(bytes, data.mimeType)) {
      throw new HttpsError("invalid-argument", "Görsel içeriği bildirilen dosya biçimiyle eşleşmiyor.");
    }

    // 3) Kullanıcı bazlı hız sınırları (dakikada 5, günde 50)
    await enforceRateLimit(actor, "bloodGasCloudImportMinute");
    await enforceRateLimit(actor, "bloodGasCloudImportDaily");

    // 4) Kurumsal Vertex AI çağrısı + sıkı 16 parametrelik sanitizasyon
    const model = resolveModelName();
    const location = resolveVertexLocation();
    const rawResult = await bloodGasVertexCaller.invoke({
      imageBase64: data.imageBase64,
      mimeType: data.mimeType,
      model,
      location,
    });
    const items = sanitizeExtractedBloodGasItems(rawResult.items);

    // 5) Yalnızca meta bilgi içeren denetim kaydı
    await writeAuditLog({
      actorUid: actor.uid,
      actorEmail: actor.email,
      action: "BLOOD_GAS_CLOUD_IMPORT_USED",
      resourceType: "calculators",
      resourceId: "blood_gas_analysis",
      metadata: {
        itemCount: items.length,
        imageBytes: bytes.byteLength,
        mimeType: data.mimeType,
        region: REGION,
        vertexLocation: location,
        model,
      },
    });

    return ExtractBloodGasFromImageResponse.parse({
      items,
      model,
      region: REGION,
    });
  }
);
