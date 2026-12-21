import { REGION } from "../functions/src/shared/constants";

/**
 * Güvenlik başlıklarının ve Content-Security-Policy'nin TEK kaynağı (F2.5, AUDIT C6).
 *
 * `next.config.ts` → `headers()` bu fonksiyonu çağırır. Firebase Hosting (webframeworks) Next'in
 * `routes-manifest` başlıklarını kendi CDN yapılandırmasına aktarır; bu yüzden `firebase.json` içinde
 * başlık TANIMLANMAZ (iki kopya zamanla ayrışıyordu). Eşitlik `tests/unit/securityHeaders.test.ts`'te denetlenir.
 *
 * İzin listesi, uygulamanın gerçekten kullandığı Firebase uç noktalarından türetilmiştir:
 *  - Auth (e-posta/şifre, TOTP MFA): identitytoolkit + securetoken. Açılır pencere/yönlendirme ile giriş
 *    KULLANILMAZ; istemci `initializeAuth` ile resolver'sız başlatılır (bkz. `src/lib/firebase/client.ts`),
 *    böylece `apis.google.com` betiği ve authDomain iframe'i hiç yüklenmez.
 *  - Firestore: firestore.googleapis.com (WebChannel). Realtime Database kullanılmaz (firebaseio.com yok).
 *  - Storage: firebasestorage.googleapis.com (yükleme, indirme URL'leri; görsel, video, PDF).
 *  - Cloud Functions (callable): https://{REGION}-{projectId}.cloudfunctions.net.
 *  - App Check (reCAPTCHA Enterprise): betik www.google.com/recaptcha + www.gstatic.com/recaptcha,
 *    çerçeve www.google.com/recaptcha + recaptcha.google.com/recaptcha, bağlantı www.google.com/recaptcha
 *    (Google reCAPTCHA SSS'sindeki CSP listesi; F13.1), token takası content-firebaseappcheck.googleapis.com.
 *    Emülatör debug sağlayıcıyı kullandığı için bu izinler yalnızca staging/canlıda denenebilir.
 *  - Analytics (opsiyonel GA4 + Firebase Installations): yalnızca `NEXT_PUBLIC_FIREBASE_MEASUREMENT_ID`
 *    tanımlı ve emülatör kapalıyken (`analyticsEnabled && !useEmulators`) eklenir. W3C CSP3'te
 *    `*.analytics.google.com` çıplak `analytics.google.com` host'uyla eşleşmediği için ikisi de açıkça yazılır.
 *  - Yazı tipleri: `next/font` ile kendi sunucumuzdan (F3.1); çalışma zamanında Google Fonts'a istek yok.
 *
 * Bilinçli açık kalanlar:
 *  - `script-src 'unsafe-inline'`: Next.js App Router hidrasyon betikleri satır içi. Nonce tabanlı
 *    politika dinamik render gerektirir; F8.2'de değerlendirilir.
 *  - `style-src 'unsafe-inline'`: React `style` öznitelikleri (F3.1 satır içi stilleri azaltır).
 */

export interface SecurityHeaderOptions {
  /** `next dev` (React Refresh `eval` kullanır). */
  isDev: boolean;
  /** İstemci yerel Firebase emülatörlerine bağlanır (`NEXT_PUBLIC_USE_EMULATORS=true`). */
  useEmulators: boolean;
  /** `NEXT_PUBLIC_FIREBASE_PROJECT_ID`; callable uç noktasını daraltmak için. */
  projectId?: string;
  /** Opsiyonel GA4 ölçümü açık mı (`NEXT_PUBLIC_FIREBASE_MEASUREMENT_ID` tanımlı). Varsayılan `false`. */
  analyticsEnabled?: boolean;
}

export type CspDirectives = Record<string, string[]>;

const RECAPTCHA_SCRIPTS = ["https://www.google.com/recaptcha/", "https://www.gstatic.com/recaptcha/"];
const RECAPTCHA_FRAMES = ["https://www.google.com/recaptcha/", "https://recaptcha.google.com/recaptcha/"];
/** reCAPTCHA betiğinin sayfa kökeninden yaptığı istekler (Google'ın CSP listesi: `connect-src`). */
const RECAPTCHA_CONNECT = ["https://www.google.com/recaptcha/"];
const STORAGE = "https://firebasestorage.googleapis.com";
const LOCAL_HTTP = ["http://127.0.0.1:*", "http://localhost:*"];
const LOCAL_WS = ["ws://127.0.0.1:*", "ws://localhost:*"];
const ANALYTICS_SCRIPT = "https://www.googletagmanager.com";
const ANALYTICS_CONNECT = [
  "https://*.google-analytics.com",
  "https://analytics.google.com",
  "https://*.analytics.google.com",
  "https://www.googletagmanager.com",
  "https://firebase.googleapis.com",
  "https://firebaseinstallations.googleapis.com",
];
const ANALYTICS_IMG = [
  "https://*.google-analytics.com",
  "https://analytics.google.com",
  "https://*.analytics.google.com",
];

/** Callable uç noktası. Proje kimliği bilinmiyorsa bölge-bağımsız joker (CSP yalnızca en soldaki etikette joker kabul eder). */
export function functionsOrigin(projectId?: string): string {
  const id = projectId?.trim();
  return id && /^[a-z0-9-]+$/.test(id) ? `https://${REGION}-${id}.cloudfunctions.net` : "https://*.cloudfunctions.net";
}

export function buildCspDirectives({
  isDev,
  useEmulators,
  projectId,
  analyticsEnabled = false,
}: SecurityHeaderOptions): CspDirectives {
  const csp: CspDirectives = {
    "default-src": ["'self'"],
    "base-uri": ["'self'"],
    "object-src": ["'none'"],
    "form-action": ["'self'"],
    "frame-ancestors": ["'none'"],
    "script-src": ["'self'", "'unsafe-inline'", ...RECAPTCHA_SCRIPTS],
    "style-src": ["'self'", "'unsafe-inline'"],
    // Yazı tipleri `next/font` ile derlemede indirilir ve kendi sunucumuzdan verilir (F3.1).
    "font-src": ["'self'"],
    "img-src": ["'self'", "data:", "blob:", STORAGE],
    "media-src": ["'self'", "blob:", STORAGE],
    "worker-src": ["'self'", "blob:"],
    "frame-src": [...RECAPTCHA_FRAMES],
    "connect-src": [
      "'self'",
      "https://identitytoolkit.googleapis.com",
      "https://securetoken.googleapis.com",
      "https://firestore.googleapis.com",
      STORAGE,
      "https://content-firebaseappcheck.googleapis.com",
      ...RECAPTCHA_CONNECT,
      functionsOrigin(projectId),
    ],
    "manifest-src": ["'self'"],
  };

  if (isDev) csp["script-src"].push("'unsafe-eval'");

  if (analyticsEnabled && !useEmulators) {
    csp["script-src"].push(ANALYTICS_SCRIPT);
    csp["connect-src"].push(...ANALYTICS_CONNECT);
    csp["img-src"].push(...ANALYTICS_IMG);
  }

  if (useEmulators) {
    csp["connect-src"].push(...LOCAL_HTTP, ...LOCAL_WS);
    csp["img-src"].push(...LOCAL_HTTP);
    csp["media-src"].push(...LOCAL_HTTP);
  }
  // `upgrade-insecure-requests` bilinçli olarak yok: Firebase Hosting zaten yalnızca HTTPS sunar (HSTS),
  // yerelde `next start` (http://localhost) ile ise aynı kökenli varlıkları https'e çevirip bozar.
  return csp;
}

export function serializeCsp(directives: CspDirectives): string {
  return Object.entries(directives)
    .map(([directive, sources]) => [directive, ...sources].join(" "))
    .join("; ");
}

export interface HeaderEntry {
  key: string;
  value: string;
}

export function buildSecurityHeaders(options: SecurityHeaderOptions): HeaderEntry[] {
  return [
    { key: "Content-Security-Policy", value: serializeCsp(buildCspDirectives(options)) },
    { key: "Strict-Transport-Security", value: "max-age=63072000; includeSubDomains; preload" },
    { key: "X-Content-Type-Options", value: "nosniff" },
    { key: "X-Frame-Options", value: "DENY" },
    { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
    // Açılır pencereyle giriş kullanılmadığı için (bkz. üstteki not) en sıkı değer güvenli.
    { key: "Cross-Origin-Opener-Policy", value: "same-origin" },
    {
      key: "Permissions-Policy",
      // camera kapalı: yoklamada QR okutma kaldırıldı, kod elle girilir (D28). wake lock + fullscreen: F4.3 projektör.
      // publickey-credentials kapalı: yoklama cihazı (passkey) kaldırıldı (D23), TOTP MFA WebAuthn kullanmaz.
      value: [
        "camera=()",
        "microphone=()",
        "geolocation=()",
        "payment=()",
        "usb=()",
        "screen-wake-lock=(self)",
        "fullscreen=(self)",
        "publickey-credentials-create=()",
        "publickey-credentials-get=()",
      ].join(", "),
    },
  ];
}
