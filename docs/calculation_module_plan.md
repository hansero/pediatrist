# Pediatri Hesaplamaları Modülü — Mimari ve Uygulama Planı

> **Durum:** Onaylandı (2026-12-18; D30, F16.1–F16.4; uzman konsensusu [`suggestion_calculation_module_plan.md`](./suggestion_calculation_module_plan.md) kritik kararları `K-A1`, `K-E1`–`K-E4`, `K-F1`–`K-F3` işlenmiştir)
> **Kapsam:** `/calculators` modülünün "Yakında" yer tutucu yapısından, doğrulanmış saf fonksiyon motorlu ve şeffaf 3 ekranlı (`Girdi → Çıktı` + `Referans`) çalışan klinik hesaplayıcı mimarisine geçişi.
> **Kapsam Optimizasyonu (2026-12-19):** Yenidoğan hesaplamaları (**`Yenidoğan Hesaplamaları`** paneli), tüm persentiller ve LMS bağımlı bağıl fonksiyonlar (**`Persentiller`** paneli — yeni Faz 2) ile tüm ilaç hesaplamaları (**`Pediatrik İlaçlar`** paneli) ayrı panellere ayrılmıştır. Mevcut `/calculators` ekranında ilaç, yenidoğan ve persentil/LMS hesaplamaları yer almaz; Faz 2 (`Persentiller`) ve diğer ayrı paneller şu an kodlanmayacaktır.
> **Ek araç (2026-12-19, F16.5):** `fluid_check` (Mayi Kontrolü; `SIVI-03` → `SIVI-02` olarak yeniden numaralandı) spesifikasyonu §5A uyarınca kodlanmıştır.
> **Güncelleme (2026-12-19 — SIVI-01 majör revizyonu & SIVI-02 arşivleme):** `holliday_segar` aracı **`iv_maintenance_fluid` (`İdame Mayi Planlayıcı`)** olarak yeniden tasarlandı. `dehydration_fluid` (`SIVI-02` — Dehidratasyon Defisit ve İdame Sıvı Planı) üzerinde yeniden çalışılmak üzere `archive/pediatrics/dehydrationFluid.ts` konumuna arşivlendi ve `fluid_check` yeni **`SIVI-02`** kodunu aldı.
> **Güncelleme (2026-12-20 — Yenidoğan araçlarının arşivlenmesi):** `corrected_age` (`YD-01` — Prematüre Düzeltilmiş Yaş) ve `apgar_score` (`YD-02` — Apgar Skoru) ileride organize edilecek **`Yenidoğan Hesaplamaları`** paneline taşınmak üzere `archive/pediatrics/` altına arşivlendi (`calculateCorrectedAge` ve `calculateApgarTotal` formülleri `src/lib/pediatrics/formulas/neonatal.ts` içinde korunmaktadır). Boş kalan `Neonatoloji` kategorisi aktif katalogdan kaldırıldı; aktif katalogda **9 araç** ve **4 kategori** bulunmaktadır.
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

### 1.3 Kapsam İlkesi ("Dürüst Arayüz") ve Panel Ayrımı
Katalogda **yalnızca gerçekten çalışan, doğrulanmış aktif araçlar** yer alır. Henüz kodlanmamış ayrı paneller veya araçlar arayüzde "Yakında" yer tutucusu olarak listelenmez; hazır olduklarında doğrudan aktif olarak eklenir.

**Panel Ayrımı ve Kapsam Sınırları:**
| Panel | Kapsam | Durum |
|---|---|---|
| **Mevcut Hesaplayıcılar (`/calculators`)** | Genel pediatri hesaplamaları: Genel (VYA, Vital Bulgu Sınırları), Sıvı ve Elektrolit, Nefroloji, Acil ve Skorlar. **İlaç hesaplamaları, yenidoğan hesaplamaları ve persentil / LMS bağımlı bağıl fonksiyonlar bu ekranda yer almaz.** | Aktif (Faz 1) |
| **`Yenidoğan Hesaplamaları` Paneli** | Tüm yenidoğan hesaplamaları (`corrected_age` ve `apgar_score` dahil, AAP 2022 Bilirubin fototerapi/kan değişimi eşikleri vb.). | İleride organize edilecek (şu an kodlanmayacak) |
| **`Persentiller` Paneli (Faz 2)** | Tüm persentiller ve LMS bağımlı her bağıl fonksiyon (WHO 0–5 / 5–19 yaş, Neyzi Türk çocukları boy/kilo/baş çevresi/VKİ, yaş/cinsiyet/boy bağımlı diğer bağıl persentil araçları). | Faz 2 olarak güncellendi (şu an kodlanmayacak) |
| **`Pediatrik İlaçlar` Paneli** | Tüm ilaç hesaplamaları (PALS resüsitasyon dozları dahil tüm pediatrik ilaç dozlamaları). Mevcut `/calculators` ekranında ilaç hesaplaması bulunmayacağı açıkça kayıt altındadır. | İleride organize edilecek (şu an kodlanmayacak) |

> **Geçiş notu (2026-12-20):** Faz 1 kapsamında koda alınmış olan 2 yenidoğan aracı (`corrected_age`, `apgar_score`) `archive/pediatrics/` altına arşivlenmiş ve `/calculators` aktif kataloğundan (boş kalan `Neonatoloji` kategorisiyle birlikte) çıkarılmıştır. Yardımcı formülleri `src/lib/pediatrics/formulas/neonatal.ts` içinde korunmaktadır; `Yenidoğan Hesaplamaları` paneli organize edildiğinde bu panele taşınacaktır.

> **İstisna — Mayi bileşim kontrolü:** IV mayiye eklenen elektrolit ve dekstroz katkıları (NaCl, NaHCO₃, KCl, dekstroz) ilaç hesaplaması sayılmaz. `fluid_check` (`SIVI-02`) bir mayi bileşim kontrolüdür ve `/calculators` ekranında kalır; doz önerisi veya reçete üretmez (bkz. §5A).

---

## 2. Karara Bağlanan Temel Tasarım İlkeleri

Görüşme (`/grill-me`) sürecinde netleştirilen 10 temel mimari ve klinik karar:

| # | Karar Alanı | Kararlaştırılan Yaklaşım | Gerekçe ve Klinik Fayda |
|---|---|---|---|
| **1** | **Katalog Granülaritesi** | **Atomik ve modüler katalog.** Her klinik formül/hesaplama ayrı, odaklı bir araçtır (ör. VYA Costeff ayrı, Schwartz eGFR ayrı). | Karmaşıklığı azaltır; yeni araç eklemek yalnızca yeni bir tanım dosyası + test eklemek kadar sadeleşir. |
| **2** | **Sayfa Yerleşimi ve Gezinme** | **Üst yatay katalog çubuğu + açılır araç ızgarası (`/calculators`, Seçenek A).** Üstte arama, kategori çipleri, hızlı Favoriler şeridi ve `Tüm araçlar (9)` düğmesi; seçili araç `?tool=<id>` URL sorgu parametresinde tutulur ve aktif araç tam genişlikte açılır. Masaüstünde (`≥ 960px`) katalog kapalı başlar, mobilde (`< 960px`) liste-önce açık gelir. | İkinci sol kenar çubuğu kaldırılarak klinik monitörlerde `Girdi | Çıktı` alanına tam genişlik sağlanır; URL paylaşılabilir/yenilenebilir olur (**hasta girdisi asla URL'ye yazılmaz**). |
| **3** | **Çalışma Alanı ve Hesaplama Tetiklemesi** | Çalışma alanında 2 sekme: **`Hesapla`** ve **`Referans`**. `Hesapla` sekmesinde Girdi ve Çıktı ekranları kullanılabilir alan **`≥ 760px`** olduğunda (`@container calc-workspace (min-width: 760px)`) yan yana, daha dar alanlarda üst-alt yer alır. Geçerli zorunlu girdiler tamamlandığında çıktı **anlık** hesaplanır; girdi eksik veya geçersiz olduğunda eski çıktı **anında temizlenir**. | Hızlı poliklinik/nöbet kullanımı sağlarken, girdi değiştirildiğinde ekranda bayat (yanlış hastaya ait) eski sonucun kalmasını engeller. |
| **4** | **Çok Formüllü Kavramlar** | **Tek araç = tek sabit formül veya sabit zincir.** Aynı kavramın farklı formülleri katalogda ayrı araçlardır (örn. `VYA — Costeff (Ağırlıktan)` ve `VYA — Mosteller (Boy ve Ağırlıktan)`). Çok adımlı araçlar (Defisit+İdame) sabit bir fonksiyon zinciri çalıştırır; ortak alt formüller paylaşılır. | Hangi formülün çalıştığı her an nettir; gizli formül değişimi kaynaklı yanlış yorumlama riski ortadan kalkar. |
| **5** | **Hasta Verisi İzolasyonu ve KVKK** | **Tam sıfırlama ve yalnızca RAM.** Her araç boş girdilerle başlar; araçlar arası otomatik kilo/boy/yaş taşınmaz. Hiçbir hasta ölçümü Firestore'a, `localStorage`/`sessionStorage`'a, URL'ye veya denetim loglarına yazılmaz. | Yanlış hastaya ait eski kilo/yaşla hesaplama yapma (hasta güvenliği) riskini sıfırlar ve KVKK uyumluluğunu korur. |
| **6** | **Çıktı Yapı Taşları ve Kopyalama** | 4 standart çıktı bloğu: (1) Sayısal kartlar (`JetBrains Mono`, `tabular-nums`), (2) Klinik yorum/metin, (3) Döküm tablosu, (4) Saf erişilebilir SVG görsel. **2 düzeyli kopyalama:** tekil değer kopyalama + HBYS/epikrize hazır **"Klinik özeti kopyala"** (kritik uyarılar özete otomatik eklenir). | Tıbbi notlara tek tıkla hatasız aktarım; kritik uyarıların kopyalanan özette de korunması. |
| **7** | **Referans Ekranı ve Protokol Notları** | 5 standart bölüm: (1) Formül & algoritma, (2) Girilen değerlerle canlı adım adım çözüm, (3) Geçerlilik aralığı & klinik kısıtlar, (4) Bilimsel yayınlar (DOI/PMID), (5) Kurumun Klinik Protokol Notu (`calculators_config/{id}`). Araçta protokol notu varsa `Hesapla` sekmesinde de kısa şerit görünür. | "Kara kutu" algısını ortadan kaldırır; eğitim hastanesinde asistan eğitimi ve kurum protokolüne uyumu destekler. |
| **8** | **Klinik Güvenlik Sınırları (Guardrails)** | **İki katmanlı koruma:** (1) *Sert sınırlar* (imkansız değerler → hesaplama engellenir, alan altı hata gösterilir, eski çıktı temizlenir); (2) *Yumuşak/kritik uyarılar* (geçerlilik aralığı dışı veya klinik tehlike eşiği → sarı/kırmızı `Alert` + kopyalanan özete uyarı eklenir) + sabit kısa sorumluluk notu. *Bilinçli istisna: `fluid_check` (`SIVI-02`) toplam günlük sıvı > 4.000 mL olduğunda hesaplamayı engeller (kaynak araçla birebir uyum kararı; bkz. §5A).* | Fizyolojik dışı yazım hatalarını (örn. kilo `0` veya `1500 kg`) durdururken acil/uç hastalarda hekimi gereksiz onay kilidiyle yavaşlatmaz. |
| **9** | **Türkçe Klinik Ergonomi ve Favoriler** | Ondalık ayırıcıda hem `,` hem `.` kabulü; Türkçe çıktı biçimi (`0,54 m²`); alan içi birim anahtarı (`kg / g`, `mg/dL / µmol/L`, `yıl / ay / gün`); ve Firestore `users/{uid}.favoriteCalculators` üzerinden cihazlar arası senkronlu **Favoriler**. | Türkçe klavye/numpad farklarını ortadan kaldırır; telefon ve poliklinik PC'sinde aynı sabitlenmiş araç listesini sunar. |
| **10** | **Aşamalı Yol Haritası** | **Faz 1 (Tamamlandı):** Çekirdek motor + kapalı formüllü/skorlu atomik araçlar (mevcut kodda geçici olarak bulunan 2 yenidoğan aracı ileride `Yenidoğan Hesaplamaları` paneline taşınacaktır; `/calculators` hedef kapsamında yenidoğan, persentil/LMS ve ilaç hesaplamaları yer almaz). **Faz 2 — `"Persentiller"` Paneli (Şu an kodlanmayacak):** Tüm persentiller ve LMS bağımlı bağıl fonksiyonlar (WHO/Neyzi LMS tabloları + 2B SVG eğrileri). **Diğer Ayrı Paneller (İleride organize edilecek, şu an kodlanmayacak):** `"Yenidoğan Hesaplamaları"` ve `"Pediatrik İlaçlar"` panelleri. | İlk sürümde klinik hata riski düşük, birim testleriyle %100 doğrulanmış araçlarla güvenle canlıya çıkış sağlar. |

---

## 3. Kullanıcı Deneyimi (UX) ve 3 Ekran Akışı

### 3.1 Üst Katalog Çubuğu + Tam Genişlik Çalışma Alanı (`/calculators`)

```
┌─────────────────────────────────────────────────────────────────────────────────┐
│ PageHeader: Pediatri hesaplayıcıları                                            │
├─────────────────────────────────────────────────────────────────────────────────┤
│ ÜST KATALOG ÇUBUĞU (Arama + Kategori Çipleri + Hızlı Favoriler + Tüm araçlar)   │
│  Ara [ VYA, eGFR, sıvı, krup… ]                  9 aktif araç  [Tüm araçlar ▾]  │
│  [Tümü][Genel][Sıvı ve Elektrolit][Nefroloji][Acil ve Skorlar]                    │
│  FAVORİLER: [★ İdame Mayi]  [★ Bedside Schwartz eGFR]                           │
│  (Açıldığında altında çok sütunlu araç ızgarası açılır; seçimde kapanır)        │
├─────────────────────────────────────────────────────────────────────────────────┤
│ AKTİF ARAÇ ÇALIŞMA ALANI (%100 genişlik)                                        │
│ ┌─────────────────────────────────────────────────────────────────────────────┐ │
│ │ VYA — Costeff (Ağırlıktan)   [Genel]         GEN-01          [☆ Favoriye]  │ │
│ ├─────────────────────────────────────────────────────────────────────────────┤ │
│ │ [ Hesapla ]  [ Referans ]                                                   │ │
│ ├─────────────────────────────────────────────────────────────────────────────┤ │
│ │ ┌── GİRDİ EKRANI ─────────────────┐  ┌── ÇIKTI EKRANI ────────────────────┐ │ │
│ │ │ Vücut ağırlığı                  │  │ [!] Uyarı (varsa)                  │ │ │
│ │ │ [ 12,5 ]  [kg | g]              │  │ 0,56 m²  [Kopyala]                 │ │ │
│ │ │ (varsa hata mesajı)             │  │ SVG Görsel / Tablo / Yorum         │ │ │
│ │ └─────────────────────────────────┘  │ [Klinik özeti kopyala]             │ │ │
│ │                                      └────────────────────────────────────┘ │ │
│ └─────────────────────────────────────────────────────────────────────────────┘ │
└─────────────────────────────────────────────────────────────────────────────────┘
```

**Duyarlı ve Kapsayıcı-Temelli (Container Query) Kırılma Noktaları:**
- **Mobil (`< 960px`):** İlk açılışta `?tool=` yoksa katalog ızgarası açık gelir; bir araca dokunulunca `?tool=<id>` ayarlanır, katalog otomatik kapanır ve aktif araç tam genişlikte açılır. Yeniden seçim için üst çubuktaki `Tüm araçlar (9)` düğmesi, arama kutusu veya kategori çipleri kullanılır.
- **Masaüstü (`≥ 960px`):** İlk açılışta `?tool=` yoksa ilk favori (veya ilk araç) seçilir ve katalog daraltılmış başlar; böylece `AppShell` sol menüsü açıkken bile aktif araç %100 genişlikte açılır.
- **Kapsayıcı Sorgusu (`@container calc-workspace (min-width: 760px)`):** `Hesapla` sekmesindeki **Girdi Ekranı** ve **Çıktı Ekranı**, çalışma alanının gerçek kullanılabilir genişliği `≥ 760px` olduğunda yan yana yerleşir (1280px monitörde ana sol menü açıkken de, 960–1199px aralığında ana menü daraltıldığında da çalışır); daha dar genişliklerde dikey sıralanır.

### 3.2 Üst Katalog Çubuğu — Arama, Kategoriler, Favoriler ve Açılır Araç Izgarası
- **Türkçe-duyarsız arama:** `toLocaleLowerCase("tr-TR")` + aksan/şapka normalizasyonu ile araç adı, formül adı, kategori ve gizli anahtar kelimelerde (örn. `"vya"`, `"bsa"`, `"egfr"`, `"kreatinin"`, `"krup"`, `"preterm"`, `"gks"`) anlık süzme. Metin yazıldığında katalog ızgarası otomatik açılır; `Enter` tek eşleşmede aracı doğrudan seçer; `Escape` önce aramayı temizler, boşsa kataloğu kapatır ve odağı `Tüm araçlar` düğmesine döndürür.
- **Kategori çipleri:** `Tümü`, `Genel`, `Sıvı ve Elektrolit`, `Nefroloji`, `Acil ve Skorlar`. *(Yenidoğan, persentil/LMS ve ilaç hesaplamaları bu ekranda yer almaz.)* Bir çipe tıklandığında katalog ızgarası otomatik açılır.
- **Hızlı Favoriler şeridi:** Kullanıcının yıldızladığı araçlar katalog kapalıyken bile üst çubukta tek tık erişimli hap düğmeler (`aria-label="Favori hesaplayıcılar"`) olarak görünür.
- **Açılır araç ızgarası:** İç kaydırma (`max-height`/`overflow-y`) kullanmadan `repeat(auto-fill, minmax(min(220px, 100%), 1fr))` çok sütunlu ızgara olarak açılır; herhangi bir araç seçildiğinde otomatik kapanır ve arama/kategori süzgeci temizlenir.

### 3.3 Sağ Panel — Çalışma Alanı Davranışı

#### A) `Hesapla` Sekmesi (Girdi + Çıktı)
1. **Girdi Ekranı:**
   - Mevcut [`Field`](../src/components/ui/Field.tsx) bileşeniyle uyumlu erişilebilir etiketler, birim anahtarı (`[kg | g]`, `[mg/dL | µmol/L]`, `[yıl | ay | gün]`) ve açıklayıcı ipuçları.
   - Sayısal alanlarda `type="text"` + `inputMode="decimal"` kullanılır (tarayıcıların locale virgül/nokta tutarsızlığını aşmak ve `,` ile `.` girişini eşit biçimde kabul etmek için).
   - İmkansız değer girildiğinde (ör. `0`, negatif, metin, fizyolojik üst sınır aşımı) alan altında anında Türkçe hata gösterilir ve sağdaki Çıktı Ekranı temizlenir.
   - **Araç değiştirme izolasyonu:** Üst katalogdan başka bir araç seçildiğinde React form durumu (`key={selectedTool.id}`) tamamen sıfırlanır; eski aracın girdileri yeni araca aktarılmaz.
2. **Çıktı Ekranı:**
   - Zorunlu girdiler eksikse veya sert doğrulama hatası varsa nötr boş durum (`EmptyState`) gösterilir: *"Sonuçları görmek için gerekli parametreleri girin."*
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
│   ├── constants.ts            # CALCULATOR_IDS (9 aktif atomik ID — dehydration_fluid, corrected_age, apgar_score arşivde), LIMITS.maxFavoriteCalculators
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
│       │   ├── bsa.ts          # costeffBsa, mostellerBsa, haycockBsa
│       │   ├── fluids.ts       # hollidaySegarMaintenance, dehydrationDeficit, plan24hHydration
│       │   ├── fluidCheck.ts   # evaluateFluidCheck (SIVI-02 Mayi Kontrolü)
│       │   ├── renal.ts        # bedsideSchwartzEgfr, ckidU25CreatinineK, ckidU25CystatinK, ckidU25Egfr, classifyKdigoGfr
│       │   ├── neonatal.ts     # calculateCorrectedAge, calculateApgarTotal
│       │   └── scores.ts       # calculatePediatricGcs, calculateWestleyCroup
│       ├── tools/              # Her atomik araç için tek bildirim modülü (Girdi + Zincir + Çıktı + Referans)
│       │   ├── bsaCosteff.ts
│       │   ├── bsaMosteller.ts
│       │   ├── bsaHaycock.ts
│       │   ├── ivMaintenanceFluid.ts
│       │   ├── fluidCheck.ts       # (dehydrationFluid.ts, correctedAge.ts, apgarScore.ts → archive/pediatrics/)
│       │   ├── schwartzEgfr.ts
│       │   ├── ckidU25Egfr.ts
│       │   ├── pediatricGcs.ts
│       │   └── westleyCroup.ts
│       ├── registry.ts         # Katalog, Türkçe arama, klinik özet formatlayıcı (F16.3'te CALCULATOR_IDS ile 1-1 bağlanır)
│       └── index.ts            # Tek giriş noktası export'ları
├── components/calculators/
│   ├── CalculatorsWorkspace.tsx       # Çalışma alanı orkestratörü (?tool= senkronu, katalog açık/kapalı, araç izolasyonu)
│   ├── CalculatorCatalogBar.tsx       # Üst yatay katalog çubuğu, arama, kategori çipleri, Favoriler şeridi, açılır ızgara
│   ├── CalculatorInputForm.tsx        # Bildirimsel InputFieldDef form üreteci + birim anahtarı + temizle
│   ├── CalculatorOutputPanel.tsx      # Uyarılar, metrik kartları, tablo, SVG, 2 düzeyli kopyalama, sorumluluk notu
│   ├── CalculatorVisuals.tsx          # Saf SVG RangeGaugeVisual ve StackedBarVisual (chart2d, Persentiller paneliyle eklenecek)
│   ├── CalculatorReferencePanel.tsx   # 5 standart referans bölümü + canlı adım çözüm + admin NoteDialog
│   └── Calculators.tsx                # Geriye dönük temiz sarmalayıcı veya kaldırılıp page.tsx'ten CalculatorsWorkspace kullanımı
└── styles/
    └── ui.css                  # Üst katalog çubuğu, açılır araç ızgarası, @container Girdi|Çıktı, metrik kartları (--font-mono), SVG stilleri
```

### 4.2 Çekirdek TypeScript Arayüz Tasarımı (`src/lib/pediatrics/types.ts`)

> **Güncelleme (2026-12-19):** Aşağıdaki tanım mevcut kodla tam hizalandı (`optionsFor`, `defaultValue`, `visibleWhen` ve `incomplete` eklendi; `chart2d` `O-10` gereği Faz 1 tiplerinden çıkarıldı ve `Persentiller` paneliyle birlikte tanımlanacak).

```ts
import type { CalculatorId } from "@shared/constants";
import type { Tone } from "@/components/ui/cx";

export type CalculatorCategory =
  | "anthropometry"
  | "fluids"
  | "nephrology"
  | "emergency_scores";

export interface UnitOption {
  id: string;        // ör. "kg", "g", "mg_dl", "umol_l", "years", "months", "days"
  label: string;     // arayüzde kısa gösterim: "kg", "g", "mg/dL", "µmol/L"
  /** Girdiyi formülün kanonik birimine çevirir. */
  toCanonical: (value: number) => number;
  /** Hata mesajları için kanonik birimdeki alt/üst sınırı kullanıcı birimine çevirir. */
  fromCanonical?: (canonicalValue: number) => number;
}

export interface SelectOption {
  value: string;
  label: string;
  description?: string;
}

/** Koşullu alan görünürlüğü: `false` ise alan çizilmez ve doğrulanmaz (kanonik değeri `null`). */
export type VisibleWhen = (raw: RawInputValues) => boolean;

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
      defaultValue?: string;      // başlangıç ve "Girdileri temizle" değeri
      hardMin?: number;           // kanonik birimde dahil (veya exclusiveMin ile hariç)
      exclusiveMin?: boolean;
      hardMax?: number;
      integerOnly?: boolean;
      visibleWhen?: VisibleWhen;
    }
  | {
      kind: "select" | "segmented";
      id: string;
      label: string;
      required: boolean;
      hint?: string;
      defaultValue?: string;
      options: SelectOption[];
      /** Bağımlı alanlara (örn. pGKS yaş grubuna) göre seçenek metinlerini uyarlar. */
      optionsFor?: (raw: RawInputValues) => SelectOption[];
      visibleWhen?: VisibleWhen;
    }
  | {
      kind: "date";
      id: string;
      label: string;
      required: boolean;
      hint?: string;
      defaultToday?: boolean;
      visibleWhen?: VisibleWhen;
    };

/** Kullanıcının formda tuttuğu ham (yalnızca RAM) alan değerleri. */
export type RawInputValues = Record<string, { raw: string; unitId?: string }>;

/** Ayrıştırılmış ve kanonik birime çevrilmiş değerler (örn. kg, cm, mg/dL, gün). */
export type CanonicalInputs = Record<string, number | string | null>;

export type ValidationResult =
  | { ok: true; canonical: CanonicalInputs }
  | {
      ok: false;
      fieldErrors: Record<string, string>;
      formError?: string;
      /** Hata değil "eksik girdi"; formda uyarı çizilmez, Çıktı boş durumunda bu açıklama gösterilir. */
      incomplete?: string;
    };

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
    };
// Not: `chart2d` (2B eğri) tipi `O-10` gereği burada tanımlanmaz; `Persentiller` / `Yenidoğan Hesaplamaları` panelleriyle birlikte eklenecektir.

export interface CalculatorResult {
  metrics: OutputMetric[];
  /** `summary_first`: HBYS özeti en üstte (uyarılardan sonra), yorum/kısıt metni tabloların altında gösterilir. */
  layout?: "default" | "summary_first";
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
  year?: number;
  doi?: string;
  pmid?: string;
  url?: string;
  urlLabel?: string;
  accessedDate?: string;
}

export interface CalculatorDefinition {
  id: CalculatorId;
  code: string;                 // ör. "GEN-01"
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
  /** Ham girdileri doğrular; alan bazlı sert hata mesajları, eksik girdi durumu veya kanonik girdiler döner. */
  validate: (raw: RawInputValues) => ValidationResult;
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
        "bsa_haycock",
        "corrected_age",
        "iv_maintenance_fluid",
        "fluid_check",
        "schwartz_egfr",
        "ckid_u25_egfr",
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

> **Panel kapsamı notu (2026-12-19):** Aşağıdaki 9 araçtan 7'si (`bsa_costeff`, `bsa_mosteller`, `holliday_segar`, `dehydration_fluid`, `schwartz_egfr`, `pediatric_gcs`, `westley_croup`) `/calculators` ekranında kalacaktır. 2 yenidoğan aracı (`corrected_age`, `apgar_score`) ileride organize edilecek **`Yenidoğan Hesaplamaları`** paneline taşınacaktır (bu aşamada koddan çıkarılmamıştır). `/calculators` ekranında ilaç veya persentil/LMS hesaplaması yer almaz.

---

### Araç 1: `bsa_costeff` — Vücut Yüzey Alanı (VYA) — Costeff
- **Kategori:** Genel (`GEN-01`)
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
- **Kategori:** Genel (`GEN-02`)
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
- **Panel Taşıma Notu:** İleride organize edilecek **Yenidoğan Hesaplamaları** paneline taşınacak ve mevcut `/calculators` ekranından çıkarılacaktır (şu an koda dokunulmamıştır).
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

### Araç 4 (Revize): `iv_maintenance_fluid` — İdame Mayi Planlayıcı (`SIVI-01`)
- **Önceki kimlik/ad:** `holliday_segar` (`Holliday-Segar İdame Sıvısı`) → 2026-12-19 majör revizyonuyla yerini aldı.
- **Total hacim yöntemleri:** `Holliday-Segar` (100-50-20) · `VYA tabanlı` (Costeff, 2 m² tavanı, varsayılan `1500 mL/m²/gün`) · `Kilo tabanlı` (varsayılan `100 mL/kg/gün`). `> 2.400 mL/24 sa` için sarı erişkin tavanı uyarısı (engel yok).
- **4 katmanlı ayrım (`K3 + C3 + R1`, erişim: 19.12.2026):**
  - *Arayüz (dropdown, tablo, uyarılar):* Markadan bağımsız jenerik adlar (`İzodeks` ve `İzolyte` marka adları arayüzden çıkarıldı; yalnızca gizli arama anahtar kelimelerinde tutulur).
  - *HBYS kopyalama metni:* Çoklu elektrolit ürünlerinde parantez içi sınıf/örnekli biçim kullanılır (`Çoklu elektrolit pediatrik idame (örn. Isolyte-P / İzolen-P)`, `Çoklu elektrolit dengeli pH 7,4 (örn. Isolyte-S / İzolen-S)`).
  - *Hesaplama motoru:* 9 doğrulanmış pediatrik IV idame solüsyonunun sayısal konsantrasyonları, 3 düzeyli tonisite (`isotonic` | `mildly_hypotonic` | `hypotonic`) ve monohidrat dekstroz şeffaflığı (`anhydrousDextrosePct`: `%5 → ≈ %4,55`, `%3,33 → ≈ %3,03`).
  - *Referans sekmesi ve doğrulama tablosu:* Ticari ad, üretici/ruhsat no, KÜB onay tarihi, erişim tarihi (`19.12.2026`) ve tıklanabilir **TİTCK KÜB PDF** bağlantıları (`CalculatorReferencePanel` `url`/`urlLabel`/`accessedDate` desteğiyle).
- **Mayi içeriği (9 TİTCK KÜB doğrulamalı pediatrik ürün):** `%5D+%0,9 NaCl` (varsayılan, AAP 2018, izotonik), `%5D+%0,45 NaCl` (hipotonik), `%3,33D+%0,3 NaCl (1/3)` (hipotonik), `%5D+%0,2 NaCl` (hipotonik), `%0,9 NaCl` (izotonik, dekstrozsuz), `%5 Dekstroz` (hipotonik), `Ringer Laktat` (Na 130, K 4 mEq/L, **hafif hipotonik**, dekstrozsuz), `Çoklu elektrolit pediatrik idame` (Na 25, K 20 mEq/L, %5D, hipotonik), `Çoklu elektrolit dengeli pH 7,4` (Na 141, K 5 mEq/L, izotonik, dekstrozsuz). Hazır K⁺ toplam hesaba otomatik dahil edilir; üstüne KCl eklenirse çift potasyum uyarısı verilir. **Kapsam dışı (`izolyte_m`):** Erişkin çoklu elektrolit idame (`ISOLYTE-M` Na 36 / `İZOLEN-M` Na 38, K 35 mEq/L), KÜB §4.2'de pediatrik güvenlilik gösterilmediği için listeden çıkarılmıştır.
- **İsteğe bağlı KCl (`%7,5 KCl = 1 mEq/mL`):** `Yok (ekleme)` | `mEq/L` | `cc/kg/gün`; `fluid_check` ile ortak `POTASSIUM_LIMITS` (`≤ 4 mEq/kg/gün`, `≤ 0,2 mEq/kg/sa`, `≤ 10 mEq/sa`) ve periferik `≤ 40 mEq/L` denetimi uygulanır.
- **Çıktı (`layout: "summary_first"`):** Uyarılar (**zorunlu idrar çıkışı uyarısı** her zaman görünür; K⁺ > 0 iken `warning` + `includeInCopy: true`, K⁺ = 0 iken `info`; **K4:** dekstrozsuz solüsyonlarda `maintenance_no_dextrose` sarı uyarısı + `includeInCopy: true`; belirgin hipotoniklerde `hypotonic_fluid_warning`, Ringer Laktat için `mildly_hypotonic_fluid_note` bilgi notu) → **HBYS / Epikriz özeti** (24 sa toplam, saatlik hız ve KCl varsa 500 mL şişe hazırlama notu) → 2 ana kart (`24 Saatlik Mayi Hacmi`, `Saatlik İnfüzyon Hızı`) → kompakt döküm tabloları (monohidrat ürünlerde susuz glukoz eşdeğeri dahil) → `28 gün altı yenidoğan` kısıt notu.

#### TİTCK KÜB Doğrulama Tablosu (`SIVI-01` ve `SIVI-02`, Erişim: 19.12.2026)

> Tüm elektrolit değerleri katkı öncesi **1.000 mL (1 L)** üzerinden `mEq/L`, dekstroz ise KÜB §2'de yazan formun `g/100 mL` yüzdesiyle verilmiştir (`%7,5 KCl` ampul `mEq/mL`). Yerel hastane stok/barkod teyidi ayrıca yapılmalıdır.

| ID | Arayüz Jenerik Adı | Resmî KÜB Ürün Adı (Referans) | Na⁺ (mEq/L) | K⁺ (mEq/L) | Dekstroz (%) | Tonisite / Form | Ruhsat Sahibi (Ruhsat No) | KÜB Onayı |
| --- | --- | --- | ---: | ---: | ---: | --- | --- | --- |
| `d5_ns` | %5 Dekstroz + %0,9 NaCl | [POLİFLEKS %5 DEKSTROZ %0,9 SODYUM KLORÜR](https://titck.gov.tr/storage/Archive/2022/kubKtAttachments/POLFLEKS5DEKSTROZ09SODYUMKLORRI.V.NF.NZ.KBTEMZ_f66f2849-371c-4297-825d-bfbd91608ba7.pdf) | 154 | 0 | 5 (susuz) | İzotonik | Polifarma (211/6) | 14.02.2022 |
| `d5_half_ns` | %5 Dekstroz + %0,45 NaCl | [BİOFLEKS %5 dekstroz %0,45 sodyum klorür](https://titck.gov.tr/storage/Archive/2026/kubKtAttachments/BOFLEKS5dekstroz045sodyumklorrIVinfzyonlukzeltikub_06_05_2026.pdf) | 77 | 0 | 5 (monohidrat, ≈ %4,55 susuz) | Hipotonik | Osel (199/81) | 06.05.2026 |
| `d333_third_ns` | %3,33 Dekstroz + %0,3 NaCl (1/3) | [İZOMİX 1/3 %3.33 dekstroz- %0.3 sodyum klorür](https://titck.gov.tr/storage/Archive/2024/kubKtAttachments/ZOMXKB_c2878347-f21d-468a-a5c9-5fda2e4489f7.pdf) | 51 | 0 | 3,33 (monohidrat, ≈ %3,03 susuz) | Hipotonik | Osel (192/79) | 01.11.2024 |
| `d5_fifth_ns` | %5 Dekstroz + %0,2 NaCl | [%5 DEKSTROZ %0,2 SODYUM KLORÜR OSEL](https://titck.gov.tr/storage/Archive/2026/kubKtAttachments/5DEKSTROZ02SODYUMKLORROSELIVinfzyonlukzeltikub_30_04_2026.pdf) | 34 | 0 | 5 (monohidrat, ≈ %4,55 susuz) | Hipotonik | Osel (192/6) | 29.04.2026 |
| `ns_09` | %0,9 NaCl | [POLİFLEKS %0,9 İZOTONİK SODYUM KLORÜR](https://titck.gov.tr/storage/Archive/2019/kubKtAttachments/uygun-k%C3%BCb.pdf_8ee59987-3d27-4fbe-9681-391a744e0c5e.pdf) | 154 | 0 | 0 | İzotonik | Polifarma (200/44) | 04.10.2019 |
| `d5w` | %5 Dekstroz | [PRO-FLEKS %5 DEKSTROZ ÇÖZELTİSİ](https://titck.gov.tr/storage/Archive/2024/kubKtAttachments/Ek5TemizProFleks5DekstrozzeltisiKB_ad2cf6a8-d268-4c30-b23c-2afed20b4795.pdf) | 0 | 0 | 5 (susuz) | Hipotonik | Çetinkaya (2014/571) | 20.02.2024 |
| `ringer_lactate` | Ringer Laktat | [Biofleks Ringer Laktat](https://titck.gov.tr/storage/Archive/2026/kubKtAttachments/BiofleksRingerLaktatIVKBONAY_18_05_2026.pdf) | 130 | 4 | 0 | Hafif hipotonik (AAP 2018 özgül öneri yok) | Osel (199/98) | 15.05.2026 |
| `izolyte_p` | Çoklu elektrolit pediatrik idame | [ISOLYTE®-P](https://titck.gov.tr/storage/kubKtAttachments/048664cb86870.pdf) | 25 | 20 | 5 (monohidrat, ≈ %4,55 susuz) | Hipotonik | Eczacıbaşı Baxter (157/98) | 16.05.2011 |
| `izolyte_s` | Çoklu elektrolit dengeli pH 7,4 | [POLİFLEKS İZOLEN-S pH 7.4](https://titck.gov.tr/storage/Archive/2023/kubKtAttachments/POLFLEKSZOLENSKB_f27bb308-8479-4ced-883e-d959e2fb0a65.pdf) | 141 | 5 | 0 | İzotonik | Polifarma (233/19) | 11.01.2023 |
| *(ek / KCl)* | %7,5 KCl Ampul | [POTASYUM KLORÜR 75 mg/1 ml](https://titck.gov.tr/storage/Archive/2019/kubKtAttachments/Potasyum%20Klor%C3%BCr%2075%20mg1%20ml%20enjeksiyonluk%20%C3%A7%C3%B6zelti%20-k%C3%BCb.pdf_bab43ee6-8b24-4632-99c5-4b308b9aefb5.pdf) | — | 1 mEq/mL | — | Konsantre (seyreltilir) | Drogsan (161/87) | 06.12.2019 |

**Benzer ad / üretici farkları ve kapsam dışı ürünler:**
- [POLİFLEKS İZOLEN-P](https://titck.gov.tr/storage/Archive/2022/kubKtAttachments/POLFLEKSZOLENP5DEKSTROZLUELEKTROLTI.V.NF.NZ.KBTEMZ_03f89765-d71a-4a3c-8e54-c0e9c3bdda9a.pdf) (Polifarma, Ruhsat 208/100, 14.02.2022): Na⁺ 25, K⁺ **20,5** mEq/L, **susuz** %5 dekstroz (`ISOLYTE-P`: K⁺ 20 mEq/L, monohidrat).
- *Çıkarıldı (`izolyte_m`):* [ISOLYTE-M](https://titck.gov.tr/storage/kubKtAttachments/39d90fdb76338.pdf) (Eczacıbaşı Baxter, Ruhsat 160/84, 10.11.2012, Na⁺ 36, K⁺ 35 mEq/L) ve [POLİFLEKS İZOLEN-M](https://titck.gov.tr/storage/Archive/2020/kubKtAttachments/TTCKPOLFLEKSZOLENMDARUYGUNKB_2574abfe-db97-42d2-8bc9-83538f04b9f3.pdf) (Polifarma, Ruhsat 208/96, 11.12.2020, Na⁺ 38, K⁺ 35 mEq/L) — KÜB §4.2'de pediatrik popülasyonda etkinlik ve güvenlilik gösterilmediği belirtildiğinden pediatrik idame listesinden çıkarılmıştır.
- `ISOLYTE-S pH 7,4` (Eczacıbaşı Baxter, Ruhsat 159/51, 13.06.2010 §10 yenileme, arşiv): Na⁺ 141, K⁺ 5, Dekstroz 0 (güncel TİTCK `POLİFLEKS İZOLEN-S pH 7.4` ile aynı iyon değerleri).

*(Önceki Holliday-Segar 100-50-20 alt dökümü ve referansları korunmuştur:)*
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

### Araç 5 (Arşivlendi, 2026-12-19): `dehydration_fluid` — Dehidratasyon Defisit ve İdame Sıvı Planı
> **Arşiv notu:** Üzerinde yeniden çalışılmak üzere aktif katalogdan çıkarılarak `archive/pediatrics/dehydrationFluid.ts` konumuna taşındı. `dehydrationDeficit` ve `plan24hHydration` formülleri `src/lib/pediatrics/formulas/fluids.ts` içinde korunmaktadır.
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
  - `verbal` (zorunlu): Sözel yanıt (1–5; seçenek metinleri `ageGroup` değerine göre uyarlanır — `< 2 yaş` için güncel ACS NTDS / PECARN skalası: `5: Agular / gülümser / sese yönelir / etkileşim kurar`, `4: Ağlar ama avutulabilir / uygunsuz etkileşim`, `3: Tutarsız avutulabilir / inler`, `2: Avutulamaz / ajite`, `1: Sözel yanıt yok`; `≥ 2 yaş` için `5: Oryante / uygun konuşur`).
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
  - Borgialli DA, Mahajan P, Hoyle JD Jr, et al.; Pediatric Emergency Care Applied Research Network (PECARN). *Performance of the Pediatric Glasgow Coma Scale Score in the Evaluation of Children With Blunt Head Trauma.* Acad Emerg Med. 2016;23(8):878–884. `doi:10.1111/acem.13014` · `PMID:27197686`
- **Doğrulama Test Vektörleri:**
  - `G4 + S5 + M6` → **`15 / 15` (Hafif)**
  - `G3 + S3 + M4` → **`10 / 15` (Orta)**
  - `G2 + S2 + M4` → **`8 / 15` (Ağır — Kritik uyarı)**

---

### Araç 8: `westley_croup` — Westley Krup Skoru
- **Kategori:** Acil ve Skorlar (`SKOR-02`)
- **Arama etiketleri:** `westley`, `krup`, `croup`, `stridor`, `laringotrakeobronşit`, `solunum`, `epiglottit`
- **Girdiler (5 zorunlu klinik parametre):**
  - `stridor`: İnspiratuvar stridor — `0: Yok`, `1: Yalnızca ajitasyonla`, `2: İstirahatte duyulur (steteskopsuz)`
  - `retractions`: Göğüs duvarı çekilmesi — `0: Yok`, `1: Hafif`, `2: Orta`, `3: Ağır`
  - `airEntry`: Hava girişi — `0: Normal`, `1: Azalmış`, `2: Belirgin azalmış`
  - `cyanosis`: Siyanoz — `0: Yok`, `4: Ajitasyonla`, `5: İstirahatte`
  - `consciousness`: Bilinç düzeyi — `0: Normal (uyku dahil)`, `5: Oryantasyon bozukluğu / letarji`
- **Arka Plan Fonksiyonu ve Formül (`formulas/scores.ts › calculateWestleyCroup`):**
  - Toplam Skor = `stridor + retractions + airEntry + cyanosis + consciousness` (`0 – 17`).
  - Şiddet (Bjornson & Johnson, *CMAJ* 2013): `0–2` Hafif, `3–5` Orta, `6–11` Ağır, `12–17` Solunum yetmezliği tehdidi.
- **Çıktılar:**
  - Ana Metrik: **Westley Krup Skoru** (`X / 17`)
  - İkincil Metrik: Şiddet Sınıfı (`Hafif` / `Orta` / `Ağır` / `Solunum yetmezliği tehdidi`).
  - Döküm Tablosu: 5 bileşenin puan katkısı.
  - **Saf SVG Görsel (`RangeGaugeVisual`):** 0–17 şiddet bandı çubuğu.
  - Klinik Özet Şablonu: `Westley Krup Skoru: 11/17 (Ağır krup — Stridor: 2, Çekilme: 3, Hava: 2, Siyanoz: 4, Bilinç: 0)`
- **Güvenlik Uyarıları (Guardrails):**
  - `cyanosis > 0 || consciousness > 0` (**bağımsız kural**): Toplam puandan bağımsız olarak **kırmızı kritik uyarı (`critical`, kopyalamaya dahil)** — "Siyanoz veya bilinç değişikliği mevcut! Solunum yorgunluğu nedeniyle stridor/çekilme azalmış olsa bile acil hava yolu değerlendirmesi, oksijen desteği ve nebülize epinefrin gerekir."
  - `Skor ≥ 12`: **Kırmızı kritik uyarı (`critical`, kopyalamaya dahil)** — "Westley ≥ 12 (Solunum yetmezliği tehdidi): Acil yoğun bakım/hava yolu ekibi desteği, nebülize epinefrin ve sistemik kortikosteroid açısından acil müdahale gerekir."
  - `6 ≤ Skor ≤ 11`: **Kırmızı kritik uyarı (`critical`, kopyalamaya dahil)** — "Ağır krup (Westley 6–11): Yakın monitörizasyon, nebülize epinefrin ve parenteral/oral deksametazon açısından acil klinik değerlendirme gerekir."
  - `3 ≤ Skor ≤ 5` (ve `cyanosis === 0 && consciousness === 0`): *Sarı uyarı* — "Orta krup (Westley 3–5): Kortikosteroid tedavisi ve klinik gözlem (yanıta göre nebülize epinefrin) açısından değerlendirin."
- **Bilimsel Referanslar:**
  - Westley CR, Cotton EK, Brooks JG. *Nebulized racemic epinephrine by IPPB for the treatment of croup: a double-blind study.* Am J Dis Child. 1978;132(5):484–487. `doi:10.1001/archpedi.1978.02120300044008` · `PMID:347921`
  - Bjornson CL, Johnson DW. *Croup in children.* CMAJ. 2013;185(15):1317–1323. `doi:10.1503/cmaj.121645` · `PMID:23939212`
- **Doğrulama Test Vektörleri:**
  - Tümü `0` → **`0 / 17` (Hafif)**
  - `stridor=1, retractions=2, airEntry=1, cyanosis=0, consciousness=0` → **`4 / 17` (Orta)**
  - `stridor=0, retractions=0, airEntry=0, cyanosis=4, consciousness=0` → **`4 / 17` (Toplam puan bandı Orta olsa da `cyanosis > 0` nedeniyle bağımsız kırmızı `critical` uyarı + kopyalama `[UYARI]` satırı tetiklenir)**
  - `stridor=2, retractions=3, airEntry=2, cyanosis=4, consciousness=0` → **`11 / 17` (Ağır)**
  - `stridor=2, retractions=3, airEntry=2, cyanosis=5, consciousness=5` → **`17 / 17` (Solunum yetmezliği tehdidi)**

---

### Araç 9: `apgar_score` — Apgar Skoru
- **Kategori:** Neonatoloji (`YD-02`)
- **Panel Taşıma Notu:** İleride organize edilecek **Yenidoğan Hesaplamaları** paneline taşınacak ve mevcut `/calculators` ekranından çıkarılacaktır (şu an koda dokunulmamıştır).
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

## 5A. Ek Araç — `fluid_check` (SIVI-02; eski SIVI-03) Mayi Kontrolü (Uygulandı, 2026-12-19)

> **Durum (2026-12-19):** Tasarım `/grill-me` görüşmesiyle kesinleştirilmiş ve **F16.5 kapsamında kodlanıp doğrulanmıştır**. Kaynak işlev örneği: kullanıcının paylaştığı `Mix_IV_Fluid_Check.html` aracı (formül sabitleri bu araçla birebir doğrulanmıştır).
> **Kapsam:** Hazırlanan IV mayinin bileşimini (Na, HCO₃, K, dekstroz %, Glukoz İnfüzyon Hızı, tahmini ozmolarite) ve referans güvenlik limitlerini denetler. Reçete üreteci, doz önerisi veya klinik onay aracı değildir. §1.3 "Mayi bileşim kontrolü" istisnası gereği `/calculators` ekranında yer alır.

### 5A.1 Kimlik ve Katalog
- **Kod / ID / Başlık:** `SIVI-02` *(eski: `SIVI-03`)* · `fluid_check` · `Mayi Kontrolü` (kısa başlık: `Mayi Kontrolü`)
- **Kategori:** `fluids` (`Sıvı ve Elektrolit`)
- **Arama etiketleri:** `mayi`, `sıvı`, `kontrol`, `elektrolit`, `sodyum`, `potasyum`, `kcl`, `dekstroz`, `glukoz`, `gih`, `gir` *(yalnızca gizli arama anahtarı; arayüzde gösterilmez)*, `ozmolarite`, `bikarbonat`, `sf`, `izotonik`
- **Terminoloji:** İngilizce `GIR` kısaltması arayüzde, tablolarda, özette ve Referans sekmesinde kullanılmaz; her yerde **"Glukoz İnfüzyon Hızı (GİH)"** yazılır (`İnfüzyon GİH`, `24 sa ortalama GİH`).

### 5A.2 Çekirdek Motor Uzantıları (Geriye Uyumlu, Minimum)
Mevcut düz dikey form ve butonsuz anlık hesaplama korunur. Yalnızca üç isteğe bağlı genel uzantı eklenmiştir (mevcut 9 araç etkilenmez; tip tanımları §4.2'dedir):
1. `InputFieldDef` (`kind: "number"`) → **`defaultValue?: string`**: `createInitialRawInputs` başlangıç ve "Girdileri temizle" değeri olarak kullanır (`fluidPerM2 = "1500"`, `fluidPerKg = "100"`, `infusionHours = "24"`).
2. Tüm `InputFieldDef` türleri → **`visibleWhen?: (raw: RawInputValues) => boolean`**: Görünmeyen alan `CalculatorInputForm` tarafından çizilmez ve `validateInputs` tarafından doğrulanmaz (kanonik değeri `null`).
3. **Sessiz "eksik girdi" durumu (`incomplete`):** `validateExtra` sonucu `{ incomplete: "<açıklama>" }` döndürebilir. `validateInputs` bunu `{ ok: false, fieldErrors: {}, incomplete }` olarak iletir; `CalculatorInputForm` kırmızı `formError` uyarısı çizmez, `CalculatorOutputPanel` boş durum (`EmptyState`) açıklamasında bu metni gösterir. **Gerekçe:** Süre ve yöntem varsayılanla dolu geldiğinden, hekim yalnızca kiloyu yazdığı anda "mayi hacmi 0" kırmızı form hatası görünmesi (mevcut `formError` her zaman gösterilir) yanıltıcı ve gereksiz alarm üretir. Bilinçli engeller (4.000 mL) `formError` olarak kalmaya devam eder.

### 5A.3 Girdiler
| Grup | Alan (`id`) | Tip / Birim | Varsayılan | Görünürlük ve Sert Sınır |
|---|---|---|---|---|
| Hasta ve hedef | `weight` — Vücut ağırlığı | `number` (`kg` / `g`) | — | Zorunlu; `> 0` ve `≤ 250 kg` |
| | `fluidMethod` — Hedef sıvı yöntemi | `segmented` | `holliday_segar` | `Holliday-Segar` · `VYA tabanlı` · `Kilo tabanlı` |
| | `fluidPerM2` — Günlük sıvı (`mL/m²/gün`) | `number` | `1500` | `fluidMethod = VYA tabanlı`; `> 0` |
| | `fluidPerKg` — Günlük sıvı (`mL/kg/gün`) | `number` | `100` | `fluidMethod = Kilo tabanlı`; `> 0` |
| | `otherFluids` — Ayrı verilen diğer sıvılar (`mL/24 sa`) | `number` | boş (`0`) | İsteğe bağlı; `≥ 0` |
| | `infusionHours` — Mayi infüzyon süresi (`sa`) | `number` | `24` | Zorunlu; `> 0` ve `≤ 24 sa` |
| Mayi bileşimi (`mL`) | `na09` — %0,9 NaCl (154 mEq/L) | `number` | boş (`0`) | İsteğe bağlı; `≥ 0` |
| | `na3` — %3 NaCl (513 mEq/L) | `number` | boş (`0`) | İsteğe bağlı; `≥ 0` |
| | `bicarb42` — %4,2 NaHCO₃ (0,5 mEq/mL) | `number` | boş (`0`) | İsteğe bağlı; `≥ 0` |
| | `bicarb84` — %8,4 NaHCO₃ (1 mEq/mL) | `number` | boş (`0`) | İsteğe bağlı; `≥ 0` |
| | `kVolume` — KCl %7,5 (1 mEq/mL) | `number` | boş (`0`) | İsteğe bağlı; `≥ 0` (gerçek ampul gücü doğrulanmalıdır ipucuyla) |
| | `dex5`, `dex10`, `dex20`, `dex30`, `dex50` — %5 / %10 / %20 / %30 / %50 Dekstroz | `number` | boş (`0`) | İsteğe bağlı; her biri `≥ 0` |
| Ayrı sıvı K | `otherKDaily` — Ayrı sıvılardan günlük K (`mEq/24 sa`) | `number` | boş (bilinmiyor) | `otherFluids > 0`; `≥ 0` (`0` = kesin yok) |
| | `otherKRate` — Ayrı IV K en yüksek ek hız (`mEq/sa`) | `number` | boş (bilinmiyor) | `otherFluids > 0`; `≥ 0` (`0` = kesin yok) |

**Çapraz doğrulama (`validateExtra`):**
- **Eksik girdi (sessiz, hata değil):** Gerçek mayi hacmi (`bag` = 10 solüsyonun toplamı) `≤ 0 mL` ise `{ incomplete: "Mayi bileşenlerini girin." }` döner; formda kırmızı uyarı çizilmez, Çıktı panelinde boş durum açıklaması olarak gösterilir (§5A.2 madde 3).
- **Toplam günlük sıvı (`bag + otherFluids`) `> 4.000 mL` ise hesaplama engellenir** (§2 #8 bilinçli istisnası; kaynak araçla birebir).
- `otherFluids > 0` iken `otherKDaily` ve `otherKRate` ikisi de girildiyse: biri `0` diğeri `> 0` ise tutarsızlık hatası; `otherKDaily > otherKRate × 24` ise fiziksel tutarsızlık hatası.

### 5A.4 Arka Plan Formülleri (`formulas/fluidCheck.ts`)
Mevcut `costeffBsa` ve `hollidaySegarMaintenance` yeniden kullanılır.
- **Hedef sıvı:** `bsa = min(costeffBsa(W), 2 m²)`; `rawTarget` = Holliday-Segar (`100-50-20`) · VYA tabanlı `round(bsa × fluidPerM2)` · Kilo tabanlı `W × fluidPerKg`; `target = min(rawTarget, 4.000 mL)`.
- **Hacim dengesi (esnek):** `delta = (bag + otherFluids) − target`. `|delta| > 0,1 mL` (veya `otherFluids ≥ target`) hesaplamayı **engellemez**, yalnızca uyarı üretir.
- **Sodyum ve bikarbonat (yalnız mayi içi):** `Na = na09 × 0,154 + na3 × 0,513 + bicarb42 × 0,5 + bicarb84 × 1` (mEq); `HCO₃ = bicarb42 × 0,5 + bicarb84 × 1` (mEq); `Na konsantrasyonu = Na × 1000 / bag` (mEq/L).
  - En yakın referans solüsyon: `SF 154`, `1/2 SF 77`, `1/3 SF 51`, `1/4 SF 38,5`, `1/5 SF (%0,2 NaCl) 34`, `%3 NaCl 513` mEq/L (mutlak farkı en küçük olan; `1/3 SF` ve `1/5 SF` `SIVI-01` TİTCK KÜB değerleriyle hizalıdır). `Na = 0` ise "Sodyum içermez" yazılır.
- **Potasyum:** `K = kVolume × 1` (mEq); `K konsantrasyonu = K × 1000 / bag` (mEq/L); `K hızı = K / infusionHours` (mEq/sa); `K kilo hızı = K hızı / W` (mEq/kg/sa); `K günlük doz = K / W` (mEq/kg/gün). Ayrı sıvı K değerleri girildiyse birleşik IV toplamları da hesaplanır.
- **Glukoz ve ozmolarite (yalnız mayi içi):** `Glukoz (g) = dex5 × 0,05 + dex10 × 0,10 + dex20 × 0,20 + dex30 × 0,30 + dex50 × 0,50`; `Dekstroz % = Glukoz × 100 / bag`; `İnfüzyon GİH = Glukoz × 1000 / (W × infusionHours × 60)` (mg/kg/dk); `24 sa ortalama GİH = Glukoz × 1000 / (W × 1440)` (mg/kg/dk); `Tahmini ozmolarite = [2 × (Na + K) + Glukoz × 1000 / 198,17] × 1000 / bag` (mOsm/L; dekstroz monohidrat MA `198,17 g/mol`; NaCl, KCl ve NaHCO₃ tam ayrışmış kabul edilir).

### 5A.5 Sabit Potasyum Referans Limitleri
Formda **değiştirilemez**; kurum farklılıkları `Referans › Kurum Protokol Notu` (`calculators_config/fluid_check`) üzerinden yazılır:
- En yüksek günlük K dozu: **`4 mEq/kg/gün`**
- En yüksek kilo bazlı K hızı: **`0,2 mEq/kg/sa`**
- En yüksek mutlak K hızı: **`10 mEq/sa`**

Her limit için üç durumlu denetim: **Sınır içinde** / **Aşıyor** / **Eksik** (`otherFluids > 0` iken ilgili ayrı K alanı boş bırakıldıysa birleşik değerlendirme eksiktir).

### 5A.6 Damar Yolu Uyum Sınıflaması
Üç ölçütten **en kötü** sınıf sonuç olarak gösterilir:
| Ölçüt | Periferik | Santral | Uyumsuz |
|---|---|---|---|
| Dekstroz % | `≤ %12,5` | `%12,5 – %22,5` | `> %22,5` |
| Tahmini ozmolarite | `≤ 900 mOsm/L` | `> 900 mOsm/L` | — |
| K konsantrasyonu | `≤ 40 mEq/L` | `> 40 mEq/L` | — |

> Sınıflama klasik eşiklere dayanan bir karar destek göstergesidir; tek başına damar yolu önerisi değildir. Tüm katkıların özellikleri, damar yolu durumu ve kurum protokolü ayrıca değerlendirilmelidir.

### 5A.7 Çıktı Ekranı (Sadeleştirilmiş, SVG Görsel Yok)
- **Düzen (`layout: "summary_first"`):** `Uyarılar` → **`HBYS / Epikriz özeti` kopyalama kutusu** → **4 döküm tablosu** → **`Damar yolu uyumu` açıklama/kısıt kutusu (`interpretation`)** → sabit sorumluluk notu.
- Üstteki 4 metrik kartı (`Mayi İnfüzyon Hızı`, `Son Sodyum (Na)`, `Son Potasyum (K)`, `Dekstroz % ve Ozmolarite`) **kaldırılmıştır** (`metrics: []`); yerine doğrudan `HBYS / Epikriz özeti` kopyala-yapıştır alanı gelir.

**4 döküm tablosu (`DataTable`, yalnızca klinik olarak en gerekli satırlar):**
| Tablo | Satırlar | Görünürlük |
|---|---|---|
| **Toplam sınırı** | Hedef günlük sıvı · Mayi · **Mayi infüzyon hızı** (`X mL/sa (Z sa)`) · Ayrı sıvı · Toplam / 4.000 mL (kalan pay) · Hedefle fark | Her zaman |
| **Sodyum** | Toplam Na (mEq) · Na konsantrasyonu (mEq/L) · En yakın referans solüsyon ve fark (örn. `1/2 SF 77 mEq/L`, `−3,1`) | Her zaman |
| **Potasyum** | Yalnızca 3 sabit referans limitin hesaplanan değeri ve durumu (**Sınır içinde / Aşıyor / Eksik**) | Yalnızca K girildiyse (`kVolume > 0` veya ayrı K değeri `> 0`) |
| **Damar yolu uyumu** | Dekstroz % → sınıf · Ozmolarite → sınıf · K konsantrasyonu → sınıf · **Sonuç** (Periferik / Santral / Uyumsuz) *(hemen altında `Damar yolu uyumu` açıklama/disclaimer kutusu yer alır)* | Her zaman |

### 5A.8 Klinik Güvenlik Uyarıları (Uyarı Yorgunluğu Azaltılmış)
- **Kritik (`critical`, kopyalamaya dahil):** 3 sabit K limitinden herhangi birinin aşılması; damar yolu sonucunun **Uyumsuz** olması (dekstroz `> %22,5`).
- **Uyarı (`warning`):** Hedefle hacim farkı `> 0,1 mL` (veya `otherFluids ≥ target`); K girilmişken ayrı sıvı K verisinin eksik olması.
- **Ayrı uyarı kutusu üretmeyen durumlar:** Dekstroz `%12,5–22,5`, ozmolarite `> 900 mOsm/L` ve K konsantrasyonu `> 40 mEq/L` yalnızca Damar yolu uyumu tablosunda **Santral** olarak gösterilir.
- **Yorum metnine taşınan sabit hatırlatmalar (`interpretation`):** NaHCO₃ girildiyse kimyasal geçimsizlik/pH/çökelme değerlendirilmemiştir; ayrı sıvıların Na, glukoz ve ozmolaritesi hesaba dahil değildir; VYA `2 m²` ve hedef `4.000 mL` tavanı uygulandıysa bilgisi; *"28 gün altı yenidoğanlarda yenidoğan sıvı protokolü esas alınmalıdır. Bu araç yalnızca bileşim ve referans limit kontrolüdür; serum elektrolitleri, böbrek fonksiyonu, idrar çıkışı ve geçimlilik ayrıca doğrulanmalıdır."*

### 5A.9 HBYS / Epikriz Özeti
Başlık satırı + yalnızca girilen (`> 0 mL`) bileşenlerin segment bazlı şeffaf dökümü:
```
Mayi Kontrolü (10 kg, 1.000 mL / 24 sa, 41,7 mL/sa, GİH 3,5 mg/kg/dk, %5,0 Dekstroz, ~440 mOsm/L) içeren mayi şu bileşenlerle hazırlanmıştır:
Na: %0,9 NaCl 480 mL (73,9 mEq/L)
K: KCl %7,5 (1 mEq/mL) 20 mL (20,0 mEq/L)
Glukoz: %10 Dekstroz 500 mL (50 g)
```
- **GİH kuralı:** Başlıkta her zaman **infüzyon GİH'i** (`Glukoz × 1000 / (W × infusionHours × 60)`) yazılır. `infusionHours < 24` ise yanına 24 saat ortalaması eklenir; örn. 8 saatlik infüzyonda: `Mayi Kontrolü (10 kg, 1.000 mL / 8 sa, 125,0 mL/sa, GİH 10,4 mg/kg/dk (24 sa ort. 3,5), %5,0 Dekstroz, ~440 mOsm/L) ...`. `infusionHours = 24` iken iki değer eşit olduğundan yalnız tek değer yazılır.
- Birden fazla solüsyon aynı segmentte `+` ile birleştirilir (örn. `Na: %0,9 NaCl 400 mL + %3 NaCl 20 mL (...)`).
- Na satırındaki konsantrasyon NaHCO₃ kaynaklı Na dahil **toplam Na**'dır; NaHCO₃ girildiyse ayrı satır eklenir: `NaHCO₃: %8,4 NaHCO₃ 10 mL (10 mEq)`.
- `otherFluids > 0` ise ayrıca: `Ayrı sıvı: X mL/24 sa (Na, glukoz ve ozmolarite hesaba dahil değildir)`.
- Tetiklenen kritik uyarılar sonuna `[UYARI: ...]` satırı olarak eklenir. Tüm sayılar Türkçe ondalık virgülle yazılır.

### 5A.10 Referans Sekmesi
Formüller, canlı adım adım çözüm (`steps`), geçerlilik ve kısıtlar, kurum protokol notu ve kaynaklar:
- RCH Clinical Practice Guidelines: *Hypokalaemia* — IV günlük K referansı.
- RCH Paediatric Injectable Guidelines: *Potassium Chloride* — seyreltilmiş IV K infüzyon hızı referansı.
- DailyMed: *Sodium Bicarbonate Injection* ve *Dextrose Monohydrate Injection* — Na içeriği ve dekstroz monohidrat molekül ağırlığı.
- Holliday MA, Segar WE. Pediatrics. 1957;19(5):823–832 · Costeff H. Arch Dis Child. 1966;41(220):681–683.

### 5A.11 Doğrulama Test Vektörleri (Altın Standart)
- **Temel olgu:** `10 kg`, Holliday-Segar (hedef `1.000 mL`), `24 sa`, `%0,9 NaCl 480 + %10 Dekstroz 500 + KCl 20 mL` → Hız **`41,7 mL/sa`**; Na **`73,9 mEq/L`** (en yakın `1/2 SF`, fark `−3,1`); K **`20,0 mEq/L`** (`0,08 mEq/kg/sa`, `2,0 mEq/kg/gün`, 3 limit Sınır içinde); Dekstroz **`%5,0`**; GİH **`3,5 mg/kg/dk`**; ozmolarite **`~440 mOsm/L`**; damar yolu **Periferik**.
- **K hız limiti:** Temel olgu, `infusionHours = 8` → K kilo hızı `0,25 mEq/kg/sa` → **Aşıyor** + kritik uyarı; İnfüzyon GİH `10,4`, 24 sa ortalama GİH `3,5 mg/kg/dk`; HBYS başlığında `GİH 10,4 mg/kg/dk (24 sa ort. 3,5)` yazılır.
- **Eksik girdi (sessiz):** Yalnızca `weight` girilmiş, 10 solüsyonun tümü boş → `ok: false`, `fieldErrors = {}`, `formError` yok, `incomplete = "Mayi bileşenlerini girin."`; formda kırmızı uyarı yok, Çıktı boş durumu bu açıklamayı gösterir.
- **K günlük doz ve konsantrasyon:** `10 kg`, `%0,9 NaCl 480 + %10 Dekstroz 470 + KCl 50 mL` → `5,0 mEq/kg/gün` ve `0,21 mEq/kg/sa` **Aşıyor** (kritik), mutlak hız `2,1 mEq/sa` Sınır içinde; K `50 mEq/L` → damar yolu **Santral**.
- **Uyumsuz dekstroz:** `10 kg`, `%0,9 NaCl 480 + %50 Dekstroz 500 + KCl 20 mL` → Dekstroz `%25,0` → **Uyumsuz** (kritik); ozmolarite `~1.449 mOsm/L`; GİH `17,4 mg/kg/dk`.
- **4.000 mL engeli:** `bag + otherFluids = 4.100 mL` → hesaplama engellenir.
- **Esnek hacim farkı:** `10 kg`, hedef `1.000 mL`, `bag = 900 mL` → `−100 mL` uyarısı; sonuçlar gösterilmeye devam eder.
- **VYA tavanı:** `100 kg`, VYA tabanlı → Costeff `2,14 m²` → `2 m²`; hedef `3.000 mL` + yorum notu.
- **Ayrı sıvı K tutarlılığı:** `otherKDaily = 0`, `otherKRate = 1` → tutarsızlık hatası; `otherKDaily = 30`, `otherKRate = 1` → `30 > 24` fiziksel tutarsızlık hatası.
- **`visibleWhen` / `defaultValue`:** Yöntem değişiminde ilgili alanın görünmesi/gizlenmesi; "Girdileri temizle" sonrası `1500` / `100` / `24` varsayılanlarına dönüş.

### 5A.12 Uygulamada Etkilenen Dosyalar (F16.5 — Tamamlandı)
- **Sözleşme:** `functions/src/shared/constants.ts` (`CALCULATOR_IDS` içine `"fluid_check"`)
- **Motor ve araç:** `src/lib/pediatrics/{types,validate,registry}.ts`, `src/components/calculators/{CalculatorInputForm,CalculatorOutputPanel,CalculatorsWorkspace}.tsx` (`visibleWhen`, `incomplete` boş durum açıklaması), `src/lib/pediatrics/formulas/fluidCheck.ts` ve `src/lib/pediatrics/tools/fluidCheck.ts`
- **Araç sayısı ve belge tutarlılığı:** `e2e/calculators.spec.ts` (`toHaveCount(10)`), `tests/unit/pediatrics/tools.test.ts` başlığı, `src/app/(protected)/calculators/page.tsx` yorumu, `docs/revision/{REVISION_PLAN,TRACEABILITY,UAT_SCENARIOS}.md`, `Plan.MD` ve `README.md` (`10` aktif araç + §1.3 panel ayrımı)
- **Testler:** `tests/unit/pediatrics/{formulas,tools,registry,CalculatorsWorkspace}.test.{ts,tsx}` (§5A.11 vektörleri), `functions/test/calculators.test.ts` ve `e2e/calculators.spec.ts`

---

## 5C. Ek Araç — `fluid_calculator` (SIVI-03) Mayi Hesaplama (Uygulandı, 2026-12-24)

> **Kapsam:** `SIVI-02` (`fluid_check`) çekirdek motoru `evaluateFluidCheck`'in tersi olarak çalışır. Yaş (isteğe bağlı rehberlik), vücut ağırlığı, hedef sıvı yöntemi (Holliday-Segar / Costeff VYA / kg bazlı), hedef Glukoz İnfüzyon Hızı (GİH) ve hedef Na konsantrasyonundan (hazır SF oranları veya serbest mEq/L) pratik bileşen `mL` reçetesi (toplam mayi + 500 mL şişe ölçeği) üretir.

- **Kimlik:** `SIVI-03` · `fluid_calculator` · `Mayi Hesaplama` (Kategori: `fluids` / `Sıvı ve Elektrolit`)
- **Stok havuzu:** `%0,9 NaCl`, `%3 NaCl` (varsayılan `na3_primary` Mikst Mayi stratejisi veya isteğe bağlı `na09_only`), `%5 / %10 / %20 / %30 / %50 Dekstroz`, isteğe bağlı `%7,5 KCl` (`mEq/L` veya `mEq/kg/gün`), `KPO₄ — Kaliphos` (`mmol PO₄/kg/gün` veya `mL`) ve `NaHCO₃` (`%8,4` veya `%4,2`; Na⁺ katkısı hedeften otomatik düşülür).
- **Algoritma (`src/lib/pediatrics/formulas/fluidCalculator.ts`):** Sabit elektrolit katkıları pratik enjektör adımına (`< 1 mL → 0,1 mL`; `≥ 1 mL → 0,5 mL`) yuvarlanır; varsayılan Mikst Mayi (`na3_primary`) stratejisinde Na ihtiyacı en az hacimle `%3 NaCl` (513 mEq/L) üzerinden karşılanarak dekstroz için en geniş hacim bırakılır (çok düşük GİH'te `%5 D` tabanını aşmamak için `%0,9 NaCl` ile dengelenir); istenirse `na09_only` modu seçilebilir; kalan dekstroz hacmi ardışık iki stokla çaprazlanır (alligation); baz sıvılar toplam hacmi koruyarak yuvarlanır ve nihai 11 bileşen `evaluateFluidCheck` üzerinden doğrulanır.
- **Güvenlik ve çıktılar:** 4 özet metrik (`Mayi Hacmi ve Hız`, `Gerçekleşen GİH`, `Gerçekleşen Na`, `Damar Yolu Uyumu`), toplam + 500 mL şişe reçete tablosu, hedef vs gerçekleşen tablosu, K/PO₄ limit tabloları, damar yolu uyum tablosu, `< 28 gün` yenidoğan / AAP 2018 / `%3 NaCl` / sapma uyarıları ve HBYS kopyalama özeti.
- **Etkilenen dosyalar:** `functions/src/shared/constants.ts` (`CALCULATOR_IDS` → 14 araç), `src/lib/pediatrics/{types,registry}.ts`, `src/lib/pediatrics/formulas/fluidCalculator.ts`, `src/lib/pediatrics/tools/fluidCalculator.ts`, `tests/unit/pediatrics/{formulas,tools,registry,CalculatorsWorkspace}.test.{ts,tsx}`, `e2e/calculators.spec.ts`.

---

## 5D. Ek Araç — `pediatric_cbc` (GEN-05) Tam Kan Sayımı (CBC) Sınırları (CALIPER 2020) (Uygulandı, 2026-12-25)

- **Kimlik:** `GEN-05` · `pediatric_cbc` · `Tam Kan Sayımı (CBC) Sınırları (CALIPER 2020)` (Kategori: `anthropometry` / `Genel`)
- **Kapsam:** Standart **21 IVD CBC parametresi** (Eritrosit 8, Trombosit 2, Lökosit/Formül 11). Yaş aralığı makaleyle birebir **`0 gün–<21 yaş`**. *(Retikülosit parametreleri `GEN-06`'ya bırakılmıştır; 18 RUO araştırma parametresi ve NRBC dahil edilmez.)*
- **Kaynak:** Tahmasebi H, Higgins V, Bohn MK, Hall A, Adeli K. *Am J Clin Pathol.* 2020;154(3):330–341 (`doi:10.1093/ajcp/aqaa059`, Beckman Coulter DxH 900, `n = 566`).
- **Çift kullanım modu:** Yalnız `cinsiyet + yaş` (`Yaş gir` / `Tarih`) ile 3 referans tablosu; isteğe bağlı hasta CBC değerleri girildiğinde `Düşük / Normal / Yüksek` sınıflaması, çoklu seri (pansitopeni, anemi+trombositopeni, anemi+lökositoz/trombositoz), ağır eşikler (`Hb < 7`, `PLT < 50`, `ANC < 0,5`), psödotrombositopeni / yüksek MCHC, 6 ay–<6 yaş `Hb < 11,0 g/dL` demir eksikliği tarama eşiği notu ve lökosit `#`/`%` veri kalitesi tutarlılık kontrolleri (`WBC × % ÷ 100` vs `#`, `# > WBC`, 5 alt grup toplamı vs `WBC`, 5 yüzde toplamı `%95–%105`) üretilir.
- **Hızlı Aktar sekmesi (`quick_import`, Seçenek A + Seçenek C):** `Hesapla` ve `Referans` sekmelerine ek olarak yalnızca `GEN-05` içinde açılır.
  - **Yerel yol (varsayılan, 0 sunucu çağrısı):** HBYS/e-Nabız metin yapıştırma ve metin katmanlı PDF (`/pdfjs/pdf.worker.min.mjs`) %100 tarayıcı RAM'inde deterministik olarak 21 parametreye ayrıştırılır.
  - **Bulut görsel okuma (Seçenek C — Vertex AI, özellik bayrağı arkasında):** `config/security.enableCloudCbcImport === true` olduğunda ekran görüntüsü ve taranmış PDF için açılır (güvenli varsayılan: `false`). İstemci tarafında **zorunlu kırpma + siyah kutu karartma + `<canvas>` ile EXIF/üstveri temizleme + hekim kimliksizleştirme teyidi** olmadan görsel gönderilmez. Sunucu (`extractCbcFromImage`, `europe-west1`, MFA + App Check + `panel:calculators`, 5/dk & 50/gün hız sınırı) görseli Storage/Firestore/loglara yazmadan yalnızca RAM'de tutar, kurumsal Vertex AI (`CBC_VERTEX_LOCATION=global`, `CBC_VERTEX_MODEL=gemini-3-flash-preview`; AB'de GA model açıldığında `CBC_VERTEX_LOCATION=europe-west1` yapılabilir) çağrısını 21 parametrelik sıkı izin listesiyle (`zod`) süzüp yalnızca meta bilgili denetim kaydı (`CBC_CLOUD_IMPORT_USED`) yazar.
  - Motora aktarmadan önce her iki yolda da zorunlu **Onay ve Birim Doğrulama Tablosu** (satır seçimi, değer düzenleme, birim seçimi, canlı `#/%` tutarlılık ön uyarısı) sunulur; yaş/cinsiyet/tarih ve kişisel veriler hiçbir zaman otomatik çıkarılmaz veya üzerine yazılmaz. Kurumsal KVKK/BGYS veri akışı için bkz. [`docs/cbc_cloud_import_kvkk.md`](./cbc_cloud_import_kvkk.md).
- **Etkilenen dosyalar:** `functions/src/shared/{constants,schemas,security}.ts`, `functions/src/{cbcImportService,rateLimit,config,index}.ts`, `src/lib/firebase/callables.ts`, `src/lib/auth/{types,ClinicSessionContext}.tsx`, `src/lib/pediatrics/data/caliperCbc2020.ts`, `src/lib/pediatrics/formulas/cbc.ts`, `src/lib/pediatrics/tools/pediatricCbc.ts`, `src/lib/pediatrics/parsers/{cbcTextParser,cbcLocalExtractor}.ts`, `src/components/calculators/{CbcImageCropper,CbcQuickImportPanel,CalculatorsWorkspace}.tsx`, `src/app/(protected)/calculators/page.tsx`, `tests/unit/pediatrics/{cbcTextParser,cbcCloudImport,CalculatorsWorkspace}.test.{ts,tsx}`, `functions/test/calculators.test.ts`, `docs/cbc_cloud_import_kvkk.md`.

---

## 5E. Ek Araç — `pediatric_reticulocyte` (GEN-06) Retikülosit Değerlendirme (CALIPER 2020) (Uygulandı, 2026-12-25)

- **Kimlik:** `GEN-06` · `pediatric_reticulocyte` · `Retikülosit Değerlendirme (CALIPER 2020)` (Kategori: `anthropometry` / `Genel`)
- **Kapsam:** CALIPER 2020 Tablo 1 **4 IVD retikülosit parametresi** (`Ret %`, `Ret #`, `MRV`, `IRF`; cinsiyet farkı yok, `0 gün–<21 yaş`) + `RBC × Ret % × 10` ile türetilmiş `Ret #` + yaş/cinsiyete özgü normal Hct (`GEN-05` `caliperCbc2020` tek kaynaktan) ve Hillman (1969) olgunlaşma süresiyle **CRC / RPI**.
- **Güvenlik ve veri kalitesi:** `< 28 gün` yenidoğan ve `28 gün–<6 ay` erken süt çocukluğu notları, `RPI ≥ 2,0` vs `< 2,0` (hipoproliferatif) yorumları, yüksek IRF erken rejenerasyon sinyali, yalancı yüksek retikülosit hatırlatması (Tietz 2023) ve `RBC × Ret %` vs girilen `Ret #` tutarlılık uyarısı (`includeInCopy: false`).
- **Etkilenen dosyalar:** `functions/src/shared/constants.ts` (`CALCULATOR_IDS` → 16 araç), `src/lib/pediatrics/data/caliperReticulocyte2020.ts`, `src/lib/pediatrics/formulas/reticulocyte.ts`, `src/lib/pediatrics/tools/pediatricReticulocyte.ts`, `src/lib/pediatrics/{types,registry}.ts`, `tests/unit/pediatrics/{formulas,tools,registry,CalculatorsWorkspace}.test.{ts,tsx}`, `e2e/calculators.spec.ts`.

---

## 5B. Ek Araçlar — `bsa_haycock` (GEN-03) ve `ckid_u25_egfr` (NEF-02) (Uygulandı, 2026-12-19)

### 5B.1 `bsa_haycock` — Vücut Yüzey Alanı (VYA) — Haycock (`GEN-03`)
- **Kategori:** Genel (`GEN-03`)
- **Girdiler:** `heightCm` (`20–230 cm`), `weight` (`kg` / `g`, `> 0` ve `≤ 250 kg`).
- **Formül (`formulas/bsa.ts › haycockBsa`):** $\text{VYA (m}^2\text{)} = 0,024265 \times W_{\text{kg}}^{0,5378} \times \text{Boy}_{\text{cm}}^{0,3964}$ ve referans VKİ ($\text{kg/m}^2$).
- **Guardrails:** `W < 2 kg` veya `Boy < 40 cm` → sarı uyarı (`haycock_preterm`); `W > 120 kg` veya `Boy > 200 cm` → bilgi uyarısı (`haycock_adult_range`).
- **Bilimsel Referans:** Haycock GB, Schwartz GJ, Wisotsky DH. *J Pediatr.* 1978;93(1):62–66. `doi:10.1016/S0022-3476(78)80601-5` · `PMID:650346`.
- **Doğrulama Vektörleri:** `100 cm, 16 kg` → **`0,67 m²`** (`0,6689`); `150 cm, 40 kg` → **`1,29 m²`** (`1,2858`); `50 cm, 3,5 kg` → **`0,22 m²`** (`0,2244`); `170 cm, 70 kg` → **`1,83 m²`** (`1,8257`).

### 5B.2 `ckid_u25_egfr` — CKiD U25 eGFR (Yaş ve Cinsiyete Bağlı) (`NEF-02`)
- **Kategori:** Nefroloji (`NEF-02`)
- **Girdiler:** `sex` (`Erkek` / `Kız`, zorunlu, varsayılansız), `age` (`yıl` / `ay`, `1–25 yıl`), `heightCm` (`20–230 cm`), `creatinine` (`mg/dL` / `µmol/L`, `> 0` ve `≤ 30 mg/dL`), `cystatinC` (isteğe bağlı, `> 0` ve `≤ 15 mg/L`).
- **Formül (`formulas/renal.ts › ckidU25Egfr`):**
  - `eGFR_kr = K_kr(yaş, cinsiyet) × (Boy_m / Kreatinin_mg/dL)`
    - Erkek: `< 12 yaş` `39,0 × 1,008^(yaş−12)`, `12–<18 yaş` `39,0 × 1,045^(yaş−12)`, `18–25 yaş` `50,8`.
    - Kız: `< 12 yaş` `36,1 × 1,008^(yaş−12)`, `12–<18 yaş` `36,1 × 1,023^(yaş−12)`, `18–25 yaş` `41,4`.
  - İsteğe bağlı `eGFR_sis = K_sis(yaş, cinsiyet) / Sistatin C_mg/L`
    - Erkek: `< 15 yaş` `87,2 × 1,011^(yaş−15)`, `15–<18 yaş` `87,2 × 0,960^(yaş−15)`, `18–25 yaş` `77,1`.
    - Kız: `< 12 yaş` `79,9 × 1,004^(yaş−12)`, `12–<18 yaş` `79,9 × 0,974^(yaş−12)`, `18–25 yaş` `68,3`.
  - İkisi mevcutsa birleşik ortalama: `(eGFR_kr + eGFR_sis) / 2`.
- **Guardrails:** `eGFR < 15` → kırmızı kritik (`ckid_u25_g5`, `includeInCopy: true`); `15 ≤ eGFR < 60` → sarı uyarı (`ckid_u25_reduced_gfr`, `includeInCopy: true`); `age < 2 yıl` → sarı uyarı (`ckid_u25_age_under_2`).
- **Bilimsel Referanslar:** Pierce CB, Muñoz A, Ng DK, Warady BA, Furth SL, Schwartz GJ. *Kidney Int.* 2021;99(4):948–956. `doi:10.1016/j.kint.2020.10.047` · `PMID:33301749`; KDIGO 2024 CKD Guideline (`doi:10.1016/j.kint.2023.10.018`).

### 5B.3 `vital_signs` — Vital Bulgu Sınırları (PALS 2025) (`GEN-04`) (Uygulandı, 2026-12-20)
- **Kategori:** Genel (`GEN-04`; eski `Antropometri` etiketi `Genel` olarak güncellendi, VYA kodları `GEN-01/02/03`)
- **Kapsam:** 0 gün–`<18` yaş için AHA/AAP PALS 2025 uyanık kalp hızı, solunum hızı ve hipotansiyon SKB eşikleri (`<28 gün`: `<60`, `28 gün–<1y`: `<70`, `1–9y`: `<70+2×yaş`, `≥10y`: `<90`); 1–17 yaş için `NEF-03` (AAP 2017 Tablo 4/5) medyan boy (P50) KB 95. persentil üst sınırı.
- **Girdi:** Cinsiyet (`male`/`female`) + `Yaş gir` (gün/ay/yıl) veya `Yaş hesapla (Tarih)` (Doğum Tarihi / Muayene Tarihi).
- **Bilimsel Referanslar:** Lasa JJ ve ark. *Circulation.* 2025;152(16_suppl_2):S479–S537 (`doi:10.1161/CIR.0000000000001368`); Flynn JT ve ark. *Pediatrics.* 2017;140(3):e20171904 (`doi:10.1542/peds.2017-1904`).

---

## 6. Faz 2 — "Persentiller" Paneli ve Ayrı Panel Yol Haritası (Şu An Kodlanmayacak)

> **Durum:** Bu bölümdeki paneller şu aşamada **kodlanmayacaktır**; kapsam sınırları ve mimari ayrım kayıt altına alınmıştır. Mevcut `/calculators` ekranı yenidoğan, persentil/LMS ve ilaç hesaplamalarını içermez.

### 6.1 Faz 2: "Persentiller" Paneli (Şu An Kodlanmayacak)
Mevcut Faz 2 kapsamı **`Persentiller`** paneli olarak yeniden tanımlanmıştır. Tüm persentiller ve **LMS (Lambda-Mu-Sigma) bağımlı her bağıl fonksiyon** bu ayrı panelde toplanır:
- **Büyüme Persentilleri ve Z-Skorları (WHO & Neyzi):** WHO (0–5 ve 5–19 yaş) ve Neyzi Türk çocukları (boy, kilo, baş çevresi, VKİ) LMS veri tabloları ve persentil/Z-skoru hesaplamaları.
- **Diğer LMS / Persentil Bağımlı Bağıl Fonksiyonlar:** LMS eğrisi gerektiren diğer bağıl persentil araçları. *(Güncelleme 20.12.2026: Pediatrik kan basıncı persentilleri [AAP 2017 Tablo 3–5] LMS eğrisi değil sabit yaş-cinsiyet-boy tablo araması olduğu için **`/calculators` → Nefroloji (`NEF-03` / `pediatric_bp`)** altında yer alır.)*
- **Görsel Çıktı:** 2B SVG grafik (`OutputVisual` `kind: "chart2d"`) üzerinde persentil eğrileri ve hasta noktası.

**Veri ve Klinik Doğrulama Koşulları:**
- LMS veri tablolarının lisans/kaynak doğrulaması, SHA-256 veya birim testli altın vektör bütünlük kontrolleri.
- Her LMS/eşik tablosu için en az 2 uzman hekim tarafından bağımsız çift-onay (*clinical sign-off*).

### 6.2 İleride Organize Edilecek Diğer Ayrı Paneller (Şu An Kodlanmayacak)
1. **`Yenidoğan Hesaplamaları` Paneli:**
   - Tüm yenidoğan hesaplamalarını kapsar.
   - Mevcut Faz 1 kodunda geçici olarak yer alan `corrected_age` (Prematüre Düzeltilmiş Yaş) ve `apgar_score` (Apgar Skoru) araçları bu panel organize edildiğinde buraya taşınır ve `/calculators` ekranından çıkarılır.
   - **Yenidoğan Fototerapi ve Kan Değişimi Eşikleri (AAP 2022):** Gebelik haftası (≥ 35 hafta), postnatal saat ve nörotoksisite risk faktörlerine göre saatlik eşik veri tabloları ve 2B SVG eğrisi (`OutputVisual` `kind: "chart2d"`).
2. **`Pediatrik İlaçlar` Paneli:**
   - Tüm ilaç hesaplamalarını barındırır: PALS resüsitasyon dozları (adrenalin, amiodaron, adenozin, atropin, dekstroz, bikarbonat) ve diğer kilo/VYA bazlı pediatrik ilaç dozlamaları.
   - Ek gereksinimler: Her ilaç için **tek doz erişkin tavan kilidi**, stok konsantrasyondan `mL` hacim dönüşümü ve AHA PALS 2020/2025 referans doğrulaması + en az 2 uzman hekim tarafından bağımsız çift-onay (*clinical sign-off*).
   - **Önemli Sınır:** Mevcut `/calculators` hesaplayıcı ekranında hiçbir ilaç hesaplaması yer almaz.

### 6.3 Mevcut `/calculators` Ekranı İçin İhtiyaca Göre Genel Atomik Adaylar
Yenidoğan, persentil/LMS ve ilaç kapsamı dışındaki genel pediatrik araçlar:
- PEWS (Pediatrik Erken Uyarı Skoru)
- Hiponatremi / Hipernatremi Serbest Su Açığı ve Sodyum Düzeltme Hızı

> **Not:** PALS kapsamındaki ilaç dışı ekipman/enerji araçlarının (ETT çap/derinlik, defibrilasyon enerjileri) hangi panelde yer alacağı `Pediatrik İlaçlar` paneli organize edilirken netleştirilecektir.

---

## 7. Test, Doğrulama ve Kabul Kapıları

Yeni modül devreye alınırken mevcut `CLAUDE.md` ve `REVISION_PLAN.md §4` kabul kapılarına eksiksiz uyulacaktır:

### 7.1 Birim Testleri (`tests/unit/pediatrics/`)
- `units.test.ts`: Virgül ve nokta ayrıştırma (`"12,5"` → `12.5`, `"12.5"` → `12.5`), geçersiz girdi reddi (`"12,5,3"`, `"abc"`, `""`, `"NaN"`), `kg ↔ g`, `mg/dL ↔ µmol/L` dönüşümleri ve `tr-TR` sayı biçimi.
- `formulas/*.test.ts` & `tools/*.test.ts`: Her bir 9 araç için:
  - Bölüm 5'teki altın standart literatür doğrulama vektörleri,
  - Sert doğrulama sınırları (örn. `0`, negatif, `evalDate < birthDate`),
  - Yumuşak ve kritik uyarı tetikleme sınırları (`serumNa > 150`, `eGFR < 15`, `pGKS ≤ 8`, `Westley ≥ 6`, düşük toplam skorlu ancak `cyanosis = 4` içeren `Westley = 4/17` olgusunda bağımsız kritik uyarı ve `[UYARI]` kopyalama satırı, `Apgar ≤ 3`),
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
  - Üst katalog çubuğundan arama ve kategori süzgeciyle araç bulma (`VYA — Costeff` / `Schwartz eGFR`).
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
