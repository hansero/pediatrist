/**
 * İstemci ve sunucunun ORTAK sabitleri (CLAUDE.md kural 4: aynı sabit iki yerde tanımlanmaz).
 *
 * Bu klasör (`functions/src/shared`) hem Cloud Functions tarafından (göreli import ile)
 * hem Next.js tarafından (`@shared/*` alias'ı ile) kullanılır. Bu yüzden burada:
 *  - Node'a veya tarayıcıya özgü API kullanılmaz,
 *  - Firebase SDK'larından (client/admin) import yapılmaz,
 *  - yalnızca `zod` ve saf TypeScript bulunur.
 */

/** Cloud Functions bölgesi (D10). */
export const REGION = "europe-west1";

// --- Üyelik ---------------------------------------------------------------

export const ROLES = ["admin", "user"] as const;
export type Role = (typeof ROLES)[number];

export const MEMBER_STATUSES = ["active", "pending", "suspended"] as const;
export type MemberStatus = (typeof MEMBER_STATUSES)[number];

export const TITLES = ["Asistan Dr.", "Uzm. Dr.", "Doç. Dr.", "Prof. Dr."] as const;
export type Title = (typeof TITLES)[number];

export const RESIDENCY_YEARS = [1, 2, 3, 4] as const;
export type ResidencyYear = (typeof RESIDENCY_YEARS)[number];

/** Kıdem yılı yalnızca bu ünvan için anlamlıdır; uzman/öğretim üyelerinde `residencyYear` `null`'dır (F3.5). */
export const RESIDENT_TITLE: Title = "Asistan Dr.";
export const isResidentTitle = (title: string): boolean => title === RESIDENT_TITLE;

// --- Panel erişimleri (D31, F17) -----------------------------------------

/** Eğitim Sorumlusu tarafından üye bazında yönetilebilen klinik modül panelleri (D31). */
export const PANEL_KEYS = ["materials", "calculators", "attendance", "quizzes"] as const;
export type PanelKey = (typeof PANEL_KEYS)[number];
export type PanelAccessMap = Record<PanelKey, boolean>;
export type PanelAccessOverride = Partial<Record<PanelKey, boolean>>;

export interface PanelAccessSubject {
  role: string;
  title: string;
  residencyYear: number | null | undefined;
  panelAccess?: unknown;
}

export const PANEL_LABELS: Record<PanelKey, string> = {
  materials: "Eğitim Materyalleri",
  calculators: "Pediatri Hesaplamaları",
  attendance: "Ders Yoklaması",
  quizzes: "Sınavlar",
};

export const PANEL_DENIED_MESSAGES: Record<PanelKey, string> = {
  materials: "Eğitim Materyalleri paneline erişim yetkiniz kapalıdır.",
  calculators: "Pediatri Hesaplamaları paneline erişim yetkiniz kapalıdır.",
  attendance: "Ders Yoklaması paneline erişim yetkiniz kapalıdır.",
  quizzes: "Sınavlar paneline erişim yetkiniz kapalıdır.",
};

/**
 * Üye profiline göre varsayılan panel erişimleri (D31):
 * - Eğitim Sorumlusu (`admin`): 4 panel açık.
 * - Hekim (`user`) ve 1.–4. yıl `Asistan Dr.`: 4 panel açık.
 * - Hekim (`user`) ve uzman/öğretim üyesi (veya kıdemsiz üye): yalnızca Materyaller ve Hesaplamalar açık;
 *   varsayılan olarak Yoklama Veremez ve Sınava Giremez.
 */
export function defaultPanelAccess(
  member: Pick<PanelAccessSubject, "role" | "title" | "residencyYear">
): PanelAccessMap {
  if (member.role === "admin") {
    return { materials: true, calculators: true, attendance: true, quizzes: true };
  }
  const resident =
    member.role === "user" &&
    isResidentTitle(member.title) &&
    (RESIDENCY_YEARS as readonly number[]).includes(member.residencyYear ?? 0);
  return {
    materials: true,
    calculators: true,
    attendance: resident,
    quizzes: resident,
  };
}

/** Firestore dokümanındaki `panelAccess` haritasını yalnızca geçerli boolean anahtarlara süzer. */
export function sanitizePanelAccessOverride(raw: unknown): PanelAccessOverride | undefined {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return undefined;
  const src = raw as Record<string, unknown>;
  const out: PanelAccessOverride = {};
  let count = 0;
  for (const key of PANEL_KEYS) {
    if (typeof src[key] === "boolean") {
      out[key] = src[key];
      count += 1;
    }
  }
  return count > 0 ? out : undefined;
}

/** Varsayılan erişimler ile varsa üye bazlı yönetici geçersiz kılmalarını (`panelAccess`) birleştirir. */
export function resolvePanelAccess(member: PanelAccessSubject): PanelAccessMap {
  const base = defaultPanelAccess(member);
  if (member.role === "admin") return base;
  const override = sanitizePanelAccessOverride(member.panelAccess);
  if (!override) return base;
  return {
    materials: override.materials ?? base.materials,
    calculators: override.calculators ?? base.calculators,
    attendance: override.attendance ?? base.attendance,
    quizzes: override.quizzes ?? base.quizzes,
  };
}

/** Üyenin belirli bir klinik panele erişim yetkisi var mı? (D31: admin her zaman tam yetkili). */
export function hasPanelAccess(member: PanelAccessSubject, panel: PanelKey): boolean {
  return resolvePanelAccess(member)[panel];
}

/**
 * Yoklama verebilir mi? (D24, F11.4; D31 ile dinamik): `user` rolünde `attendance` panel yetkisi açık olan
 * üyeler (varsayılan: 1.–4. yıl asistanlar açık; uzman/öğretim üyeleri kapalı, yönetici tarafından açılıp kapatılabilir).
 */
export function isAttendanceEligible(member: PanelAccessSubject): boolean {
  return member.role === "user" && hasPanelAccess(member, "attendance");
}

export const ATTENDANCE_INELIGIBLE_MESSAGE = "Ders yoklaması yalnızca 1.–4. yıl asistan hekimler içindir.";

// --- Yoklama ---------------------------------------------------------------

/**
 * Projektör kodunun yenilenme aralığı (D28: 30 sn; hekim kodu elle girer). Bir önceki pencere ağ gecikmesi ve
 * yazma süresi toleransı olarak kabul edilir; yani bir kod en çok iki pencere (~60 sn) geçerlidir.
 */
export const ATTENDANCE_SLOT_MS = 30_000;
/** Karışıklık yaratan 0/O/1/I karakterleri yoktur. */
export const ATTENDANCE_CODE_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
export const ATTENDANCE_CODE_LENGTH = 6;

/**
 * Katılım uyarı eşiği (F4.5): katıldı / (katıldı + katılmadı) bu değerin altındaysa hekim raporda işaretlenir.
 * Mazeretli dersler paydaya girmez.
 */
export const ATTENDANCE_WARN_RATE = 0.7;

// --- Sınav -----------------------------------------------------------------

export const QUESTION_TYPES = ["Single Choice", "Multiple Choice", "Text Input"] as const;
export type QuestionType = (typeof QUESTION_TYPES)[number];

/** Süre dolduktan sonra teslim için ağ gecikmesi toleransı. */
export const QUIZ_SUBMIT_GRACE_MS = 30_000;

/**
 * Sonuç gösterim politikası (D7): `after_close` (varsayılan) sınav kapanıp son girişimin süresi dolana kadar
 * yalnızca puan ve doğru/yanlış; `immediate` teslimde tam karne (doğru cevap + Feedback_Text).
 */
export const REVEAL_POLICIES = ["after_close", "immediate"] as const;
export type RevealPolicy = (typeof REVEAL_POLICIES)[number];
export const DEFAULT_REVEAL_POLICY: RevealPolicy = "after_close";

// --- Üye silme (F9.1) ---------------------------------------------------------

/** Silinen üyenin kayıtlarda (sınav girişimi, yoklama, içerik imzası) adının yerine yazılan metin. */
export const DELETED_MEMBER_NAME = "Silinmiş üye";

// --- Hesaplayıcılar (D30, F16.3) -------------------------------------------

/**
 * Aktif pediatri hesaplayıcılarının kimlikleri (F16.3, D30). `calculators_config/{id}` protokol notlarının,
 * `users/{uid}.favoriteCalculators` favori listesinin ve istemci kataloğunun tek kimlik kaynağıdır.
 * (VYA 3 yöntemi `pediatric_bsa`, eGFR 2 yöntemi `pediatric_egfr` altında birleştirilmiştir — 15 aktif araç.)
 */
export const CALCULATOR_IDS = [
  "pediatric_bsa",
  "vital_signs",
  "pediatric_cbc",
  "pediatric_reticulocyte",
  "wbc_counter",
  "blood_gas_analysis",
  "iv_maintenance_fluid",
  "fluid_check",
  "fluid_calculator",
  "pediatric_egfr",
  "pediatric_bp",
  "pediatric_gcs",
  "westley_croup",
  "immunoglobulins",
  "lymphocyte_subsets",
] as const;
export type CalculatorId = (typeof CALCULATOR_IDS)[number];

/**
 * Her aktif hesaplayıcının katalog kodu (tek kaynak — araç tanımları ve araçlar arası metin atıfları buradan beslenir).
 */
export const CALCULATOR_CODES: Readonly<Record<CalculatorId, string>> = {
  pediatric_bsa: "GEN-01",
  vital_signs: "GEN-02",
  pediatric_cbc: "GEN-03",
  pediatric_reticulocyte: "GEN-04",
  wbc_counter: "GEN-05",
  blood_gas_analysis: "GEN-06",
  iv_maintenance_fluid: "SIVI-01",
  fluid_check: "SIVI-02",
  fluid_calculator: "SIVI-03",
  pediatric_egfr: "NEF-01",
  pediatric_bp: "NEF-02",
  pediatric_gcs: "SKOR-01",
  westley_croup: "SKOR-02",
  immunoglobulins: "İMM-01",
  lymphocyte_subsets: "İMM-02",
};

/**
 * Birleştirilen eski araç kimliklerinin yeni kanonik kimlik ve başlangıç yöntemine eşlemesi.
 * Eski URL'ler (`?tool=bsa_haycock`), mevcut Firestore favorileri ve protokol notları bu haritayla sorunsuz taşınır.
 */
export const LEGACY_CALCULATOR_ID_ALIASES: Readonly<
  Record<string, { id: CalculatorId; initialMethod?: string }>
> = {
  bsa_costeff: { id: "pediatric_bsa", initialMethod: "costeff" },
  bsa_mosteller: { id: "pediatric_bsa", initialMethod: "mosteller" },
  bsa_haycock: { id: "pediatric_bsa", initialMethod: "haycock" },
  schwartz_egfr: { id: "pediatric_egfr", initialMethod: "schwartz" },
  ckid_u25_egfr: { id: "pediatric_egfr", initialMethod: "ckid_u25" },
};

const VALID_CALCULATOR_ID_SET = new Set<string>(CALCULATOR_IDS);

/** Aktif veya eski (birleştirilmiş) bir hesaplayıcı kimliğini güncel `CalculatorId`'ye çözer. */
export function resolveCalculatorId(rawId: string): CalculatorId | undefined {
  if (VALID_CALCULATOR_ID_SET.has(rawId)) return rawId as CalculatorId;
  return LEGACY_CALCULATOR_ID_ALIASES[rawId]?.id;
}

/** Aktif veya eski bir kimliği `{ id, initialMethod }` olarak çözer (URL/yer imi geçişi için). */
export function resolveCalculatorTarget(rawId: string): { id: CalculatorId; initialMethod?: string } | undefined {
  if (VALID_CALCULATOR_ID_SET.has(rawId)) return { id: rawId as CalculatorId };
  return LEGACY_CALCULATOR_ID_ALIASES[rawId];
}

/** GEN-06 Kan Gazı Analizi Hızlı Aktar izinli 16 parametre kimliği (istemci + sunucu tek kaynak). */
export const BLOOD_GAS_IMPORT_PARAM_IDS = [
  "ph",
  "pco2",
  "hco3",
  "be",
  "na",
  "cl",
  "k",
  "ica",
  "albumin",
  "lactate",
  "glucose",
  "po2",
  "so2",
  "fio2",
  "cohb",
  "methb",
] as const;
export type BloodGasImportParamId = (typeof BLOOD_GAS_IMPORT_PARAM_IDS)[number];

/** GEN-06 çok birimli alanlarının izinli birim kimlikleri. */
export const BLOOD_GAS_IMPORT_UNIT_IDS = ["mmhg", "kpa", "mmol_l", "mg_dl", "g_dl", "g_l", "pct", "ratio"] as const;
export type BloodGasImportUnitId = (typeof BLOOD_GAS_IMPORT_UNIT_IDS)[number];

/** GEN-06 kan gazı birim dönüşüm katsayıları (istemci araç + parser + bulut servisi tek kaynak). */
export const BLOOD_GAS_UNIT_FACTORS = {
  kpaToMmhg: 7.50062,
  glucoseMmolToMgdl: 18.0182,
  lactateMgdlToMmol: 1 / 9.008,
  icaMgdlToMmol: 1 / 4.008,
} as const;

export interface UnitlessBloodGasResolution {
  unitId?: BloodGasImportUnitId;
  ambiguous: boolean;
}

/**
 * Birimsiz kan gazı değerleri için Pratik Orta Yol kuralı (istemci parser + sunucu sanitizer tek kaynak):
 * - Sessiz `kPa` / `mmol/L` / `mg/dL` dönüşümü ASLA yapılmaz.
 * - Tehlikeli / çakışan aralıklarda (`pCO₂ ≤ 14`, `pO₂ ≤ 20`, `Glukoz < 30`, `Laktat 4–35`, `iCa 1,5–3,0`, `Albümin 5–8`)
 *   birim atanmaz (`ambiguous: true`) ve onay tablosunda hekimden açık seçim (`☐ [Birim seçin]`) istenir.
 * - Türkiye klinik pratiğinde açıkça tek birime işaret eden aralıklarda standart birim (`unitInferred: true`) rozetle önerilir.
 */
export function resolveUnitlessBloodGasUnit(
  paramId: BloodGasImportParamId,
  numericVal: number
): UnitlessBloodGasResolution {
  if (paramId === "pco2") {
    if (numericVal <= 14) return { ambiguous: true };
    return { unitId: "mmhg", ambiguous: false };
  }
  if (paramId === "po2") {
    if (numericVal <= 20) return { ambiguous: true };
    return { unitId: "mmhg", ambiguous: false };
  }
  if (paramId === "glucose") {
    if (numericVal < 30) return { ambiguous: true };
    return { unitId: "mg_dl", ambiguous: false };
  }
  if (paramId === "lactate") {
    if (numericVal >= 4 && numericVal <= 35) return { ambiguous: true };
    return { unitId: numericVal > 35 ? "mg_dl" : "mmol_l", ambiguous: false };
  }
  if (paramId === "ica") {
    if (numericVal >= 1.5 && numericVal <= 3.0) return { ambiguous: true };
    return { unitId: numericVal > 3.0 ? "mg_dl" : "mmol_l", ambiguous: false };
  }
  if (paramId === "albumin") {
    if (numericVal >= 5 && numericVal <= 8) return { ambiguous: true };
    return { unitId: numericVal > 8 ? "g_l" : "g_dl", ambiguous: false };
  }
  if (paramId === "fio2") {
    if (numericVal > 1.0 && numericVal < 21) return { ambiguous: true };
    return { unitId: numericVal <= 1.0 ? "ratio" : "pct", ambiguous: false };
  }
  return { ambiguous: false };
}

/** GEN-03 Tam Kan Sayımı (CBC) Hızlı Aktar izinli 21 parametre kimliği (istemci + sunucu tek kaynak). */
export const CBC_IMPORT_PARAM_IDS = [
  "hb",
  "hct",
  "rbc",
  "mcv",
  "mch",
  "mchc",
  "rdw",
  "rdwSd",
  "plt",
  "mpv",
  "wbc",
  "neutAbs",
  "neutPct",
  "lymphAbs",
  "lymphPct",
  "monoAbs",
  "monoPct",
  "eosAbs",
  "eosPct",
  "basoAbs",
  "basoPct",
] as const;
export type CbcImportParamId = (typeof CBC_IMPORT_PARAM_IDS)[number];

/** GEN-03 çok birimli alanlarının izinli birim kimlikleri. */
export const CBC_IMPORT_UNIT_IDS = ["g_dl", "g_l", "pct", "l_l", "e9_l", "per_ul"] as const;
export type CbcImportUnitId = (typeof CBC_IMPORT_UNIT_IDS)[number];

/** GEN-03 bulut görsel okuma (Seçenek C — Vertex AI europe-west1) istek sınırları. */
export const CBC_CLOUD_IMPORT = {
  /** Kırpılmış ve EXIF temizlenmiş görselin ham bayt üst sınırı (2 MB). */
  maxImageBytes: 2 * 1024 * 1024,
  /** Base64 karşılığı karakter üst sınırı (~2 MB ikili veri). */
  maxBase64Length: 2_900_000,
  contentTypes: ["image/jpeg", "image/png", "image/webp"] as const,
} as const;
export type CbcCloudImageMimeType = (typeof CBC_CLOUD_IMPORT.contentTypes)[number];

// --- Materyaller -----------------------------------------------------------

export const MATERIAL_FILE_TYPES = ["pdf", "video", "image"] as const;
export type MaterialFileType = (typeof MATERIAL_FILE_TYPES)[number];

/**
 * Storage'a yüklenebilen içerik türleri ve boyut sınırları. `storage.rules` ile AYNI olmalıdır
 * (tests/unit/storageRulesSync.test.ts denetler). Sunumlar PDF olarak yüklenir (D19); SVG kabul edilmez.
 */
export const MATERIAL_UPLOAD = {
  maxMb: 150,
  contentTypes: {
    "application/pdf": "pdf",
    "video/mp4": "video",
    "video/webm": "video",
    "video/quicktime": "video",
    "image/png": "image",
    "image/jpeg": "image",
    "image/webp": "image",
  } as const satisfies Record<string, MaterialFileType>,
} as const;

export const QUIZ_MEDIA_UPLOAD = {
  maxMb: 15,
  contentTypes: ["image/png", "image/jpeg", "image/webp", "image/gif"] as const,
} as const;

// --- Denetim kaydı ---------------------------------------------------------

export const AUDIT_SEVERITIES = ["INFO", "WARN", "CRITICAL"] as const;
export type AuditSeverity = (typeof AUDIT_SEVERITIES)[number];

export const AUDIT_RESOURCE_TYPES = ["auth", "materials", "calculators", "attendance", "quizzes", "admin"] as const;
export type AuditResourceType = (typeof AUDIT_RESOURCE_TYPES)[number];

// --- Sınırlar ---------------------------------------------------------------

/**
 * Girdi sınırları. Sunucu doğrulaması (zod şemaları) ve form kısıtları aynı değerleri kullanır.
 * Not: Yoklama süresi eskiden arayüzde 180, sunucuda 240 dk idi; tek değer 240'tır.
 */
export const LIMITS = {
  lectureMinutes: { min: 1, max: 240 },
  quizMinutes: { min: 1, max: 180 },
  quizQuestions: { min: 1, max: 200 },
  textAnswerLength: { min: 1, max: 2000 },
  optionLength: 500,
  caseContentLength: 5000,
  questionTextLength: 2000,
  feedbackTextLength: 5000,
  imagePathLength: 1000,
  titleLength: 200,
  personNameLength: 120,
  excuseNoteLength: 200,
  fileNameLength: 200,
  descriptionLength: 2000,
  protocolNoteLength: 2000,
  /** Materyal etiketleri (D25): materyal başına en çok `max` etiket, her biri en çok `length` karakter. */
  materialLabels: { max: 8, length: 40 },
  /** Üyenin sabitleyebileceği en fazla favori hesaplayıcı sayısı (F16.1, D30). */
  maxFavoriteCalculators: 20,
  idLength: 128,
  tabSwitchCountMax: 999,
} as const;
