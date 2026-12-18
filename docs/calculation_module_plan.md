# Pediatri Hesaplamaları Modülü — Mimari ve Uygulama Planı

> **Durum:** Onaylandı (2026-12-18; D30, F16.1–F16.4; uzman konsensusu [`suggestion_calculation_module_plan.md`](./suggestion_calculation_module_plan.md) kritik kararları `K-A1`, `K-E1`–`K-E4`, `K-F1`–`K-F3` işlenmiştir)
> **Kapsam:** `/calculators` modülünün "Yakında" yer tutucu yapısından, doğrulanmış saf fonksiyon motorlu ve şeffaf 3 ekranlı (`Girdi → Çıktı` + `Referans`) çalışan klinik hesaplayıcı mimarisine geçişi.
> **Revizyon kaydı:** [`docs/revision/REVISION_PLAN.md`](./revision/REVISION_PLAN.md) §3 **D8 → D30** olarak güncellenmiş ve §1 İlerleme Tablosu'na **F16.1–F16.4** işlenmiştir.

---

## 1. Amaç, Kapsam ve Mevcut Durumla İlişki

### 1.1 Mevcut Durum
Platformda `/calculators` rotası ([`src/app/(protected)/calculators/page.tsx`](../src/app/(protected)/calculators/page.tsx)) `REVISION_PLAN.md` **F7.4 / D8** kararı gereği şu an hiçbir hesaplama yapmamakta; 5 bileşik kategoriyi (`calc_holliday_segar`, `calc_bsa_schwartz`, `calc_pals_emergency`, `calc_neonatal_bilirubin`, `calc_growth_clinical_scores`) "Yakında" kartları olarak listelemekte ve yalnızca eğitim sorumlularının (admin) `calculators_config/{id}` dokümanlarına **Klinik Protokol Notu** (`updateCalculatorConfig` callable) kaydetmesine izin vermektedir.

### 1.2 Hedeflenen Mimari
Yeni versiyonda her pediatrik hesaplama aracı:
1. **Arka plan hesaplama katmanı (Saf Fonksiyon / Zincir):** Yan etkisiz, tarayıcı belleğinde çalışan, deterministik TypeScript fonksiyonları veya sabit fonksiyon zincirleri (`pipeline`). Tüm klinik doğrulama, birim dönüşümü ve adım adım ara değer üretimi bu katmanda gerçekleşir.
2. **Ön yüz 3 ekranlı yapı:**
   - **Girdi Ekranı (`Input`):** Hekimin manuel gireceği klinik parametreler (Türkçe ondalık desteği, birim anahtarı, anlık alan doğrulaması).
   - **Çıktı Ekranı (`Output`):** Arkadaki fonksiyonun ürettiği sayısal, metinsel, tablo ve saf SVG görsel çıktıları; tek tıkla tekil değer veya HBYS/epikrize uygun klinik özet kopyalama; klinik güvenlik uyarıları (`Alert`).
   - **Referans Ekranı (`References`):** Hesaplama mantığının tam şeffaflığı — matematiksel formül, girilen değerlerle canlı adım adım çözüm, geçerlilik aralığı/kısıtlar, bilimsel yayınlar (DOI/PMID) ve kurumun klinik protokol notu.

### 1.3 Kapsam İlkesi ("Dürüst Arayüz")
Katalogda **yalnızca gerçekten çalışan, doğrulanmış aktif araçlar** yer alır. Büyük veri tabloları ve ekstra klinik doğrulama yükü taşıyan Faz 2 araçları (PALS Resüsitasyon, AAP 2022 Bilirubin eğrileri, WHO/Neyzi LMS Persentilleri) arayüzde "Yakında" yer tutucusu olarak listelenmez; hazır olduklarında doğrudan aktif araç olarak eklenir.

---

## 2. Karara Bağlanan Temel Tasarım İlkeleri

Görüşme (`/grill-me`) sürecinde netleştirilen 10 temel mimari ve klinik karar:

| # | Karar Alanı | Kararlaştırılan Yaklaşım | Gerekçe ve Klinik Fayda |
|---|---|---|---|
| **1** | **Katalog Granülaritesi** | **Atomik ve modüler katalog.** Her klinik formül/hesaplama ayrı, odaklı bir araçtır (ör. VYA Costeff ayrı, Schwartz eGFR ayrı). | Karmaşıklığı azaltır; yeni araç eklemek yalnızca yeni bir tanım dosyası + test eklemek kadar sadeleşir. |
| **2** | **Sayfa Yerleşimi ve Gezinme** | **Tek sayfa Master-Detail (`/calculators`).** Masaüstünde solda aranabilir/süzülebilir araç listesi + sağda çalışma alanı; mobilde liste ↔ araç görünümü (`Geri` düğmesi ile). Seçili araç `?tool=<id>` URL sorgu parametresinde tutulur. | Hekim sayfadan ayrılmadan araçlar arası hızlı geçiş yapar; URL paylaşılabilir/yenilenebilir olur (**hasta girdisi asla URL'ye yazılmaz**). |
| **3** | **Çalışma Alanı ve Hesaplama Tetiklemesi** | Sağ panelde 2 sekme: **`Hesapla`** ve **`Referans`**. `Hesapla` sekmesinde Girdi ve Çıktı ekranları geniş ekranda (`≥ 1200px`) yan yana (dar/mobil ekranda üst-alt) yer alır. Geçerli zorunlu girdiler tamamlandığında çıktı **anlık** hesaplanır; girdi eksik veya geçersiz olduğunda eski çıktı **anında temizlenir**. | Hızlı poliklinik/nöbet kullanımı sağlarken, girdi değiştirildiğinde ekranda bayat (yanlış hastaya ait) eski sonucun kalmasını engeller. |
| **4** | **Çok Formüllü Kavramlar** | **Tek araç = tek sabit formül veya sabit zincir.** Aynı kavramın farklı formülleri soldaki listede ayrı araçlardır (örn. `VYA — Costeff (Ağırlıktan)` ve `VYA — Mosteller (Boy ve Ağırlıktan)`). Çok adımlı araçlar (Defisit+İdame) sabit bir fonksiyon zinciri çalıştırır; ortak alt formüller paylaşılır. | Hangi formülün çalıştığı her an nettir; gizli formül değişimi kaynaklı yanlış yorumlama riski ortadan kalkar. |
| **5** | **Hasta Verisi İzolasyonu ve KVKK** | **Tam sıfırlama ve yalnızca RAM.** Her araç boş girdilerle başlar; araçlar arası otomatik kilo/boy/yaş taşınmaz. Hiçbir hasta ölçümü Firestore'a, `localStorage`/`sessionStorage`'a, URL'ye veya denetim loglarına yazılmaz. | Yanlış hastaya ait eski kilo/yaşla hesaplama yapma (hasta güvenliği) riskini sıfırlar ve KVKK uyumluluğunu korur. |
| **6** | **Çıktı Yapı Taşları ve Kopyalama** | 4 standart çıktı bloğu: (1) Sayısal kartlar (`JetBrains Mono`, `tabular-nums`), (2) Klinik yorum/metin, (3) Döküm tablosu, (4) Saf erişilebilir SVG görsel. **2 düzeyli kopyalama:** tekil değer kopyalama + HBYS/epikrize hazır **"Klinik özeti kopyala"** (kritik uyarılar özete otomatik eklenir). | Tıbbi notlara tek tıkla hatasız aktarım; kritik uyarıların kopyalanan özette de korunması. |
| **7** | **Referans Ekranı ve Protokol Notları** | 5 standart bölüm: (1) Formül & algoritma, (2) Girilen değerlerle canlı adım adım çözüm, (3) Geçerlilik aralığı & klinik kısıtlar, (4) Bilimsel yayınlar (DOI/PMID), (5) Kurumun Klinik Protokol Notu (`calculators_config/{id}`). Araçta protokol notu varsa `Hesapla` sekmesinde de kısa şerit görünür. | "Kara kutu" algısını ortadan kaldırır; eğitim hastanesinde asistan eğitimi ve kurum protokolüne uyumu destekler. |
| **8** | **Klinik Güvenlik Sınırları (Guardrails)** | **İki katmanlı koruma:** (1) *Sert sınırlar* (imkansız değerler → hesaplama engellenir, alan altı hata gösterilir, eski çıktı temizlenir); (2) *Yumuşak/kritik uyarılar* (geçerlilik aralığı dışı veya klinik tehlike eşiği → sarı/kırmızı `Alert` + kopyalanan özete uyarı eklenir) + sabit kısa sorumluluk notu. | Fizyolojik dışı yazım hatalarını (örn. kilo `0` veya `1500 kg`) durdururken acil/uç hastalarda hekimi gereksiz onay kilidiyle yavaşlatmaz. |
| **9** | **Türkçe Klinik Ergonomi ve Favoriler** | Ondalık ayırıcıda hem `,` hem `.` kabulü; Türkçe çıktı biçimi (`0,54 m²`); alan içi birim anahtarı (`kg / g`, `mg/dL / µmol/L`, `yıl / ay / gün`); ve Firestore `users/{uid}.favoriteCalculators` üzerinden cihazlar arası senkronlu **Favoriler**. | Türkçe klavye/numpad farklarını ortadan kaldırır; telefon ve poliklinik PC'sinde aynı sabitlenmiş araç listesini sunar. |
| **10** | **Aşamalı Yol Haritası** | **Faz 1:** Çekirdek motor + 9 yüksek güvenli kapalı formüllü/skor aracı. **Faz 2:** Büyük veri tablolular ve yüksek riskli araçlar (PALS resüsitasyon, AAP 2022 Bilirubin eğrileri, WHO/Neyzi LMS Persentilleri). | İlk sürümde klinik hata riski düşük, birim testleriyle %100 doğrulanmış araçlarla güvenle canlıya çıkış sağlar. |

---

## 3. Kullanıcı Deneyimi (UX) ve 3 Ekran Akışı

### 3.1 Master-Detail Sayfa Yerleşimi (`/calculators`)

```
┌─────────────────────────────────────────────────────────────────────────────────┐
│ PageHeader: Pediatri Hesaplamaları                                              │
├──────────────────────────┬──────────────────────────────────────────────────────┤
│ SOL PANEL (Araç Kataloğu)│ SAĞ PANEL (Aktif Araç Çalışma Alanı)                 │
│                          │ ┌──────────────────────────────────────────────────┐ │
│ [ Ara: BSA, eGFR, sıvı ] │ │ ★ VYA — Costeff (Ağırlıktan)   [Antropometri]    │ │
│ [Tümü][Antrop.][Sıvı]... │ │   [☆ Favori]  [Girdileri temizle]                │ │
│                          │ ├──────────────────────────────────────────────────┤ │
│ ★ FAVORİLER (varsa)      │ │ (i) Kurum Protokol Notu özeti (varsa)            │ │
│  • Holliday-Segar İdame  │ ├──────────────────────┬───────────────────────────┤ │
│  • Bedside Schwartz eGFR │ │ [ Hesapla ]          │ [ Referans ]              │ │
│                          │ ├──────────────────────┴───────────────────────────┤ │
│ TÜM ARAÇLAR              │ │ ┌── GİRDİ EKRANI ──────┐ ┌── ÇIKTI EKRANI ─────┐ │ │
│  Antropometri            │ │ │ Vücut ağırlığı       │ │ [!] Uyarı (varsa)   │ │ │
│  ▸ VYA — Costeff (Seçili)│ │ │ [ 12,5 ]  [kg | g]   │ │ ┌─────────────────┐ │ │ │
│  • VYA — Mosteller       │ │ │ (varsa hata mesajı)  │ │ │ 0,56 m²  [Kopy.]│ │ │ │
│  • Prematüre Düz. Yaş    │ │ │                      │ │ └─────────────────┘ │ │ │
│  Sıvı ve Elektrolit      │ │ │                      │ │ SVG Görsel (varsa)  │ │ │
│  • Holliday-Segar İdame  │ │ │                      │ │ Tablo / Yorum       │ │ │
│  • Dehidratasyon Sıvı    │ │ │                      │ │ [Klinik Özeti Kopy.]│ │ │
│  Nefroloji / Acil...     │ │ │                      │ │ Kısa sorumluluk notu│ │ │
│                          │ │ └──────────────────────┘ └─────────────────────┘ │ │
└──────────────────────────┴──────────────────────────────────────────────────────┘
```

**Duyarlı Kırılma Noktaları (`AppShell` `960px` ile hizalı):**
- **Mobil (`< 960px`):** İlk açılışta `?tool=` yoksa yalnızca **Sol Panel (Araç Kataloğu)** görünür; bir araca dokunulunca `?tool=<id>` ayarlanır ve **Sağ Panel** tam genişlikte açılır, üstte `← Tüm hesaplayıcılar` düğmesi yer alır. `Hesapla` sekmesinde **Girdi Ekranı** üstte, **Çıktı Ekranı** altında sıralanır.
- **Orta Masaüstü (`960px – 1199px`):** `AppShell` sol menüsü ile birlikte Master-Detail (`Sol Panel + Sağ Panel`) 2 sütunu açılır; 4 sütun sıkışmasını önlemek için Sağ Panel içindeki `Girdi` üstte, `Çıktı` altta dikey sıralanır.
- **Geniş Masaüstü (`≥ 1200px`):** Sağ Panel içindeki **Girdi Ekranı** ve **Çıktı Ekranı** yan yana yerleşir.

### 3.2 Sol Panel — Arama, Kategoriler ve Favoriler
- **Türkçe-duyarsız arama:** `toLocaleLowerCase("tr-TR")` + aksan/şapka normalizasyonu ile araç adı, formül adı, kategori ve gizli anahtar kelimelerde (örn. `"vya"`, `"bsa"`, `"egfr"`, `"kreatinin"`, `"krup"`, `"preterm"`, `"gks"`) anlık süzme.
- **Kategori çipleri:** `Tümü`, `Antropometri`, `Sıvı ve Elektrolit`, `Nefroloji`, `Neonatoloji`, `Acil ve Skorlar`.
- **Sabitlenen Favoriler grubu:** Kullanıcının yıldızladığı araçlar listenin en üstünde ayrı bir `Favoriler` bölümünde görünür (yine de kategorideki yerinde kalır; arama aktifse yalnızca eşleşen favoriler görünür).

### 3.3 Sağ Panel — Çalışma Alanı Davranışı

#### A) `Hesapla` Sekmesi (Girdi + Çıktı)
1. **Girdi Ekranı:**
   - Mevcut [`Field`](../src/components/ui/Field.tsx) bileşeniyle uyumlu erişilebilir etiketler, birim anahtarı (`[kg | g]`, `[mg/dL | µmol/L]`, `[yıl | ay | gün]`) ve açıklayıcı ipuçları.
   - Sayısal alanlarda `type="text"` + `inputMode="decimal"` kullanılır (tarayıcıların locale virgül/nokta tutarsızlığını aşmak ve `,` ile `.` girişini eşit biçimde kabul etmek için).
   - İmkansız değer girildiğinde (ör. `0`, negatif, metin, fizyolojik üst sınır aşımı) alan altında anında Türkçe hata gösterilir ve sağdaki Çıktı Ekranı temizlenir.
   - **Araç değiştirme izolasyonu:** Soldan başka bir araç seçildiğinde React form durumu (`key={selectedTool.id}`) tamamen sıfırlanır; eski aracın girdileri yeni araca aktarılmaz.
2. **Çıktı Ekranı:**
   - Zorunlu girdiler eksikse veya sert doğrulama hatası varsa nötr boş durum (`EmptyState`) gösterilir: *"Sonuçları görmek için sol taraftaki gerekli parametreleri girin."*
   - Girdiler geçerliyse sırasıyla şu bileşenler görünür:
     1. **Klinik Uyarı Şeritleri (`Alert`):** Tetiklenen `warning` (sarı) veya `critical` (kırmızı) uyarılar en üstte yer alır.
     2. **Sayısal Sonuç Kartları:** Birincil (büyük vurgu) ve ikincil metrikler; değerler `JetBrains Mono` ve `tabular-nums` ile Türkçe biçimde (`0,54 m²`) gösterilir; her kartın sağında tek tık **"Değeri kopyala"** düğmesi bulunur.
     3. **Klinik Yorum & Döküm Tablosu (araç destekliyorsa):** Örneğin Holliday-Segar ağırlık dilimleri (`0–10`, `10–20`, `>20 kg`) veya KDIGO evre açıklaması.
     4. **Saf SVG Görsel (araç destekliyorsa):** Örneğin pGKS/Westley/Apgar/Schwartz şiddet/evre ölçek çubuğu veya Dehidratasyon ilk 8 saat / sonraki 16 saat yığılmış dağılım çubuğu.
     5. **HBYS / Epikriz Kopyalama Alanı:** Önizlemeli tek satır/çok satır özet + **"Klinik özeti kopyala"** düğmesi (`Toast` ile onay). Kopyalanan özet, kritik uyarı tetiklendiyse `[UYARI: ...]` satırını otomatik içerir.
     6. **Sabit Sorumluluk Notu:** *"Bu araç klinik karar destek amaçlıdır; tedavi kararları hastanın klinik durumu ve kurum protokolleri ile birlikte değerlendirilmelidir."*

#### B) `Referans` Sekmesi (5 Standart Bölüm)
1. **Formül ve Algoritma Açıklaması:** Net matematiksel denklem, sabitler, değişkenlerin birimleri ve çok adımlı araçlarda aşama sırası.
2. **Canlı Adım Adım Çözüm:** O anda `Hesapla` sekmesinde geçerli girdiler varsa, hekimin girdiği sayılar formülün yerine konularak adım adım ara işlemler gösterilir (girdi yoksa örnek senaryo veya *"Canlı çözümü görmek için Hesapla sekmesinden değer girin"* notu).
3. **Geçerlilik Aralığı, Varsayımlar ve Kısıtlar:** Formülün geliştirildiği yaş/kilo popülasyonu, ne zaman kullanılmaması gerektiği (örn. ödem/amputasyon/yenidoğan/akut kreatinin değişimi).
4. **Bilimsel Yayınlar ve Kılavuzlar:** Yazar(lar), yıl, makale başlığı, dergi, DOI/PMID bağlantıları.
5. **Kurumun Klinik Protokol Notu (`calculators_config/{id}`):** Mevcut admin düzenleme altyapısı korunur. Eğitim sorumlusu mevcut `NoteDialog` üzerinden her atomik araca protokol notu ekleyip kaldırabilir; hekimler bunu canlı görür (`useCalculatorNotes`). Not tanımlıysa `Hesapla` sekmesinin üstünde de kısa bir bilgi bandı (*"Kurum protokol notu mevcut — ayrıntılar Referans sekmesinde"*) gösterilir.

### 3.4 Erişilebilirlik (WCAG 2.1 AA)
- Sekmeler mevcut [`Tabs`](../src/components/ui/Tabs.tsx) bileşeniyle (WAI-ARIA roving tabindex, `keepMounted` ile sekme değiştirince girdilerin korunması) kurulur.
- Uyarı kutuları [`Alert`](../src/components/ui/Alert.tsx) (`role="status"` / `role="alert"`), kopyalama bildirimleri [`Toast`](../src/components/ui/Toast.tsx) kullanır.
- Tüm SVG görsellerde `role="img"` + açıklayıcı `aria-label` bulunur; eşik ve şiddet bilgisi asla yalnızca renkle verilmez, yanında mutlaka metin etiketi ve sayısal işaretçi yer alır.
- Mevcut `e2e/a11y.spec.ts` (`@axe-core/playwright`) ve `expectNoHorizontalOverflow` kuralları masaüstü + mobil projelerinde sıfır ciddi/kritik ihlalle geçer.

---

## 4. Teknik Mimari ve Veri Sözleşmeleri

### 4.1 Klasör ve Dosya Haritası

```
functions/src/
├── shared/
│   ├── constants.ts            # CALCULATOR_IDS (9 atomik ID — F16.3'te geçilir), CALCULATOR_CATEGORIES, LIMITS.maxFavoriteCalculators
│   ├── types.ts                # MemberDoc.favoriteCalculators?: CalculatorId[], CalculatorConfigDoc (korunur)
│   └── schemas.ts              # UpdateCalculatorFavoritesRequest/Response, ExportMemberDataResponse.profile.favoriteCalculators, CALLABLES
├── calculatorsService.ts       # updateCalculatorConfig (admin, mevcut) + updateCalculatorFavorites (member, yeni)
├── privacyService.ts           # exportMemberData profil çıktısına favoriteCalculators eklenir (yoksa [])
└── index.ts                    # updateCalculatorFavorites export

src/
├── lib/
│   ├── auth/
│   │   ├── types.ts            # ClinicMemberSession.favoriteCalculators: CalculatorId[]
│   │   └── ClinicSessionContext.tsx  # Profil snapshot'ından favoriteCalculators okunur
│   ├── firebase/
│   │   └── callables.ts        # updateCalculatorFavorites istemci çağrısı
│   └── pediatrics/
│       ├── types.ts            # Çekirdek motor tipleri (InputFieldDef, CalculatorDefinition, CalculatorResult, vb.)
│       ├── units.ts            # Türkçe ondalık ayrıştırıcı (parseDecimalInput), birim dönüşümleri, sayı biçimleme
│       ├── config.ts           # Mevcut useCalculatorNotes() (calculators_config dinleyicisi)
│       ├── formulas/           # Yeniden kullanılabilir saf klinik fonksiyonlar (alt katman)
│       │   ├── bsa.ts          # costeffBsa, mostellerBsa
│       │   ├── fluids.ts       # hollidaySegarMaintenance, dehydrationDeficit, plan24hHydration
│       │   ├── renal.ts        # bedsideSchwartzEgfr, classifyKdigoGfr
│       │   ├── neonatal.ts     # calculateCorrectedAge, calculateApgarTotal
│       │   └── scores.ts       # calculatePediatricGcs, calculateWestleyCroup
│       ├── tools/              # Her atomik araç için tek bildirim modülü (Girdi + Zincir + Çıktı + Referans)
│       │   ├── bsaCosteff.ts
│       │   ├── bsaMosteller.ts
│       │   ├── correctedAge.ts
│       │   ├── hollidaySegar.ts
│       │   ├── dehydrationFluid.ts
│       │   ├── schwartzEgfr.ts
│       │   ├── pediatricGcs.ts
│       │   ├── westleyCroup.ts
│       │   └── apgarScore.ts
│       ├── registry.ts         # Katalog, Türkçe arama, klinik özet formatlayıcı (F16.3'te CALCULATOR_IDS ile 1-1 bağlanır)
│       └── index.ts            # Tek giriş noktası export'ları
├── components/calculators/
│   ├── CalculatorsWorkspace.tsx       # Master-detail orkestratör (?tool= senkronu, mobil görünüm, araç izolasyonu)
│   ├── CalculatorSidebar.tsx          # Arama, kategori çipleri, Favoriler grubu, araç listesi
│   ├── CalculatorInputForm.tsx        # Bildirimsel InputFieldDef form üreteci + birim anahtarı + temizle
│   ├── CalculatorOutputPanel.tsx      # Uyarılar, metrik kartları, tablo, SVG, 2 düzeyli kopyalama, sorumluluk notu
│   ├── CalculatorVisuals.tsx          # Saf SVG RangeGaugeVisual ve StackedBarVisual (Faz 2 Chart2D hazırlığı)
│   ├── CalculatorReferencePanel.tsx   # 5 standart referans bölümü + canlı adım çözüm + admin NoteDialog
│   └── Calculators.tsx                # Geriye dönük temiz sarmalayıcı veya kaldırılıp page.tsx'ten CalculatorsWorkspace kullanımı
└── styles/
    └── ui.css                  # Master-detail (< 960px mobil, ≥ 1200px Girdi|Çıktı yan yana), metrik kartları (--font-mono), SVG stilleri
```

### 4.2 Çekirdek TypeScript Arayüz Tasarımı (`src/lib/pediatrics/types.ts`)

```ts
import type { CalculatorId } from "@shared/constants";
import type { Tone } from "@/components/ui/cx";

export type CalculatorCategory =
  | "anthropometry"
  | "fluids"
  | "nephrology"
  | "neonatology"
  | "emergency_scores";

export interface UnitOption {
  id: string;        // ör. "kg", "g", "mg_dl", "umol_l", "years", "months", "days"
  label: string;     // arayüzde kısa gösterim: "kg", "g", "mg/dL", "µmol/L"
  /** Girdiyi formülün kanonik birimine çevirir. */
  toCanonical: (value: number) => number;
  /** Hata mesajları için kanonik birimdeki alt/üst sınırı kullanıcı birimine çevirir. */
  fromCanonical?: (canonicalValue: number) => number;
}

export type InputFieldDef =
  | {
      kind: "number";
      id: string;
      label: string;
      required: boolean;
      placeholder?: string;
      hint?: string;
      canonicalUnit: string;
      units?: UnitOption[];       // yoksa tek sabit birim gösterilir
      defaultUnitId?: string;
      hardMin?: number;           // kanonik birimde dahil (veya exclusiveMin ile hariç)
      exclusiveMin?: boolean;
      hardMax?: number;
      integerOnly?: boolean;
    }
  | {
      kind: "select" | "segmented";
      id: string;
      label: string;
      required: boolean;
      hint?: string;
      defaultValue?: string;
      options: Array<{ value: string; label: string; description?: string }>;
    }
  | {
      kind: "date";
      id: string;
      label: string;
      required: boolean;
      hint?: string;
      defaultToday?: boolean;
    };

/** Kullanıcının formda tuttuğu ham (yalnızca RAM) alan değerleri. */
export type RawInputValues = Record<string, { raw: string; unitId?: string }>;

/** Ayrıştırılmış ve kanonik birime çevrilmiş değerler (örn. kg, cm, mg/dL, gün). */
export type CanonicalInputs = Record<string, number | string | null>;

export interface CalculationStep {
  label: string;        // ör. "Adım 1 — Pay (4 × W + 7)"
  expression: string;   // ör. "(4 × 12,5) + 7 = 57"
  resultText: string;   // ör. "57"
}

export interface ClinicalWarning {
  id: string;
  severity: "info" | "warning" | "critical";
  title: string;
  message: string;
  /** true ise HBYS'ye kopyalanan klinik özete `[UYARI]` satırı olarak eklenir. */
  includeInCopy?: boolean;
}

export interface OutputMetric {
  id: string;
  label: string;
  valueText: string;     // Türkçe biçimli değer, ör. "0,54"
  unit?: string;         // ör. "m²"
  sublabel?: string;     // ör. "KDIGO Evre G2 (Hafif azalmış)"
  primary?: boolean;     // ana sonuç vurgusu
  tone?: Tone;           // "info" | "success" | "warning" | "critical"
  copyText: string;      // tekil kopyalama değeri, ör. "0,54 m²"
}

export interface OutputTable {
  caption: string;
  columns: string[];
  rows: string[][];
}

export type OutputVisual =
  | {
      kind: "gauge";
      title: string;
      min: number;
      max: number;
      value: number;
      valueLabel: string;
      bands: Array<{ from: number; to: number; label: string; tone: Tone }>;
      /** Örn. KDIGO gibi düşük=kötü ya da yüksek=kötü yönünü açıklamak için opsiyonel alt not. */
      note?: string;
    }
  | {
      kind: "stackedBar";
      title: string;
      unit: string;
      bars: Array<{
        label: string;
        totalLabel: string;
        segments: Array<{ label: string; value: number; tone: "info" | "warning" | "success" }>;
      }>;
    }
  | {
      kind: "chart2d"; // Faz 2 için genişleme noktası (Bilirubin / Persentil eğrileri)
      title: string;
      xAxisLabel: string;
      yAxisLabel: string;
      series: Array<{ id: string; label: string; points: Array<[number, number]> }>;
      patientPoint: { x: number; y: number; label: string };
    };

export interface CalculatorResult {
  metrics: OutputMetric[];
  interpretation?: { title?: string; text: string; tone?: Tone };
  tables?: OutputTable[];
  visuals?: OutputVisual[];
  warnings: ClinicalWarning[];
  steps: CalculationStep[];
  /** HBYS / epikriz için kısa, net kopyalama şablonu (uyarılar formatlayıcı tarafından eklenir). */
  summaryLine: string;
}

export interface ScientificReference {
  citation: string;
  year: number;
  doi?: string;
  pmid?: string;
  url?: string;
}

export interface CalculatorDefinition {
  id: CalculatorId;
  code: string;                 // ör. "ANT-01"
  title: string;                // ör. "Vücut Yüzey Alanı (VYA) — Costeff"
  shortTitle: string;           // ör. "VYA — Costeff"
  category: CalculatorCategory;
  categoryLabel: string;
  summary: string;
  keywords: string[];           // Türkçe arama anahtar kelimeleri ("bsa", "costeff", "yüzey")
  inputs: InputFieldDef[];
  /** Formülü ve sabitleri açıklar (Referans Ekranı §1). */
  formulaSummary: string[];
  /** Geçerlilik aralığı, varsayımlar ve klinik kısıtlar (Referans Ekranı §3). */
  validityAndLimits: string[];
  /** Bilimsel kaynaklar (Referans Ekranı §4). */
  references: ScientificReference[];
  /** Ham girdileri doğrular; alan bazlı sert hata mesajları veya kanonik girdiler döner. */
  validate: (raw: RawInputValues) =>
    | { ok: true; canonical: CanonicalInputs }
    | { ok: false; fieldErrors: Record<string, string>; formError?: string };
  /** Saf deterministik hesaplama fonksiyonu (veya sabit fonksiyon zinciri). */
  compute: (canonical: CanonicalInputs) => CalculatorResult;
}
```

### 4.3 Paylaşılan Sözleşmeler, Callable ve Güvenlik Kuralları

1. **`functions/src/shared/constants.ts`:**
   - Eski 5 bileşik kimlik (`calc_holliday_segar`, `calc_bsa_schwartz`, `calc_pals_emergency`, `calc_neonatal_bilirubin`, `calc_growth_clinical_scores`) yerine Faz 1'in 9 atomik kimliği tanımlanır (**not:** ara adımlarda `typecheck`/`build`/`e2e` kırılmaması için bu değişim `§8` **F16.3** atomik geçiş adımında katalog, arayüz ve testlerle birlikte uygulanır):
     ```ts
     export const CALCULATOR_IDS = [
       "bsa_costeff",
       "bsa_mosteller",
       "corrected_age",
       "holliday_segar",
       "dehydration_fluid",
       "schwartz_egfr",
       "pediatric_gcs",
       "westley_croup",
       "apgar_score",
     ] as const;
     ```
   - `LIMITS.maxFavoriteCalculators = 20` eklenir (Faz 2 büyümesine yer bırakır).

2. **Favoriler (Firestore Senkronizasyonu):**
   - `MemberDoc<T>` (`functions/src/shared/types.ts`) içine `favoriteCalculators?: CalculatorId[]` alanı eklenir.
   - Yeni şema ve KVKK şema güncellemesi (`functions/src/shared/schemas.ts`):
     ```ts
     export const UpdateCalculatorFavoritesRequest = z.object({
       favoriteIds: z
         .array(z.enum(CALCULATOR_IDS, { error: "Geçersiz hesaplayıcı kimliği." }))
         .max(LIMITS.maxFavoriteCalculators, { error: `En fazla ${LIMITS.maxFavoriteCalculators} favori seçilebilir.` }),
     });
     export const UpdateCalculatorFavoritesResponse = z.object({
       favoriteIds: z.array(z.enum(CALCULATOR_IDS)),
     });
     ```
     - `ExportMemberDataResponse.shape.profile` içine `favoriteCalculators: z.array(z.string())` eklenir (`z.enum(CALCULATOR_IDS)` yerine `z.string()` kullanılarak eski/emekli kimliklerde KVKK dışa aktarımının `bad-response` hatası vermesi önlenir).
   - Yeni callable (`functions/src/calculatorsService.ts`) — gereksiz `rateLimit` karmaşıklığı eklenmez (`acceptConsent` ve `updateCalculatorConfig` ile tutarlı):
     ```ts
     export const updateCalculatorFavorites = defineCallable("updateCalculatorFavorites", "member", async (data, actor) => {
       const uniqueIds = Array.from(new Set(data.favoriteIds));
       await getFirestore().collection(COLLECTIONS.users).doc(actor.uid).update({
         favoriteCalculators: uniqueIds,
       });
       return { favoriteIds: uniqueIds };
     });
     ```
   - **Güvenlik kuralları (`firestore.rules`):** Mevcut kurallar **değişmez**. İstemcinin `users/{uid}` ve `calculators_config/{calcId}` koleksiyonlarına doğrudan yazması zaten kapalıdır (`allow create, update, delete: if false;`).
   - **Okuma maliyeti sıfır:** `ClinicSessionContext` halihazırda kullanıcının kendi `users/{uid}` dokümanını `onSnapshot` ile canlı dinlemektedir; `favoriteCalculators` alanı ek bir okuma maliyeti olmadan `session.favoriteCalculators` üzerinden tüm oturuma ve cihazlara anlık yansır.
   - **KVKK uyumu:** `functions/src/privacyService.ts › exportMemberData` yanıtında `profile.favoriteCalculators` alanı `Array.isArray(profile.favoriteCalculators) ? profile.favoriteCalculators : []` varsayılanıyla döndürülür; `deleteMember` zaten `users/{uid}` belgesini tamamen silmektedir. Favoriler yalnızca araç kimliklerinden oluştuğu için hasta verisi içermez.

3. **Eski `calculators_config` Dokümanları ve Testlerin Göç Notu:**
   - Emülatör/staging ortamında eski 5 ID (`calc_*`) altında yazılmış protokol notu dokümanları varsa, F16 geçişi sırasında ilgili admin notlarının yeni atomik kimliklere taşınması ve eski `calc_*` dokümanlarının temizlenmesi için tek seferlik kontrol listesi/notu uygulanır (`functions/test/calculators.test.ts`, `functions/test/privacy.test.ts` satır `129` ve `e2e/calculators.spec.ts` F16.3'te yeni ID'lere geçirilir).

---

## 5. Faz 1 Çekirdek Kataloğu — 9 Atomik Araç Spesifikasyonu

> **Türkçe sayı biçimlendirme kuralı:** Tüm sayısal girdilerde hem `,` hem `.` ondalık ayırıcı olarak kabul edilir; çıktı ve kopyalama metinlerinde `Intl.NumberFormat("tr-TR")` ile virgüllü biçim (`0,54`) üretilir.

---

### Araç 1: `bsa_costeff` — Vücut Yüzey Alanı (VYA) — Costeff
- **Kategori:** Antropometri (`ANT-01`)
- **Arama etiketleri:** `vya`, `bsa`, `costeff`, `vücut yüzey alanı`, `kilo`, `ağırlık`, `kemoterapi`, `doz`
- **Girdiler:**
  - `weight` (zorunlu): Vücut ağırlığı — birim anahtarı **`kg`** (varsayılan) / **`g`** (`÷ 1000`).
    - Sert sınırlar: `> 0 kg` ve `≤ 250 kg`.
- **Arka Plan Fonksiyonu ve Formül (`formulas/bsa.ts › costeffBsa`):**
  $$\text{VYA (m}^2\text{)} = \frac{4 \times W_{\text{kg}} + 7}{W_{\text{kg}} + 90}$$
- **Çıktılar:**
  - Ana Metrik: Vücut Yüzey Alanı (`m²`, 2 ondalık; ipucunda 3 ondalık hassasiyet).
  - İkincil Metrik: Girilen kanonik ağırlık (`kg`).
  - Klinik Özet Şablonu: `VYA (Costeff, 12 kg): 0,54 m²`
- **Güvenlik Uyarıları (Guardrails):**
  - `W < 1,5 kg` veya `W > 100 kg`: *Sarı uyarı (`warning`)* — "Costeff formülü 1,5–100 kg arasındaki pediatrik olgularda doğrulanmıştır; aşırı düşük/yüksek kiloda Mosteller formülüyle doğrulayın."
- **Bilimsel Referans:**
  - Costeff H. *A simple empirical formula for calculating approximate surface area in children.* Arch Dis Child. 1966;41(220):681–683. `doi:10.1136/adc.41.220.681` · `PMID:5927926`
- **Doğrulama Test Vektörleri:**
  - `W = 10 kg` → `(40 + 7) / (10 + 90) = 0,470` → **`0,47 m²`**
  - `W = 12 kg` → `(48 + 7) / (12 + 90) = 55 / 102 = 0,5392` → **`0,54 m²`**
  - `W = 30 kg` → `(120 + 7) / (30 + 90) = 127 / 120 = 1,0583` → **`1,06 m²`**
  - `W = 3500 g` → kanonik `3,5 kg` → `21 / 93,5 = 0,2246` → **`0,22 m²`**

---

### Araç 2: `bsa_mosteller` — Vücut Yüzey Alanı (VYA) — Mosteller
- **Kategori:** Antropometri (`ANT-02`)
- **Arama etiketleri:** `vya`, `bsa`, `mosteller`, `boy`, `ağırlık`, `yüzey alanı`, `karekök`
- **Girdiler:**
  - `heightCm` (zorunlu): Boy (`cm`) — Sert sınırlar: `20 ≤ Boy ≤ 230 cm`.
  - `weight` (zorunlu): Vücut ağırlığı — birim anahtarı **`kg`** / **`g`**. Sert sınırlar: `> 0 kg` ve `≤ 250 kg`.
- **Arka Plan Fonksiyonu ve Formül (`formulas/bsa.ts › mostellerBsa`):**
  $$\text{VYA (m}^2\text{)} = \sqrt{\frac{\text{Boy}_{\text{cm}} \times W_{\text{kg}}}{3600}}$$
- **Çıktılar:**
  - Ana Metrik: Mosteller VYA (`m²`, 2 ondalık).
  - İkincil Metrik: Hesaplanan VKİ (`kg/m²`) referans bilgisi olarak.
  - Klinik Özet Şablonu: `VYA (Mosteller, 100 cm / 16 kg): 0,67 m²`
- **Güvenlik Uyarıları (Guardrails):**
  - `W < 2 kg` veya `Boy < 40 cm`: *Sarı uyarı* — "Çok küçük prematüre yenidoğanlarda ölçümlerin doğruluğunu teyit edin."
  - `W > 120 kg` veya `Boy > 200 cm`: *Bilgi/Uyarı* — "Erişkin/yüksek vücut kütlesi aralığı; ilaç dozlamasında kurum protokolünü kontrol edin."
- **Bilimsel Referans:**
  - Mosteller RD. *Simplified calculation of body-surface area.* N Engl J Med. 1987;317(17):1098. `doi:10.1056/NEJM198710223171717` · `PMID:3657876`
- **Doğrulama Test Vektörleri:**
  - `100 cm, 16 kg` → `√(1600 / 3600) = 2/3` → **`0,67 m²`**
  - `150 cm, 40 kg` → `√(6000 / 3600) = 1,29099` → **`1,29 m²`**
  - `50 cm, 3,5 kg` → `√(175 / 3600) = 0,22048` → **`0,22 m²`**

---

### Araç 3: `corrected_age` — Prematüre Düzeltilmiş Yaş
- **Kategori:** Neonatoloji (`YD-01`)
- **Arama etiketleri:** `prematüre`, `preterm`, `düzeltilmiş yaş`, `gebelik haftası`, `postmenstrüel`, `pmy`, `kronolojik`
- **Girdiler:**
  - `gestationalWeeks` (zorunlu): Doğum gebelik haftası (tam sayı) — Sert sınırlar: `20 – 43 hafta`.
  - `gestationalDays` (isteğe bağlı, varsayılan `0`): Ek gün (tam sayı) — Sert sınırlar: `0 – 6 gün`.
  - `birthDate` (zorunlu): Doğum tarihi (`date`).
  - `evaluationDate` (zorunlu, varsayılan bugün): Değerlendirme tarihi (`date`).
    - Sert kontroller: `evaluationDate ≥ birthDate` olmalı; kronolojik yaş `≤ 18 yıl (6575 gün)` olmalı.
- **Arka Plan Fonksiyonu ve Formül (`formulas/neonatal.ts › calculateCorrectedAge`):**
  - Term eşdeğeri = `40 hafta = 280 gün` (sınır: `37 hafta = 259 gün`).
  - Doğum gebelik yaşı (gün) = `GH × 7 + GG`.
  - Prematürite eksiği (gün) = `GH < 37 hafta (< 259 gün)` ise $\max(0, 280 - (\text{GH} \times 7 + \text{GG}))$; `GH ≥ 37 hafta` ise **`0 gün`**.
  - Kronolojik yaş (gün) = UTC takvim günü farkı `(evaluationDate - birthDate)`.
  - Düzeltilmiş yaş (gün) = `kronolojikGün - prematüriteEksiği`.
  - Postmenstrüel yaş (PMY, gün) = `doğumGebelikYaşı + kronolojikGün` (`hafta + gün` biçiminde).
- **Çıktılar:**
  - Ana Metrik 1: **Düzeltilmiş Yaş** (ay + gün ve toplam hafta + gün; `< 0` ise `"Term eşdeğerine X gün kaldı"` gösterilir).
  - Ana Metrik 2: **Kronolojik (Takvim) Yaş** (ay + gün / hafta + gün).
  - İkincil Metrik: **Postmenstrüel Yaş (PMY)** (ör. `36 hafta 5 gün`) ve **Prematürite Eksiği** (`X hafta Y gün`).
  - Döküm Tablosu: Kronolojik, Prematürite Eksiği, Düzeltilmiş Yaş ve PMY karşılaştırma satırları.
  - Klinik Özet Şablonu: `Düzeltilmiş yaş (GH 28+0, Kronolojik 17 hf 1 gün): 5 hf 1 gün (PMY 45+1)`
- **Güvenlik Uyarıları (Guardrails):**
  - `GH ≥ 37 hafta`: *Sarı uyarı* — "37 hafta ve üzeri doğumlar term kabul edilir; AAP kılavuzuna göre yaş düzeltmesi uygulanmaz (prematürite eksiği 0 gün)."
  - `Düzeltilmiş yaş < 0 gün` (PMY < 40 hafta): *Bilgi uyarısı (`info`)* — "Bebek henüz 40 haftalık term eşdeğerine ulaşmamıştır; büyüme ve gelişim değerlendirmesinde **Postmenstrüel Yaş (PMY)** kullanılmalıdır."
  - `Düzeltilmiş yaş > 24 ay (730 gün)`: *Bilgi uyarısı (`info`)* — "Düzeltilmiş yaş klinik pratikte genellikle 24 aya (2 yaşa) kadar kullanılır; 24 ay sonrasında kronolojik yaş esas alınır."
- **Bilimsel Referans:**
  - Engle WA; American Academy of Pediatrics Committee on Fetus and Newborn. *Age terminology during the perinatal period.* Pediatrics. 2004;114(5):1362–1364. `doi:10.1542/peds.2004-1915` · `PMID:15520122`
- **Doğrulama Test Vektörleri:**
  - `GH 28+0`, kronolojik `120 gün` → Eksik `84 gün (12 hf)` → Düzeltilmiş `36 gün (5 hf 1 gün)`, PMY `316 gün (45+1)`
  - `GH 32+3`, kronolojik `30 gün` → Eksik `53 gün` → Düzeltilmiş `-23 gün (Term'e 23 gün var)`, PMY `257 gün (36+5)`
  - `GH 37+0`, kronolojik `14 gün` → Term sınır olgusu (eksik `0 gün`) → Düzeltilmiş `14 gün` + term uyarısı
  - `GH 38+2`, kronolojik `60 gün` → Term (eksik `0 gün`) → Düzeltilmiş `60 gün` + term uyarısı

---

### Araç 4: `holliday_segar` — Holliday-Segar İdame Sıvısı
- **Kategori:** Sıvı ve Elektrolit (`SIVI-01`)
- **Arama etiketleri:** `holliday`, `segar`, `idame`, `sıvı`, `4-2-1`, `100-50-20`, `mayi`, `infüzyon`
- **Girdiler:**
  - `weight` (zorunlu): Vücut ağırlığı — birim anahtarı **`kg`** / **`g`**.
    - Sert sınırlar: `> 0 kg` ve `≤ 250 kg`.
- **Arka Plan Fonksiyonu ve Formül (`formulas/fluids.ts › hollidaySegarMaintenance`):**
  - `0 – 10 kg`: ilk `min(W, 10)` kg için `100 mL/kg/24 sa`
  - `10 – 20 kg`: `10` kg üzerindeki `min(W - 10, 10)` kg için `50 mL/kg/24 sa`
  - `> 20 kg`: `20` kg üzerindeki `(W - 20)` kg için `20 mL/kg/24 sa`
  - Saatlik infüzyon hızı = $\text{Günlük İdame (mL/24 sa)} \div 24$ (Referansta 4-2-1 saatlik kuralı ile 96 vs 100 mL/24 sa yuvarlama farkı şeffafça açıklanır).
- **Çıktılar:**
  - Ana Metrik 1: **24 Saatlik İdame Sıvısı** (`mL/24 sa`)
  - Ana Metrik 2: **Saatlik İnfüzyon Hızı** (`mL/sa`, 1 ondalık)
  - Döküm Tablosu: Ağırlık dilimi (`0–10 kg`, `10–20 kg`, `>20 kg`), dilim ağırlığı (`kg`), katsayı (`mL/kg/gün`), dilim hacmi (`mL/24 sa`).
  - Sabit Çıktı Alt Notu (`Hesapla` yorum/alt notu): *"28 gün altı yenidoğanlarda ağırlıktan bağımsız olarak uygulanmaz; yenidoğan sıvı protokolü esas alınmalıdır."*
  - Klinik Özet Şablonu: `Holliday-Segar İdame (15 kg): 1.250 mL/24 sa (52,1 mL/sa)`
- **Güvenlik Uyarıları (Guardrails):**
  - `W < 3 kg`: *Sarı uyarı* — "3 kg altındaki yenidoğanlarda (özellikle ilk haftada) Holliday-Segar yerine postnatal gün ve gestasyonel yaşa özgü yenidoğan sıvı protokolü uygulanmalıdır."
  - `Günlük toplam > 2400 mL/24 sa` (`W > 65 kg`): *Sarı uyarı* — "Günlük idame 2.400 mL/24 sa (100 mL/sa) erişkin tavanını aşmaktadır; çoğu klinik protokolde üst sınır olarak 2.400 mL/gün uygulanır."
- **Bilimsel Referanslar:**
  - Holliday MA, Segar WE. *The maintenance need for water in parenteral fluid therapy.* Pediatrics. 1957;19(5):823–832. `PMID:13431307`
  - Feld LG, Neuspiel DR, Foster BA, et al. *Clinical Practice Guideline: Maintenance Intravenous Fluids in Children.* Pediatrics. 2018;142(6):e20183083. `doi:10.1542/peds.2018-3083` · `PMID:30478247`
- **Doğrulama Test Vektörleri:**
  - `8 kg` → **`800 mL/24 sa` (`33,3 mL/sa`)**
  - `15 kg` → `1000 + 250` = **`1.250 mL/24 sa` (`52,1 mL/sa`)**
  - `28 kg` → `1000 + 500 + 160` = **`1.660 mL/24 sa` (`69,2 mL/sa`)**
  - `80 kg` → **`2.700 mL/24 sa` (`112,5 mL/sa`)** + `> 2400 mL` uyarısı

---

### Araç 5: `dehydration_fluid` — Dehidratasyon Defisit ve İdame Sıvı Planı
- **Kategori:** Sıvı ve Elektrolit (`SIVI-02`)
- **Arama etiketleri:** `dehidratasyon`, `defisit`, `rehidratasyon`, `idame`, `8 saat`, `16 saat`, `sodyum`, `hipernatremi`, `bolus`
- **Girdiler:**
  - `weight` (zorunlu): Vücut ağırlığı — birim anahtarı **`kg`** / **`g`**. Sert: `> 0` ve `≤ 250 kg`.
  - `dehydrationPct` (zorunlu): Tahmini dehidratasyon yüzdesi (`%`). Sert: `1 ≤ % ≤ 20` (ör. hafif `%3–5`, orta `%6–9`, ağır `≥ %10` ipucuyla).
  - `bolusMl` (isteğe bağlı, varsayılan `0`): Başlangıçta verilen IV izotonik bolus hacmi (`mL`). Sert: `0 ≤ bolus ≤ 5000 mL`.
  - `serumNa` (isteğe bağlı): Serum sodyum (`mEq/L`). Sert: `90 ≤ Na ≤ 200 mEq/L`.
- **Arka Plan Fonksiyon Zinciri (`formulas/fluids.ts`):**
  1. `hollidaySegarMaintenance(weightKg)` → `maintenance24h`
  2. `dehydrationDeficit(weightKg, dehydrationPct, bolusMl)` → `grossDeficit = W × % × 10`, `netDeficit = max(0, grossDeficit - bolusMl)`
  3. `plan24hHydration(maintenance24h, netDeficit)`:
     - İlk 8 saatlik toplam = `0,5 × netDeficit + (maintenance24h / 3)` → Hız = `ilk8Saat / 8` (`mL/sa`)
     - Sonraki 16 saatlik toplam = `0,5 × netDeficit + (2 × maintenance24h / 3)` → Hız = `sonraki16Saat / 16` (`mL/sa`)
     - Toplam 24 saatlik planlanan (bolus hariç) = `maintenance24h + netDeficit`
- **Çıktılar:**
  - Ana Metrik 1: **İlk 8 Saat İnfüzyon Hızı** (`mL/sa`, ve toplam `mL`)
  - Ana Metrik 2: **Sonraki 16 Saat İnfüzyon Hızı** (`mL/sa`, ve toplam `mL`)
  - İkincil Metrikler: 24 Saatlik İdame (`mL`), Brüt / Net Defisit (`mL`), 24 Saatlik Toplam Plan (`mL`).
  - Döküm Tablosu: Zaman dilimi (`İlk 8 sa`, `Sonraki 16 sa`, `24 sa Toplam`) × (`İdame payı`, `Defisit payı`, `Toplam hacim`, `Saatlik hız`).
  - **Saf SVG Görsel (`StackedBarVisual`):** İlk 8 saat ve Sonraki 16 saat bloklarının İdame + Defisit bileşimini gösteren yatay yığılmış çubuk.
  - Sabit Çıktı Alt Notu (`Hesapla` yorum/alt notu): *"28 gün altı yenidoğanlarda ağırlıktan bağımsız olarak uygulanmaz; yenidoğan sıvı protokolü esas alınmalıdır."*
  - Klinik Özet Şablonu: `Dehidratasyon Sıvı Planı (10 kg, %5 defisit): İlk 8 sa 72,9 mL/sa (583 mL), Sonraki 16 sa 57,3 mL/sa (917 mL)`
- **Güvenlik Uyarıları (Guardrails):**
  - `serumNa > 150 mEq/L`: **Kırmızı kritik uyarı (`critical`, kopyalamaya dahil)** — "Hipernatremik dehidratasyon (Na > 150 mEq/L): Defisiti 24 saatte kapatmak serebral ödem riski doğurur! 48 saatlik yavaş düzeltme planı uygulanmalıdır."
  - `serumNa < 130 mEq/L`: *Sarı uyarı (`warning`, kopyalamaya dahil)* — "Hiponatremik dehidratasyon (Na < 130 mEq/L): Sodyum yükselme hızı saatlik ≤ 0,5 mEq/L (24 saatte ≤ 8–10 mEq/L) ile sınırlandırılmalıdır."
  - `dehydrationPct ≥ 10`: *Sarı uyarı* — "Ağır dehidratasyon (≥ %10): Öncelikle hemodinamik stabilizasyon ve IV izotonik bolus gereksinimi değerlendirilmelidir."
  - `bolusMl ≥ grossDeficit` (ve `bolusMl > 0`): *Bilgi uyarısı* — "Verilen bolus miktarı hesaplanan brüt defisiti karşılamakta veya aşmaktadır; kalan net defisit 0 mL olarak planlanmıştır."
  - `weightKg < 3` veya `maintenance24h > 2400`: İlgili Holliday-Segar uyarıları zincirden devralınır.
- **Bilimsel Referanslar:**
  - Holliday MA, Segar WE. *Pediatrics.* 1957;19(5):823–832.
  - Santillanes G, Rose E. *Evaluation and Management of Dehydration in Children.* Emerg Med Clin North Am. 2018;36(2):259–273. `doi:10.1016/j.emc.2017.12.004` · `PMID:29622321`
  - Nelson Textbook of Pediatrics (Sıvı ve Elektrolit Replasmanı bölümü — izotonik defisitin ilk 8 / sonraki 16 saat planı ve disnatremi kısıtları).
- **Doğrulama Test Vektörleri:**
  - `10 kg, %5, bolus 0`: İdame `1000`, Net defisit `500` → İlk 8 sa `583,3 mL` (**`72,9 mL/sa`**), Sonraki 16 sa `916,7 mL` (**`57,3 mL/sa`**)
  - `15 kg, %8, bolus 300 mL`: İdame `1250`, Brüt `1200`, Net `900` → İlk 8 sa `866,7 mL` (**`108,3 mL/sa`**), Sonraki 16 sa `1283,3 mL` (**`80,2 mL/sa`**)
  - `12 kg, %10, Na 156`: Hipernatremi `critical` uyarısı tetiklenir

---

### Araç 6: `schwartz_egfr` — Yatak Başı (Bedside) Schwartz eGFR
- **Kategori:** Nefroloji (`NEF-01`)
- **Arama etiketleri:** `schwartz`, `egfr`, `gfr`, `böbrek`, `kreatinin`, `kdigo`, `kbh`, `kby`, `renal`
- **Girdiler:**
  - `heightCm` (zorunlu): Boy (`cm`). Sert: `20 ≤ Boy ≤ 230 cm`.
  - `creatinine` (zorunlu): Serum kreatinin — birim anahtarı **`mg/dL`** (varsayılan) / **`µmol/L`** (`÷ 88,4`). Sert: `> 0` ve `≤ 30 mg/dL` (`≤ 2652 µmol/L`).
  - `age` (isteğe bağlı): Yaş — birim anahtarı **`yıl`** / **`ay`**. Sert: `0 ≤ Yaş ≤ 25 yıl`.
- **Arka Plan Fonksiyon ve Zincir (`formulas/renal.ts`):**
  1. `bedsideSchwartzEgfr(heightCm, creatinineMgDl)`:
     $$\text{eGFR (mL/dk/1,73 m}^2\text{)} = \frac{0,413 \times \text{Boy}_{\text{cm}}}{\text{Serum Kreatinin}_{\text{mg/dL}}}$$
  2. `classifyKdigoGfr(egfr)`:
     - `≥ 90` → **G1** (Normal veya yüksek)
     - `60 – 89` → **G2** (Hafif azalmış)
     - `45 – 59` → **G3a** (Hafif-orta azalmış)
     - `30 – 44` → **G3b** (Orta-ağır azalmış)
     - `15 – 29` → **G4** (Ağır azalmış)
     - `< 15` → **G5** (Böbrek yetmezliği)
- **Çıktılar:**
  - Ana Metrik: **Bedside Schwartz eGFR** (`mL/dk/1,73 m²`, 1 ondalık).
  - İkincil Metrik: **KDIGO Evresi** (`G1`–`G5`) ve kanonik kreatinin (`mg/dL`).
  - **Saf SVG Görsel (`RangeGaugeVisual`):** 0–130+ mL/dk/1,73 m² KDIGO G5→G1 renk+etiket bantları üzerinde hastanın konumu.
  - Klinik Yorum: Evre açıklaması + renal ilaç dozlama durumu.
  - Klinik Özet Şablonu: `Bedside Schwartz eGFR (120 cm, Cr 0,60 mg/dL): 82,6 mL/dk/1,73 m² (KDIGO G2)`
- **Güvenlik Uyarıları (Guardrails):**
  - `eGFR < 15`: **Kırmızı kritik uyarı (`critical`, kopyalamaya dahil)** — "KDIGO G5 düzeyi (< 15 mL/dk/1,73 m²): Acil pediatrik nefroloji değerlendirmesi ve böbrekten atılan tüm ilaçlarda sıkı doz ayarlaması/kontrendikasyon kontrolü gerekir."
  - `15 ≤ eGFR < 60`: *Sarı uyarı (`warning`, kopyalamaya dahil)* — "Azalmış eGFR (< 60 mL/dk/1,73 m²): Böbrek yoluyla atılan antibiyotik ve ilaçlar için doz veya doz aralığı ayarlaması gerektirir."
  - `age < 2 yıl` (girildiyse): *Sarı uyarı* — "2 yaş altında glomerüler filtrasyon matürasyonu sürdüğü için standart KDIGO evre eşikleri doğrudan uygulanmaz; yaşa özgü referans değerlerle yorumlanmalıdır."
  - `age < 1 yıl` veya `age > 16 yıl` (girildiyse): *Bilgi/Uyarı* — "Bedside Schwartz (2009) denklemi 1–16 yaş arası KBY kohortunda doğrulanmıştır; bu yaş aralığı dışında ve akut böbrek hasarında (stabil olmayan kreatinin) dikkatli yorumlanmalıdır."
- **Bilimsel Referanslar:**
  - Schwartz GJ, Muñoz A, Schneider MF, et al. *New equations to estimate GFR in children with CKD.* J Am Soc Nephrol. 2009;20(3):629–637. `doi:10.1681/ASN.2008030287` · `PMID:19158356`
  - KDIGO 2024 Clinical Practice Guideline for CKD. *Kidney Int.* 2024;105(4S):S117–S314. `doi:10.1016/j.kint.2023.10.018`
- **Doğrulama Test Vektörleri:**
  - `120 cm, 0,6 mg/dL` → **`82,6 mL/dk/1,73 m²` (G2)**
  - `120 cm, 53,04 µmol/L` → kanonik `0,6 mg/dL` → **`82,6 mL/dk/1,73 m²` (G2)**
  - `90 cm, 2,5 mg/dL` → **`14,9 mL/dk/1,73 m²` (G5 — Kritik uyarı)**
  - `140 cm, 0,5 mg/dL` → **`115,6 mL/dk/1,73 m²` (G1)**

---

### Araç 7: `pediatric_gcs` — Pediatrik Glasgow Koma Skalası (pGKS)
- **Kategori:** Acil ve Skorlar (`SKOR-01`)
- **Arama etiketleri:** `pgks`, `gks`, `gcs`, `glasgow`, `koma`, `bilinç`, `nöroloji`, `travma`
- **Girdiler:**
  - `ageGroup` (zorunlu, segmented, varsayılan `"ge2"`): Yaş grubu (`< 2 yaş (Sözel dönem öncesi)` | `≥ 2 yaş`).
  - `eye` (zorunlu): Göz açma (1–4).
  - `verbal` (zorunlu): Sözel yanıt (1–5; seçenek metinleri `ageGroup` değerine göre uyarlanır — `< 2 yaş` için `5: Agular / gülümser / sesle izler`, `4: Ağlar ama avutulabilir`, `3: Sürekli ağlar / inler / avutulamaz`, `2: Huzursuz / iniltili`, `1: Yanıt yok`; `≥ 2 yaş` için `5: Oryante / uygun konuşur`).
  - `motor` (zorunlu): Motor yanıt (1–6; `< 2 yaş` için `6: Normal spontan hareket` vs `≥ 2 yaş` için `6: Emirlere uyar`).
- **Arka Plan Fonksiyonu ve Formül (`formulas/scores.ts › calculatePediatricGcs`):**
  $$\text{pGKS} = G\,(1\text{–}4) + S\,(1\text{–}5) + M\,(1\text{–}6) \in [3, 15]$$
  - Şiddet sınıflaması: `13–15` Hafif, `9–12` Orta, `3–8` Ağır.
- **Çıktılar:**
  - Ana Metrik: **pGKS Toplam Skoru** (`X / 15`) + alt skor notasyonu (`G4 S5 M6`).
  - İkincil Metrik: Şiddet sınıfı (`Hafif` / `Orta` / `Ağır`).
  - **Saf SVG Görsel (`RangeGaugeVisual`):** 3–15 şiddet bandı çubuğu (3–8 kritik, 9–12 uyarı, 13–15 bilgi/normal).
  - Klinik Özet Şablonu: `pGKS (< 2 yaş): 10/15 (G3 S3 M4 — Orta)`
- **Güvenlik Uyarıları (Guardrails):**
  - `Toplam ≤ 8`: **Kırmızı kritik uyarı (`critical`, kopyalamaya dahil)** — "pGKS ≤ 8: Ağır bilinç değişikliği / koma düzeyi. Hava yolu koruması (endotrakeal entübasyon hazırlığı) ve acil resüsitasyon/nöroloji değerlendirmesi gerekir."
  - `9 ≤ Toplam ≤ 12`: *Sarı uyarı* — "Orta düzeyde bilinç etkilenmesi; yakın nörolojik izlem ve etiyolojik değerlendirme önerilir."
- **Bilimsel Referanslar:**
  - Teasdale G, Jennett B. *Assessment of coma and impaired consciousness: A practical scale.* Lancet. 1974;2(7872):81–84. `doi:10.1016/S0140-6736(74)91639-0`
  - Reilly PL, Simpson DA, Sprod R, Thomas L. *Assessing the conscious level in infants and young children: a paediatric version of the Glasgow Coma Scale.* Childs Nerv Syst. 1988;4(1):30–33. `doi:10.1007/BF00274080`
- **Doğrulama Test Vektörleri:**
  - `G4 + S5 + M6` → **`15 / 15` (Hafif)**
  - `G3 + S3 + M4` → **`10 / 15` (Orta)**
  - `G2 + S2 + M4` → **`8 / 15` (Ağır — Kritik uyarı)**

---

### Araç 8: `westley_croup` — Westley Krup Skoru
- **Kategori:** Acil ve Skorlar (`SKOR-02`)
- **Arama etiketleri:** `westley`, `krup`, `croup`, `stridor`, `laringotrakeobronşit`, `solunum`, `epiglottit`
- **Girdiler (5 zorunlu klinik parametre):**
  - `stridor`: İnspiratuvar stridor — `0: Yok`, `1: Yalnızca ajitasyonla / steteskopla`, `2: İstirahatte duyulur`
  - `retractions`: Göğüs duvarı çekilmesi — `0: Yok`, `1: Hafif`, `2: Orta`, `3: Ağır`
  - `airEntry`: Hava girişi — `0: Normal`, `1: Azalmış`, `2: Belirgin azalmış`
  - `cyanosis`: Siyanoz — `0: Yok`, `4: Ajitasyonla`, `5: İstirahatte`
  - `consciousness`: Bilinç düzeyi — `0: Normal (uyku dahil)`, `5: Oryantasyon bozukluğu / letarji`
- **Arka Plan Fonksiyonu ve Formül (`formulas/scores.ts › calculateWestleyCroup`):**
  - Toplam Skor = `stridor + retractions + airEntry + cyanosis + consciousness` (`0 – 17`).
  - Şiddet: `0–2` Hafif, `3–7` Orta, `8–11` Ağır, `12–17` Solunum yetmezliği tehdidi.
- **Çıktılar:**
  - Ana Metrik: **Westley Krup Skoru** (`X / 17`)
  - İkincil Metrik: Şiddet Sınıfı (`Hafif` / `Orta` / `Ağır` / `Solunum yetmezliği tehdidi`).
  - Döküm Tablosu: 5 bileşenin puan katkısı.
  - **Saf SVG Görsel (`RangeGaugeVisual`):** 0–17 şiddet bandı çubuğu.
  - Klinik Özet Şablonu: `Westley Krup Skoru: 11/17 (Ağır krup — Stridor: 2, Çekilme: 3, Hava: 2, Siyanoz: 4, Bilinç: 0)`
- **Güvenlik Uyarıları (Guardrails):**
  - `cyanosis > 0 || consciousness > 0` (**bağımsız kural**): Toplam puandan bağımsız olarak **kırmızı kritik uyarı (`critical`, kopyalamaya dahil)** — "Siyanoz veya bilinç değişikliği mevcut! Solunum yorgunluğu nedeniyle stridor/çekilme azalmış olsa bile acil hava yolu değerlendirmesi, oksijen desteği ve nebülize epinefrin gerekir."
  - `Skor ≥ 12`: **Kırmızı kritik uyarı (`critical`, kopyalamaya dahil)** — "Westley ≥ 12 (Solunum yetmezliği tehdidi): Acil yoğun bakım/hava yolu ekibi desteği, nebülize epinefrin ve sistemik kortikosteroid açısından acil müdahale gerekir."
  - `8 ≤ Skor ≤ 11`: **Kırmızı kritik uyarı (`critical`, kopyalamaya dahil)** — "Ağır krup (Westley 8–11): Yakın monitörizasyon, nebülize epinefrin ve parenteral/oral deksametazon açısından acil klinik değerlendirme gerekir."
  - `3 ≤ Skor ≤ 7` (ve `cyanosis === 0 && consciousness === 0`): *Sarı uyarı* — "Orta krup: Kortikosteroid tedavisi ve klinik gözlem (yanıta göre nebülize epinefrin) açısından değerlendirin."
- **Bilimsel Referans:**
  - Westley CR, Cotton EK, Brooks JG. *Nebulized racemic epinephrine by IPPB for the treatment of croup: a double-blind study.* Am J Dis Child. 1978;132(5):484–487. `doi:10.1001/archpedi.1978.02120300044008` · `PMID:347921`
- **Doğrulama Test Vektörleri:**
  - Tümü `0` → **`0 / 17` (Hafif)**
  - `stridor=1, retractions=2, airEntry=1, cyanosis=0, consciousness=0` → **`4 / 17` (Orta)**
  - `stridor=0, retractions=0, airEntry=0, cyanosis=4, consciousness=0` → **`4 / 17` (Toplam puan bandı Orta olsa da `cyanosis > 0` nedeniyle bağımsız kırmızı `critical` uyarı + kopyalama `[UYARI]` satırı tetiklenir)**
  - `stridor=2, retractions=3, airEntry=2, cyanosis=4, consciousness=0` → **`11 / 17` (Ağır)**
  - `stridor=2, retractions=3, airEntry=2, cyanosis=5, consciousness=5` → **`17 / 17` (Solunum yetmezliği tehdidi)**

---

### Araç 9: `apgar_score` — Apgar Skoru
- **Kategori:** Neonatoloji (`YD-02`)
- **Arama etiketleri:** `apgar`, `yenidoğan`, `doğum`, `resüsitasyon`, `nabız`, `tonus`, `solunum`
- **Girdiler:**
  - `minute` (isteğe bağlı, varsayılan `"5"`): Değerlendirme dakikası (`1`, `5`, `10`, `15`, `20. dk`).
  - `appearance`: Renk (0–2), `pulse`: Kalp atım hızı (0–2), `grimace`: Refleks yanıtı (0–2), `activity`: Kas tonusu (0–2), `respiration`: Solunum çabası (0–2) (hepsi zorunlu).
- **Arka Plan Fonksiyonu ve Formül (`formulas/neonatal.ts › calculateApgarTotal`):**
  - Toplam Skor = `appearance + pulse + grimace + activity + respiration` (`0 – 10`).
  - AAP/ACOG sınıflaması: `7–10` Güven verici (*Reassuring*), `4–6` Orta düzeyde anormal, `0–3` Düşük.
- **Çıktılar:**
  - Ana Metrik: **Apgar Skoru** (`X / 10`, dakika etiketiyle, ör. `5. dk: 9/10`).
  - İkincil Metrik: Sınıflama (`Güven verici` / `Orta düzeyde anormal` / `Düşük`).
  - Döküm Tablosu: 5 bileşenin ayrı puanı (A/P/G/Ac/R).
  - **Saf SVG Görsel (`RangeGaugeVisual`):** 0–10 band çubuğu.
  - Klinik Özet Şablonu: `Apgar (5. dk): 9/10 (Güven verici — Renk:1, Nabız:2, Refleks:2, Tonus:2, Solunum:2)`
- **Güvenlik Uyarıları (Guardrails):**
  - Her hesaplamada sabit bilgi notu (`info`): "Yenidoğan resüsitasyonu başlatmak için 1. dakika Apgar skoru beklenmez."
  - `Skor ≤ 3`: **Kırmızı kritik uyarı (`critical`, kopyalamaya dahil)** — "Düşük Apgar skoru (0–3): Derhal NRP algoritmasına göre aktif resüsitasyon ve 5'er dakikalık aralarla (20. dk'ya dek) yeniden skorlama gerekir."
  - `4 ≤ Skor ≤ 6`: *Sarı uyarı (`warning`, kopyalamaya dahil)* — "Orta düzeyde anormal Apgar (4–6): Solunum desteği ve resüsitasyon yanıtı değerlendirilmelidir; 5. dk skoru < 7 ise her 5 dakikada bir tekrarlanır."
- **Bilimsel Referanslar:**
  - Apgar V. *A proposal for a new method of evaluation of the newborn infant.* Curr Res Anesth Analg. 1953;32(4):260–267. `PMID:13083014`
  - American Academy of Pediatrics Committee on Fetus and Newborn; American College of Obstetricians and Gynecologists Committee on Obstetric Practice. *The Apgar Score.* Pediatrics. 2015;136(4):819–822. `doi:10.1542/peds.2015-2651` · `PMID:26416932`
- **Doğrulama Test Vektörleri:**
  - `2+2+2+2+2` → **`10 / 10` (Güven verici)**
  - `1+2+1+1+1` → **`6 / 10` (Orta düzeyde anormal)**
  - `0+1+0+1+1` → **`3 / 10` (Düşük — Kritik uyarı)**

---

## 6. Faz 2 Yol Haritası (Sonraki Aşama)

Faz 1 mimarisi oturduktan ve klinik ekip tarafından doğrulandıktan sonra, özel veri tabloları ve ekstra yüksek risk denetimleri gerektiren aşağıdaki araçlar Faz 2 olarak eklenecektir:

1. **Pediatrik Acil / PALS Resüsitasyon Dozları, ETT ve Defibrilasyon:**
   - Adrenalin, amiodaron, adenozin, atropin, dekstroz, bikarbonat ve ETT çap/derinlik, defibrilasyon enerjileri.
   - Ek gereksinim: Her ilaç için **tek doz erişkin tavan kilidi**, stok konsantrasyondan `mL` hacim dönüşümü ve AHA PALS 2020/2025 referans doğrulaması.
2. **Yenidoğan Fototerapi ve Kan Değişimi Eşikleri (AAP 2022):**
   - Gebelik haftası (≥ 35 hafta), postnatal saat ve nörotoksisite risk faktörlerine göre saatlik eşik veri tabloları.
   - Çıktıda 2B SVG grafik (`OutputVisual` `kind: "chart2d"`) üzerinde fototerapi/kan değişimi eğrileri ve hastanın bilirubin noktası.
3. **Büyüme Persentilleri ve Z-Skorları (WHO & Neyzi):**
   - WHO (0–5 ve 5–19 yaş) ve Neyzi Türk çocukları (boy, kilo, baş çevresi, VKİ) LMS veri tabloları + 2B SVG persentil eğrisi.
4. **Ek Atomik Araçlar (İhtiyaca Göre):**
   - VYA — Haycock (`W^0.5378 × Boy^0.3964 × 0.024265`)
   - CKiD U25 eGFR (yaşa ve cinsiyete bağlı katsayılı güncel denklem)
   - PEWS (Pediatrik Erken Uyarı Skoru)
   - Hiponatremi / Hipernatremi Serbest Su Açığı ve Sodyum Düzeltme Hızı

**Faz 2 Veri ve Klinik Doğrulama Koşulları:**
- LMS ve saatlik bilirubin eşik tablolarının lisans/kaynak doğrulaması, SHA-256 veya birim testli altın vektör bütünlük kontrolleri.
- Her PALS ilacı ve eşik tablosu için en az 2 uzman hekim tarafından bağımsız çift-onay (*clinical sign-off*).

---

## 7. Test, Doğrulama ve Kabul Kapıları

Yeni modül devreye alınırken mevcut `CLAUDE.md` ve `REVISION_PLAN.md §4` kabul kapılarına eksiksiz uyulacaktır:

### 7.1 Birim Testleri (`tests/unit/pediatrics/`)
- `units.test.ts`: Virgül ve nokta ayrıştırma (`"12,5"` → `12.5`, `"12.5"` → `12.5`), geçersiz girdi reddi (`"12,5,3"`, `"abc"`, `""`, `"NaN"`), `kg ↔ g`, `mg/dL ↔ µmol/L` dönüşümleri ve `tr-TR` sayı biçimi.
- `formulas/*.test.ts` & `tools/*.test.ts`: Her bir 9 araç için:
  - Bölüm 5'teki altın standart literatür doğrulama vektörleri,
  - Sert doğrulama sınırları (örn. `0`, negatif, `evalDate < birthDate`),
  - Yumuşak ve kritik uyarı tetikleme sınırları (`serumNa > 150`, `eGFR < 15`, `pGKS ≤ 8`, `Westley ≥ 8`, düşük toplam skorlu ancak `cyanosis = 4` içeren `Westley = 4/17` olgusunda bağımsız kritik uyarı ve `[UYARI]` kopyalama satırı, `Apgar ≤ 3`),
  - `steps` (canlı adım adım çözüm) dizisinin doğruluğu.
- `registry.test.ts`: `CALCULATOR_IDS` ile `tools/` kayıt defterinin 1-1 eşleşmesi, Türkçe arama süzgeci (`"vya"`, `"şeker"` gibi aramalar, Türkçe karakter duyarsızlığı), `formatClinicalCopySummary` çıktısında kritik uyarıların yer alması.
- Bileşen testleri (`CalculatorsWorkspace.test.tsx`): Girdi girilince anlık sonuç, girdi bozulunca eski çıktının anında temizlenmesi, araç değiştirince girdilerin sıfırlanması, 2 düzeyli kopyalama.

### 7.2 Cloud Functions ve Security Rules Testleri
- `functions/test/calculators.test.ts`:
  - `updateCalculatorConfig`: yeni atomik `CALCULATOR_IDS` ile kayıt/temizleme/audit log doğrulaması.
  - `updateCalculatorFavorites`: üye kendi favorilerini günceller, tekrarlı kimlikler tekilleştirilir, geçersiz ID reddedilir, `LIMITS.maxFavoriteCalculators` aşımı reddedilir, oturumsuz/askıdaki kullanıcı reddedilir.
- `functions/test/privacy.test.ts`: `ExportMemberDataResponse` sözleşmesi dahil `exportMemberData` çıktısında `profile.favoriteCalculators` (alan yoksa `[]` varsayılanı) doğrulaması ve `deleteMember` sonrasında `calculators_config` anonimleştirme doğrulaması (F16.3'te `satır 129` `calc_holliday_segar` yeni atomik kimliğe geçirilir).
- `tests/rules/firestore.test.ts`: İstemcinin `users/{uid}` veya `calculators_config/{id}` üzerine doğrudan yazamadığının korunması.

### 7.3 Uçtan Uca (E2E) ve Erişilebilirlik Testleri
- `e2e/calculators.spec.ts` (hem masaüstü hem telefon projelerinde):
  - Sol listeden arama ve kategori süzgeciyle araç bulma (`VYA — Costeff` / `Schwartz eGFR`).
  - Birim değiştirme (`g ↔ kg`, `µmol/L ↔ mg/dL`) ve virgüllü ondalık girişle canlı sonuç.
  - Sert sınır hatası girildiğinde eski çıktının kaybolması.
  - Aralık dışı/kritik değerde sarı/kırmızı uyarının çıkması ve kopyalama metnine yansıması.
  - `Referans` sekmesinde canlı adım adım çözümün görünmesi.
  - Adminin protokol notu eklemesi → hekim ekranında `Referans` ve `Hesapla` şeridinde canlı yansıması.
  - Favori yıldızlama → sayfa yenilendikten sonra Firestore'dan kalıcı gelmesi.
  - Araç değiştirilince önceki aracın girdilerinin sıfırlanması.
  - Yatay taşma olmaması (`expectNoHorizontalOverflow`).
- `e2e/a11y.spec.ts`: `/calculators` sayfasında `Hesapla` ve `Referans` sekmeleri ile aktif araç açıkken `@axe-core/playwright` sıfır ciddi/kritik ihlal kontrolü.

### 7.4 Genel Kabul Kapıları
```bash
npm run lint && npm run typecheck
npm run check:no-mock
npm run test:unit && npm run test:rules && npm run test:functions && npm run test:e2e
npm run build && npm --prefix functions run build
```

---

## 8. Önerilen Uygulama Fazları (Onay Sonrası `REVISION_PLAN.md` F16 Kırılımı)

Bu plan onaylandığında [`docs/revision/REVISION_PLAN.md`](./revision/REVISION_PLAN.md) §3'teki **D8** kararı güncellenecek ve §1'e aşağıdaki **F16** adımları işlenecektir (her adımda kabul kapıları yeşil kalacak şekilde kırılmasız göç sırası):

| Adım | Başlık | Boyut | İçerik Özeti |
|---|---|---|---|
| **F16.1** | Kırıcı olmayan favori backend'i & KVKK export | S | `MemberDoc.favoriteCalculators`, `LIMITS.maxFavoriteCalculators`, `UpdateCalculatorFavoritesRequest/Response`, `ExportMemberDataResponse` (`favoriteCalculators: z.array(z.string())`), `updateCalculatorFavorites`, `privacyService.ts` (`[]` varsayılanı), `ClinicSessionContext`, `calculators.test.ts` & `privacy.test.ts` favori testleri (`CALCULATOR_IDS` henüz korunur). |
| **F16.2** | Saf hesaplama motoru ve 9 atomik formül | L | `src/lib/pediatrics/{types,units,formulas/*,tools/*,registry}` + altın standart birim testleri (mevcut `PLANNED_CALCULATORS` ve `CALCULATOR_IDS` kırılmadan korunur). |
| **F16.3** | Atomik geçiş, Master-Detail arayüz ve SVG görseller | L | `CALCULATOR_IDS` yeni 9 kimliğe geçirilir; `CalculatorsWorkspace`, `CalculatorSidebar`, `CalculatorInputForm`, `CalculatorOutputPanel`, `CalculatorVisuals`, `CalculatorReferencePanel`, `ui.css` devreye alınır; eski `PLANNED_CALCULATORS` kaldırılır; `functions/test/calculators.test.ts`, `functions/test/privacy.test.ts` (`satır 129`) ve `e2e/calculators.spec.ts` aynı adımda güncellenir. |
| **F16.4** | Genişletilmiş E2E, Erişilebilirlik, UAT ve Belgeler | M | Genişletilmiş `e2e/calculators.spec.ts`, `e2e/a11y.spec.ts`, `Plan.MD`, `REVISION_PLAN.md` (D8 güncellemesi), `UAT_SCENARIOS.md`, `TRACEABILITY.md` güncellemeleri ve tam doğrulama. |
