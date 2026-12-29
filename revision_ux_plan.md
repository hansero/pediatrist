# `revision_ux_plan.md` — Hesaplayıcılar Modülü Kullanıcı Deneyimi (UX) Değerlendirmesi, Sadeleştirme Haritası ve Uygulama Planı

| Bilgi | Değer |
| :--- | :--- |
| **Proje / Klasör** | `pediatrist-app` |
| **Dayanak Rapor** | `revision_analysis.md` (Bilim Kurulu — Bölüm 4, 5, 6, 9, 10) + Yan Değerlendirme *(Hızlı Aktar Güvenliği Avantaj/Dezavantaj Analizi)* |
| **Kapsam** | Yalnızca **Kullanıcı Deneyimi (UX), Sadeleştirme, Erişilebilirlik, Çıktı Hiyerarşisi ve Hızlı Aktar Güvenliği** revizyonları |
| **Güncel Katalog** | **15 aktif araç / 5 kategori** (`GEN-01..06`, `SIVI-01..03`, `NEF-01..02`, `SKOR-01..02`, `İMM-01..02`) |
| **Tasarım İlkesi** | **Ana Ekran Sade, Klinik Zırh Detay Panelde** — yeni öğe ana ekrana ancak gürültü/ikincil bilgi detaya taşınarak eklenir |
| **Durum** | **Tamamlandı ve doğrulandı** (Faz 1, Faz 2, Faz 3 — `tsc`, `functions typecheck`, `eslint`, 58/58 birim test dosyası / 466/466 test geçti) |

### Önceki Fazda Tamamlananlar ve Kilitli Ürün Kararları

Bu plan, Bilim Kurulu'nun ilk uygulama turunda tamamlanan ve doğrulanan (`tsc` 0 hata, `eslint` 0 hata, 456/456 birim test geçti) **medikal/veri/birleştirme** zemini üzerine kurulur:

- **Tamamlandı:** AAP 2017, Tezcan 1996 ve Garcia-Prat 2019 (14 satır) referans veri düzeltmeleri; Kılavuz Güncellik Tablosu tam uyumu (WHO 2024 anemi, ISPAD `HCO₃⁻ < 18`, CBG `pO₂/sO₂` kapatma, VBG/CBG ABG eşiği, susuz dekstroz `180,16` g/mol, `SIVI-02` santral/idrar/`>2.400 mL` uyarıları, `NEF-01` `<2 yaş` kopya uyarısı, `NEF-02` `<18 yaş`, `GEN-02` `≥13 yaş` KB ve yenidoğan SS dipnotu); VYA (`GEN-01`, varsayılan Costeff) ve eGFR (`NEF-01`, varsayılan Bedside Schwartz) birleştirmeleri; merkezi kod tablosu (`CALCULATOR_CODES`) ve eski ID yönlendirmeleri (`LEGACY_CALCULATOR_ID_ALIASES`).
- **Kilitli Karar 1 (Yatay `Girdi | Çıktı` Mimarisi — BOZULMAZ):** Mevcut 2 sütunlu yatay çalışma düzeni (`.calc-compute-grid`, `@container calc-workspace (min-width: 760px)` → **`Sol: Girdiler (1fr)` | `Sağ: Hesaplama Çıktısı (1.15fr)`**, `align-items: start`) tüm 15 araçta **aynen korunur**. Masaüstünde/tablette dikey yığınlamaya geçilmez; sağ sütuna ayrı iç kaydırma kutusu (`sticky` + `max-height` + `overflow-y: auto`) eklenmez. Sol ve sağ sütun yükseklikleri iç kaydırma tuzağı yerine **sol sütunda katlanır opsiyonel gruplar** ve **sağ sütunda katlanır `▸ Klinik notlar (N)`** ile doğal olarak dengelenir. Tek sütun akışı yalnızca dar mobil ekranlarda (`< 760px`) mevcut hâliyle kalır.
- **Kilitli Karar 2 (`SIVI-03`):** `fluid_calculator` varsayılan Na stratejisi **`%3 NaCl` (`na3_primary`)** olarak korunur (`na09_only` yapılmaz); sadeleştirme yalnızca görsel gruplandırma ve çıktı düzeniyle yapılır.
- **Kilitli Karar 3 (Kapsam):** Yeni hesaplayıcı eklenmez; mevcut 15 araç ve `registry` + `CalculatorDefinition` + `Workspace/Catalog/InputForm/OutputPanel/ReferencePanel` mimarisi korunur.
- **Kilitli Karar 4 (`Hızlı Aktar`):** Bölüm 3'teki **Pratik Orta Yol** yaklaşımı esas alınır (tam güvenlik + düşük nöbet sürtünmesi).

---

## 1. Kullanıcı Deneyimi Değerlendirmesi (15 Aktif Araç)

### A. "Yarın serviste/poliklinikte bunu kullanır mıyım?"

| Kod / Araç | Değerlendirme | Kısa Nöbet / Poliklinik Notu |
| :--- | :---: | :--- |
| **GEN-01** `pediatric_bsa` *(Costeff varsayılan + Mosteller / Haycock)* | **Kullanışlı** | Tek/iki alan, hızlı yöntem geçişi ve Mosteller'da VKİ bonusu var; 3. ondalık alt etiketi Referans'a taşınabilir. |
| **GEN-02** `vital_signs` | **Kullanışlı** | Nöbette ilk açılan araçlardan; tarih modu ve PALS + AAP P95 birleşimi pratik (`≥13 yaş` KB ayrımı tamamlandı). |
| **GEN-03** `pediatric_cbc` | **Sürtünmeli** | Referans modu güçlü, ancak 26 alanlık formun tamamı açık geliyor ve kapalı OCR'a rağmen görsel kartı önde duruyor. |
| **GEN-04** `pediatric_reticulocyte` | **Kullanışlı** | Ret %/# + otomatik mutlak + RPI hesabı değerli. |
| **GEN-05** `wbc_counter` | **Kullanışlı** | Mikroskop başında gerçek zaman kazandırır; Numpad + nRBC büyük artı, ancak mobilde `✎` düzenleme ikonu mis-tap riski taşıyor. |
| **GEN-06** `blood_gas_analysis` | **Karmaşık** | Yonca Yaprağı nomogramı ve Winters/AG güçlü; ancak 19 alan açık, `pH`/`laktat` yuvarlama tutarsız, uyarı sırası ters ve birimsiz parser riskli. |
| **SIVI-01** `iv_maintenance_fluid` | **Kullanışlı** | Servis/nöbetin bel kemiği; 500 mL şişe KCl tarifi pratik; `info` notlarının katlanması ve ek KCl `Na` satırı ile çok netleşecek. |
| **SIVI-02** `fluid_check` | **Sürtünmeli** | 19 alan açık + hiç özet metrik kartı yok (`metrics: []`) + bozuk HBYS cümlesi + koşullu `otherK*` alanları formun dibinde açılıyor. |
| **SIVI-03** `fluid_calculator` | **Karmaşık** | Güçlü 500 mL şişe tarifi üretiyor, ancak 21 alan düz liste hâlinde açık geliyor (`Na`, `K`, `KPO₄`, `NaHCO₃`, ayrı sıvı) ve ikincil katkılar çekirdeği boğuyor. |
| **NEF-01** `pediatric_egfr` *(Bedside Schwartz varsayılan + CKiD U25)* | **Kullanışlı** | 2–3 alan, hızlı, KDIGO skalası net; Sistatin C opsiyonu temiz. |
| **NEF-02** `pediatric_bp` | **Kullanışlı** | Poliklinikte vazgeçilmez; boy P50 varsayımı, acil eşik ve izlem planı net. |
| **SKOR-01** `pediatric_gcs` | **Kullanışlı** | Tek tıkla `<2 yaş` adaptasyonu ve G/S/M notasyonu iyi. |
| **SKOR-02** `westley_croup` | **Kullanışlı** | Acilde 10 saniyede dolar; siyanoz/bilinç kırmızı bayrağı örnek güvenlik tasarımı. |
| **İMM-01** `immunoglobulins` | **Sürtünmeli** | 4 Türk makalesini tek yerde sunması güçlü; HBYS özetinde `Min–Maks`/`%95 GA` ve `mg/dL` bağlamı ile `<20` için 2 ondalık eklenmeli. |
| **İMM-02** `lymphocyte_subsets` | **Karmaşık** | Yan dal için zengin; genel pediatrist için kaynak × panel × birim matrisi uzun ve mobilde çıktıyı bulmak için fazla kaydırma gerekiyor. |

### B. En Çok Zaman Kaybettiren 3 Akış

1. **`GEN-03` CBC ve `GEN-06` Kan Gazı:** `Hızlı Aktar` → kapalı OCR'a rağmen önde duran fotoğraf kartı → uzun gizlilik paragrafı → `keepMounted` nedeniyle eski hasta verisinin arka sekmede kalması → `Hesapla` sekmesinde 19–26 açık alan.
2. **`SIVI-02` Mayi Kontrolü:** 11 bileşen + koşullu K alanlarını dipte arayıp sonucu özet kart olmadan tablolardan okumak, ardından bozuk HBYS cümlesini elle düzeltmek.
3. **Uzun formlar (`SIVI-03`, `İMM-01`, `İMM-02`):** Tüm isteğe bağlı alanların açık başlaması ve mobilde birincil metrik kartına ulaşmadan önce uyarı yığını + tam HBYS `<pre>` kutusunu kaydırmak.

---

## 2. Sadeleştirme Haritası (Ana Ekran vs. Detay / Katlanır Panel)

| Ekran Bölgesi | Mevcut Durum | Hedef Yerleşim | İlgili Dosya / Sınıf | Gerekçe |
| :--- | :--- | :--- | :--- | :--- |
| `.calc-compute-grid` (`Sol: Girdi \| Sağ: Çıktı`) | `≥ 760px` yatay 2 sütun (`1fr \| 1.15fr`), doğal sayfa akışı | **Aynen Korunur (DEĞİŞTİRİLMEZ)** | `src/styles/ui.css:1713–1724`, `CalculatorsWorkspace.tsx` | Hekim solda değer girerken sağda canlı sonucu anında görmeye devam eder; iç scroll tuzağı açılmaz. |
| `PageHeader` (başlık + açıklama) | Tam blok yer kaplar | **Ana Ekranda Kalır (sıkıştırılır)** | `src/styles/ui.css`, `src/app/calculators/page.tsx` | Üst chrome yüksekliğini azaltarak yatay `Girdi \| Çıktı` ikilisini ilk ekranda daha yukarı çıkarır. |
| `CalculatorCatalogBar` (arama + kategori + favoriler) | Arama/kategori hep açık; favoriler ayrı satır | **Ana Ekranda Kalır** (aktif araçta kategori çipleri tek satır/kompakt) | `CalculatorCatalogBar.tsx`, `ui.css` | Hızlı geçiş korunur; dikey alan kazanılır. |
| `.calc-tool-header` (çip + kod + başlık + özet + favori) | `StatusChip tone="info"` + uzun özet + favori | **Ana Ekranda Kalır** (uzun özet **Referans sekmesine taşınır**; çip nötr yapılır) | `CalculatorsWorkspace.tsx`, `CalculatorReferencePanel.tsx` | Tekrarlanan açıklamayı kaldırır, ilk girdi alanını ekranda yukarı çeker. |
| "Kurum protokol notu mevcut" banner'ı | Hesapla sekmesinde tam genişlik `Alert` | **Detaya Taşınır** (Referans sekme etiketinde kısa rozet: `Referans (Not)`) | `CalculatorsWorkspace.tsx:379–388` | Not görünür kalır ama formu aşağı itmez. |
| `GEN-03` CBC (26) & `GEN-06` Kan Gazı (19) opsiyonel gruplar | Tüm isteğe bağlı gruplar açık | **Katlanır Grup** (`collapsible: true, defaultCollapsed: true` + dolu alan rozeti) | `types.ts`, `CalculatorInputForm.tsx`, `pediatricCbc.ts`, `bloodGasAnalysis.ts` | Çekirdek girdilerle saniyeler içinde sonuç; girilmiş veri varsa dolu rozetle görünür. |
| `SIVI-02` (19) & `SIVI-03` (21) ikincil katkılar | `SIVI-02` gruplu ama açık; `SIVI-03` düz liste | **Çekirdek Açık / İkincil Katkılar Katlanır** (`otherK*` alanları `otherFluids` hemen altında) | `fluidCheck.ts`, `fluidCalculator.ts`, `CalculatorInputForm.tsx` | İki kardeş sıvı aracında ortak zihinsel model; form boyu yarıya iner. |
| `CalculatorOutputPanel` uyarı yığını | Kayıt sırasıyla tüm `info`/`warning`/`critical` açık | **`critical → warning` üstte açık**; tüm `info` notları katlanır **`▸ Klinik notlar (N)`** | `CalculatorOutputPanel.tsx` | `critical` asla gömülmez; uyarı yorgunluğu biter. |
| `CalculatorOutputPanel` HBYS `<pre>` kutusu | Birincil metrik ve yorumun **üstünde** tam `<pre>` | Üst başlıkta tek tık **`[Özeti kopyala]`**; tam `<pre>` **metrik/görsel/tablo altına** taşınır | `CalculatorOutputPanel.tsx`, `ui.css` | Klinik karar değeri kopyalanmadan önce gözle görülür; 15 araçta tek sıra. |
| `WbcCounterInputPanel` `.wbc-cell-edit-btn` (`✎`) | Hücre köşesinde 24×24 px ikon | Mobilde ≥40–44 px ayrı hedef veya düzenleme moduna **Taşınır** | `WbcCounterInputPanel.tsx`, `ui.css` | Hızlı sayımda yanlışlıkla düzenleme penceresi açılmasını önler. |
| `Hızlı Aktar` uzun gizlilik paragrafı & kapalı OCR sırası | Tam paragraf `Alert` + kapalı OCR kartı üstte | **Tek cümle gizlilik + `<details>`**; OCR kapalıyken **Metin Yapıştır 1. sırada** | `CbcQuickImportPanel.tsx`, `BloodGasQuickImportPanel.tsx` | Kırpma/yapıştırma alanını doğrudan ilk ekrana taşır. |
| `.field-hint` (tanımsız CSS sınıfı — 15 kullanım) | Gövde metni boyutunda çiziliyor | **Kaldırılır → `.ui-field-hint`** | `CbcQuickImportPanel.tsx`, `BloodGasQuickImportPanel.tsx`, `LabImageCropper.tsx` | Tek tasarım sistemi sınıfı ve sessiz ikincil tipografi. |
| `CalculatorReferencePanel` 5 şeffaflık bölümü | Ayrı sekmede düzenli ve öğretici | **Referans Sekmesinde Korunur** | `CalculatorReferencePanel.tsx` | Asistan eğitimi için başarılı progressive disclosure örneği. |

---

## 3. Hızlı Aktar Güvenliği: Avantaj / Dezavantaj Analizi ve Pratik Orta Yol Kararı

Kurul raporunda (`A-P0-02`, `A-P0-07`, `A-P1-04`) önerilen üç güvenlik iyileştirmesi, nöbetteki pratik kullanım maliyetiyle birlikte değerlendirilmiş ve **Pratik Orta Yol** yaklaşımına bağlanmıştır.

### A. Karşılaştırmalı Avantaj / Dezavantaj Özeti

| Alt Başlık | İlgili Kod | Avantajları (Klinik / KVKK Kazancı) | Dezavantajları (Nöbet / UX Maliyeti) |
| :--- | :--- | :--- | :--- |
| **1. `keepMounted` RAM Sıfırlama** | `CalculatorsWorkspace.tsx:371–377` | • Ortak servis/nöbet PC'sinde Hasta A'nın HBYS metni, onay tablosu veya kırpılmış fiş görüntüsünün Hasta B'ye karışmasını bitirir.<br>• "Girdileri temizle" tıklandığında tüm önizleme/blob'lar gerçekten temizlenir. | • `Aktar`a bastıktan hemen sonra "laktat tikini unutmuşum" veya "orijinal metne tekrar bakayım" diyen hekim kaldığı yerden devam edemez.<br>• Fotoğraf/OCR kullandıysa tek bir eksik satır için yeniden kırpıp OCR çalıştırma (kota + zaman) maliyeti doğar. |
| **2. Birimsiz Kan Gazı Değerlerinde `☐ [Birim seçin]`** | `bloodGasTextParser.ts:288–310`<br>`functions/src/bloodGasImportService.ts:51–103` | • Ölümcül klinik tersine dönmeleri engeller:<br>  – `pCO₂ 12` (DKA hipokapni, mmHg) → `kPa` sanılıp **90 mmHg** olmaz.<br>  – `Glukoz 25` (hipoglisemi, mg/dL) → `mmol/L` sanılıp **450 mg/dL** olmaz.<br>  – `pO₂ 18` (venöz, mmHg) → `kPa` sanılıp **135 mmHg** olmaz. | • Türkiye'de birimsiz HBYS kopya-yapıştırında veya dar termal kan gazı fişlerinde (`pCO₂ 42`, `Glukoz 110`) her satırda birim seçmek ekstra tık ve sürtünme yaratır. |
| **3. Dikey Fişte Kırpma / Karartma Koordinat Hizalaması** | `LabImageCropper.tsx:96–103`<br>`src/styles/ui.css:2857–2881` | • Gerçek KVKK koruması: ekranda hasta adı/TCKN üzerine çizilen siyah karartma kutusu tam aynı piksele düşer; maskelenmemiş kimlik verisi sunucuya/OCR'a kaçmaz.<br>• Gördüğün = gönderdiğin (WYSIWYG): değer sütunu kesilmez, OCR doğruluğu artar. | • **Klinik veya UX anlamında neredeyse sıfır dezavantaj.**<br>• Yalnızca çok ince-uzun şerit fişlerde kenardan sürükleme marjı biraz daralabilir; dikey/yatay + 90° döndürme regresyon testiyle güvenceye alınır. |

### B. Uygulamada Benimsenecek **Pratik Orta Yol** Kuralları

1. **RAM Sıfırlama (Hibrit Temizlik Kuralı):**
   - **`Girdileri temizle`** tıklandığında ve **araç değiştiğinde** `importResetKey` artırılarak `Hızlı Aktar` sekmesi **her zaman sıfırlanır** (metin, onay satırları, kırpma ve Object URL tamamen düşer).
   - **`Aktar`** tıklandığında:
     - **Metin yapıştır modunda:** İsteğe bağlı tek tık geri dönüş gerekmeden hemen sıfırlanabilir VEYA OCR moduyla tutarlı tek davranış için **üzerinde belirgin üst şerit** gösterilir:
       > `✓ 8 parametre Hesapla sekmesine aktarıldı` — **`[Yeni hasta için temizle]`**
     - **Otomatik güvenlik zaman aşımı (10–15 dk):** Aktarım sonrası kullanıcı temizlemeye basmadan bilgisayarı bırakırsa `Hızlı Aktar` belleği otomatik sıfırlanır ve Object URL'ler serbest bırakılır.
   - Böylece OCR/metin sonrası 1 eksik parametreyi 10 saniye içinde dönüp almak mümkün kalır; aynı zamanda yeni hasta için tek tık + otomatik temizlik güvencesi sağlanır.

2. **Birimsiz Kan Gazı Değerleri (Çakışan Aralıkta Sert Engel, Açık Türkiye Aralığında Rozetli Varsayım):**
   - **Sessiz `kPa` / `mmol/L` / `mg/dL` birim çevrimi TAMAMEN kaldırılır** (hem `bloodGasTextParser.ts` hem `functions/src/bloodGasImportService.ts` içinde).
   - **Tehlikeli / çakışan aralıklarda kesin kural (`☐ [Birim seçin]`, `selected: false`, birim seçilmeden aktarım bloklu):**
     - `pCO₂ ≤ 14` (mmHg hipokapni vs kPa)
     - `pO₂ ≤ 20` (mmHg venöz/ağır hipoksemi vs kPa)
     - `Glukoz < 30` (mg/dL kritik hipoglisemi vs mmol/L)
     - `Laktat` birimsiz çakışma bölgesi (`> 20` ve `≤ 35` veya birim açıkça yoksa belirsiz bölge) / `iCa` birimsiz (`1,5–6,0` aralığı — `mmol/L` vs `mg/dL`)
   - **Türkiye klinik pratiğinde açıkça tek birime işaret eden aralıklarda** (ör. `pCO₂ = 42`, `pO₂ = 88`, `Glukoz = 110`):
     - Asla sessizce `kPa`/`mmol/L`'ye çevrilmez; doğrudan standart Türkiye birimiyle (`mmHg` / `mg/dL`) işaretli gelebilir ancak satırda belirgin uyarı rozeti taşır: **`Birim metinde yok — mmHg varsayıldı`** (kullanıcı isterse tek tıkla değiştirebilir).

3. **Dikey Fiş Karartma / Kırpma Hizalaması (Koşulsuz P0):**
   - Hiçbir istisna olmadan **Faz 1'de doğrudan uygulanır**; `.calc-cropper-stage` gerçek çizilmiş `<img>` dikdörtgenine hizalanır ve `ownedRotatedUrlRef` için `URL.revokeObjectURL` sızıntısı kapatılır.

---

## 4. Aşamalı Uygulama Planı (İş Paketleri ve Dosya Haritası)

### Faz 1 — Kritik Güvenlik, Hızlı Aktar Orta Yolu ve Çıktı Hiyerarşisi

> **Hedef:** KVKK/güvenlik riskini kapatmak ve 15 aracın tamamında çıktı okuma sırasını klinik karar odaklı hâle getirmek.

1. **`LabImageCropper` Dikey Koordinat, Object URL ve "Tam görseli al" Düzeltmesi (`A-P0-02`, `A-P1-09`):**
   - *Dosyalar:* `src/components/calculators/LabImageCropper.tsx`, `src/styles/ui.css`
   - *Değişiklik:* `.calc-cropper-stage` kapsayıcısını `width: fit-content; max-width: 100%; margin-inline: auto;` ile gerçek çizilmiş `<img>` dikdörtgenine kilitle (`.calc-cropper-img` üzerinde `inline-size: auto; max-inline-size: 100%; max-block-size: 26rem;`); hem CBC hem Kan Gazı için belirgin **`Tam görseli al`** düğmesini aktif durum göstergesiyle (`aria-pressed`) sun; prop değişimi ve unmount'ta `ownedRotatedUrlRef.current` için `URL.revokeObjectURL` garantile.
2. **Birimsiz Kan Gazı Değerleri — Pratik Orta Yol (`A-P0-07`, `A-P1-09`):**
   - *Dosyalar:* `functions/src/shared/constants.ts`, `src/lib/pediatrics/parsers/bloodGasTextParser.ts`, `functions/src/bloodGasImportService.ts`, `src/components/calculators/BloodGasQuickImportPanel.tsx`
   - *Değişiklik:* Kan gazı birim dönüşüm sabitlerini `functions/src/shared/constants.ts` altında tekilleştir; sessiz `kPa`/`mmol/L` çevrimini kaldır; Bölüm 3B'deki çakışan aralıklarda `unitId: undefined`, `unitAmbiguous: true`, `selected: false` ve `"Birim seçin"` zorunluluğu (seçilmeden `Onayla ve Aktar` engeli); açık Türkiye aralıklarında `"Birim metinde yok — mmHg/mg/dL varsayıldı"` rozeti. Ayrıca `bloodGasTextParser.ts` kenar hatalarını kapat (`BE - 5,4`, birim içeren parantez temizliği, `HCO3-(P,st)` dışlama, TR `foldTr` `\byaş\b`).
3. **`CalculatorOutputPanel` Uyarı Hiyerarşisi ve Tek Çıktı Düzeni (`A-P1-02`, `A-P1-03`):**
   - *Dosyalar:* `src/components/calculators/CalculatorOutputPanel.tsx`, `src/styles/ui.css`
   - *Değişiklik:*
     - Kart başlığına kompakt **`[Özeti kopyala]`** düğmesi ekle (tek tık kopyalama erişimi korunur).
     - Uyarıları **`critical` → `warning`** sırasıyla üstte açık render et; tüm **`info`** uyarılarını `<details className="calc-info-notes">` içine **`▸ Klinik notlar (N)`** başlığıyla al (`critical` asla katlanmaz).
     - 15 araçta sağ sütundaki çıktı sırası tek şablona hizalanır: **`Uyarılar [critical → warning]` → `Birincil Metrik & Yorum` → `Görsel` → `Tablolar` → `HBYS / Epikriz <pre>` → `▸ Klinik notlar (N)` → `Yasal not`**.
     - **Yatay Mimari Koruması:** `.calc-compute-grid` (`minmax(0, 1fr) minmax(0, 1.15fr)`) 2 sütunlu yapısı ve doğal sayfa kaydırması **korunur**; sağ çıktı sütununa `position: sticky` / `max-height` / `overflow-y: auto` gibi ayrı iç kaydırma kutusu **eklenmez**. Sol formdaki katlanır opsiyonel gruplar ve sağdaki katlanır `info` notları iki sütunun boyunu doğal olarak dengede tutar.
4. **Çıktı Netliği & Eksik Metrik Düzeltmeleri (`A-P1-01`, `A-P1-06`, `A-P1-08`):**
   - **`SIVI-02` (`src/lib/pediatrics/tools/fluidCheck.ts`):** 4 özet metrik kartı ekle (**Toplam Hız & İdame %**, **Glukoz İnfüzyon Hızı (GIR)**, **Ozmolarite & Damar Yolu**, **Günlük Na / K Yükü**) ve bozuk HBYS cümlesini akıcı Türkçeye düzelt.
   - **`SIVI-01` (`src/lib/pediatrics/tools/ivMaintenanceFluid.ts`):** Ek KCl kullanıldığında 500 mL şişe tarifine `Na` katkısı/net Na satırını ekle.
   - **`GEN-06` (`src/lib/pediatrics/tools/bloodGasAnalysis.ts`):** `pH` tüm yüzeylerde **3 ondalık**, `laktat` **2 ondalık**; `summaryLine` içine girilen `K⁺ / Na⁺ / iCa / COHb / MetHb / pO₂ / sO₂` kısa biçimde ekle.
   - **`İMM-01` (`src/lib/pediatrics/tools/immunoglobulins.ts`):** `summaryLine` içine `Min–Maks` / `%95 GA` ve `mg/dL` ekle; `<20 mg/dL` değerlerde 2 ondalık hizala; `%95 GA` seçici etiketine `"(bireysel önerilmez)"` ekle.

---

### Faz 2 — Progressive Disclosure, Form Sadeleştirme ve Üst Chrome Sıkıştırma

> **Hedef:** Uzun formların ilk görünür yüksekliğini yarıya indirmek ve `Hızlı Aktar` sürtünmesini kaldırmak.

1. **`InputFieldGroup` Katlanır Grup Altyapısı (`A-P1-11`):**
   - *Dosyalar:* `src/lib/pediatrics/types.ts`, `src/components/calculators/CalculatorInputForm.tsx`, `src/styles/ui.css`
   - *Değişiklik:*
     - `InputFieldGroup` tipine `collapsible?: boolean; defaultCollapsed?: boolean;` ekle.
     - `group?: InputFieldGroup` alanını yalnızca `NumberInputFieldDef` değil **`SelectInputFieldDef` ve `SegmentedInputFieldDef`** için de destekle (`CalculatorInputForm.tsx:26` güncellemesi — `SIVI-03` katlanır grupları için zorunlu).
     - Kapalı bir grupta dolu alan veya doğrulama hatası varsa: grup başlığında **`(2 değer girildi)`** rozeti göster; hata varsa grubu otomatik açık bırak.
2. **4 Uzun Formun Gruplandırılması (`A-P1-11`):**
   - **`GEN-03` (`pediatricCbc.ts`):** Çekirdek 4'lü (Hb, WBC, PLT + Yaş/Cinsiyet) ve temel indeksler açık; `Lökosit alt tipleri (6)` ve `Eritrosit / Trombosit indeksleri` varsayılan katlanır.
   - **`GEN-06` (`bloodGasAnalysis.ts`):** `Örnek türü + pH, pCO₂, HCO₃⁻, BE` açık; `Oksijenasyon & Metabolik (pO₂, sO₂, Laktat, Glukoz)` + `Elektrolit & Anyon Açığı (Na⁺, K⁺, Cl⁻, iCa, Albümin)` + `Dishemoglobin (COHb, MetHb)` varsayılan katlanır (`Hızlı Aktar` ile veri gelirse dolu gruplar otomatik açılır veya rozetle vurgulanır).
   - **`SIVI-02` (`fluidCheck.ts`):** `Hasta & Temel Mayi + Na/K` açık; `Diğer Katkılar (PO₄, Ca, Mg, NaHCO₃)` ve `Ek İkinci Sıvı` katlanır; **`otherKDaily` / `otherKRate` alanları `otherFluids` alanının hemen altına** taşınır (formun dibinde açılmaz).
   - **`SIVI-03` (`fluidCalculator.ts`):** **Varsayılan `%3 NaCl` (`na3_primary`) korunur.** `Hasta & Hedef Mayi + Na/K/Dekstroz` açık; `İkincil Katkılar (KPO₄, NaHCO₃)` ve `Ayrı İnfüzyon / Ek Sıvı` varsayılan katlanır.
3. **Üst Chrome & Katalog Sıkıştırması (`A-P1-11`):**
   - *Dosyalar:* `src/components/calculators/CalculatorsWorkspace.tsx`, `CalculatorCatalogBar.tsx`, `CalculatorReferencePanel.tsx`, `src/styles/ui.css`
   - *Değişiklik:* `.calc-tool-header` içindeki uzun `tool.summary` paragrafını `CalculatorReferencePanel` üstüne taşı; `"Kurum protokol notu mevcut"` tam genişlik banner'ını kaldırıp `Referans` sekme etiketinde **`Referans · Kurum notu`** rozeti göster; mobilde `PageHeader` ve katalog çip satırını sıkıştır.
4. **`Hızlı Aktar` Sekmesi Ergonomisi & Orta Yol RAM Yönetimi (`A-P1-04`, `A-P1-11`):**
   - *Dosyalar:* `CalculatorsWorkspace.tsx`, `CbcQuickImportPanel.tsx`, `BloodGasQuickImportPanel.tsx`
   - *Değişiklik:*
     - Bulut OCR kapalıyken (`!cloud*ImportEnabled`) **`Metin yapıştır`** kartı 1. sırada, pasif/bilgilendirici OCR kartı altta görünür.
     - Uzun gizlilik paragrafı **tek cümle özet + `▸ Teknik KVKK detayı`** (`<details>`) yapılır.
     - Bölüm 3B'deki **Orta Yol RAM Sıfırlama** eklenir: `Girdileri temizle` ve araç değişiminde anında reset; `Aktar` sonrası üstte `"✓ N parametre aktarıldı — [Yeni hasta için temizle]"` şeridi + 12 dk otomatik zaman aşımı.

---

### Faz 3 — Erişilebilirlik (WCAG), Mobil Ergonomi, Tasarım Sistemi ve Mikro İyileştirmeler

> **Hedef:** Mobil/tablet nöbet kullanımında dokunma hatalarını bitirmek, kontrast ve klavye/ekran okuyucu standartlarını sağlamak.

1. **Tasarım Sistemi & CSS Token Temizliği (`A-P1-12`):**
   - 15 adet tanımsız `.field-hint` → `.ui-field-hint` (`CbcQuickImportPanel.tsx`, `BloodGasQuickImportPanel.tsx`, `LabImageCropper.tsx`).
   - Kategori etiketindeki `StatusChip tone="info"` → nötr ton (`tone="neutral"` veya `.calc-category-chip`).
   - Import panellerindeki ham `<select>`/`<textarea>` → `.form-select` / `.form-textarea`.
   - `ui.css` içindeki hardcoded renk/radius değerlerini tasarım token'larına bağla.
2. **Mobil Dokunma Hedefleri ve WBC Mis-Tap Çözümü (`A-P1-10`):**
   - `@media (pointer: coarse)` altında `.wbc-dir-btn`, `.wbc-mode-btn`, `.calc-import-checkbox`, birim butonları ≥ **44×44 px**.
   - `WbcCounterInputPanel.tsx` hücre köşesindeki `24×24 px` `.wbc-cell-edit-btn` (`✎`) mis-tap riskini gider (üst çubukta `"Elle düzelt"` geçiş modu veya mobilde güvenli ayrılmış hedef).
3. **Kontrast, Renk Körü Desteği ve Klavye Odağı (`A-P1-10`):**
   - WCAG 1.4.11 için `--border-strong` (≥ 3:1 kontrast) ekle ve `tests/unit/theme/contrast.test.ts` içine girdi/çerçeve kontrastlarını dahil et.
   - `CalculatorVisuals.tsx` Asit-Baz Nomogramı: ölü koşulu temizle, durumları yalnızca renkle değil **şekil + sembolle (`✓ / ▲ / ✕`)** ayır.
   - `CalculatorsWorkspace.tsx`: araç değiştiğinde aktif aracın `<h2>` başlığına odak taşı (`tabIndex={-1}` + `focus({ preventScroll: true })`).
   - `CalculatorInputForm.tsx`: segmented skor gruplarında hata varsa `aria-invalid="true"` bağla.
4. **Seçili P2 Mikro UX İyileştirmeleri (`A-P2-01`, `A-P2-03`):**
   - Türkçe birim/dil standardı (`mL`, `mEq/kg/gün`, `Solunum hızı (SS)`, `"tam sayıya aşağı yuvarlanır"` — `Math.floor` jargonunun kullanıcı metninden kaldırılması).
   - >6 alanlı formlarda `Girdileri temizle` için tek satır geri al (`Geri al` toast aksiyonu) veya yanlışlıkla silmeye karşı koruma.
   - `WbcCounterInputPanel` klavye kısayol ipucu, tıklanabilir `50 / 100 / 200` hedef halkaları, dış bağlantılarda `sr-only` ipucu.

---

## 5. Hedef Ekran Önizlemeleri (ASCII Art)

### A. Ortak Üst Kabuk ve Tek Çıktı Sırası (15 Araçta Standart)

```text
+------------------------------------------------------------------------------+
| [Kategori (nötr)]  KOD-XX                                      [☆ Favori]    |
| Araç Başlığı                                                                 |
+------------------------------------------------------------------------------+
| ( Hesapla )   ( Hızlı Aktar* )   ( Referans · Kurum notu )                   |
+--------------------------------------+---------------------------------------+
| GİRDİLER                  [Temizle]  | HESAPLAMA ÇIKTISI   [Özeti kopyala]   |
|                                      | ------------------------------------- |
| [Çekirdek alanlar — açık]            | [!] CRITICAL (asla katlanmaz)         |
|                                      | [▲] WARNING  (kritik hemen altında)   |
| ▸ İsteğe bağlı grup (kapalı) [2/6]   |                                       |
|                                      | +-----------------+-----------------+ |
|                                      | | Birincil Metrik | İkincil Metrik  | |
|                                      | +-----------------+-----------------+ |
|                                      | [Klinik yorum + kaynak notu]          |
|                                      | [SVG Görsel / Nomogram / Gauge]       |
|                                      | [Vurgulu Referans / Reçete Tablosu]   |
|                                      |                                       |
|                                      | HBYS / Epikriz özeti        [Kopyala] |
|                                      | +-----------------------------------+ |
|                                      | | <pre> kopyalanabilir metin        | |
|                                      | +-----------------------------------+ |
|                                      | ▸ Klinik notlar (N) [tüm info'lar]    |
+--------------------------------------+---------------------------------------+
  * Hızlı Aktar yalnızca GEN-03 (CBC) ve GEN-06 (Kan Gazı) araçlarında bulunur.
```

### B. `SIVI-01`, `SIVI-02`, `SIVI-03` Hedef Görünümleri (Yatay `Girdi | Çıktı` Korunarak)

```text
SIVI-01 — İdame Mayi (Sol: Girdiler 1fr  |  Sağ: Hesaplama Çıktısı 1.15fr)
+-----------------------------------+------------------------------------------+
| GİRDİLER                [Temizle] | HESAPLAMA ÇIKTISI        [Özeti kopyala] |
|                                   |                                          |
| Ağırlık [ 14 ] kg                 | [▲] WARNING (idrar / kısıtlama varsa)    |
| İdame % [ 100 ]                   |                                          |
| KCl seçimi: [Yok] [20] [40]       | +------------------+-------------------+ |
| İdrar çıkışı / Sıvı kısıtlama     | | Hız: 50 mL/sa    | Günlük: 1.200 mL  | |
|                                   | +------------------+-------------------+ |
|                                   | [500 mL Şişe Tarifi + ek KCl Na satırı] |
|                                   | [HBYS / Epikriz <pre>]                   |
|                                   | ▸ Klinik notlar (N) [info'lar katlı]     |
+-----------------------------------+------------------------------------------+

SIVI-02 — Mayi Kontrolü (Sol: Girdiler 1fr  |  Sağ: Hesaplama Çıktısı 1.15fr)
+-----------------------------------+------------------------------------------+
| GİRDİLER                [Temizle] | HESAPLAMA ÇIKTISI        [Özeti kopyala] |
|                                   |                                          |
| [Çekirdek — Açık]                 | [!] CRITICAL (santral / K hız sınırı)    |
|  Ağırlık [__] kg · Hız [__] mL/sa | [▲] WARNING  (idrar / >2.400 mL)         |
|  Dekstroz [__] % · Na [__] mEq/L  |                                          |
|  K [__] mEq/L                     | +------------------+-------------------+ |
|                                   | | Hız & %İdame     | GIR (mg/kg/dk)    | |
| ▸ Diğer katkılar (PO₄/Ca/Mg/HCO₃) | +------------------+-------------------+ |
| ▸ Ek ikinci sıvı (+ diğer K)*     | | Ozmolarite / Yol | Günlük Na / K     | |
|   * otherK* hemen altında açılır  | +------------------+-------------------+ |
|                                   | [Bileşen Analiz Tablosu]                 |
|                                   | [Düzeltilmiş HBYS / Epikriz <pre>]       |
|                                   | ▸ Klinik notlar (N)                      |
+-----------------------------------+------------------------------------------+

SIVI-03 — Mayi Hesaplayıcı (Varsayılan %3 NaCl KORUNUR — Yatay Girdi | Çıktı)
+-----------------------------------+------------------------------------------+
| GİRDİLER                [Temizle] | HESAPLAMA ÇIKTISI        [Özeti kopyala] |
|                                   |                                          |
| [Çekirdek — Açık]                 | [!] CRITICAL (varsa)                     |
|  Ağırlık [__] kg · Hedef Hız/%    | [▲] WARNING (%3 NaCl hipertonik, santral)|
|  Dekstroz % · Na (vars: %3 NaCl)  |                                          |
|  Potasyum (KCl)                   | +------------------+-------------------+ |
|                                   | | Hız & Günlük     | GIR & Ozmolarite  | |
| ▸ İkincil Katkılar (KPO₄, NaHCO₃) | +------------------+-------------------+ |
| ▸ Ayrı İnfüzyon / Ek Sıvı         | [500 mL Şişe Reçete Tablosu]             |
|                                   | [HBYS / Epikriz <pre>]                   |
|                                   | ▸ Klinik notlar (N)                      |
+-----------------------------------+------------------------------------------+
```

### C. `GEN-03` (CBC), `GEN-06` (Kan Gazı) ve `Hızlı Aktar` (Yatay `Girdi | Çıktı` Korunarak)

```text
GEN-03 — Pediatrik CBC (Sol: Girdiler 1fr  |  Sağ: Hesaplama Çıktısı 1.15fr)
+-----------------------------------+------------------------------------------+
| GİRDİLER                [Temizle] | HESAPLAMA ÇIKTISI        [Özeti kopyala] |
|                                   |                                          |
| Yaş / Cinsiyet · Mod (Ref/Değerl.)| [▲] WARNING (kritik sitopeni / WHO sınır)|
|                                   |                                          |
| [Çekirdek — Açık]                 | +------------------+-------------------+ |
|  Hb [__] · WBC [__] · PLT [__]    | | Anormal Özet     | Yaş/Cinsiyet Ref  | |
|                                   | +------------------+-------------------+ |
| ▸ Eritrosit indeksleri (MCV..RDW) | [Vurgulu Referans & Sonuç Tablosu]       |
| ▸ Lökosit alt tipleri (NEU..BASO) | [HBYS / Epikriz <pre>]                   |
| ▸ Trombosit & diğer (MPV, NRBC)   | ▸ Klinik notlar (WHO 2024 / CALIPER)     |
+-----------------------------------+------------------------------------------+

GEN-06 — Kan Gazı Analizi (Sol: Girdiler 1fr  |  Sağ: Hesaplama Çıktısı 1.15fr)
+-----------------------------------+------------------------------------------+
| GİRDİLER                [Temizle] | HESAPLAMA ÇIKTISI        [Özeti kopyala] |
|                                   |                                          |
| Örnek türü: [ABG] [VBG] [CBG]     | [!] CRITICAL (pH/K⁺/glukoz kritikse)     |
|                                   | [▲] WARNING  (DKA / VBG ABG eşiği)       |
| [Çekirdek — Açık]                 |                                          |
|  pH (3 ond.) · pCO₂ · HCO₃⁻ · BE  | +------------------+-------------------+ |
|                                   | | Asit-Baz Tanı    | Anyon Açığı / Δ   | |
| ▸ Oksijenasyon & Metabolik (4)    | +------------------+-------------------+ |
| ▸ Elektrolit & Anyon Açığı (5)    | [Yonca Yaprağı Nomogramı (✓ / ▲ / ✕)]    |
| ▸ Dishemoglobin (COHb, MetHb)     | [Parametre Tablosu (pH 3 / Laktat 2 ond)]|
|   * Hızlı Aktar'dan dolu gelen    | [HBYS <pre> (elektrolit/gaz dahil)]      |
|     gruplar otomatik açılır       | ▸ Klinik notlar (N)                      |
+-----------------------------------+------------------------------------------+

Hızlı Aktar Sekmesi (OCR kapalıyken + Pratik Orta Yol):
+------------------------------------------------------------------------------+
| [Gizlilik: Veriler yalnızca tarayıcı belleğinde işlenir. ▸ Teknik KVKK detayı]|
| (Aktarım sonrası şerit):                                                     |
|  ✓ 8 parametre Hesapla sekmesine aktarıldı      [Yeni hasta için temizle]    |
+------------------------------------------------------------------------------+
| 1) Metin Yapıştır (OCR kapalıyken 1. sırada)                                 |
|    [ HBYS / cihaz çıktısını yapıştır... ]               [Metni çözümle]      |
|                                                                              |
|    Onay Tablosu (Kan Gazı Orta Yol Kuralı):                                  |
|     [x] pH      7,280   —                                                    |
|     [x] pCO₂    42      mmHg   (Birim metinde yok — mmHg varsayıldı)         |
|     [ ] Glukoz  25      [Birim seçin ▾]  <-- çakışan aralık: KİLİTLİ         |
|     [x] Laktat  3,40    mmol/L                                               |
|                                                [Seçilenleri Hesapla'ya Aktar]|
|                                                                              |
| 2) Görsel / Fişten Oku (dikey fişte piksel-hizalı karartma + OCR)            |
+------------------------------------------------------------------------------+
```

---

## 6. Etkilenen Testler ve Doğrulama Kriterleri

### A. Güncellenecek Mevcut Testler
- **`tests/unit/pediatrics/CalculatorsWorkspace.test.tsx`** *(satır 151, 244–245, 287, 511–512)*: `copyBox` öğesinin `evalSection` / `metricsGrid` / `interpretation` **öncesinde** olduğunu doğrulayan 4 `compareDocumentPosition` iddiası yeni çıktı sırasına (metrikler üstte, `<pre>` altta, başlıkta `[Özeti kopyala]`) göre güncellenir.
- **`tests/unit/pediatrics/bloodGasTextParser.test.ts`** ve **`bloodGasCloudImport.test.ts`**: Çakışan birimsiz değerlerde (`pCO₂ 12`, `pO₂ 18`, `Glukoz 25`) `selected: false` + `"Birim seçin"`, açık Türkiye aralıklarında (`pCO₂ 42`, `Glukoz 110`) sessiz `kPa`/`mmol/L` dönüşümü olmadan rozetli varsayım, `BE - 5,4`, `HCO3-(P,st)` dışlama, TR `\byaş\b` testleri eklenir.
- **`tests/unit/pediatrics/bloodGas.test.ts`**: `pH` 3 ondalık, `laktat` 2 ondalık ve `summaryLine` elektrolit/gaz eklentileri doğrulanır.
- **`tests/unit/pediatrics/formulas.test.ts`** / **`immunology.test.ts`**: `SIVI-02` 4 özet kartı + HBYS cümlesi, `SIVI-01` ek KCl `Na` satırı, `İMM-01` `Min–Maks`/`%95 GA` + `<20` 2 ondalık doğrulanır.
- **`tests/unit/theme/contrast.test.ts`**: `--border-strong` WCAG 1.4.11 (≥ 3:1) kontrolü eklenir.
- **`e2e/calculators.spec.ts`**: `SIVI-03` varsayılan `%3 NaCl` davranışı ve masaüstünde `.calc-compute-grid` yatay 2 sütunlu (`Sol: Girdi | Sağ: Çıktı`) yerleşimi korunur; katlanır grup açma ve yeni çıktı düzeni smoke kontrolü eklenir.

### B. Eklenecek Yeni Birim Test Dosyaları (`A-P2-04`)
1. `tests/unit/pediatrics/LabImageCropper.test.tsx`: Dikey (`400×1200`) ve yatay (`1200×400`) mock görsellerde karartma kutusunun piksel doğruluğu, 90° döndürme ve `URL.revokeObjectURL` çağrısı.
2. `tests/unit/pediatrics/QuickImportPanels.test.tsx`: `Girdileri temizle` / araç değişimi sonrası reset, `Aktar` sonrası `"Yeni hasta için temizle"` şeridi + zaman aşımı, OCR kapalıyken Metin Yapıştır 1. sıra, çakışan birimsiz satırda `"Birim seçin"` aktarım engeli.
3. `tests/unit/pediatrics/CalculatorVisuals.test.tsx`: Asit-baz nomogramı ABG/VBG + `mixed_or_borderline` metin/şekil ayrımı (`✓ / ▲ / ✕`).

### C. Faz Sonu Doğrulama Komutları

```powershell
npx tsc --noEmit; npm --prefix functions run typecheck; npx vitest run --project unit --reporter=dot; npm run lint
```

*(Firebase emülatörlü `npm run test:functions` ve Playwright `e2e/calculators.spec.ts` ilgili ortam açıldığında ek olarak çalıştırılır.)*
