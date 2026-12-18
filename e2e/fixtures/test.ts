import { expect, test as base, type BrowserContext } from "@playwright/test";

/**
 * Bütün e2e testlerinin ortak `test` nesnesi (F2.5; F17.x React/pageerror bekçisi): her tarayıcı bağlamında
 * CSP ihlallerini, yakalanmamış JS hatalarını (`pageerror`) ve kritik React konsol uyarılarını toplar ve
 * test sonunda ihlal varsa testi düşürür.
 *
 * Testin kendisinin açtığı ek bağlamlar (`browser.newContext()`) için `watchCsp(context)` / `guardedContext()`
 * çağrılmalıdır.
 */
const VIOLATION_TAG = "[csp-violation]";
const REACT_ERROR_PATTERNS = ["Encountered two children with the same key", "Minified React error", "Hydration failed"];

interface GuardRecord {
  cspViolations: string[];
  pageErrors: string[];
  reactErrors: string[];
}

const watched = new WeakMap<BrowserContext, GuardRecord>();

export async function watchCsp(context: BrowserContext): Promise<string[]> {
  const existing = watched.get(context);
  if (existing) return existing.cspViolations;
  const record: GuardRecord = { cspViolations: [], pageErrors: [], reactErrors: [] };
  watched.set(context, record);
  await context.addInitScript((tag) => {
    document.addEventListener("securitypolicyviolation", (e) => {
      console.error(`${tag} ${e.effectiveDirective} ${e.blockedURI || "(inline)"} @ ${e.sourceFile || e.documentURI}`);
    });
  }, VIOLATION_TAG);
  const attachPageError = (page: import("@playwright/test").Page) => {
    page.on("pageerror", (err) => {
      record.pageErrors.push(err.message || String(err));
    });
  };
  for (const p of context.pages()) attachPageError(p);
  context.on("page", attachPageError);
  context.on("console", (msg) => {
    const text = msg.text();
    if (text.startsWith(VIOLATION_TAG) || text.includes("Content Security Policy")) {
      record.cspViolations.push(text);
    }
    if (REACT_ERROR_PATTERNS.some((pattern) => text.includes(pattern))) {
      record.reactErrors.push(text);
    }
  });
  return record.cspViolations;
}

const contexts: BrowserContext[] = [];

export const test = base.extend<{ cspGuard: void }>({
  context: async ({ context }, use) => {
    await watchCsp(context);
    await use(context);
  },
  cspGuard: [
    async ({ context }, use) => {
      contexts.length = 0;
      contexts.push(context);
      await use();
      const records = contexts.map((c) => watched.get(c)).filter((r): r is GuardRecord => Boolean(r));
      expect(
        records.flatMap((r) => r.cspViolations),
        "CSP ihlali"
      ).toEqual([]);
      expect(
        records.flatMap((r) => r.pageErrors),
        "yakalanmamış sayfa hatası"
      ).toEqual([]);
      expect(
        records.flatMap((r) => r.reactErrors),
        "React çalışma zamanı uyarısı/hatası"
      ).toEqual([]);
    },
    { auto: true },
  ],
});

/** `watchCsp` ile izlenen ek bağlamları test sonu denetimine dahil eder. */
export async function guardedContext(context: BrowserContext): Promise<BrowserContext> {
  await watchCsp(context);
  contexts.push(context);
  return context;
}

export { expect };

/** Sayfa yatay taşmıyor (telefonda yana kayma yok). F4.3'te bir .sr-only tablo başlığının taşırdığı bulundu. */
export async function expectNoHorizontalOverflow(page: import("@playwright/test").Page) {
  const { scrollWidth, clientWidth } = await page.evaluate(() => ({
    scrollWidth: document.documentElement.scrollWidth,
    clientWidth: document.documentElement.clientWidth,
  }));
  expect(scrollWidth, "sayfa yatay taşıyor").toBeLessThanOrEqual(clientWidth);
}
