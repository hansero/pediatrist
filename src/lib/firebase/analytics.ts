import { getApp, getApps } from "firebase/app";
import type {
  Analytics,
  logEvent as LogEventFn,
  setDefaultEventParameters as SetDefaultParamsFn,
} from "firebase/analytics";

/**
 * Opsiyonel GA4 (Firebase Analytics) ekran ve alt-ekran izleyicisi.
 *
 * İlkeler:
 *  - Yalnızca tarayıcıda, emülatör kapalıyken ve `NEXT_PUBLIC_FIREBASE_MEASUREMENT_ID` doluyken çalışır;
 *    aksi halde senkron olarak erken döner (dinamik import dahi yapılmaz, testlerde `console.error` üretmez).
 *  - Sıfır PII: `setUserId` / `setUserProperties` çağrılmaz; sorgu dizeleri, hash ve dinamik oturum kimliği
 *    temizlenir; `page_location` ve `page_referrer: ""` açıkça gönderilir.
 *  - Sıfır reklam: `setConsent` her zaman `initializeAnalytics` öncesinde çağrılır; Google Signals ve
 *    reklam kişiselleştirme kapalıdır.
 *  - Tüm hatalar (ad-blocker, gizli sekme, ağ engeli) sessizce yutulur; uygulama akışı asla engellenmez.
 */

const DEDUP_WINDOW_MS = 1000;
const CONSENT_DEFAULTS = {
  ad_storage: "denied",
  ad_user_data: "denied",
  ad_personalization: "denied",
  analytics_storage: "granted",
} as const;

interface LoadedAnalytics {
  analytics: Analytics;
  logEvent: typeof LogEventFn;
  setDefaultEventParameters: typeof SetDefaultParamsFn;
}

let loadedPromise: Promise<LoadedAnalytics | null> | null = null;
let lastTracked: { path: string; at: number } | null = null;

function isAnalyticsEnabled(): boolean {
  return (
    typeof window !== "undefined" &&
    process.env.NEXT_PUBLIC_USE_EMULATORS !== "true" &&
    Boolean(process.env.NEXT_PUBLIC_FIREBASE_MEASUREMENT_ID?.trim())
  );
}

/**
 * Analitik yolunu temizler: sorgu (`?`) ve hash (`#`) kırpılır, baştaki `/` garanti edilir,
 * ardışık `/` teklenir, kök hariç sondaki `/` silinir ve dinamik projektör oturum kimliği maskelenir.
 */
export function normalizeAnalyticsPath(rawPath: string): string {
  const withoutQueryOrHash = rawPath.split(/[?#]/, 1)[0] ?? "";
  const collapsed = withoutQueryOrHash.replace(/\/{2,}/g, "/");
  if (!collapsed) return "/";
  const withLeadingSlash = collapsed.startsWith("/") ? collapsed : `/${collapsed}`;
  const trimmed = withLeadingSlash.length > 1 ? withLeadingSlash.replace(/\/+$/, "") : withLeadingSlash;
  if (/^\/attendance\/projector\/.+$/.test(trimmed)) return "/attendance/projector";
  return trimmed;
}

function loadAnalytics(firstLocation: string): Promise<LoadedAnalytics | null> {
  if (getApps().length === 0) return Promise.resolve(null);
  if (!loadedPromise) {
    loadedPromise = (async (): Promise<LoadedAnalytics | null> => {
      try {
        const mod = await import("firebase/analytics");
        if (!(await mod.isSupported())) return null;
        // Zorunlu sıra: setConsent yalnızca initializeAnalytics öncesinde varsayılan consent yazar.
        mod.setConsent(CONSENT_DEFAULTS);
        const app = getApp();
        let analytics: Analytics;
        try {
          analytics = mod.initializeAnalytics(app, {
            config: {
              send_page_view: false,
              allow_google_signals: false,
              allow_ad_personalization_signals: false,
              page_location: firstLocation,
              page_referrer: "",
            },
          });
        } catch {
          analytics = mod.getAnalytics(app);
        }
        return {
          analytics,
          logEvent: mod.logEvent,
          setDefaultEventParameters: mod.setDefaultEventParameters,
        };
      } catch {
        return null;
      }
    })();
  }
  return loadedPromise;
}

/**
 * Temizlenmiş sanal `page_view` olayı gönderir. React 19 StrictMode çift-mount çağrılarını
 * kısa pencere (1000 ms) aynı-yol kontrolüyle bastırır.
 */
export function trackPageView(rawPath: string, extra?: { content_type?: string }): void {
  if (!isAnalyticsEnabled()) return;
  const cleanPath = normalizeAnalyticsPath(rawPath);
  const now = Date.now();
  if (lastTracked && lastTracked.path === cleanPath && now - lastTracked.at < DEDUP_WINDOW_MS) return;
  lastTracked = { path: cleanPath, at: now };
  const cleanLocation = `${window.location.origin}${cleanPath}`;

  void loadAnalytics(cleanLocation)
    .then((loaded) => {
      if (!loaded) return;
      loaded.setDefaultEventParameters({ page_location: cleanLocation, page_referrer: "" });
      loaded.logEvent(loaded.analytics, "page_view", {
        page_path: cleanPath,
        page_location: cleanLocation,
        page_referrer: "",
        ...(extra?.content_type ? { content_type: extra.content_type } : {}),
      });
    })
    .catch(() => undefined);
}
