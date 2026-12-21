// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const sdk = vi.hoisted(() => ({
  getApps: vi.fn(),
  getApp: vi.fn(),
  isSupported: vi.fn(),
  setConsent: vi.fn(),
  initializeAnalytics: vi.fn(),
  getAnalytics: vi.fn(),
  setDefaultEventParameters: vi.fn(),
  logEvent: vi.fn(),
}));

vi.mock("firebase/app", () => ({
  getApps: () => sdk.getApps(),
  getApp: () => sdk.getApp(),
}));

vi.mock("firebase/analytics", () => ({
  isSupported: () => sdk.isSupported(),
  setConsent: (...args: unknown[]) => sdk.setConsent(...args),
  initializeAnalytics: (...args: unknown[]) => sdk.initializeAnalytics(...args),
  getAnalytics: (...args: unknown[]) => sdk.getAnalytics(...args),
  setDefaultEventParameters: (...args: unknown[]) => sdk.setDefaultEventParameters(...args),
  logEvent: (...args: unknown[]) => sdk.logEvent(...args),
}));

const origMeasurementId = process.env.NEXT_PUBLIC_FIREBASE_MEASUREMENT_ID;
const origUseEmulators = process.env.NEXT_PUBLIC_USE_EMULATORS;

const fakeApp = { name: "[DEFAULT]" };
const fakeAnalytics = { app: fakeApp };

async function flushPromises() {
  for (let i = 0; i < 10; i += 1) {
    await new Promise((resolve) => setTimeout(resolve, 0));
  }
}

async function importFreshAnalytics() {
  vi.resetModules();
  return import("@/lib/firebase/analytics");
}

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(new Date("2026-12-20T12:00:00Z"));
  vi.clearAllMocks();
  sdk.getApps.mockReturnValue([fakeApp]);
  sdk.getApp.mockReturnValue(fakeApp);
  sdk.isSupported.mockResolvedValue(true);
  sdk.initializeAnalytics.mockReturnValue(fakeAnalytics);
  sdk.getAnalytics.mockReturnValue(fakeAnalytics);
  process.env.NEXT_PUBLIC_FIREBASE_MEASUREMENT_ID = "G-TEST123456";
  process.env.NEXT_PUBLIC_USE_EMULATORS = "false";
});

afterEach(() => {
  vi.useRealTimers();
  if (origMeasurementId === undefined) delete process.env.NEXT_PUBLIC_FIREBASE_MEASUREMENT_ID;
  else process.env.NEXT_PUBLIC_FIREBASE_MEASUREMENT_ID = origMeasurementId;
  if (origUseEmulators === undefined) delete process.env.NEXT_PUBLIC_USE_EMULATORS;
  else process.env.NEXT_PUBLIC_USE_EMULATORS = origUseEmulators;
});

describe("Firebase Analytics (GA4)", () => {
  it("measurementId boşken veya emülatör açıkken senkron no-op yapar", async () => {
    delete process.env.NEXT_PUBLIC_FIREBASE_MEASUREMENT_ID;
    const modNoId = await importFreshAnalytics();
    modNoId.trackPageView("/dashboard");
    await flushPromises();
    expect(sdk.isSupported).not.toHaveBeenCalled();
    expect(sdk.initializeAnalytics).not.toHaveBeenCalled();
    expect(sdk.logEvent).not.toHaveBeenCalled();

    process.env.NEXT_PUBLIC_FIREBASE_MEASUREMENT_ID = "G-TEST123456";
    process.env.NEXT_PUBLIC_USE_EMULATORS = "true";
    const modEmu = await importFreshAnalytics();
    modEmu.trackPageView("/dashboard");
    await flushPromises();
    expect(sdk.isSupported).not.toHaveBeenCalled();
    expect(sdk.initializeAnalytics).not.toHaveBeenCalled();
    expect(sdk.logEvent).not.toHaveBeenCalled();
  });

  it("normalizeAnalyticsPath ve page_location sorgu, hash ve oturum kimliğini temizler", async () => {
    const { normalizeAnalyticsPath, trackPageView } = await importFreshAnalytics();
    expect(normalizeAnalyticsPath("/attendance/projector/abc123?foo=1#bar")).toBe("/attendance/projector");
    expect(normalizeAnalyticsPath("/materials/?materyal=doc1#x")).toBe("/materials");
    expect(normalizeAnalyticsPath("")).toBe("/");
    expect(normalizeAnalyticsPath("/")).toBe("/");
    expect(normalizeAnalyticsPath("calculators//iv_maintenance_fluid/")).toBe("/calculators/iv_maintenance_fluid");

    trackPageView("/attendance/projector/secret-session?k=1#top");
    await flushPromises();

    const expectedLocation = `${window.location.origin}/attendance/projector`;
    expect(sdk.logEvent).toHaveBeenCalledWith(fakeAnalytics, "page_view", {
      page_path: "/attendance/projector",
      page_location: expectedLocation,
      page_referrer: "",
    });
  });

  it("setConsent initializeAnalytics öncesinde çağrılır; gizlilik ayarları ve varsayılan parametreler doğrudur", async () => {
    const { trackPageView } = await importFreshAnalytics();
    trackPageView("/dashboard");
    await flushPromises();

    expect(sdk.setConsent).toHaveBeenCalledWith({
      ad_storage: "denied",
      ad_user_data: "denied",
      ad_personalization: "denied",
      analytics_storage: "granted",
    });
    expect(sdk.setConsent.mock.invocationCallOrder[0]).toBeLessThan(
      sdk.initializeAnalytics.mock.invocationCallOrder[0]
    );
    expect(sdk.initializeAnalytics).toHaveBeenCalledWith(fakeApp, {
      config: {
        send_page_view: false,
        allow_google_signals: false,
        allow_ad_personalization_signals: false,
        page_location: `${window.location.origin}/dashboard`,
        page_referrer: "",
      },
    });
    expect(sdk.setDefaultEventParameters).toHaveBeenCalledWith({
      page_location: `${window.location.origin}/dashboard`,
      page_referrer: "",
    });
    expect(sdk.logEvent).toHaveBeenCalledWith(fakeAnalytics, "page_view", {
      page_path: "/dashboard",
      page_location: `${window.location.origin}/dashboard`,
      page_referrer: "",
    });
  });

  it("isSupported false, uygulama yok veya SDK hatası durumunda sessizce atlanır", async () => {
    sdk.getApps.mockReturnValue([]);
    const modNoApp = await importFreshAnalytics();
    modNoApp.trackPageView("/dashboard");
    await flushPromises();
    expect(sdk.isSupported).not.toHaveBeenCalled();
    expect(sdk.logEvent).not.toHaveBeenCalled();

    sdk.getApps.mockReturnValue([fakeApp]);
    sdk.isSupported.mockResolvedValue(false);
    const modUnsupported = await importFreshAnalytics();
    modUnsupported.trackPageView("/dashboard");
    await flushPromises();
    expect(sdk.initializeAnalytics).not.toHaveBeenCalled();
    expect(sdk.logEvent).not.toHaveBeenCalled();

    sdk.isSupported.mockRejectedValue(new Error("blocked"));
    const modThrow = await importFreshAnalytics();
    modThrow.trackPageView("/dashboard");
    await flushPromises();
    expect(sdk.logEvent).not.toHaveBeenCalled();
  });

  it("paralel çağrılarda tekil singleton kullanır; initializeAnalytics hatasında getAnalytics fallback çalışır", async () => {
    sdk.initializeAnalytics.mockImplementation(() => {
      throw new Error("already-initialized");
    });
    const { trackPageView } = await importFreshAnalytics();
    trackPageView("/dashboard");
    trackPageView("/materials");
    await flushPromises();

    expect(sdk.initializeAnalytics).toHaveBeenCalledTimes(1);
    expect(sdk.getAnalytics).toHaveBeenCalledTimes(1);
    expect(sdk.getAnalytics).toHaveBeenCalledWith(fakeApp);
    expect(sdk.logEvent).toHaveBeenCalledTimes(2);
  });

  it("1000 ms içinde aynı yolu bastırır; farklı yolu ve süre sonrası aynı yolu gönderir", async () => {
    const { trackPageView } = await importFreshAnalytics();
    trackPageView("/dashboard");
    trackPageView("/dashboard");
    await flushPromises();
    expect(sdk.logEvent).toHaveBeenCalledTimes(1);

    trackPageView("/materials");
    await flushPromises();
    expect(sdk.logEvent).toHaveBeenCalledTimes(2);

    vi.setSystemTime(new Date("2026-12-20T12:00:01Z"));
    trackPageView("/materials");
    await flushPromises();
    expect(sdk.logEvent).toHaveBeenCalledTimes(3);
  });

  it("content_type verildiğinde page_view içine eklenir; verilmediğinde anahtar yoktur", async () => {
    const { trackPageView } = await importFreshAnalytics();
    trackPageView("/materials/viewer", { content_type: "pdf" });
    await flushPromises();
    expect(sdk.logEvent).toHaveBeenLastCalledWith(fakeAnalytics, "page_view", {
      page_path: "/materials/viewer",
      page_location: `${window.location.origin}/materials/viewer`,
      page_referrer: "",
      content_type: "pdf",
    });

    trackPageView("/quizzes/exam");
    await flushPromises();
    const lastPayload = sdk.logEvent.mock.calls.at(-1)?.[2] as Record<string, unknown>;
    expect("content_type" in lastPayload).toBe(false);
  });
});
