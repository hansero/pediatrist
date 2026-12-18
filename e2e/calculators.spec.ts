import type { Page } from "@playwright/test";
import { ACCOUNTS, loginAs } from "./fixtures/auth";
import { countAuditLogs } from "./fixtures/emulator";
import { expect, expectNoHorizontalOverflow, guardedContext, test } from "./fixtures/test";

/**
 * F16.3 (D30): 9 aktif atomik pediatri hesaplayıcısı, Master-Detail düzen, 3 ekran (Girdi/Çıktı/Referans),
 * birim dönüşümü, guardrail temizliği, admin protokol notu (canlı + denetim kaydı) ve Firestore favorileri.
 */
const NOTE_TOOL_TITLE = "Holliday-Segar İdame Sıvısı";
const NOTE_TOOL_SHORT = "Holliday-Segar İdame";
const NOTE_TOOL_ID = "holliday_segar";

async function selectTool(page: Page, shortTitle: string) {
  const backBtn = page.getByRole("button", { name: "← Tüm hesaplayıcılar" });
  if (await backBtn.isVisible().catch(() => false)) {
    await backBtn.click();
  }
  await page
    .locator(".calc-sidebar")
    .getByRole("button", { name: new RegExp(shortTitle) })
    .first()
    .click();
}

test("9 aktif hesaplayıcı: canlı hesaplama, birim/hata/referans, admin protokol notu ve favoriler", async ({
  browser,
}, testInfo) => {
  const note = `Kurum sıvı protokolü (${testInfo.project.name} ${Date.now()}): izotonik mayi kullanın.`;

  const doctorCtx = await guardedContext(await browser.newContext());
  const doctor = await doctorCtx.newPage();
  await loginAs(doctor, ACCOUNTS.asistan2);
  await doctor.goto("/calculators");
  await expect(doctor.getByRole("heading", { level: 1 })).toHaveText("Pediatri hesaplayıcıları");

  // Eski "Yakında" yer tutucusu tamamen kaldırılmıştır; 9 aktif araç katalogdadır.
  await expect(doctor.getByText(/Yakında|henüz hesaplama yapılmaz/i)).toHaveCount(0);
  await expect(doctor.locator(".calc-sidebar .calc-tool-btn")).toHaveCount(9);
  await expectNoHorizontalOverflow(doctor);

  // 1) Canlı hesaplama, birim değişimi (µmol/L), sert sınır hatasında eski çıktının temizlenmesi ve Referans
  await selectTool(doctor, "Bedside Schwartz eGFR");
  await doctor.getByRole("textbox", { name: /Boy/ }).fill("120");
  await doctor.getByRole("group", { name: "Serum kreatinin birimi" }).getByRole("button", { name: "µmol/L" }).click();
  await doctor.getByRole("textbox", { name: /Serum kreatinin/ }).fill("53,04");

  await expect(doctor.locator(".calc-metric-value").first()).toHaveText("82,6");
  await expect(doctor.getByText("KDIGO G2 — Hafif azalmış")).toBeVisible();
  await expectNoHorizontalOverflow(doctor);

  // Sert sınır hatasında eski sonuç anında silinir
  await doctor.getByRole("textbox", { name: /Serum kreatinin/ }).fill("0");
  await expect(doctor.getByText("Hesaplama bekleniyor")).toBeVisible();
  await expect(doctor.getByText(/değerinden büyük olmalıdır/)).toBeVisible();

  await doctor.getByRole("textbox", { name: /Serum kreatinin/ }).fill("53,04");
  await expect(doctor.locator(".calc-metric-value").first()).toHaveText("82,6");
  await doctor.getByRole("tab", { name: "Referans" }).click();
  await expect(doctor.getByText("2. Canlı adım adım çözüm")).toBeVisible();
  await expect(
    doctor.getByRole("tabpanel", { name: "Referans" }).getByText(/82,6 mL\/dk\/1,73 m² \(KDIGO G2\)/)
  ).toBeVisible();
  await expectNoHorizontalOverflow(doctor);

  // 2) Admin Holliday-Segar'a protokol notu ekler → hekim canlı görür → admin temizler
  await selectTool(doctor, NOTE_TOOL_SHORT);
  await doctor.getByRole("tab", { name: "Hesapla" }).click();
  // Hekimde not düzenleme düğmesi yok.
  await doctor.getByRole("tab", { name: "Referans" }).click();
  await expect(doctor.getByRole("button", { name: /^(Not ekle|Notu düzenle) \(/ })).toHaveCount(0);
  await doctor.getByRole("tab", { name: "Hesapla" }).click();

  const adminCtx = await guardedContext(await browser.newContext());
  const admin = await adminCtx.newPage();
  await loginAs(admin, ACCOUNTS.admin);
  await admin.goto("/calculators");
  await selectTool(admin, NOTE_TOOL_SHORT);
  await admin.getByRole("tab", { name: "Referans" }).click();

  const before = await countAuditLogs("CALCULATOR_NOTE_UPDATED", NOTE_TOOL_ID);
  await admin.getByRole("button", { name: `Not ekle (${NOTE_TOOL_TITLE})` }).click();
  const dialog = admin.getByRole("dialog", { name: "Klinik protokol notu" });
  await dialog.getByLabel("Protokol notu").fill("a".repeat(2001));
  await dialog.getByRole("button", { name: "Kaydet" }).click();
  await expect(dialog.getByRole("alert")).toContainText("en fazla 2000 karakter");

  await dialog.getByLabel("Protokol notu").fill(note);
  await dialog.getByRole("button", { name: "Kaydet" }).click();
  await expect(dialog).toHaveCount(0, { timeout: 15_000 });
  await expect(admin.getByRole("status").filter({ hasText: "Protokol notu kaydedildi." })).toBeVisible();
  expect(await countAuditLogs("CALCULATOR_NOTE_UPDATED", NOTE_TOOL_ID)).toBe(before + 1);

  // Hekim Hesapla sekmesinde bilgi bandını görür ve tek tıkla Referans'ta notu okur
  await expect(doctor.getByRole("status").filter({ hasText: "Kurum protokol notu mevcut" })).toBeVisible();
  await doctor.getByRole("button", { name: "Notu gör" }).click();
  const doctorNote = doctor.getByRole("region", { name: `${NOTE_TOOL_TITLE}: klinik protokol notu` });
  await expect(doctorNote).toContainText(note);
  await expect(doctorNote).toContainText("Prof. Dr.");

  // Boş kaydetmek notu kaldırır
  await admin.getByRole("button", { name: `Notu düzenle (${NOTE_TOOL_TITLE})` }).click();
  await dialog.getByLabel("Protokol notu").fill("");
  await dialog.getByRole("button", { name: "Kaydet" }).click();
  await expect(admin.getByRole("status").filter({ hasText: "Protokol notu kaldırıldı." })).toBeVisible();
  await expect(doctorNote).toContainText("Eğitim sorumlusu henüz protokol notu eklemedi.");
  expect(await countAuditLogs("CALCULATOR_NOTE_CLEARED", NOTE_TOOL_ID)).toBeGreaterThanOrEqual(1);

  // 3) Favori yıldızlama Firestore üzerinden sayfa yenileme sonrasında kalıcıdır
  await doctor.getByRole("button", { name: "☆ Favoriye ekle" }).click();
  await expect(doctor.getByRole("button", { name: "★ Favori" })).toBeVisible({ timeout: 10_000 });

  await doctor.reload();
  await expect(doctor.getByRole("button", { name: "★ Favori" })).toBeVisible({ timeout: 10_000 });
  const backAfterReload = doctor.getByRole("button", { name: "← Tüm hesaplayıcılar" });
  if (await backAfterReload.isVisible().catch(() => false)) {
    await backAfterReload.click();
  }
  await expect(doctor.getByRole("region", { name: "Favori hesaplayıcılar" })).toBeVisible();

  // Temizlik: sonraki testler için favoriyi kaldır
  if (
    !(await doctor
      .getByRole("button", { name: "★ Favori" })
      .isVisible()
      .catch(() => false))
  ) {
    await selectTool(doctor, NOTE_TOOL_SHORT);
  }
  await doctor.getByRole("button", { name: "★ Favori" }).click();
  await expect(doctor.getByRole("button", { name: "☆ Favoriye ekle" })).toBeVisible({ timeout: 10_000 });

  await doctorCtx.close();
  await adminCtx.close();
});
