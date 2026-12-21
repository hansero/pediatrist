import type { Page } from "@playwright/test";
import { seriousViolations } from "./fixtures/a11y";
import { createMember, openMemberMenu } from "./fixtures/admin";
import { ACCOUNTS, loginAs } from "./fixtures/auth";
import { REGISTRATION_PASSWORD } from "./fixtures/registration";
import { expect, expectNoHorizontalOverflow, guardedContext, test } from "./fixtures/test";

/**
 * F17 (D31):
 *  1) Masaüstü sol kontrol paneli toggle (gizle/aç, yenilemede kalıcı, WCAG ihlalsiz).
 *  2) Uzman hekim varsayılan olarak Sınavlar'a giremez & Yoklama veremez; Eğitim Sorumlusu dinamik
 *     olarak panel erişimi açıp kapatabilir ve değişiklik hekimin açık oturumuna anında yansır.
 */

async function openNavIfMobile(page: Page) {
  const menu = page.getByRole("navigation", { name: "Ana menü" }).first();
  if (!(await menu.isVisible())) {
    await page.getByRole("button", { name: "Menü", exact: true }).click();
  }
}

async function closeDrawerIfMobile(page: Page) {
  const close = page.getByRole("button", { name: "Menüyü kapat" });
  if (await close.isVisible().catch(() => false)) {
    await close.click();
  }
}

test("sol kontrol paneli masaüstünde gizlenir ve açılır; tercih yenilemede korunur (F17)", async ({
  page,
}, testInfo) => {
  await loginAs(page, ACCOUNTS.asistan2);
  await page.goto("/materials");

  if (testInfo.project.name === "telefon") {
    // Mobilde masaüstü daraltma çubuğu gizlidir; mevcut çekmece çalışır.
    await expect(page.getByRole("button", { name: "Kontrol panelini aç" })).toHaveCount(0);
    await page.getByRole("button", { name: "Menü", exact: true }).click();
    await expect(page.getByRole("dialog", { name: "Menü" })).toBeVisible();
    await page.getByRole("button", { name: "Menüyü kapat" }).click();
    await expectNoHorizontalOverflow(page);
    return;
  }

  const sidebar = page.locator("#desktop-sidebar");
  await expect(sidebar).toBeVisible();
  await page.getByRole("button", { name: "Kontrol panelini gizle" }).click();
  await expect(sidebar).toBeHidden();

  const expand = page.getByRole("button", { name: "Kontrol panelini aç" });
  await expect(expand).toBeVisible();
  await expectNoHorizontalOverflow(page);
  expect(await seriousViolations(page), "kenar çubuğu gizli").toEqual([]);

  await page.reload();
  await expect(sidebar).toBeHidden();
  await expect(expand).toBeVisible();

  await expand.click();
  await expect(sidebar).toBeVisible();
  await expect(expand).toHaveCount(0);
});

test("uzman varsayılan olarak sınav/yoklama görmez; yönetici panel erişimini dinamik açıp kapatır (F17)", async ({
  browser,
}, testInfo) => {
  test.setTimeout(90_000);
  const stamp = Date.now();
  const email = `panel.uzman.${testInfo.project.name}.${stamp}@example.test`;
  await createMember(email, `Uzman Deneme ${stamp % 10_000}`, {
    status: "active",
    title: "Uzm. Dr.",
    residencyYear: null,
  });

  const doctorCtx = await guardedContext(
    await browser.newContext(testInfo.project.use.viewport ? { viewport: testInfo.project.use.viewport } : {})
  );
  const doctor = await doctorCtx.newPage();
  await loginAs(doctor, email, REGISTRATION_PASSWORD);
  await doctor.goto("/dashboard");

  // 1) Varsayılan uzman erişimi: Genel Bakışta Sınav/Yoklama KPI'ları yok; menüde yok; /quizzes red kartı gösterir.
  await expect(doctor.getByRole("heading", { name: "Göstergelerim" })).toBeVisible();
  await expect(doctor.getByText("Zorunlu materyal", { exact: true })).toBeVisible();
  await expect(doctor.getByText("Sınav ortalaması")).toHaveCount(0);
  await expect(doctor.getByText("Derse katılım")).toHaveCount(0);

  await openNavIfMobile(doctor);
  await expect(doctor.getByRole("link", { name: "Eğitim Materyalleri" }).first()).toBeVisible();
  await expect(doctor.getByRole("link", { name: "Sınavlar" })).toHaveCount(0);
  await expect(doctor.getByRole("link", { name: "Ders Yoklaması" })).toHaveCount(0);
  await closeDrawerIfMobile(doctor);

  await doctor.goto("/quizzes");
  await expect(doctor.getByText("Sınavlar paneline erişim yetkiniz kapalıdır.")).toBeVisible();

  // 2) Eğitim Sorumlusu Üye Yönetimi'nden uzmana Sınavlar panelini açar.
  const adminCtx = await guardedContext(await browser.newContext({ viewport: { width: 1280, height: 800 } }));
  const admin = await adminCtx.newPage();
  await loginAs(admin, ACCOUNTS.admin);
  await admin.goto("/admin");
  await admin.getByLabel("Ara").fill(email);

  let menu = await openMemberMenu(admin, email);
  await menu.getByRole("button", { name: "Panel erişimlerini düzenle" }).click();
  const dialog = admin.getByRole("dialog", { name: "Panel erişimlerini düzenle" });
  await expect(dialog).toBeVisible();
  await expectNoHorizontalOverflow(admin);
  expect(await seriousViolations(admin), "panel erişimleri diyalogu").toEqual([]);

  const quizzesBox = dialog.getByLabel(/Sınavlar/);
  await expect(quizzesBox).not.toBeChecked();
  await quizzesBox.check();
  await dialog.getByRole("button", { name: "Kaydet" }).click();
  await expect(dialog).toHaveCount(0, { timeout: 15_000 });
  await expect(admin.getByRole("status").filter({ hasText: "panel erişimleri kaydedildi." })).toBeVisible();
  await expect(admin.getByRole("row").filter({ hasText: email })).toContainText("3 / 4");
  await expect(admin.getByRole("row").filter({ hasText: email })).toContainText("Özel");

  // 3) Uzmanın açık oturumunda sayfa yenilemeden Sınavlar erişimi açılır.
  await expect(doctor.getByText("Sınavlar paneline erişim yetkiniz kapalıdır.")).toHaveCount(0, { timeout: 15_000 });
  await expect(
    doctor.getByText("Yayındaki sınava girin; yanıtlarınız otomatik kaydedilir.", { exact: false })
  ).toBeVisible();
  await openNavIfMobile(doctor);
  await expect(doctor.getByRole("link", { name: "Sınavlar" }).first()).toBeVisible();
  await closeDrawerIfMobile(doctor);

  // 4) Eğitim Sorumlusu Varsayılana dön ile sıfırlar → açık oturumda erişim anında kapanır.
  menu = await openMemberMenu(admin, email);
  await menu.getByRole("button", { name: "Panel erişimlerini düzenle" }).click();
  await expect(dialog).toBeVisible();
  await dialog.getByRole("button", { name: "Varsayılana dön" }).click();
  await dialog.getByRole("button", { name: "Kaydet" }).click();
  await expect(dialog).toHaveCount(0, { timeout: 15_000 });
  await expect(admin.getByRole("status").filter({ hasText: "varsayılana döndürüldü." })).toBeVisible();
  await expect(admin.getByRole("row").filter({ hasText: email })).toContainText("2 / 4");

  await expect(doctor.getByText("Sınavlar paneline erişim yetkiniz kapalıdır.")).toBeVisible();

  await adminCtx.close();
  await doctorCtx.close();
});
