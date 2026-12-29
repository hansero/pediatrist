# `revision_analysis.md` — Bilim Kurulu Hesaplayıcılar Modülü Denetim ve Sadeleştirme Raporu

| Bilgi | Değer |
| :--- | :--- |
| **Proje / Klasör** | `pediatrist-app` |
| **Çalışma Modu** | `analysis` |
| **Oturum Tarihi** | 2026-12-29 |
| **Kurul Kadrosu** | `alan-prof` (Eğitim Sorumlusu Genel Pediatri Profesörü) · `klinisyen-okur` (Genel Pediatrist) · `biyoistatistikci` (Klinik Biyoistatistikçi Hakem) · `yazilimci-doktor` (Yazılımcı Doktor) · `ux-tasarimci` (UX / Klinik Ürün Tasarımcısı) · Moderatör (`coordinator`) |
| **Kapsam** | Hesaplayıcılar modülü (18 aktif araç, 5 kategori, ilgili formüller, referans veriler, parser/OCR, bulut servisleri ve UI bileşenleri) |
| **Ana Ekran Bütçesi** | **Ana Ekran Sade, Klinik Zırh Detay Panelde** (yeni öğe ana ekrana ancak gürültü/ikincil bilgi detaya taşınarak eklenir) |
| **Kilitli Kararlar / Kısıtlar** | Mevcut mimari (`registry` + `CalculatorDefinition` + `Workspace/Catalog/InputForm/OutputPanel/ReferencePanel`) ve 18 araçlık set korunur. Yeni hesaplayıcı önerilmez; yalnızca sadeleştirme ve iyileştirme önerilir. Araç silme/birleştirme fikirleri yalnızca *Bölüm 12 (Kullanıcı Kararı Bekleyen)* altında not edilmiştir. |
| **Salt-Okunur Doğrulama** | Kurul oturumu boyunca hiçbir proje dosyası değiştirilmedi (`git status --porcelain` kontrolünde yalnızca bu rapor eklendi). Salt-okunur test: `npx vitest run tests/unit/pediatrics --reporter=dot` → **12 test dosyası, 134/134 geçti** (10,57 sn). `functions/test/calculators.test.ts` bağımsız `test` script'i bulunmadığı için çalıştırılmadı (Firebase emülatörlü `npm run test:functions`). `e2e/` ve `test-results/` altında mevcut `.png` ekran görüntüsü bulunmadı. |

---

## 1. 3-Kriter Hazırlık Karnesi ve Genel Karar

| Temel Kriter | Durum | Açık `P0` Sayısı | Açık `P1` Sayısı | Kısa Gerekçe |
| :--- | :---: | :---: | :---: | :--- |
| **Mükemmel İç Tutarlılık** *(Taban)* | **Bloker Var** | 5 | 2 | AAP 2017, Tezcan 1996 ve Garcia-Prat 2019 tablolarında yanlış sınıflamaya yol açan somut veri hataları; `SIVI-02` dekstroz MW çelişkisi; eski spesifikasyon/yorum/test başlığı ve kopya sabitler (`A-P0-04..06, 08, 09`). |
| **Bilimsel Savunulabilirlik** | **Bloker Var** | 4 | 9 | KVKK `europe-west1` ↔ `global` beyan uyumsuzluğu, dikey görselde karartma kutusu kayması, Vertex sanitizer `Number(null/""/false) → 0` zorlaması ve birimsiz kan gazı değerlerinin sessiz `kPa`/`mmol/L` dönüşümü (`A-P0-01..03, 07`). |
| **Bilimsel Sadelik – Okunabilirlik** | **Koşullu Geçer** | 0 | 3 | Açık P0 yok; ancak 19–26 alanlı formlarda katlanır bölüm eksikliği, çıktı panelinde HBYS `<pre>` kutusunun ana metriklerin üstünde durması, üst chrome yoğunluğu ve geniş kod tekrarı sadeleştirme gerektiriyor (`A-P1-03, 11, 13`). |

- **Genel Karar:** **`Bloker Var — Revizyon Gerekli`**
- **Tek Cümlelik Ana Mesaj Değerlendirmesi:** Çekirdek istemci mimarisi (RAM-only çalışma, sıfır kalıcı depolama/log sızıntısı, 5 bölümlü `CalculatorReferencePanel` eğitim tasarımı ve 134/134 geçen birim test) sağlam bir temel sunuyor; ancak bulut görsel okuma/KVKK hattı, 3 referans veri tablosu ve birimsiz kan gazı çıkarımındaki **9 P0 bloker** kapatılmadan güvenli canlı kullanım onaylanamaz.

---

### Üç Perspektiften Özet Tablo (Teknik / Medikal / Kullanıcı)

| Perspektif | Güçlü Yönler | En Kritik Bulgular (ID) | Öncelikli İyileştirme Yönü |
| :--- | :--- | :--- | :--- |
| **Teknik** *(Mimari, Kod, KVKK, Test)* | RAM-only tasarım; `localStorage`/`sessionStorage`/`IndexedDB`/`console.*`/`fetch` sıfır kullanım; `deidentificationConfirmed: z.literal(true)`; CKiD U25 ve Schwartz formülleri doğru. | `A-P0-01` (`vertexLocation` beyanı ↔ `global`), `A-P0-02` (dikey görselde karartma kayması), `A-P0-03` (`Number(null/""/false) → 0`), `A-P0-09` (kopya sabitler ve güncel olmayan doküman), `A-P1-09` (parser kenar hataları & URL sızıntısı), `A-P1-13` (kod tekrarı & ölü kod), `A-P2-04` (eksik testler). | Ortak sabit ve bileşen katmanları (`fluidShared.ts`, `LabQuickImportPanel.tsx`, `vertexVisionClient.ts`), strict şema/sanitizer ve eksik birim testlerinin kapatılması. |
| **Medikal** *(Tıbbi Doğruluk, Güvenlik, Kılavuz Uyumu)* | PALS 2025, AAP 2018 IV, KDIGO 2024, CKiD U25, Kaliphos stokiyometrisi, CALIPER 2020, Westley kırmızı bayrak ve pGKS güncel; yorum dili aşırı iddiadan uzak. | `A-P0-04` (AAP 17y kız P5 boy), `A-P0-05` (Tezcan 15–16y IgG `sd3High < sd2High`), `A-P0-06` (Garcia-Prat 13 satır `0–0 /µL` / med dışarıda), `A-P0-07` (birimsiz kan gazı sessiz çevrim), `A-P0-08` (dekstroz MW 198,17 vs 180,16), `A-P1-05` (CBG `pO₂`, VBG, ISPAD `HCO₃⁻ < 18`), `A-P1-06` (`%3 NaCl` varsayılanı ve 3 sıvı aracı uyarı uyumu), `A-P1-14` (WHO 2024 anemi eşiği). | Referans verilerde matematiksel invariant testleri, güvenli varsayılan (`na09_only`), kan gazında 3 ondalık `pH` / 2 ondalık `laktat` ve kılavuz notlarının detay panele alınması. |
| **Kullanıcı** *(Nöbet Akışı, UX, Erişilebilirlik, Sadelik)* | Hızlı katalog/favoriler; `WbcCounterInputPanel` Numpad + ses/titreşim + nRBC; `CalculatorReferencePanel` asistan eğitiminde çok öğretici. | `A-P1-02` (kritik uyarının gömülmesi / uyarı yorgunluğu), `A-P1-03` (HBYS `<pre>` kutusunun metrik üstünde olması, `SIVI-02` metrik kartı eksiği), `A-P1-04` (`keepMounted` eski hasta verisi + kapalı OCR sürtünmesi), `A-P1-10` (≥44 px dokunma hedefleri, WBC `✎` mis-tap, 1,30:1 kenar kontrastı, nomogram rengi, odak kaybı), `A-P1-11` (4–5 chrome katmanı ve 19–26 açık alan), `A-P1-12` (15 tanımsız `.field-hint`). | **Ana Ekran Sade, Klinik Zırh Detay Panelde**: tek çıktı şablonu, `critical → warning` üstte + katlanır `"Klinik notlar (N)"`, opsiyonel form gruplarının katlanır başlaması, erişilebilirlik ve token temizliği. |

---

## 2. Yönetici Özeti ve Ana Konsensus Kararları

- **27 kararın tamamı 5/5 nitelikli konsensusla** (4 aynı yönlü koşullu kabul notuyla birlikte) onaylanmıştır; reddedilen öneri sayısı 3'tür (Bölüm 11).
- **9 P0 Bloker (7'si Kanıtlı Kırmızı Bayrak):** 4'ü doğrudan klinik güvenlik / KVKK hattında (`A-P0-01`, `A-P0-02`, `A-P0-03`, `A-P0-07`), 3'ü referans veri tablolarında yanlış sınıflamaya yol açan somut sayısal hatalarda (`A-P0-04`, `A-P0-05`, `A-P0-06`), 2'si iç tutarlılık ve spesifikasyon senkronunda (`A-P0-08`, `A-P0-09`) yer almaktadır.
- **Tur 2'de tam uzlaşı sağlanan 6 stratejik karar:**
  1. `pH` tüm yüzeylerde **3 ondalık**, `laktat` **2 ondalık** olarak standartlaştırılır (`A-P1-01`).
  2. `SIVI-03` (`fluidCalculator`) varsayılan Na kaynağı servis güvenliği için yüksek riskli `%3 NaCl` (`na3_primary`) yerine **`na09_only` (%0,9 NaCl)** yapılır (`A-P1-06`).
  3. `CalculatorOutputPanel` 18 araçta tek düzenli şablona geçirilir: `Uyarılar [critical → warning] → Birincil Metrik & Yorum → Görsel → HBYS <pre> → Tablolar` (+ başlıkta kompakt `"Özeti kopyala"` düğmesi, `A-P1-03`).
  4. **Altın Kural uygulanır:** `critical` uyarılar asla katlanmaz; tüm `info` notları katlanır `"Klinik notlar (N)"` altına alınır; uzun formlarda (`GEN-05`, `GEN-08`, `SIVI-02`, `SIVI-03`) isteğe bağlı alan grupları varsayılan katlanır açılır (`A-P1-02`, `A-P1-11`).
  5. Birimsiz kan gazı çıkarımı hem yerel parser'da hem Vertex sunucu servisinde birlikte **P0** olarak kapatılır (`A-P0-07`).
  6. `SIVI-02` dekstroz molekül ağırlığı çelişkisi (`198,17` vs `180,16`) **P0** iç tutarlılık maddesi olarak tekilleştirilir (`A-P0-08`).
- **Mevcut mimari ve 18 hesaplayıcılık set eksiksiz korunmuştur.** Hiçbir yeni hesaplayıcı eklenmemiştir.

---

## 3. P0 — Zorunlu Blokerler (İç Tutarlılık, Kanıtlı Kırmızı Bayraklar ve Kritik Güvenlik)

> Açık tek bir `P0` maddesi canlıya geçişi engeller. Tüm `[Tutarlılık]` hataları ve *Kanıtlı Kırmızı Bayraklar (`KB`)* bu bölümde yer alır.

| ID | Kriter Etiketi | Kaynak / Kanıt (Dosya:Satır, `#seq`) | Kırmızı Bayrak? | Sorun ve Neden Bloker Olduğu | Konsensus Oyu | Alınan Karar / Eylem |
| :--- | :--- | :--- | :---: | :--- | :---: | :--- |
| `A-P0-01` | `[Savunulabilirlik]` | `functions/src/config.ts:53`, `cbcImportService.ts:266`, `bloodGasImportService.ts:264`, `shared/schemas.ts:257,278`, `LabImageCropper.tsx:419`, `CbcQuickImportPanel.tsx:90,219,323,344`, `BloodGasQuickImportPanel.tsx:86,215,319,340` (`#8`) | **Evet (`KB`)** | Varsayılan Vertex AI uç noktası `"global"` iken hekimin yasal onay kutusu ve UI rozetleri sabit `"europe-west1"` beyan ediyor. | `5/5 (KB)` | Yanıt şemalarına `vertexLocation` eklenir; UI onay metni gerçek uç noktayı gösterir (kurumsal AB dışı onay yoksa `global` varsayılanı kapalı tutulur). |
| `A-P0-02` | `[Savunulabilirlik]` | `src/components/calculators/LabImageCropper.tsx:96–103`, `src/styles/ui.css:2857–2881` (`#8`) | **Evet (`KB`)** | Uzun/dikey fişlerde `max-block-size: 26rem; object-fit: contain` letterbox oluşturduğundan koordinatlar kayıyor; karartılan hasta adı/TCKN açıkta kalabilir. | `5/5 (KB)` | Koordinat/overlay kutuları gerçek çizilmiş `<img>` dikdörtgenine bağlanır + dikey/yatay regresyon testi eklenir. |
| `A-P0-03` | `[Savunulabilirlik]` | `functions/src/cbcImportService.ts:153`, `functions/src/bloodGasImportService.ts:150` (`#8`) | **Evet (`KB`)** | `Number(raw.value)` dönüşümü `null`, `""` ve `false` değerlerini sessizce `0` yapıyor; sahte `0` değeri onay tablosuna düşebiliyor. | `5/5 (KB)` | Strict `typeof raw.value === "number" && Number.isFinite(raw.value)` kontrolü (+ birim testi) uygulanır. |
| `A-P0-04` | `[Tutarlılık]` | `src/lib/pediatrics/data/aapBp2017.ts:360` (`#11`) | **Evet (`KB`)** | 17 yaş kız P5 boy değeri `154.4` cm girilmiş (AAP 2017 Tablo 5 değeri **`152,4` cm / 60,0 inç**). `153,5 cm` hasta yanlışlıkla `below_p5` oluyor. | `5/5 (KB)` | Birincil kaynak teyidiyle `154.4 → 152.4` düzeltilir + tüm yaş/cinsiyet monotonluk testi eklenir. |
| `A-P0-05` | `[Tutarlılık]` | `src/lib/pediatrics/data/immunoglobulinsData.ts:689`, `formulas/immunoglobulins.ts:104–118` (`#10`, `#11`) | **Evet (`KB`)** | Tezcan (1996) 15–16 yaş IgG `sd3High (2165) < sd2High (2197)` (`erratumNote` yok). `IgG = 2180` değeri `±2 SD` içinde iken `"> +3 SD"` olarak sınıflanıyor. | `5/5 (KB)` | Birincil baskıyla doğrulanana dek `erratumNote` eklenip `> +3 SD` sınıflaması kapatılır + `sd3Low ≤ sd2Low < sd2High ≤ sd3High` invariant testi eklenir. |
| `A-P0-06` | `[Tutarlılık]` | `src/lib/pediatrics/data/lymphocyteSubsetsData.ts:1723–1737, 1764–1779, 1894, 1937, 1952, 1979–1994` (`#10`, `#11`) | **Evet (`KB`)** | Garcia-Prat (2019) işaretsiz 13 satırda tek ondalık yuvarlama nedeniyle `0–0 /µL` veya medyanı dışarıda bırakan aralıklar (`Treg=20 → Yüksek`, `Th17=70 → Düşük`). | `5/5 (KB)` | 13 satıra `erratumInvalidRange: true` + `"<100/µL yuvarlama belirsizliği"` açıklaması eklenip otomatik sınıflama kapatılır + bütünlük testi eklenir. |
| `A-P0-07` | `[Savunulabilirlik]` | `src/lib/pediatrics/parsers/bloodGasTextParser.ts:289–303`, `functions/src/bloodGasImportService.ts:51–103` (`#8`, `#11`, `#15`, `#16`) | **Evet (`KB`)** | Birimsiz `pCO₂≤14 → kPa`, `pO₂≤20 → kPa`, `glukoz<30 → mmol/L`, `laktat`/`iCa` sessiz dönüşümü klinik değeri tersine çevirebilir (`pCO₂ 12 → 90 mmHg`, `Glukoz 25 → 450 mg/dL`). | `5/5 (KB)` | Sessiz dönüşüm kaldırılır; ortak kural ile `unitId: undefined`, `unitInferred: true`, `selected: false` ve `"Birim seçin"` zorunluluğu getirilir. |
| `A-P0-08` | `[Tutarlılık]` | `src/lib/pediatrics/formulas/fluidCheck.ts:9,297`, `tools/fluidCheck.ts:459`, `formulas/fluids.ts:14` (`#10`, `#11`, `#15`, `#16`, `#17`) | Hayır | `fluidCheck` tüm stoklarda monohidrat (`198,17`) kullanırken kendi referansı (`PRO-FLEKS %5 D`) "susuz 50 g/L" diyor; `%11 D + %0,9 NaCl` sınırında 900 mOsm/L periferik/santral kararı tersine dönebilir (~%9–10 fark). | `5/5` *(Koşullu: `#21`)* | Tek kaynak `formulas/fluids.ts` altında muhafazakâr **susuz `180,16`** veya stok bazlı `dextroseForm` KÜB eşlemesi ile `SIVI-01/02/03` hizalanır; `docs/calculation_module_plan.md:815` güncellenir *(bkz. Bölüm 10 & 12)*. |
| `A-P0-09` | `[Tutarlılık]` | `docs/calculation_module_plan.md:55–57,143,183`, `functions/src/calculatorsService.ts:7`, `tests/unit/pediatrics/tools.test.ts:22`, 3 yerde kopya kan gazı dönüşüm sabiti (`#8`, `#10`) | Hayır | Spesifikasyon hâlâ "9 aktif araç / 4 kategori", yorum "formül motoru yok", test başlığı "17 atomik araç" diyor; dönüşüm sabitleri 3 dosyada kopya. | `5/5` | Dönüşüm sabitleri `functions/src/shared/constants.ts` altına tekilleştirilir; doküman (18 araç / 5 kategori), yorum ve test başlığı güncellenir. |

---

## 4. P1 — Güçlü İyileştirmeler (Ana Ekran vs. Detay Panel Yerleşimiyle)

| ID | Kriter Etiketi | Önerilen İyileştirme | Yerleşim | Anti-Bloat Bütçe Etkisi | Konsensus Oyu |
| :--- | :--- | :--- | :---: | :--- | :---: |
| `A-P1-01` | `[Tutarlılık]` | `pH` tüm yüzeylerde **3 ondalık**, `laktat` tüm yüzeylerde **2 ondalık** standartlaştırılsın; kan gazı `summaryLine` içine girilen `K⁺/Na⁺/iCa/COHb/MetHb/pO₂/sO₂` kısa biçimde eklensin (`bloodGasAnalysis.ts:489,521,807,809,963–982`; `#9`, `#10`, `#11`). | Ana Ekran / Kod | Korunur (tutarsız yuvarlama kalkar). | `5/5` |
| `A-P1-02` | `[Savunulabilirlik]` | `CalculatorOutputPanel` uyarıları `critical → warning → info` sıralansın; `critical` asla katlanmaz, tüm `info` notları katlanır `"Klinik notlar (N)"` altına alınır (`#9`, `#13`, `#14`, `#15`, `#17`). | Ana Ekran / Detay Panel / Kod | **Ana Ekran Sadeleşir** (`info` gürültüsü detaya taşınır). | `5/5` |
| `A-P1-03` | `[Sadelik]` | 18 araçta tek çıktı düzeni: `Uyarılar → Birincil Metrik & Yorum → Görsel → HBYS <pre> → Tablolar` (+ başlıkta kompakt `"Özeti kopyala"`). `CalculatorsWorkspace.test.tsx`'teki 4 sıra testi güncellenir; masaüstü `sticky` panelde `max-height` + `overflow-y: auto` (`#7`, `#9`, `#13`, `#14`, `#16`, `#23`). | Ana Ekran / Kod / Test | **Ana Ekran Sadeleşir** (karar metrikleri `<pre>` üstüne çıkar). | `5/5` *(Koşullu: `#23`)* |
| `A-P1-04` | `[Savunulabilirlik]` | `Hızlı Aktar` `keepMounted` RAM temizliği: `onApply` ve `Girdileri temizle` sonrası `importResetKey` ile eski metin, onay tablosu ve kırpma URL'i sıfırlansın; bulut OCR kapalıyken `Metin yapıştır` kartı ilk sıraya alınsın (`#9`). | Ana Ekran / Kod | **Ana Ekran Sadeleşir** (kapalı OCR kutusu geriye alınır). | `5/5` |
| `A-P1-05` | `[Savunulabilirlik]` | `bloodGas.ts:47–57,394`: CBG `pO₂/sO₂` otomatik `Düşük/Yüksek` yargısı `"Güvenilir değil"` ile kapatılsın; VBG/CBG kompansasyon alt etiketine `"(ABG eşiği)"` eklensin (uyumsuzlukta `warning`); ISPAD 2022/2024 `dkaPattern` eşiği **`HCO₃⁻ < 18`** olarak güncellensin (`#10`, `#11`, `#15`). | Ana Ekran / Detay Panel / Kod / Test | Takas: yanlış alarm yerine kısa bağlam etiketi. | `5/5` |
| `A-P1-06` | `[Savunulabilirlik]` | `SIVI-03` varsayılan Na kaynağı `na09_only` (%0,9 NaCl) yapılsın; `SIVI-01/02/03` güvenlik uyarıları (santral, idrar çıkışı, `>2.400 mL/gün`, `Na > 154`), `hardMax` sınırları (`5.000/300`) ve `SIVI-02` özet metrik kartı + HBYS cümlesi + `SIVI-01` ek KCl `Na` bilgisi hizalansın (`#9`, `#10`, `#11`, `#19`). | Ana Ekran / Kod / Test | Takas: `SIVI-02`'ye 4 özet kart eklenir; HBYS `<pre>` alta iner. | `5/5` *(Koşullu: `#19`)* |
| `A-P1-07` | `[Savunulabilirlik]` | `NEF-03` (`pediatricBp.ts:34`) yaş üst sınırı `<18` olarak `GEN-04` ile hizalansın; `GEN-04` (`vitalSigns.ts:276`) çift eğik çizgili KB metriği iki satır/karta ayrılsın; `≥13 yaş` tabloda `130/80 (sabit)` öne alınsın (`#10`, `#11`). | Ana Ekran / Kod / Test | Korunur (daha okunaklı metrik ayrımı). | `5/5` |
| `A-P1-08` | `[Savunulabilirlik]` | `İMM-01`: `summaryLine`'a `rangeBasisLabel` (`Min–Maks` / `%95 GA`) + `mg/dL` eklensin; `<20 mg/dL` için 2 ondalık hizalansın; `%95 GA` seçici etiketine `"(bireysel önerilmez)"` eklensin. `NEF-01/02` `<2 yaş` uyarısına `includeInCopy: true` (`#9`, `#10`, `#11`). | Ana Ekran / Kod | Korunur (kısa bağlam etiketi). | `5/5` |
| `A-P1-09` | `[Savunulabilirlik]` | `bloodGasTextParser.ts` kenar hataları (`BE - 5,4`, birim içeren parantez temizliği, `HCO3-(P,st)` dışlama, TR `\byaş\b`), parser/sunucu kesin üst sınırı (`1.25×`/`1.5×` gevşekliğinin kaldırılması) ve `LabImageCropper.tsx:81–86` Object URL sızıntısı düzeltilsin (`#8`). | Kod / Test | Görünür karmaşıklık artmaz. | `5/5` |
| `A-P1-10` | `[Savunulabilirlik]` | UX/Erişilebilirlik paketi: `pointer: coarse` ≥44 px hedefler (`.wbc-dir-btn`, `.wbc-mode-btn`, `.calc-import-checkbox`, `.wbc-cell-edit-btn` mis-tap çözümü), WCAG 1.4.11 `--border-strong` (≥3:1) + `contrast.test.ts` genişletmesi, nomogram ölü koşulu + şekil/renk ayrımı, araç değişiminde `<h2>` odak taşıma, segmented `aria-invalid` (`#7`). | Ana Ekran / Kod / Test | Korunur (görsel hiyerarşi ve güvenlik güçlenir). | `5/5` |
| `A-P1-11` | `[Sadelik]` | Üst chrome sıkıştırma + `InputFieldGroup` `collapsible` (opsiyonel gruplar `GEN-05`, `GEN-08`, `SIVI-02`, `SIVI-03` için varsayılan kapalı), `SIVI-02` `otherK*` alanlarının `otherFluids` altına taşınması, `fluidCalculator.ts` grup başlıkları, protokol notu banner'ının Referans sekme rozetine alınması, import gizlilik uyarısının tek cümle + `<details>` yapılması (`#7`, `#9`). | Ana Ekran / Detay Panel / Kod | **Ana Ekran Belirgin Sadeleşir** (ilk girdi alanı görünürlüğü artar). | `5/5` |
| `A-P1-12` | `[Tutarlılık]` | Tasarım sistemi temizliği: 15 tanımsız `.field-hint` → `.ui-field-hint`, durum dışı `StatusChip tone="info"` → nötr, import panellerinde `form-select`/`form-textarea`, hardcoded CSS değerlerinin token'a bağlanması (`#7`). | Kod | **Ana Ekran Sadeleşir** (ikincil ipuçları sessizleşir). | `5/5` |
| `A-P1-13` | `[Sadelik]` | Ölü kod temizliği (`neonatal.ts`, `dehydrationDeficit`, kullanılmayan 3 `units.ts` yardımcısı) ve tekrar eden kodun çıkarılması (`fluidShared.ts`, `LabQuickImportPanel.tsx`, `vertexVisionClient.ts`, ortak kan gazı sabitleri; `#7`, `#8`, `#20`). | Kod / Test | Kod tabanı ciddi biçimde sadeleşir *(bkz. Bölüm 10 `#20`)*. | `5/5` *(Koşullu: `#20`)* |
| `A-P1-14` | `[Savunulabilirlik]` | WHO 2024 anemi eşiği (6–23 ay `<10,5 g/dL`, 24–59 ay `<11,0 g/dL`) Detay Panel / Referans notuna; yalnızca 6–23 ay ve Hb `10,5–10,9` aralığında tek satır `info` notu (`#10`, `#11`, `#17`). | Detay Panel / Kod | Takas: yalnızca sınır vakada tek satır not. | `5/5` |

---

## 5. P2 — İsteğe Bağlı İyileştirmeler

| ID | Kriter Etiketi | Öneri | Yerleşim | Konsensus Oyu |
| :--- | :--- | :--- | :---: | :---: |
| `A-P2-01` | `[Tutarlılık]` | Türkçe terminoloji/birim standardizasyonu: `mL`, `mEq/kg/gün`, `adölesan`/`adolesan`, `×10⁹/L`, `Solunum hızı (SS)`, `Örnek/muayene tarihi`, `"tam sayıya aşağı yuvarlanır"` (`Math.floor` jargonunun kaldırılması; `#9`). | Kod / Doküman | `5/5` |
| `A-P2-02` | `[Sadelik]` | Metodolojik/eğitim Detay Panel notları: `SIVI-02` `%22,5` eşiği, yenidoğan SS `30–60 vs 30–53`, `I/T ≥ 0,20` yenidoğan kapsamı, `ALPS` (Oliveira 2010) / leaky SCID, `RPI` Hillman basamak sıçraması, `Westley`/`pGKS` kesim noktası SVG etiketleri, `CKiD U25` dinamik 3 ondalıklı metre (`1,354 m`), `WBC` `Math.floor` `−1/µL` notu, `calculateCalendarAge` ay sonu kenetlenmesi, `roundAdditiveMl < 0,1 mL` tetiklendiğinde koşullu `warning`, VYA 3. ondalık `sublabel`ının Detay'a taşınması (`#10`, `#11`, `#22`). | Detay Panel / Ana Ekran *(tetiklenen)* | `5/5` *(Koşullu: `#22`)* |
| `A-P2-03` | `[Sadelik]` | Katalog varsayılanı (`vital_signs` / `iv_maintenance_fluid`), >6 alanlı formlarda temizleme onayı/geri al toast'ı, `schwartz_egfr` yaş birimine `gün` opsiyonu, `WBC` klavye kısayol ipucu / kısa mod etiketleri / tıklanabilir `50/100/200` halkaları + halka `✓`/dış bağlantı `sr-only` ipucu + `validate.ts:43` `integerOnly` dokümantasyonu (`#7`, `#8`, `#9`). | Ana Ekran / Kod | `5/5` |
| `A-P2-04` | `[Test]` | Eksik birim testlerin kapatılması: `LabImageCropper.test.tsx`, `labLocalExtractor.test.ts`, `QuickImportPanels.test.tsx`, `CalculatorVisuals.test.tsx` + `bloodGasTextParser`, `cbcCloudImport`, `bloodGasCloudImport` kenar vakaları (`#8`). | Test | `5/5` |

---

## 6. Yazılımcı Doktor — Uygulanabilir Teknik Spesifikasyonlar ve Doğrulama Testleri

> Kaynak: `yazilimci-doktor` (#25). Uygulama kullanıcı onayından sonra yapılır.

### A. Zorunlu P0 Uygulama Paketi

#### `A-P0-01` — KVKK `vertexLocation` Uyumu
- **Hedef Dosya(lar) / Fonksiyon(lar):** `functions/src/shared/schemas.ts:257,278` (`ExtractCbcFromImageResponse`, `ExtractBloodGasFromImageResponse`), `functions/src/shared/constants.ts`, `functions/src/cbcImportService.ts:22,28,266,399,412`, `functions/src/bloodGasImportService.ts:264`, `src/components/calculators/LabImageCropper.tsx:419`, `CbcQuickImportPanel.tsx:90,219,323,344`, `BloodGasQuickImportPanel.tsx:86,215,319,340`, `src/lib/auth/types.ts`.
- **Kesin Değişiklik / Mantık:** Yanıt şemalarına `vertexLocation: z.string().min(1).max(40)` ekle; servis dönüşlerinde gerçek `location` değerini geçir; eski `"europe-west1 Vertex AI"` yorumlarını düzelt. İstek öncesi onay kutusunda (`LabImageCropper.tsx:419`) sabit `europe-west1` yerine `vertexLocation` prop'unu (yapılandırılmışsa `"europe-west1"`, yoksa `"global (AB dışı yönlendirme olabilir)"`) göster; AB dışı aktarım onayı yoksa `global` varsayılanını kapalı tut (`enableCloud*Import` kapısı).
- **Etkilenen Çıktı ve Dokümanlar:** `tests/unit/pediatrics/cbcCloudImport.test.ts`, `bloodGasCloudImport.test.ts`, `functions/test/calculators.test.ts`, `docs/cbc_cloud_import_kvkk.md`, `docs/blood_gas_cloud_import_kvkk.md`.
- **Kabul ve Doğrulama Testi:** `vertexLocation: "global"` ve `"europe-west1"` yanıtlarının şemadan geçtiği; UI onay metninin gerçek konumla eşleştiği test edilir.
- **KVKK Kontrolü:** Aydınlatma/onay metni ile gerçek veri akışı 1-1 eşleşir; kalıcı depolama 0 bayt kalır.

#### `A-P0-02` — `LabImageCropper` Dikey Görsel Koordinat Hizalaması
- **Hedef Dosya(lar) / Fonksiyon(lar):** `src/components/calculators/LabImageCropper.tsx:96–103` (`getRelativePoint` + overlay katmanları), `src/styles/ui.css:2857–2881` (`.calc-cropper-stage`, `.calc-cropper-img`).
- **Kesin Değişiklik / Mantık:** `.calc-cropper-stage` kapsayıcısını `object-fit: contain` boşluğunu dışarıda bırakacak şekilde `width: fit-content; max-width: 100%; margin-inline: auto;` ile sarıp `.calc-cropper-img` üzerinde `inline-size: auto; max-inline-size: 100%; max-block-size: 26rem;` kullan (alternatif: `imgRef.current.getBoundingClientRect()` üzerinden `contentBox` hesapla ve overlay katmanlarını o kutuya hizala).
- **Etkilenen Test:** Yeni `tests/unit/pediatrics/LabImageCropper.test.tsx`.
- **Kabul ve Doğrulama Testi:** Dikey (`400×1200`) ve yatay (`1200×400`) mock görsellerde `(0.1, 0.2, 0.3, 0.1)` karartma kutusunun `cropAndStripImageToBase64` çıktısında tam beklenen piksel bölgesini `#000000` yaptığı doğrulanır.
- **KVKK Kontrolü:** Hasta adı/TCKN karartma kutusunun kayıp kimlik ifşa etme riski kapanır.

#### `A-P0-03` — Vertex Sanitizer Strict Sayı Kontrolü
- **Hedef Dosya(lar) / Fonksiyon(lar):** `functions/src/cbcImportService.ts:153` (`sanitizeExtractedCbcItems`), `functions/src/bloodGasImportService.ts:150` (`sanitizeExtractedBloodGasItems`).
- **Kesin Değişiklik / Mantık:** `const numericVal = typeof raw.value === "number" ? raw.value : Number(raw.value);` yerine `if (typeof raw.value !== "number" || !Number.isFinite(raw.value)) continue;` uygula (string gerekiyorsa önce `/^[+-]?(?:\d+(?:[.,]\d+)?)$/` ile doğrula).
- **Etkilenen Test:** `tests/unit/pediatrics/cbcCloudImport.test.ts`, `tests/unit/pediatrics/bloodGasCloudImport.test.ts`.
- **Kabul ve Doğrulama Testi:** `value: null`, `""`, `"   "`, `false`, `true`, `NaN`, `Infinity` girdilerinin tümü elenir; `0` yalnızca gerçek sayısal `0` ise kabul edilir.
- **KVKK / Güvenlik Kontrolü:** Sahte `0` değerlerinin onay tablosuna düşmesi önlenir.

#### `A-P0-04` — `aapBp2017.ts` 17 Yaş Kız P5 Boy Hatası
- **Hedef Dosya:** `src/lib/pediatrics/data/aapBp2017.ts:360`.
- **Kesin Değişiklik:** `heightCm: [154.4, ...]` → `heightCm: [152.4, ...]` (uygulama öncesi birincil AAP 2017 Tablo 5 baskısıyla teyit edilmelidir).
- **Kabul ve Doğrulama Testi:** `tests/unit/pediatrics/formulas.test.ts` içinde `{ sex: "female", ageYears: 17, heightCm: 153.5 }` için `below_p5` dönmediği ve P5–P10 arası sınıflandığı; tüm yaş/cinsiyet tablolarında monoton artan P5–P95 kontrolü.
- **KVKK Kontrolü:** Statik referans verisi; etki yok.

#### `A-P0-05` — Tezcan (1996) 15–16 Yaş IgG `sd3High` Tersliği
- **Hedef Dosya(lar) / Fonksiyon(lar):** `src/lib/pediatrics/data/immunoglobulinsData.ts:689`, `src/lib/pediatrics/formulas/immunoglobulins.ts:104–118` (`classifyAgainstBounds`).
- **Kesin Değişiklik:** Birincil baskıyla `sd3High` doğrulanana dek satıra `erratumNote` ekle ve `sd3High` (`2165 < 2197`) sınırını `severe_high` sınıflamasından çıkar (`sd3High: undefined` veya `erratumInvalidUpperSd3: true`).
- **Kabul ve Doğrulama Testi:** `tests/unit/pediatrics/immunology.test.ts` içinde `igg = 2180` (`15.5 yaş`, `tezcan_1996`) `normal` döner; tüm `immunoglobulinsData` satırlarında `sd3Low ≤ sd2Low < sd2High ≤ sd3High` invariant testi geçer.
- **KVKK Kontrolü:** Etki yok.

#### `A-P0-06` — Garcia-Prat (2019) 13 İşaretsiz Yuvarlama/Çökmüş Satır
- **Hedef Dosya:** `src/lib/pediatrics/data/lymphocyteSubsetsData.ts:1723–1737, 1764–1779, 1894, 1937, 1952, 1979–1994`.
- **Kesin Değişiklik:** `low === 0 && high === 0` veya `med < low || med > high` olan 13 satıra `erratumInvalidRange: true` ve `"<100/µL tek ondalık yuvarlama belirsizliği"` açıklaması ekle; otomatik `Düşük`/`Yüksek` sınıflamasını devre dışı bırak.
- **Kabul ve Doğrulama Testi:** `tests/unit/pediatrics/immunology.test.ts` içinde `g_treg_abs` (`med: 20`) ve `g_th17_abs` (`med: 70/80`) için anormal bayrak üretilmez; tüm alt grup veri setinde işaretsiz `low === high` veya `med` dışarıda ihlali `0` olur.
- **KVKK Kontrolü:** Etki yok.

#### `A-P0-07` — Birimsiz Kan Gazı Değer Çıkarımı
- **Hedef Dosya(lar) / Fonksiyon(lar):** `functions/src/shared/constants.ts` (veya yeni `functions/src/shared/bloodGasUnits.ts`), `src/lib/pediatrics/parsers/bloodGasTextParser.ts:289–303` (`inferUnit`), `functions/src/bloodGasImportService.ts:51–103` (`PARAM_RULES`), `src/components/calculators/BloodGasQuickImportPanel.tsx` (onay satırı).
- **Kesin Değişiklik:** `pco2`, `po2`, `glucose`, `lactate`, `ica` için sessiz `kPa`/`mmol/L`/`mg/dL` dönüşümünü kaldır; birim açıkça yoksa `unitId: undefined`, `unitInferred: true`, onay tablosunda varsayılan `selected: false` ve `"Birim seçin"` zorunluluğu (birim seçilmeden `Onayla ve Aktar` engellenir) uygula.
- **Kabul ve Doğrulama Testi:** `tests/unit/pediatrics/bloodGasTextParser.test.ts` ve `bloodGasCloudImport.test.ts` içinde birimsiz `"pCO2 12"`, `"pO2 18"`, `"Glukoz 25"`, `"Laktat 10"`, `"iCa 2,5"` satırları sessiz dönüşüm almaz ve `selected: false` + `"Birim seçin"` durumuyla gelir.
- **KVKK Kontrolü:** Yalnızca istemci RAM / izinli sayısal şema.

#### `A-P0-08` — `SIVI-02` Dekstroz MW İç Tutarlılığı
- **Hedef Dosya(lar) / Fonksiyon(lar):** `src/lib/pediatrics/formulas/fluids.ts:14`, `src/lib/pediatrics/formulas/fluidCheck.ts:9,297`, `src/lib/pediatrics/tools/fluidCheck.ts:459`.
- **Kesin Değişiklik:** `DEXTROSE_ANHYDROUS_MW = 180.16` ve `DEXTROSE_MONOHYDRATE_MW = 198.17` sabitlerini tek kaynakta (`formulas/fluids.ts`) tanımla; `fluidCheck` ozmolarite hesabını kullanıcı kararına uygun olarak **muhafazakâr susuz `180.16`** (veya stok başına açık `dextroseForm` KÜB eşlemesi) ile hizala; `tools/fluidCheck.ts:459` `PRO-FLEKS` açıklaması ve `SIVI-01/02/03` varsayımlarını eşitle.
- **Etkilenen Test/Doküman:** `tests/unit/pediatrics/formulas.test.ts`, `docs/calculation_module_plan.md:815`.
- **Kabul ve Doğrulama Testi:** `%5 D` tek başına ~`277,5 mOsm/L` (susuz) veya açık KÜB formuna göre deterministik sonuç verir; `SIVI-02` ve `SIVI-03` aynı girdide birebir aynı ozmolariteyi üretir.
- **KVKK Kontrolü:** Etki yok.

#### `A-P0-09` — Doküman, Yorum, Test Başlığı ve Dönüşüm Sabiti Tekilleştirme
- **Hedef Dosya(lar):** `functions/src/shared/constants.ts` (`BLOOD_GAS_UNIT_FACTORS`), `src/lib/pediatrics/tools/bloodGasAnalysis.ts:22–25`, `src/lib/pediatrics/parsers/bloodGasTextParser.ts:5–8`, `functions/src/bloodGasImportService.ts:34–37`, `functions/src/calculatorsService.ts:7`, `tests/unit/pediatrics/tools.test.ts:22`, `docs/calculation_module_plan.md:143,183`.
- **Kesin Değişiklik:** `KPA_TO_MMHG`, `GLUCOSE_MMOL_TO_MGDL`, `LACTATE_MGDL_TO_MMOL`, `ICA_MGDL_TO_MMOL` tek kaynaktan import edilsin; `calculatorsService.ts:7` yorumu yenilensin; `tools.test.ts:22` `"18 atomik pediatri aracı"` olsun; `docs/calculation_module_plan.md` 18 araç / 5 kategori / güncel dosya ağacıyla güncellensin.
- **Kabul ve Doğrulama Testi:** `npx tsc --noEmit`, `npm --prefix functions run typecheck`, `npx vitest run tests/unit/pediatrics`.

### B. P1 Uygulama Özeti (Gruplanmış)

- **`A-P1-01` (Kan Gazı Ondalık & Özet):** `tools/bloodGasAnalysis.ts:489,521,807,809,964–982` → `pH` tek yardımcı ile **3 ondalık**, `lactate` **2 ondalık**; `summaryLine` içine girilen `K⁺/Na⁺/iCa/COHb/MetHb/pO₂/sO₂` kısa etiketle eklenir. Test: `bloodGas.test.ts`.
- **`A-P1-02` & `A-P1-03` (`CalculatorOutputPanel` Sıra & Uyarı Hiyerarşisi):** `src/components/calculators/CalculatorOutputPanel.tsx:133–141` → uyarılar `critical → warning → info` sıralanır; `critical` asla katlanmaz, `info` listesi `<details>` (`"Klinik notlar (N)"`) içine alınır. Tek düzen: `Uyarılar → Birincil Metrik & Yorum → Görsel → HBYS <pre> → Tablolar` (+ başlıkta kompakt `"Özeti kopyala"`). `#23` şartı gereği masaüstü `sticky` çıktı panelinde `max-height: calc(100dvh - ...); overflow-y: auto;` uygulanır. **Etkilenen testler:** `tests/unit/pediatrics/CalculatorsWorkspace.test.tsx:151,244–245,287,511–512` (4 sıra iddiası güncellenir); `e2e/calculators.spec.ts` DOM sırası zorlamadığı için kırılmaz.
- **`A-P1-04` (`Hızlı Aktar` RAM Temizliği):** `CalculatorsWorkspace.tsx:232–235,377–402` → `importResetKey` state'i ile `onApply` ve `handleReset` sonrası `Cbc/BloodGasQuickImportPanel` remount edilir (eski metin, onay tablosu ve `pendingCrop` URL'i bellekten anında düşer). Bulut OCR kapalıyken `Metin yapıştır` kartı ilk sıraya alınır.
- **`A-P1-05` (`bloodGas.ts` CBG/VBG/DKA):** `formulas/bloodGas.ts:47–57` (CBG `pO₂`/`sO₂` → `"Güvenilir değil"`), `:394` (`dkaPattern`: `hco3 < 15 - EPS` → `hco3 < 18 - EPS`, ISPAD 2022/2024), VBG/CBG kompansasyon alt etiketine `"(ABG eşiği)"`. Test: `bloodGas.test.ts`.
- **`A-P1-06` (`SIVI-01/02/03` Güvenlik & E2E Uyumu):** `tools/fluidCalculator.ts` (`na3Policy` varsayılanı `"na09_only"`), `tools/fluidCheck.ts:75,88` (`hardMax: 5000 / 300`), ortak K/PO₄/santral/idrar/`>2.400 mL`/`Na > 154` uyarıları, `SIVI-02` özet metrik kartı ve HBYS cümle düzeltmesi, `SIVI-01` ek KCl `Na` bilgisi. **Etkilenen E2E (`#19`):** `e2e/calculators.spec.ts:273–278` varsayılan `na09_only` çıktısını doğrulayacak şekilde güncellenir + `na3_primary` seçilerek `"%3 NaCl (hipertonik tuz) kullanıldı"` uyarısı ayrıca doğrulanır.
- **`A-P1-07` (`NEF-03` & `GEN-04` Yaş/KB):** `tools/pediatricBp.ts:34` (`hardMax: 18` + `>= 18` reddi), `tools/vitalSigns.ts:276` çift eğik çizgili KB metriği iki satır/karta ayrılır, `≥13 yaş` tabloda `130/80` öne alınır. Test: `formulas.test.ts`, `tools.test.ts`.
- **`A-P1-08` (`İMM-01` & `NEF-01/02` Kopya Bağlamı):** `tools/immunoglobulins.ts:189,475,665` (`summaryLine` içine `Min–Maks`/`%95 GA` + `mg/dL`; `<20 mg/dL` 2 ondalık; `%95 GA` etiketine `"(bireysel önerilmez)"`), `tools/schwartzEgfr.ts` & `ckidU25Egfr.ts` (`<2 yaş` uyarısına `includeInCopy: true`). Test: `immunology.test.ts`, `tools.test.ts`.
- **`A-P1-09` (Parser Kenar Hataları, Strict `hardMax`, Object URL):** `bloodGasTextParser.ts:181,183,318–323,375` (`[+-]\s*\d+`, birim içeren parantez temizliği, `c?hco3` dışlama, TR `foldTr` satır filtresi), `bloodGasImportService.ts:166–168` ve `cbcTextParser.ts:819` / `cbcImportService.ts:165` (`1.25×`/`1.5×` gevşekliğini fizyolojik kesin sınır alanlarda kaldır), `LabImageCropper.tsx:81–86` (`useEffect` içinde `ownedRotatedUrlRef.current` revoke). Test: `bloodGasTextParser.test.ts`, `cbcTextParser.test.ts`, `LabImageCropper.test.tsx`.
- **`A-P1-10`, `A-P1-11`, `A-P1-12` (UX/A11y/Sadelik/Token):** `src/styles/ui.css` (`pointer: coarse` ≥44 px hedef, `--border-strong`, `.field-hint` → `.ui-field-hint` 15 yer, token'a bağlama, import panellerinde `form-select`/`form-textarea`, nötr `StatusChip`); `InputFieldGroup` içine `collapsible?: boolean; defaultCollapsed?: boolean` (`types.ts`, `CalculatorInputForm.tsx`) ekleyip `GEN-05`/`GEN-08`/`SIVI-02`/`SIVI-03` ikincil gruplarını katlanır yap; `SIVI-02` `otherK*` alanlarını `otherFluids` altına taşı; protokol notu banner'ını Referans sekme rozetine indir; araç değişiminde `<h2>` odak taşı; nomogram ölü koşulu + şekil/renk ayrımı; `contrast.test.ts` genişletmesi.
- **`A-P1-13` (Ölü Kod & Tekrar Çıkarma):** `#20` şartı gereği `formulas/neonatal.ts` ve `fluids.ts:210–269` (`dehydrationDeficit`) silinmek yerine `archive/pediatrics/` altına taşınarak veya dokümante edilerek korunur; kullanılmayan 3 `units.ts:106–133` yardımcısı aynı kararla hizalanır. Ortak katmanlar: `src/lib/pediatrics/tools/fluidShared.ts`, `src/components/calculators/LabQuickImportPanel.tsx`, `functions/src/vertexVisionClient.ts`.
- **`A-P1-14` (WHO 2024 Anemi Eşiği):** `formulas/cbc.ts:183` ve `tools/pediatricCbc.ts:471` → 6–23 ay `<10,5 g/dL`, 24–59 ay `<11,0 g/dL` bilgisi Referans/Klinik notlarda; yalnızca 6–23 ay ve Hb `10,5–10,9` aralığında tek satır `info` notu. Test: `formulas.test.ts`.

### C. `A-P2-04` — Eksik Birim Test Paketi Hedef Dosyaları
1. `tests/unit/pediatrics/LabImageCropper.test.tsx` (yeni): dikey/yatay letterbox hizalama, 90° döndürme, prop değişiminde ve unmount'ta `revokeObjectURL`.
2. `tests/unit/pediatrics/labLocalExtractor.test.ts` (yeni): metin/taranmış PDF dalı, `rotateImageBlob`, `cropAndStripImageToBase64` boyut/EXIF yeniden kodlama.
3. `tests/unit/pediatrics/QuickImportPanels.test.tsx` (yeni): `CbcQuickImportPanel` & `BloodGasQuickImportPanel` — `resetKey` temizliği, OCR kapalı sıra, `selected: false` + `"Birim seçin"` zorunluluğu, `vertexLocation` rozeti.
4. `tests/unit/pediatrics/CalculatorVisuals.test.tsx` (yeni): gauge, stackedBar, donut ve `acidBaseNomogram` (ABG/VBG + `mixed_or_borderline` erişilebilir metin/şekil).
5. Mevcut genişletmeler: `bloodGasTextParser.test.ts` (boşluklu negatif BE, parantez içi birim, `HCO3-(P,st)`, TR `yaş`, birimsiz değerler), `cbcCloudImport.test.ts` & `bloodGasCloudImport.test.ts` (`null`/`""`/`false` reddi, `vertexLocation`, kesin `hardMax`).

**Uygulama sonrası doğrulama komutu:**
```powershell
npm run typecheck; npx vitest run tests/unit/pediatrics; npm run test:functions
```
*(Ardından `e2e/calculators.spec.ts` çalıştırılır; `test:functions` Firebase emülatörlüdür.)*

---

## 7. En Tehlikeli 5 Klinik Güvenlik / Kullanıcı İtirazı ve Savunma Matrisi

| # | Muhtemel Kritik İtiraz | Kaynak Üye | Mevcut Durumdaki Savunma Gücü | Önerilen Savunma Zırhı | Yerleşim |
| :---: | :--- | :--- | :--- | :--- | :---: |
| 1 | "Birimsiz `pCO₂ 12` veya `Glukoz 25` yapıştırıldığında uygulama bunu sessizce `kPa`/`mmol/L` sanıp **90 mmHg** veya **450 mg/dL** gibi taban tabana zıt klinik değere çeviriyor." | `biyoistatistikci`, `yazilimci-doktor` | **Zayıf (P0 / KB)** | Sessiz dönüştürme kaldırılır; `unitInferred: true`, `selected: false`, `"Birim seçin"` zorunluluğu (`A-P0-07`). | Kod / Test |
| 2 | "Dikey/uzun kan gazı fişinde hekimin çizdiği siyah kimlik karartma kutusu gerçek görüntüden kayıyor; hasta adı/TCKN buluta açıkta gidebilir." | `yazilimci-doktor` | **Zayıf (P0 / KB)** | Koordinat/overlay kutuları gerçek `<img>` dikdörtgenine bağlanır + dikey/yatay piksel testi (`A-P0-02`). | Kod / Stil / Test |
| 3 | "Yasal onay kutusu ve rozet `europe-west1` diyor, oysa sunucu varsayılanı `global` (AB dışı yönlendirme olası). Bu doğrudan KVKK aydınlatma uyumsuzluğudur." | `yazilimci-doktor` | **Zayıf (P0 / KB)** | Gerçek `vertexLocation` yanıta eklenir ve onay kutusunda gösterilir; onay yoksa `global` kapatılır (`A-P0-01`). | Kod / Ana Ekran / Doküman |
| 4 | "Sağlıklı bir çocuğun IgG (`2180`), Treg (`20`), Th17 (`70`) veya 17 yaş kız boy (`153,5 cm`) değerleri referans tablo hataları yüzünden yanlışlıkla anormal/patolojik işaretleniyor." | `alan-prof`, `biyoistatistikci` | **Zayıf (P0 / KB)** | AAP `152.4` düzeltmesi, Tezcan `sd3High` ve Garcia-Prat 13 satırın sınıflama dışı bırakılması + veri invariant testleri (`A-P0-04..06`). | Kod / Detay Panel / Test |
| 5 | "Genel serviste `SIVI-03` varsayılan olarak yüksek riskli `%3 NaCl` (hipertonik tuz) reçetesi üretiyor; üstelik çıktı panelinde kritik uyarılar `info`/`warning` altında gömülebiliyor." | `alan-prof`, `klinisyen-okur` | **Orta (P1)** | Varsayılan `na09_only` (%0,9 NaCl) yapılır (`A-P1-06`); `CalculatorOutputPanel` uyarıları `critical → warning → info` sıralanır ve `info` katlanır (`A-P1-02`). | Ana Ekran / Kod / Test |

---

## 8. Kılavuz Güncelliği ve Tıbbi Doğruluk

> **Önemli Teyit Notu:** Uygulama öncesinde **`aapBp2017.ts:360` (`154.4 → 152.4`)** ve **`immunoglobulinsData.ts:689` (Tezcan 1996 `sd3High: 2165`)** değerlerinin mutlaka birincil basılı kaynaklarıyla (Flynn 2017 Tablo 5 ve Tezcan 1996) tekrar teyit edilmesi gerekir.

### Kılavuz Güncellik Tablosu (`alan-prof`, #10)

| Kod / Araç | Mevcut Kaynak | Güncel mi? | Not |
| :--- | :--- | :---: | :--- |
| **GEN-01** `bsa_costeff` | Costeff (1966), Wu (2022) | Evet | Klasik ağırlık-bazlı formül geçerli; 1,5–100 kg kısıtı net |
| **GEN-02** `bsa_mosteller` | Mosteller (1987), Wu (2022), WHO | Evet | Standart pediatrik VYA; VKİ persentil uyarısı uygun |
| **GEN-03** `bsa_haycock` | Haycock (1978), Lopez/ASE (2010) | Evet | Kardiyoloji/küçük bebek standardı; Lopez (2024) güncellemesi opsiyonel |
| **GEN-04** `vital_signs` | AHA/AAP PALS 2025, AAP 2017 BP | Evet *(nüanslı)* | PALS 2025 en güncel; yenidoğan SS (`30–60 vs 30–53`) dipnotu ve `≥13 yaş` KB gösterimi revize edilmeli |
| **GEN-05** `pediatric_cbc` | CALIPER I (2020), CLSI EP28-A3c, AAP 2010 | **Kısmen** | DxH 900 referansı güncel; **WHO 2024** anemi eşiği (6–23 ay `< 10,5 g/dL`) eklenmeli |
| **GEN-06** `pediatric_reticulocyte` | CALIPER I (2020), Hillman (1969), Tietz (2023) | Evet | Yaş/cinsiyet orta nokta Hct ile RPI hesabı pediatri için güçlü |
| **GEN-07** `wbc_counter` | CLSI H20-A2 (2007), Bain (2021), Tietz (2023) | Evet | Standart manuel yayma; `I/T ≥ 0,20` yenidoğan kapsamı netleştirilmeli |
| **GEN-08** `blood_gas_analysis` | Arbus (1973), Winters (1967), Figge (1998), Boşnak (2024) | **Kısmen** | CBG `pO₂ [70–100]` yanıltıcı; VBG'de arteriyel kompansasyon ve ISPAD 2022 `HCO₃⁻ < 18` güncellenmeli |
| **SIVI-01** `iv_maintenance_fluid` | Holliday-Segar (1957), AAP 2018, RCH (2024–2026), TİTCK KÜB | Evet | AAP 2018 hâlâ güncel ana kılavuz; ISOLYTE-M dışlanması çok doğru |
| **SIVI-02** `fluid_check` | Holliday-Segar, RCH (2024–2026), ESPGHAN/ASPEN (2014–2018), INS (2024) | Evet *(uyarı eksiği)* | INS 2024 güncel; santral/idrar çıkışı/`>2.400 mL` uyarıları ve dekstroz MW `SIVI-01/03` ile hizalanmalı |
| **SIVI-03** `fluid_calculator` | Holliday-Segar, AAP 2018, RCH, ESPGHAN/ASPEN, INS (2024) | Evet *(güvenlik notu)* | Varsayılan `%3 NaCl` politikası `na09_only` olarak değiştirilmeli |
| **NEF-01** `schwartz_egfr` | Bedside Schwartz (2009), KDIGO 2024 | Evet | KDIGO 2024 güncel; `<2 yaş` matürasyon uyarısı `includeInCopy: true` olmalı |
| **NEF-02** `ckid_u25_egfr` | CKiD U25 (Pierce 2021), KDIGO 2024 | Evet | KDIGO 2024 tarafından pediatri/geçiş için önerilen güncel denklem |
| **NEF-03** `pediatric_bp` | AAP 2017 (Flynn et al.) | Evet *(P0 veri hatası)* | AAP 2017 hâlâ güncel; **17y kız P5 boy (`154.4 → 152.4`)** ve `<18 yaş` üst sınırı düzeltilmeli |
| **SKOR-01** `pediatric_gcs` | Teasdale & Jennett (1974), PECARN (2016), Smith (2019) | Evet | `<2 yaş` sözel/motor uyarlaması güncel ve doğru |
| **SKOR-02** `westley_croup` | Westley (1978), Bjornson & Johnson (2013), Johnson (2014) | Evet | Kırmızı bayrak (`siyanoz/bilinç`) kuralı örnek güvenlik tasarımı |
| **İMM-01** `immunoglobulins` | Bayram (2019), Aksu (2006), Tezcan (1996), Berkel (1994) | Evet *(P0 veri hatası)* | Ulusal Türk kohortları değerli; **Tezcan 15–16y IgG `sd3High`** acilen düzeltilmeli |
| **İMM-02** `lymphocyte_subsets` | Besci (2021), Garcia-Prat (2019), Shearer (2003) | Evet *(P0 veri hatası)* | Ulusal + uluslararası paneller güçlü; **Garcia-Prat 13 çökmüş satır** sınıflama dışı bırakılmalı |

### Doğrulanan Temiz Alanlar (`biyoistatistikci`, #11)
- **CKiD U25 (`renal.ts`):** Pierce 2021 tüm `K_kr` ve `K_sis` katsayıları birebir doğrulandı; 12/15 yaş süreklilikleri tam (`39,000`, `87,200`, `79,900`), 18 yaş sıçraması orijinal denklem gereği.
- **Bedside Schwartz (`renal.ts`):** `0,413 × Boy_cm / Cr_mg/dL` ve `88,4 µmol/L` dönüşümü doğru.
- **Kaliphos (`fluidCheck.ts`):** B. Braun KÜB ile uyumlu (`1 mL = 1 mmol K⁺ + 0,6 mmol PO₄ = 1,6 mOsm/mL`; yük dengesi `0,4 K₂HPO₄ + 0,2 KH₂PO₄`).
- **CALIPER CBC 2020 (21 parametre) & Retikülosit 2020 (4 parametre):** 0–`<21` yaş aralığında boşluk/örtüşme/`low≥high`/işaretsiz `n<40` yok.
- **AAP 2017 Erkek 13 yaş DKB P50 (`61, 60, 61`):** Orijinal Flynn 2017 Tablo 4 ile birebir uyumlu (dizgi hatası değil).
- **Shearer 2003 & Besci 2021:** Yaş grupları boşluksuz; bilinen basım hataları `erratumNote` ile işaretli.
- **İmmünoglobulin Aksu `geoMean < ciLow` (`igg4`):** `ci95` aritmetik ortalamaya ait olduğundan sağa çarpık IgG4'te matematiksel olarak mümkündür (veri hatası değildir).

---

## 9. Kullanıcı Deneyimi Değerlendirmesi ve Sadeleştirme Haritası

### A. "Yarın serviste/poliklinikte bunu kullanır mıyım?" (`klinisyen-okur`, #9)

| Araç | Değerlendirme | Kısa Nöbet / Poliklinik Notu |
| :--- | :---: | :--- |
| **GEN-01** `bsa_costeff` | **Kullanışlı** | Tek alan, anında sonuç. |
| **GEN-02** `bsa_mosteller` | **Kullanışlı** | Hızlı, 2 alan, VKİ bonusu var. |
| **GEN-03** `bsa_haycock` | **Kullanışlı** | Kardiyoloji/süt çocuğu için temiz. |
| **GEN-04** `vital_signs` | **Kullanışlı** | Nöbette ilk açılan araçlardan; tarih modu ve PALS + AAP P95 birleşimi pratik. |
| **GEN-05** `pediatric_cbc` | **Sürtünmeli** | Referans modu harika ama 26 alanlık form ve kapalı OCR'a rağmen önde duran görsel kartı yavaşlatıyor. |
| **GEN-06** `pediatric_reticulocyte` | **Kullanışlı** | Ret %/# + otomatik mutlak + RPI hesabı değerli. |
| **GEN-07** `wbc_counter` | **Kullanışlı** | Mikroskop başında gerçek zaman kazandırır; Numpad + nRBC düzeltme büyük artı. |
| **GEN-08** `blood_gas_analysis` | **Karmaşık** | Yonca Yaprağı nomogramı ve Winters/AG güçlü, ama 19 alan açık, `pH` yuvarlama tutarsız, uyarı sırası ters. |
| **SIVI-01** `iv_maintenance_fluid` | **Kullanışlı** | Servis/nöbetin bel kemiği; 500 mL şişe KCl tarifi pratik (uyarı yorgunluğu sadeleşirse daha iyi). |
| **SIVI-02** `fluid_check` | **Sürtünmeli** | 19 alan + hiç özet kartı yok (`metrics: []`) + bozuk HBYS cümlesi + koşullu alan dipte açılıyor. |
| **SIVI-03** `fluid_calculator` | **Karmaşık** | Güçlü ama çok fazla açılır menü (`Na`, `K`, `KPO₄`, `NaHCO₃`, ayrı sıvı); hemşireye 500 mL şişe tarifi avantaj. |
| **NEF-01** `schwartz_egfr` | **Kullanışlı** | 2–3 alan, hızlı, KDIGO skalası net. |
| **NEF-02** `ckid_u25_egfr` | **Kullanışlı** | Sistatin C opsiyonu temiz, KDIGO görseli okunaklı. |
| **NEF-03** `pediatric_bp` | **Kullanışlı** | Poliklinikte vazgeçilmez; boy P50 varsayımı, acil eşik ve izlem planı net. |
| **SKOR-01** `pediatric_gcs` | **Kullanışlı** | Tek tıkla `<2 yaş` adaptasyonu ve G/S/M notasyonu iyi. |
| **SKOR-02** `westley_croup` | **Kullanışlı** | Acilde 10 saniyede dolar; siyanoz/bilinç kırmızı bayrağı mükemmel. |
| **İMM-01** `immunoglobulins` | **Sürtünmeli** | 4 Türk makalesini tek yerde sunması güçlü; HBYS özetinde `Min–Maks`/`%95 GA` eksikliği riskli. |
| **İMM-02** `lymphocyte_subsets` | **Karmaşık** | Yan dal için zengin, genel pediatrist için kaynak×panel×birim matrisi ağır (varsayılan `Besci 2021` + `genel` doğru). |

**En çok zaman kaybettiren 3 akış:**
1. **`GEN-05` CBC / `GEN-08` Kan Gazı:** Hızlı Aktar → eksik demografik → kapalı OCR'a rağmen önde duran görsel kutusu → `keepMounted` nedeniyle eski hasta verisinin RAM'de kalması.
2. **`SIVI-02` Mayi Kontrolü:** 11 bileşen + koşullu K alanlarını dipte arayıp sonucu kart olmadan tablolardan okumak ve bozuk HBYS cümlesini elle düzeltmek.
3. **Uzun formlar (`İMM-02`, `İMM-01`, `SIVI-03`):** Tüm isteğe bağlı alanların açık gelmesi ve mobilde çıktı kartından önce uyarı + HBYS metnini kaydırmak.

### B. Sadeleştirme Haritası (`ux-tasarimci`, #7)

| Ekran Bölgesi | Mevcut Durum | Öneri | Gerekçe |
| :--- | :--- | :--- | :--- |
| `PageHeader` (başlık + açıklama) | Tam blok yer kaplar | **Ana Ekranda Kalır (sıkıştırılır)** | Mobilde ~400 px chrome yükünü azaltır. |
| `CalculatorCatalogBar` arama + kategori + favoriler | Arama/kategori hep açık; favoriler ayrı satır | **Ana Ekranda Kalır** (aktif araçta kategori çipleri katlanabilir/tek satır) | Hızlı geçiş korunur; dikey alan kazanılır. |
| `.calc-tool-header` (çip + kod + başlık + özet + favori) | `StatusChip tone="info"` + uzun özet + favori | **Ana Ekranda Kalır** (özet **Detaya Taşınır** — Referans sekmesi) | Tekrarlanan açıklamayı azaltıp formu ilk ekranda görünür kılar. |
| "Kurum protokol notu mevcut" banner'ı (`CalculatorsWorkspace.tsx:359–367`) | Hesapla sekmesinde tam genişlik `Alert` | **Detaya Taşınır** (Referans sekme etiketinde kısa rozet) | Not görünür kalır; formu aşağı itmez. |
| `pediatricCbc` (26) & `bloodGasAnalysis` (19) opsiyonel gruplar | Tüm isteğe bağlı gruplar açık | **Detaya Taşınır** (form içi katlanır `<details>` / collapsible grup) | Çekirdek girdilerle hızlı sonuç. |
| `fluidCheck` (19) & `fluidCalculator` (21) ikincil katkılar | `fluidCheck` gruplu ama açık; `fluidCalculator` düz liste | **Ana Ekranda Kalır (çekirdek)** / İsteğe bağlılar **Detaya Taşınır** | İki kardeş araçta zihinsel model tutarlılığı. |
| `CalculatorOutputPanel` `<pre>` HBYS kutusu | Birincil metrik ve yorumun üstünde tam `<pre>` | Tek tık "Kopyala" **Ana Ekranda Kalır**; `<pre>` **alta taşınır** | Acil kullanımda klinik karar değeri önce görünmeli. |
| `WbcCounterInputPanel` `.wbc-cell-edit-btn` (`✎`) | Hücre köşesinde 24×24 px ikon | Mobilde ≥40 px ayrı hedef / düzenleme moduna **Taşınır** | Hızlı sayımda mis-tap önlenir. |
| `CalculatorReferencePanel` 5 şeffaflık bölümü | Ayrı sekmede düzenli ve öğretici | **Detaya Taşınır (mevcut Referans sekmesinde kalır)** | İyi progressive disclosure örneği; korunmalı. |
| `Cbc`/`BloodGasQuickImportPanel` uzun gizlilik uyarısı | Her sekme başında tam paragraf `Alert` | Tek cümle özet **Ana Ekranda Kalır**, teknik detay **Detaya Taşınır** | Kırpma/yükleme alanını yukarı çeker. |
| `.field-hint` (tanımsız sınıf) | Gövde metni boyutunda çiziliyor | **Kaldırılır** → `.ui-field-hint` | Tek tasarım sistemi sınıfı ve düşük görsel gürültü. |

---

## 10. Muhalefet Şerhleri ve Koşullu Kabul Notları

**Kayıtlı muhalefet şerhi yoktur.** Tüm 27 karar `5/5` oyla kabul edilmiş; aşağıdaki 5 **aynı yönlü koşullu kabul notu** uygulama şartı olarak kaydedilmiştir:

1. **`A-P1-06` (`yazilimci-doktor`, #19; `ux-tasarimci`, #23 destekli):** `e2e/calculators.spec.ts:273–278` varsayılan `%3 NaCl` uyarısını beklediğinden, test `na09_only` varsayılanına göre güncellenmeli ve `na3_primary` seçildiğinde aynı uyarının korunduğu ayrıca doğrulanmalıdır.
2. **`A-P1-13` (`alan-prof`, #20):** `formulas/neonatal.ts` ve `fluids.ts:210–269` (`dehydrationDeficit`) ilerideki yenidoğan/dehidratasyon araçları için saklanıyorsa kalıcı silinmeyip `archive/pediatrics/` altında tutulmalı veya dokümante edilmelidir.
3. **`A-P0-08` (`klinisyen-okur`, #21):** `SIVI-01/02/03` hizalanırken 900 mOsm/L sınırında güvenli (daha yüksek) tahmin veren susuz `MW 180,16` g/mol tercih edilmeli veya ürün bazlı `dextroseForm` net etiketlenmelidir.
4. **`A-P2-02` (`biyoistatistikci`, #22):** `CKiD U25` ara adım gösterimi dinamik 3 ondalıklı metre (`heightCm / 100`) olmalı ve `roundAdditiveMl < 0,1 mL` uyarısı tetiklendiğinde koşullu `warning` olarak kalmalıdır.
5. **`A-P1-03` (`ux-tasarimci`, #23):** Masaüstü `sticky` çıktı panelinde kısa dizüstü ekranlarında alt tabloların erişilemez kalmaması için `max-height` + `overflow-y: auto` (veya yalnızca özet kartının sabitlenmesi) uygulanmalıdır.

---

## 11. Tartışılıp Reddedilen Öneriler (Anti-Bloat / Kapsam Koruması Kaydı)

| Önerilen Fikir | Öneren / Bağlam | Reddedilme Gerekçesi | Oy |
| :--- | :--- | :--- | :---: |
| Yeni hesaplayıcı eklenmesi (ör. yenidoğan/dehidratasyon aracı) | Genel kapsam dışı | Kilitli karar: mevcut 18 araçlık set korunur, yeni hesaplayıcı eklenmez. | Kapsam dışı |
| `%3 NaCl` seçildiğinde ek onay diyaloğu (modal) | Tur 2 Gündem B (`#14`) | Gereksiz sürtünme/bloat; `na09_only` varsayılanı + seçildiğinde mevcut `warning` yeterli poka-yoke sağlar. | Uzlaşı ile red |
| `SIVI` araçları için HBYS-first istisnası (diğerlerinde Metrik-first) | Tur 2 Gündem C (`#13`, `#14`, `#16`) | Araçlar arası tek zihinsel model (`[Tutarlılık]`) ve order'ı kopyalamadan önce gözle onaylama güvenliği için tek düzen seçildi. | Uzlaşı ile red |

---

## 12. Karar Bekleyen Stratejik Çatışmalar (Kullanıcı Kararı)

Kurul içi tartışmada çözümsüz çatışma kalmamıştır; aşağıdaki **5 ürün/kurum politikası kararı** uygulama öncesinde kullanıcı onayına sunulur:

1. **Araç Birleştirme (Kilitli 18 Araç Seti Notu — `#9`, `#10`):** Katalogdaki **3 ayrı VYA aracı** (`bsa_costeff`, `bsa_mosteller`, `bsa_haycock`) ve **2 ayrı eGFR aracı** (`schwartz_egfr`, `ckid_u25_egfr`) mevcut sürümde korunmuştur; ileride tek araç içinde yöntem seçiciyle birleştirilsin mi?
2. **`SIVI-03` Kurum Bazlı Varsayılan Na Stratejisi (`#10`, `#13`, `#14`, `#17`):** Kurul servis güvenliği nedeniyle `na09_only` (%0,9 NaCl) önerdi. Kurumunuz yoğun bakım mikst mayi alışkanlığı nedeniyle `na3_primary` varsayılanını korumak ister mi?
3. **`A-P0-08` Dekstroz MW Politikası (`#11`, `#15`, `#16`, `#17`, `#21`):** `SIVI-01/02/03` hizalamasında **tekil muhafazakâr susuz `180,16` g/mol** mi kullanılsın, yoksa her ticari stok için **ürün bazlı `dextroseForm` (`anhydrous` | `monohydrate`) KÜB eşlemesi** mi yapılsın?
4. **`A-P0-01` Bulut OCR Veri Yerleşimi (`#8`, `#25`):** `global` varsayılan uç noktası (AB dışı yönlendirme riski) kurumsal KVKK onayı gelene kadar tamamen **kapatılsın mı**, yoksa gerçek `vertexLocation` UI onay kutusunda şeffafça gösterilerek açık rıza ile mi kullanılsın?
5. **`A-P1-13` Ölü Kod Yönetimi (`#8`, `#20`):** Aktif `src/` içinde import edilmeyen `formulas/neonatal.ts`, `dehydrationDeficit` (`fluids.ts:210–269`) ve 3 `units.ts` yardımcısı kalıcı **silinsin mi**, yoksa `archive/pediatrics/` altında **arşivlenip korunsun mu**?
