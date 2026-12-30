import type { Page } from "@playwright/test";
import { ACCOUNTS, loginAs } from "./fixtures/auth";
import { countAuditLogs } from "./fixtures/emulator";
import { expect, expectNoHorizontalOverflow, guardedContext, test } from "./fixtures/test";

/**
 * F16.3–F16.5 (D30): 15 aktif pediatri hesaplayıcısı, üst katalog çubuğu + tam genişlik çalışma alanı, 3 ekran (Girdi/Çıktı/Referans),
 * birim dönüşümü, guardrail temizliği, admin protokol notu (canlı + denetim kaydı) ve Firestore favorileri.
 */
const NOTE_TOOL_TITLE = "İdame Mayi Planlayıcı";
const NOTE_TOOL_SHORT = "İdame Mayi";
const NOTE_TOOL_ID = "iv_maintenance_fluid";

async function openCatalogIfClosed(page: Page) {
  const panel = page.locator(".calc-catalog-panel");
  const toggleBtn = page.getByRole("button", { name: /^Tüm araçlar \(/ });
  await expect(panel.or(toggleBtn)).toBeVisible();
  if (!(await panel.isVisible())) {
    await toggleBtn.click();
  }
  await expect(panel).toBeVisible();
}

async function selectTool(page: Page, shortTitle: string) {
  await openCatalogIfClosed(page);
  await page
    .locator(".calc-catalog-panel")
    .getByRole("button", { name: new RegExp(shortTitle) })
    .first()
    .click();
  await expect(page.locator(".calc-catalog-panel")).toHaveCount(0);
}

test("15 aktif hesaplayıcı: canlı hesaplama, birim/hata/referans, admin protokol notu ve favoriler", async ({
  browser,
}, testInfo) => {
  const note = `Kurum sıvı protokolü (${testInfo.project.name} ${Date.now()}): izotonik mayi kullanın.`;

  const doctorCtx = await guardedContext(await browser.newContext());
  const doctor = await doctorCtx.newPage();
  await loginAs(doctor, ACCOUNTS.asistan2);
  await doctor.goto("/calculators");
  await expect(doctor.getByRole("heading", { level: 1 })).toHaveText("Pediatri hesaplayıcıları");

  // Eski "Yakında" yer tutucusu tamamen kaldırılmıştır; 15 aktif araç katalogdadır.
  await expect(doctor.getByText(/Yakında|henüz hesaplama yapılmaz/i)).toHaveCount(0);
  await expectNoHorizontalOverflow(doctor);
  await expect(
    doctor.getByRole("group", { name: "Kategori süzgeci" }).getByRole("button", { name: "Neonatoloji" })
  ).toHaveCount(0);
  await openCatalogIfClosed(doctor);
  await expect(doctor.locator(".calc-catalog-panel .calc-tool-btn")).toHaveCount(15);
  await expectNoHorizontalOverflow(doctor);

  // 1) Canlı hesaplama (Pediatrik eGFR varsayılan Bedside Schwartz), birim değişimi (µmol/L), sert sınır hatasında eski çıktının temizlenmesi ve Referans
  await selectTool(doctor, "Pediatrik eGFR");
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

  // Hekim Referans sekme etiketindeki "Kurum notu" rozetini görür ve tek tıkla Referans'ta notu okur
  const doctorRefTab = doctor.getByRole("tab", { name: /Referans.*Kurum notu/ });
  await expect(doctorRefTab).toBeVisible();
  await doctorRefTab.click();
  const doctorNote = doctor.getByRole("region", { name: `${NOTE_TOOL_TITLE}: klinik protokol notu` });
  await expect(doctorNote).toContainText(note);
  await expect(doctorNote).toContainText("Prof. Dr.");

  // Boş kaydetmek notu kaldırır
  await admin.getByRole("button", { name: `Notu düzenle (${NOTE_TOOL_TITLE})` }).click();
  await dialog.getByLabel("Protokol notu").fill("");
  await dialog.getByRole("button", { name: "Kaydet" }).click();
  await expect(admin.getByRole("status").filter({ hasText: "Protokol notu kaldırıldı." })).toBeVisible();
  await expect(doctorNote).toContainText("Eğitim sorumlusu henüz protokol notu eklemedi.");
  await expect(doctor.getByRole("tab", { name: "Referans", exact: true })).toBeVisible();
  expect(await countAuditLogs("CALCULATOR_NOTE_CLEARED", NOTE_TOOL_ID)).toBeGreaterThanOrEqual(1);

  // 3) Favori yıldızlama Firestore üzerinden sayfa yenileme sonrasında kalıcıdır
  await doctor.getByRole("button", { name: "☆ Favoriye ekle" }).click();
  await expect(doctor.getByRole("button", { name: "★ Favori" })).toBeVisible({ timeout: 15_000 });

  await doctor.reload();
  await expect(doctor.getByRole("button", { name: "★ Favori" })).toBeVisible({ timeout: 15_000 });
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

test("arama, kategori süzgeci, kritik uyarılar, SVG görseller ve araç değişiminde RAM sıfırlama", async ({ page }) => {
  await loginAs(page, ACCOUNTS.asistan2);
  await page.goto("/calculators");

  // 1) Arama ve kategori süzgeci (yazınca / kategori seçince katalog otomatik açılır)
  const catalog = page.getByRole("navigation", { name: "Hesaplayıcı kataloğu" });
  const searchBox = catalog.getByRole("searchbox", { name: "Ara" });
  await searchBox.fill("vya");
  await expect(catalog.locator(".calc-catalog-panel .calc-tool-btn")).toHaveCount(1);
  await expectNoHorizontalOverflow(page);

  await searchBox.fill("olmayan_terim");
  await expect(catalog.getByText("Eşleşen araç bulunamadı")).toBeVisible();
  await catalog.getByRole("button", { name: "Süzgeci temizle" }).click();
  await expect(catalog.locator(".calc-catalog-panel .calc-tool-btn")).toHaveCount(15);

  await catalog.getByRole("group", { name: "Kategori süzgeci" }).getByRole("button", { name: "Nefroloji" }).click();
  await expect(catalog.locator(".calc-catalog-panel .calc-tool-btn")).toHaveCount(2);
  await expect(catalog.getByRole("button", { name: /Pediatrik eGFR/ })).toBeVisible();
  await expect(catalog.getByRole("button", { name: /Kan Basıncı \(AAP 2017\)/ })).toBeVisible();
  await catalog.getByRole("group", { name: "Kategori süzgeci" }).getByRole("button", { name: "Tümü" }).click();
  await expect(catalog.locator(".calc-catalog-panel .calc-tool-btn")).toHaveCount(15);
  await expect(catalog.getByRole("button", { name: /Vital Sınırlar/ })).toBeVisible();
  await expectNoHorizontalOverflow(page);

  // 2) Westley Krup Skoru: düşük toplam skorda siyanoz bağımsız kırmızı bayrağı (K-E3) ve RangeGauge SVG
  await selectTool(page, "Westley Krup Skoru");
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
  await expect(page.getByRole("alert").filter({ hasText: "Siyanoz veya bilinç değişikliği mevcut!" })).toBeVisible();
  await expect(page.locator("svg[role='img']").first()).toBeVisible();
  await expect(page.locator(".calc-summary-preview")).toContainText("[UYARI: Siyanoz veya bilinç değişikliği mevcut!");
  await expectNoHorizontalOverflow(page);

  // 4) Araç değişiminde RAM sıfırlama ve hasta verisinin URL'ye yazılmaması
  await selectTool(page, "VYA \\(Costeff");
  await page.getByRole("textbox", { name: /Vücut ağırlığı/ }).fill("12,5");
  await expect(page.locator(".calc-metric-value").first()).toHaveText("0,56");
  expect(page.url()).not.toContain("12,5");
  expect(page.url()).not.toContain("weight");

  await selectTool(page, "İdame Mayi");
  await selectTool(page, "VYA \\(Costeff");
  await expect(page.getByRole("textbox", { name: /Vücut ağırlığı/ })).toHaveValue("");
  await expect(page.getByText("Hesaplama bekleniyor")).toBeVisible();

  // 5) Mayi Kontrolü (SIVI-02): sessiz eksik girdi, visibleWhen, canlı çıktı ve 4.000 mL sert engel
  await selectTool(page, "Mayi Kontrolü");
  await page.getByRole("textbox", { name: /Vücut ağırlığı/ }).fill("10");
  await expect(page.getByText("Mayi bileşenlerini girin.")).toBeVisible();
  await expect(page.locator(".calc-form-stack").getByRole("alert")).toHaveCount(0);

  await page.getByRole("combobox", { name: /Hedef sıvı yöntemi/ }).selectOption("bsa");
  await expect(page.getByRole("textbox", { name: /Günlük sıvı hedefi \(VYA\)/ })).toHaveValue("1500");
  await page.getByRole("combobox", { name: /Hedef sıvı yöntemi/ }).selectOption("holliday_segar");

  await page.getByRole("textbox", { name: /%0,9 NaCl/ }).fill("480");
  await page.getByRole("textbox", { name: /%10 Dekstroz/ }).fill("500");
  await page.getByRole("textbox", { name: /KCl %7,5/ }).fill("20");
  await expect(page.locator(".calc-metrics-grid .calc-metric-card")).toHaveCount(4);
  await expect(page.locator(".calc-summary-preview")).toContainText("Mayi Kontrolü (10 kg, 1.000 mL / 24 sa");
  await expect(page.getByText("41,7 mL/sa (24 sa)")).toBeVisible();
  await expectNoHorizontalOverflow(page);

  await page.locator("summary", { hasText: "Ayrı Verilen Ek Sıvılar" }).click();
  await page.getByRole("textbox", { name: /Ayrı verilen diğer sıvılar/ }).fill("3100");
  await expect(page.locator(".calc-form-stack").getByRole("alert").filter({ hasText: "4.000 mL" })).toBeVisible();
  await expect(page.getByText("Hesaplama bekleniyor")).toBeVisible();

  // 6) Birleşik VYA (GEN-01 → Haycock) ve Pediatrik eGFR (NEF-01 → CKiD U25)
  await selectTool(page, "VYA \\(Costeff");
  await page
    .getByRole("group", { name: /Formül yöntemi/ })
    .locator("label")
    .filter({ hasText: "Haycock" })
    .click();
  await page.getByRole("textbox", { name: /Boy/ }).fill("100");
  await page.getByRole("textbox", { name: /Vücut ağırlığı/ }).fill("16");
  await expect(page.locator(".calc-metric-value").first()).toHaveText("0,67");
  await expectNoHorizontalOverflow(page);

  await selectTool(page, "Pediatrik eGFR");
  await page
    .getByRole("group", { name: /eGFR denklemi/ })
    .locator("label")
    .filter({ hasText: "CKiD U25 (2021)" })
    .click();
  await page
    .getByRole("group", { name: /Cinsiyet/ })
    .locator("label")
    .filter({ hasText: "Erkek" })
    .click();
  await page.getByRole("textbox", { name: /Yaş/ }).fill("15");
  await page.getByRole("textbox", { name: /Boy/ }).fill("170");
  await page.getByRole("textbox", { name: /Serum kreatinin/ }).fill("0,9");
  await expect(page.locator(".calc-metric-value").first()).toHaveText("84,1");
  await page.getByRole("textbox", { name: /Serum sistatin C/ }).fill("1,0");
  await expect(page.locator(".calc-metric-value").first()).toHaveText("85,6");
  await expectNoHorizontalOverflow(page);

  // 7) İdame Mayi (SIVI-01): HBYS-first, KCl mEq/L, 500 mL şişe hazırlama ve zorunlu idrar çıkışı uyarısı
  await selectTool(page, "İdame Mayi");
  await page.getByRole("textbox", { name: /Vücut ağırlığı/ }).fill("15");
  await expect(page.locator(".calc-summary-preview")).toContainText("1.250 mL/24 sa (52,1 mL/sa)");
  await page.getByRole("combobox", { name: /Eklenen potasyum/ }).selectOption("meq_l");
  await page.getByRole("textbox", { name: /Eklenen KCl konsantrasyonu/ }).fill("20");
  await expect(page.locator(".calc-summary-preview")).toContainText("+ %7,5 KCl 25,0 mL");
  await expect(page.locator(".calc-summary-preview")).toContainText("Hazırlama (500 mL şişe):");
  await expect(page.getByRole("status").filter({ hasText: "İdrar çıkışı doğrulaması zorunludur" })).toBeVisible();
  await expectNoHorizontalOverflow(page);

  // 8) Mayi Hesaplama (SIVI-03): ters çözücü, 500 mL şişe satırı ve %3 NaCl uyarısı
  await selectTool(page, "Mayi Hesaplama");
  await page.getByRole("textbox", { name: /Vücut ağırlığı/ }).fill("10");
  await page.getByRole("textbox", { name: /Hedef Glukoz İnfüzyon Hızı \(GİH\)/ }).fill("3,5");
  await expect(page.locator(".calc-summary-preview")).toContainText("Mayi Hesaplama (10 kg, 1.000 mL / 24 sa");
  await expect(page.locator(".calc-summary-preview")).toContainText("Hazırlama (500 mL şişe):");
  await expect(page.getByRole("status").filter({ hasText: "%3 NaCl (hipertonik tuz) kullanıldı" })).toBeVisible();
  await expectNoHorizontalOverflow(page);

  // 9) Tam Kan Sayımı (GEN-05): referans modu ve değerlendirme modu uyarısı
  await selectTool(page, "Tam Kan Sayımı");
  await page
    .getByRole("group", { name: /Cinsiyet/ })
    .locator("label")
    .filter({ hasText: "Erkek" })
    .click();
  await page.getByRole("textbox", { name: /Yaş/ }).fill("16");
  await expect(page.getByText("12,9–16,5").first()).toBeVisible();
  await page.getByRole("textbox", { name: /Hemoglobin \(Hb\)/ }).fill("9");
  await page.getByRole("textbox", { name: /Trombosit \(PLT\)/ }).fill("100");
  await expect(page.getByRole("alert").filter({ hasText: "Anemi + trombositopeni" })).toBeVisible();
  await expectNoHorizontalOverflow(page);

  // 10) Retikülosit Değerlendirme (GEN-06): referans modu ve CRC/RPI hipoproliferatif yanıt
  await selectTool(page, "Retikülosit");
  await page
    .getByRole("group", { name: /Cinsiyet/ })
    .locator("label")
    .filter({ hasText: "Erkek" })
    .click();
  await page.getByRole("textbox", { name: /Yaş/ }).fill("8");
  await expect(page.getByText("0,56–1,85").first()).toBeVisible();
  await page.getByRole("textbox", { name: /Retikülosit \(%\)/ }).fill("1");
  await page.getByRole("textbox", { name: /Hematokrit \(Hct\)/ }).fill("24");
  await expect(page.getByRole("status").filter({ hasText: "hipoproliferatif yanıt" })).toBeVisible();
  await expectNoHorizontalOverflow(page);

  // 11) WBC Sayacı (GEN-07): etkileşimli hücre sayımı, WBC mutlak hesabı, SVG donut ve HBYS özeti
  await selectTool(page, "WBC Sayacı");
  await page.getByRole("button", { name: /Parçalı \(Seg\): 0/ }).click();
  await page.getByRole("button", { name: /Parçalı \(Seg\): 1/ }).click();
  await page.getByRole("button", { name: /Lenf \(Lym\): 0/ }).click();
  await page.getByRole("textbox", { name: /Toplam Lökosit \(WBC\)/ }).fill("12000");
  await expect(page.locator(".calc-donut-svg")).toBeVisible();
  await expect(page.locator(".calc-summary-preview")).toContainText("Periferik Yayma Formülü (N=3, nRBC hariç):");
  await expect(page.locator(".calc-summary-preview")).toContainText("ANC: 8.000 /µL");
  await expectNoHorizontalOverflow(page);

  // 12) Kan Gazı Analizi (GEN-08): Winters kompansasyonu, vektörize Yonca Yaprağı SVG ve HBYS özeti
  await selectTool(page, "Kan Gazı Analizi");
  await page.getByRole("textbox", { name: /^pH/ }).fill("7,26");
  await page.getByRole("textbox", { name: /^pCO₂/ }).fill("26");
  await page.getByRole("textbox", { name: /^HCO₃⁻/ }).fill("11,5");
  await expect(page.locator(".calc-nomogram-svg")).toBeVisible();
  await expect(page.locator(".calc-summary-preview")).toContainText("Metabolik Asidoz Bandı");
  await expectNoHorizontalOverflow(page);
});
