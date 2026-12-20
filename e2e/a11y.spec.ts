import type { Page } from "@playwright/test";
import { seriousViolations, settle } from "./fixtures/a11y";
import { ACCOUNTS, loginAs } from "./fixtures/auth";
import { expect, test } from "./fixtures/test";

/**
 * F8.1: ana sayfalarda otomatik erişilebilirlik denetimi (axe-core, WCAG 2.1 A/AA). Ciddi ve kritik ihlal
 * kalmamalıdır. Sekmeli sayfalarda her sekme ayrı denetlenir. Her iki proje (masaüstü, telefon) koşar.
 */
async function check(page: Page, label: string) {
  await settle(page);
  // soft: bir sayfadaki ihlal diğer sayfaların denetimini durdurmaz (tam liste raporlanır).
  expect.soft(await seriousViolations(page), label).toEqual([]);
}

async function tabs(page: Page, names: string[], prefix: string) {
  for (const name of names) {
    await page.getByRole("tab", { name, exact: true }).click();
    await check(page, `${prefix} › ${name}`);
  }
}

test("herkese açık sayfalar", async ({ page }) => {
  for (const path of ["/login", "/register", "/reset", "/kvkk"]) {
    await page.goto(path);
    await check(page, path);
  }
});

test("hekim sayfaları", async ({ page }) => {
  test.setTimeout(120_000);
  await loginAs(page, ACCOUNTS.asistan2);
  for (const path of ["/dashboard", "/attendance", "/quizzes", "/materials", "/calculators", "/account/security"]) {
    await page.goto(path);
    await check(page, `hekim ${path}`);
  }

  // Aktif hesaplama çıktısı (uyarı, metrik kartları, DataTable, SVG), açık katalog ve Referans sekmesi denetimi (F16.4)
  await page.goto("/calculators");
  const panel = page.locator(".calc-catalog-panel");
  const toggleBtn = page.getByRole("button", { name: /^Tüm araçlar \(/ });
  await expect(panel.or(toggleBtn)).toBeVisible();
  if (!(await panel.isVisible())) {
    await toggleBtn.click();
  }
  await expect(panel).toBeVisible();
  await check(page, "hekim /calculators › açık katalog");
  await page
    .locator(".calc-catalog-panel")
    .getByRole("button", { name: /Westley Krup Skoru/ })
    .first()
    .click();
  await page
    .getByRole("group", { name: /İnspiratuvar stridor/ })
    .locator("label")
    .filter({ hasText: "0 — Yok" })
    .click();
  await page
    .getByRole("group", { name: /Göğüs duvarı çekilmesi/ })
    .locator("label")
    .filter({ hasText: "0 — Yok" })
    .click();
  await page
    .getByRole("group", { name: /Hava girişi/ })
    .locator("label")
    .filter({ hasText: "0 — Normal" })
    .click();
  await page
    .getByRole("group", { name: /Siyanoz/ })
    .locator("label")
    .filter({ hasText: "4 — Ajitasyonla" })
    .click();
  await page
    .getByRole("group", { name: /Bilinç düzeyi/ })
    .locator("label")
    .filter({ hasText: "0 — Normal" })
    .click();
  await expect(page.locator(".calc-metric-value").first()).toHaveText("4 / 17");
  await check(page, "hekim /calculators › aktif hesaplama (Hesapla)");

  await page.getByRole("tab", { name: "Referans" }).click();
  await check(page, "hekim /calculators › Referans");
});

test("eğitim sorumlusu sayfaları ve sekmeleri", async ({ page }) => {
  test.setTimeout(180_000);
  await loginAs(page, ACCOUNTS.admin);
  for (const path of ["/dashboard", "/calculators", "/account/security"]) {
    await page.goto(path);
    await check(page, `admin ${path}`);
  }
  await page.goto("/admin");
  await tabs(page, ["Üyeler", "Davetler", "Denetim kayıtları"], "admin /admin");
  await page.goto("/attendance");
  await check(page, "admin /attendance");
  await page.goto("/quizzes");
  await check(page, "admin /quizzes");
  await page.goto("/materials");
  await check(page, "admin /materials");
});

test("onay bekleyen hesap ekranı", async ({ page }) => {
  await loginAs(page, ACCOUNTS.bekleyen);
  await check(page, "bekleyen");
});
