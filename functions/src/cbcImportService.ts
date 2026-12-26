import { getApp } from "firebase-admin/app";
import { getFirestore } from "firebase-admin/firestore";
import { logger } from "firebase-functions";
import { HttpsError } from "firebase-functions/v2/https";
import { GoogleAuth } from "google-auth-library";
import { writeAuditLog } from "./auditLogger";
import { defineCallable } from "./callable";
import { CBC_VERTEX_LOCATION, CBC_VERTEX_MODEL } from "./config";
import { enforceRateLimit } from "./rateLimit";
import {
  CBC_CLOUD_IMPORT,
  CBC_IMPORT_PARAM_IDS,
  REGION,
  type CbcCloudImageMimeType,
  type CbcImportParamId,
  type CbcImportUnitId,
} from "./shared/constants";
import { ExtractCbcFromImageResponse } from "./shared/schemas";
import { parseSecurityConfig, SECURITY_CONFIG, type SecurityConfigDoc } from "./shared/security";

/**
 * GEN-05 Tam Kan Sayımı (CBC) bulut görsel okuma servisi (Seçenek C — Vertex AI `europe-west1`).
 *
 * Gizlilik ve KVKK tasarım ilkeleri:
 *  1) Varsayılan kapalıdır (`config/security.enableCloudCbcImport === true` gerekir).
 *  2) İstemci görseli kırpıp EXIF üstverilerini temizledikten ve hekim kimliksizleştirme teyidi verdikten sonra
 *     gönderir; sunucu görseli ASLA Storage, Firestore veya loglara yazmaz (yalnızca RAM).
 *  3) Tüketici Gemini API değil, kurumsal Google Cloud Vertex AI (`europe-west1`) uç noktası kullanılır.
 *  4) Yanıt 21 CBC parametresinden oluşan sıkı izin listesinden (`sanitizeExtractedCbcItems` + `zod`) geçirilir;
 *     serbest metin veya hasta kimliği alanı kesinlikle taşınmaz.
 *  5) Denetim kaydı yalnızca meta bilgi (`itemCount`, `imageBytes`, `mimeType`, `region`, `model`) içerir.
 */

interface ParamRule {
  hardMax: number;
  allowedUnits?: readonly CbcImportUnitId[];
  defaultUnitId?: CbcImportUnitId;
  toCanonical?: (value: number, unitId: CbcImportUnitId) => number;
  inferUnit?: (value: number) => CbcImportUnitId;
}

const HB_RULE: ParamRule = {
  hardMax: 30,
  allowedUnits: ["g_dl", "g_l"],
  defaultUnitId: "g_dl",
  toCanonical: (v, u) => (u === "g_l" ? v / 10 : v),
  inferUnit: (v) => (v > 30 ? "g_l" : "g_dl"),
};

const MCHC_RULE: ParamRule = {
  hardMax: 60,
  allowedUnits: ["g_dl", "g_l"],
  defaultUnitId: "g_dl",
  toCanonical: (v, u) => (u === "g_l" ? v / 10 : v),
  inferUnit: (v) => (v > 60 ? "g_l" : "g_dl"),
};

const HCT_RULE: ParamRule = {
  hardMax: 90,
  allowedUnits: ["pct", "l_l"],
  defaultUnitId: "pct",
  toCanonical: (v, u) => (u === "l_l" ? v * 100 : v),
  inferUnit: (v) => (v > 0 && v <= 1 ? "l_l" : "pct"),
};

function cellCountRule(hardMax: number, perUlThreshold: number): ParamRule {
  return {
    hardMax,
    allowedUnits: ["e9_l", "per_ul"],
    defaultUnitId: "e9_l",
    toCanonical: (v, u) => (u === "per_ul" ? v / 1000 : v),
    inferUnit: (v) => (v > perUlThreshold ? "per_ul" : "e9_l"),
  };
}

const PARAM_RULES: Record<CbcImportParamId, ParamRule> = {
  hb: HB_RULE,
  hct: HCT_RULE,
  rbc: { hardMax: 15 },
  mcv: { hardMax: 200 },
  mch: { hardMax: 100 },
  mchc: MCHC_RULE,
  rdw: { hardMax: 100 },
  rdwSd: { hardMax: 150 },
  plt: cellCountRule(5000, 2000),
  mpv: { hardMax: 40 },
  wbc: cellCountRule(5000, 500),
  neutAbs: cellCountRule(5000, 200),
  neutPct: { hardMax: 100 },
  lymphAbs: cellCountRule(5000, 200),
  lymphPct: { hardMax: 100 },
  monoAbs: cellCountRule(1000, 200),
  monoPct: { hardMax: 100 },
  eosAbs: cellCountRule(500, 200),
  eosPct: { hardMax: 100 },
  basoAbs: cellCountRule(200, 200),
  basoPct: { hardMax: 100 },
};

const PARAM_ORDER = new Map<CbcImportParamId, number>(CBC_IMPORT_PARAM_IDS.map((id, i) => [id, i]));
const VALID_PARAM_SET = new Set<string>(CBC_IMPORT_PARAM_IDS);

export interface RawVertexCbcItem {
  paramId?: unknown;
  value?: unknown;
  unitId?: unknown;
  unitInferred?: unknown;
  confidence?: unknown;
}

export interface SanitizedCbcItem {
  paramId: CbcImportParamId;
  value: number;
  unitId?: CbcImportUnitId | null;
  unitInferred: boolean;
  confidence: "high" | "medium";
}

/** İkili dosyanın sihirli baytlarının bildirilen MIME türüyle eşleştiğini doğrular. */
export function verifyImageMagicBytes(bytes: Buffer, mimeType: CbcCloudImageMimeType): boolean {
  if (bytes.byteLength < 12) return false;
  if (mimeType === "image/jpeg") {
    return bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff;
  }
  if (mimeType === "image/png") {
    return (
      bytes[0] === 0x89 &&
      bytes[1] === 0x50 &&
      bytes[2] === 0x4e &&
      bytes[3] === 0x47 &&
      bytes[4] === 0x0d &&
      bytes[5] === 0x0a &&
      bytes[6] === 0x1a &&
      bytes[7] === 0x0a
    );
  }
  // image/webp: "RIFF" .... "WEBP"
  return bytes.subarray(0, 4).toString("ascii") === "RIFF" && bytes.subarray(8, 12).toString("ascii") === "WEBP";
}

/**
 * Vertex AI modelinden dönen ham öğeleri sıkı 21 parametrelik izin listesi, birim uyumu ve
 * fizyolojik sınır kontrolünden geçirir. Serbest metin veya tanınmayan alanlar tamamen atılır.
 */
export function sanitizeExtractedCbcItems(rawItems: readonly RawVertexCbcItem[]): SanitizedCbcItem[] {
  const byId = new Map<CbcImportParamId, SanitizedCbcItem>();

  for (const raw of rawItems) {
    if (!raw || typeof raw !== "object") continue;
    if (typeof raw.paramId !== "string" || !VALID_PARAM_SET.has(raw.paramId)) continue;
    const paramId = raw.paramId as CbcImportParamId;
    const rule = PARAM_RULES[paramId];

    const numericVal = typeof raw.value === "number" ? raw.value : Number(raw.value);
    if (!Number.isFinite(numericVal) || numericVal < 0 || numericVal > 5_000_000) continue;

    let unitId: CbcImportUnitId | null = null;
    let unitInferred = raw.unitInferred === true;

    if (rule.allowedUnits) {
      const candidateUnit =
        typeof raw.unitId === "string" && (rule.allowedUnits as readonly string[]).includes(raw.unitId)
          ? (raw.unitId as CbcImportUnitId)
          : null;
      if (candidateUnit) {
        unitId = candidateUnit;
      } else {
        unitId = rule.inferUnit ? rule.inferUnit(numericVal) : (rule.defaultUnitId ?? null);
        unitInferred = true;
      }
    } else {
      // Tek birimli alanlarda unitId gönderilmez
      unitId = null;
    }

    const canonicalVal = unitId && rule.toCanonical ? rule.toCanonical(numericVal, unitId) : numericVal;
    if (canonicalVal < 0 || canonicalVal > rule.hardMax * 1.5) continue;

    const confidence: "high" | "medium" = raw.confidence === "high" && !unitInferred ? "high" : "medium";

    const nextItem: SanitizedCbcItem = {
      paramId,
      value: Math.round(numericVal * 1000) / 1000,
      ...(unitId ? { unitId } : { unitId: null }),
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
  "You are a clinical laboratory table parser for pediatric Complete Blood Count (CBC) results.",
  "Extract ONLY the patient's numeric values and units for the 21 standard CBC parameters listed below.",
  "STRICT PRIVACY RULE: NEVER read, echo, or include any patient name, ID number, date, age, sex, hospital name, or free text.",
  "STRICT ACCURACY RULES:",
  "- Ignore reference ranges (e.g. '11.5 - 14.5'), flags (H, L, *, arrows), and non-CBC tests (NRBC, RET, Reticulocyte, MRV, IRF, PDW, PCT, P-LCR, HbA1c, HBsAg, CRP, Ferritin).",
  "- Allowed paramId values ONLY: hb, hct, rbc, mcv, mch, mchc, rdw, rdwSd, plt, mpv, wbc, neutAbs, neutPct, lymphAbs, lymphPct, monoAbs, monoPct, eosAbs, eosPct, basoAbs, basoPct.",
  "- Distinguish RDW-CV (rdw, %) vs RDW-SD (rdwSd, fL), MCHC vs MCH, and absolute (#) vs percentage (%) differential counts.",
  "- For multi-unit fields, map unitId ONLY to:",
  "  * hb, mchc: 'g_dl' (g/dL) or 'g_l' (g/L)",
  "  * hct: 'pct' (%) or 'l_l' (L/L)",
  "  * plt, wbc, neutAbs, lymphAbs, monoAbs, eosAbs, basoAbs: 'e9_l' (10^9/L, 10^3/uL, K/uL, bin/uL, G/L) or 'per_ul' (/uL, /mm3)",
  "  * For single-unit fields (rbc, mcv, mch, rdw, rdwSd, mpv, *Pct): set unitId to null.",
  "- Convert Turkish decimal commas (12,4) to JSON numbers (12.4). Convert /uL thousand separators (185.000 /uL) to 185000 with unitId 'per_ul'.",
  "- Set unitInferred=true if the unit is not explicitly visible on that row.",
  "- Set confidence='high' only when both label, value, and unit are clearly legible; otherwise 'medium'.",
  "- If a parameter is not clearly visible, omit it. Do not guess missing parameters.",
].join("\n");

const VERTEX_RESPONSE_SCHEMA = {
  type: "OBJECT",
  properties: {
    items: {
      type: "ARRAY",
      items: {
        type: "OBJECT",
        properties: {
          paramId: { type: "STRING", enum: [...CBC_IMPORT_PARAM_IDS] },
          value: { type: "NUMBER" },
          unitId: {
            type: "STRING",
            nullable: true,
            enum: ["g_dl", "g_l", "pct", "l_l", "e9_l", "per_ul"],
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

export interface VertexCbcInvokeInput {
  imageBase64: string;
  mimeType: CbcCloudImageMimeType;
  model: string;
  location: string;
}

export interface VertexCbcInvokeOutput {
  items: RawVertexCbcItem[];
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

/** Vertex AI `generateContent` uç nokta URL'sini konuma (`global`, `eu` veya bölgesel) göre üretir. */
export function buildVertexGenerateContentUrl(projectId: string, location: string, model: string): string {
  const encodedProject = encodeURIComponent(projectId);
  const encodedModel = encodeURIComponent(model);
  if (location === "global") {
    return `https://aiplatform.googleapis.com/v1/projects/${encodedProject}/locations/global/publishers/google/models/${encodedModel}:generateContent`;
  }
  if (location === "eu") {
    return `https://aiplatform.eu.rep.googleapis.com/v1/projects/${encodedProject}/locations/eu/publishers/google/models/${encodedModel}:generateContent`;
  }
  const encodedLocation = encodeURIComponent(location);
  return `https://${encodedLocation}-aiplatform.googleapis.com/v1/projects/${encodedProject}/locations/${encodedLocation}/publishers/google/models/${encodedModel}:generateContent`;
}

async function defaultInvokeVertexCbc(input: VertexCbcInvokeInput): Promise<VertexCbcInvokeOutput> {
  const projectId = resolveProjectId();
  if (!projectId || projectId.startsWith("demo-")) {
    throw new HttpsError("unavailable", "Bulut görsel okuma servisi yalnızca gerçek Google Cloud projesinde çalışır.");
  }

  let accessToken: string | null | undefined;
  try {
    accessToken = await googleAuth.getAccessToken();
  } catch (err) {
    logger.error("Vertex AI erişim belirteci alınamadı", {
      code: err instanceof Error ? err.name : "auth_error",
    });
    throw new HttpsError("unavailable", "Görsel okuma servisine bağlanılamadı. Daha sonra tekrar deneyin.");
  }

  if (!accessToken) {
    throw new HttpsError("unavailable", "Görsel okuma servisi yetkilendirilemedi.");
  }

  const endpoint = buildVertexGenerateContentUrl(projectId, input.location, input.model);

  const body = {
    systemInstruction: {
      parts: [{ text: VERTEX_SYSTEM_PROMPT }],
    },
    contents: [
      {
        role: "user",
        parts: [
          {
            inlineData: {
              mimeType: input.mimeType,
              data: input.imageBase64,
            },
          },
          {
            text: "Extract only the visible standard CBC parameters from this cropped lab result table.",
          },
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
    logger.error("Vertex AI isteği zaman aşımına uğradı veya başarısız oldu", {
      code: err instanceof Error ? err.name : "network_error",
      region: REGION,
      location: input.location,
      model: input.model,
    });
    throw new HttpsError("unavailable", "Görsel okuma servisi yanıt vermedi. Lütfen tekrar deneyin.");
  }

  if (!res.ok) {
    logger.error("Vertex AI HTTP hatası", {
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
  if (!jsonText) {
    return { items: [] };
  }

  try {
    const parsed = JSON.parse(jsonText) as { items?: unknown };
    return { items: Array.isArray(parsed.items) ? (parsed.items as RawVertexCbcItem[]) : [] };
  } catch {
    logger.warn("Vertex AI yanıtı beklenen yapısal biçimde değildi", {
      region: REGION,
      location: input.location,
      model: input.model,
    });
    throw new HttpsError("internal", "Görsel okuma çıktısı ayrıştırılamadı. Daha net bir kırpma ile tekrar deneyin.");
  }
}

/** Testlerde Vertex AI çağrısını izole edebilmek için (rateLimit.ts `rateClock` deseni). */
export const cbcVertexCaller = {
  invoke: defaultInvokeVertexCbc,
};

/**
 * Kırpılmış ve EXIF'ten arındırılmış hemogram görselini `europe-west1` Vertex AI üzerinden
 * 21 standart CBC parametresine çevirir (0 byte depolama, yalnızca RAM).
 */
export const extractCbcFromImage = defineCallable("extractCbcFromImage", "panel:calculators", async (data, actor) => {
  // 1) Kurumsal özellik bayrağı (`config/security.enableCloudCbcImport === true` gerekir)
  const securitySnap = await getFirestore().collection(SECURITY_CONFIG.collection).doc(SECURITY_CONFIG.doc).get();
  const security = parseSecurityConfig(securitySnap.data() as SecurityConfigDoc | undefined);
  if (!security.enableCloudCbcImport) {
    throw new HttpsError(
      "failed-precondition",
      "Bulut görsel okuma özelliği bu ortamda kapalıdır. Kurumsal KVKK onayı sonrası etkinleştirilebilir."
    );
  }

  // 2) İkili boyut ve sihirli bayt doğrulaması (RAM içi; hız sınırı kotası tüketmeden önce)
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
  await enforceRateLimit(actor, "cbcCloudImportMinute");
  await enforceRateLimit(actor, "cbcCloudImportDaily");

  // 4) Kurumsal Vertex AI (CBC_VERTEX_LOCATION; varsayılan global) çağrısı + sıkı 21 parametrelik izin listesi
  const model = resolveModelName();
  const location = resolveVertexLocation();
  const rawResult = await cbcVertexCaller.invoke({
    imageBase64: data.imageBase64,
    mimeType: data.mimeType,
    model,
    location,
  });
  const items = sanitizeExtractedCbcItems(rawResult.items);

  // 5) Yalnızca meta bilgi içeren denetim kaydı (görsel, metin veya hasta değeri ASLA yazılmaz)
  await writeAuditLog({
    actorUid: actor.uid,
    actorEmail: actor.email,
    action: "CBC_CLOUD_IMPORT_USED",
    resourceType: "calculators",
    resourceId: "pediatric_cbc",
    metadata: {
      itemCount: items.length,
      imageBytes: bytes.byteLength,
      mimeType: data.mimeType,
      region: REGION,
      vertexLocation: location,
      model,
    },
  });

  return ExtractCbcFromImageResponse.parse({
    items,
    model,
    region: REGION,
  });
});
