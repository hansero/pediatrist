# Pediatri Hesaplamaları Modülü — İnceleme ve Konsensus Önerileri

> **Hedef Belge:** [`docs/calculation_module_plan.md`](./calculation_module_plan.md)
> **Hazırlayan:** Derleyici (3 uzman incelemesi `#4`, `#5`, `#6` ve konsensus oyları `#8`, `#9`, `#10` sentezlenmiştir)
> **Durum:** Kullanıcı onayı bekliyor (`docs/calculation_module_plan.md` üzerinde henüz değişiklik yapılmamıştır)

---

## 1. Yönetici Özeti ve Genel Karar

[`docs/calculation_module_plan.md`](./calculation_module_plan.md) tasarım planı, **sadelik ve fonksiyonellik** süzgeci altında 3 bağımsız rol tarafından incelenmiştir:
- **Pediatri Asistanı (`#4`):** Günlük nöbet/poliklinik hızı, mobil/masaüstü ergonomi, 3 ekran akışı, HBYS kopyalama ve uyarı yorgunluğu.
- **Pediatri Eğitim Görevlisi (`#5`):** Klinik doğruluk, hasta güvenliği, formül/referans geçerliliği, guardrail sınırları ve asistan eğitimi.
- **Google Firebase / Next.js Yazılımcısı (`#6`):** Mevcut kod tabanıyla (`CLAUDE.md`, `firestore.rules`, Cloud Functions, Zod şemaları, oturum bağlamı) teknik tutarlılık, KVKK/güvenlik ve göç riskleri.

**Sadelik ve Fonksiyonellik Süzgeci:**
- 3 rol de "daha kusursuz olurdu" niteliğindeki ek özellik taleplerinden ve gereksiz mimari karmaşıklıktan kaçınarak yeterince işlevsel olan plan kısımlarını doğrudan onaylamıştır.
- Tartışmaya yalnızca gerçek klinik hata/hasta güvenliği riski, dar ekranda ergonomi kırılması, derleme/test kırıcı göç sırası, KVKK sözleşme boşluğu ve gereksiz Firestore maliyeti oluşturan **8 kritik madde** (`K-A1`, `K-E1`–`K-E4`, `K-F1`–`K-F3`) taşınmıştır.

**Konsensus Sonucu (`#8`, `#9`, `#10` — 3/3 Oybirliği):**
- **7 kritik madde (`K-A1`, `K-E1`, `K-E2`, `K-E3`, `K-F1`, `K-F2`, `K-F3`):** Tam **Kabul** — doğrudan ana plana işlenmesi önerilir.
- **1 kritik madde (`K-E4`):** **Sadeleştirerek Kabul** — yeni yaş girdisi veya ek sarı uyarı kutusu eklemeden, mevcut `W < 3 kg` uyarısı korunarak `Hesapla` çıktı notuna tek cümlelik yenidoğan hariç tutma uyarısı eklenmesi kararlaştırılmıştır.
- **Genel Karar:** Planın çekirdek mimarisi **onaylanmıştır**. Konsensusla kabul edilen 8 düzeltme ana plana işlendiğinde tasarım F16 uygulamasına geçmeye hazırdır.

---

## 2. Doğrudan Onaylanan Plan Kısımları

Aşağıdaki bölümler 3 rol tarafından tasarım değişikliği gerekmeden onaylanmıştır:

1. **Kapsam, "Dürüst Arayüz" ve Faz 1 / Faz 2 Ayrımı (`§1.3`, `§2 #10`, `§5`, `§6`):** Katalogda "Yakında" yer tutucusu olmadan yalnızca doğrulanmış 9 kapalı formüllü/skorlu aracın sunulması; PALS ilaç dozları (erişkin tavan kilidi + çift uzman onayı koşuluyla), AAP 2022 Bilirubin eğrileri ve WHO/Neyzi LMS persentillerinin Faz 2'ye bırakılması.
2. **3 Ekranlı Çalışma Alanı (`§1.2`, `§2 #3`, `§3.3`):** `Hesapla` sekmesinde Girdi + Çıktının bir arada olması, `Referans` sekmesinde 5 standart bölüm (formül, canlı adım adım çözüm, kısıtlar, DOI/PMID kaynaklar, kurum protokol notu) ile `Tabs` (`keepMounted`) kullanımı; ayrı buton olmadan anlık hesaplama ve eksik/geçersiz girdide eski çıktının anında temizlenmesi.
3. **Hasta Verisi İzolasyonu, Saf İstemci Motoru ve KVKK/CSP Uyumu (`§1.2`, `§2 #5`, `§4.1`, `§4.3`):** Hesaplamaların yalnızca tarayıcı belleğinde (RAM) çalışması; `localStorage`/`sessionStorage`/URL/`audit_logs`'a hasta verisi yazılmaması; araç değişiminde (`key={selectedTool.id}`) tam sıfırlama; dış ağ isteği olmayan saf JSX SVG görseller.
4. **Türkçe Ergonomi, Birim Anahtarları ve 2 Düzeyli HBYS Kopyalama (`§2 #6`, `§2 #9`, `§3.3`):** `inputMode="decimal"` ile `,` ve `.` kabulü, `tr-TR` çıktı biçimi, alan içi birim anahtarları (`kg/g`, `mg/dL / µmol/L`, `yıl/ay`), tekil değer ve `[UYARI: ...]` satırını otomatik içeren `Klinik özeti kopyala` akışı.
5. **Guardrail Katmanları ve Uyarı Yorgunluğu Dengesi (`§2 #8`, `§3.3`):** Yazım hatalarını durduran sert sınırlar ile acil hastada hekimi kilitlemeyen sarı/kırmızı uyarılar ve sabit kısa sorumluluk notu.
6. **Onaylanan Klinik Formül ve Test Vektörleri (`§5` — kritik maddeler hariç):** `bsa_costeff`, `bsa_mosteller`, `holliday_segar` (`100-50-20` ve `> 2.400 mL/gün`), `dehydration_fluid` (ilk 8 / sonraki 16 saat, `Na > 150` ve `< 130` uyarıları), `schwartz_egfr` (`0,413 × Boy/Cr`, `µmol/L ÷ 88,4`, KDIGO G1–G5 ve `< 2 yaş` matürasyon uyarısı), `apgar_score` (AAP/ACOG 2015 sınıflaması) ile `pediatric_gcs` ve `westley_croup` genel puanlama yapıları.
7. **`firestore.rules`, Protokol Notları ve Favoriler Mimarisi (`§3.2`, `§4.3`):** Mevcut kuralların değişmemesi, `updateCalculatorConfig` + `useCalculatorNotes()` + `deleteMember` anonimleştirmesinin korunması; favorilerin mevcut `users/{uid}` `onSnapshot` (`ClinicSessionContext`) üzerinden sıfır ek okuma maliyetiyle senkronize edilmesi ve sol üstte sabitlenen `Favoriler` grubu.
8. **Mevcut UI Bileşenlerinin Yeniden Kullanımı (`§3.4`, `§4.1`):** `Tabs`, `Alert`, `Toast`, `Field`, `useAsyncAction` ve `--font-jetbrains` (`tabular-nums`) token'larının ek bağımlılık olmadan kullanılması.

---

## 3. Kritik Noktalar — Tartışma Özeti ve Konsensus Kararları

### `K-A1` — Masaüstü kırılma noktası (`900px`) ile `AppShell` (`960px`) uyumsuzluğu ve dar ekranda 4 sütun sıkışması
- **Gündeme Getiren Rol:** Pediatri Asistanı (`#4`)
- **Kısa Özet:** `src/styles/index.css` içindeki ana menü (`.app-sidebar`, `272px`) `960px`'e kadar açık kaldığı halde plan `< 900px`'i mobil kabul edip `900px` üzerinde 3 sütun (`Sol Panel + Girdi + Çıktı`) açmaktadır. Bu durum `901–960px` arasında kırılma çelişkisine ve `1024–1280px` hastane monitörleri ile HBYS yanı yarım ekran kullanımda 4 sütunun sıkışıp tablo/SVG okunabilirliğinin bozulmasına yol açar.
- **3 Rolün Konsensus Kararı:** **Kabul (3/3 Oybirliği)** — `#8` Kabul, `#9` Kabul, `#10` Kabul.
- **`docs/calculation_module_plan.md` İçin Somut Değişiklik Önerisi:**
  - `§3.1` ve `§4.1` (`ui.css`) içinde Master-Detail mobil geçişini `AppShell` ile hizalayarak **`960px`** (`< 960px` mobil, `≥ 960px` masaüstü) olarak güncelleyin.
  - Sağ paneldeki **`Girdi | Çıktı` yan yana dizilimini yalnızca geniş ekranlarla (`≥ 1200px`) sınırlandırın**; `960–1199px` aralığında `Girdi` üstte, `Çıktı` altta dikey sıralansın.

---

### `K-E1` — `corrected_age` formülü ile term (`GH ≥ 37 hf`) kuralı çelişkisi
- **Gündeme Getiren Rol:** Pediatri Eğitim Görevlisi (`#5`)
- **Kısa Özet:** `§5 Araç 3`te `Prematürite eksiği = max(0, 280 - (GH × 7 + GG))` yazılmıştır; bu denklem `GH 37+0 – 39+6` arası term bebeklere hatalı olarak `1–21 gün` eksik çıkarır ve aynı bölümdeki `GH ≥ 37` uyarısı ile `GH 38+2` test vektörüne (`0 gün`) ters düşer.
- **3 Rolün Konsensus Kararı:** **Kabul (3/3 Oybirliği)** — `#8` Kabul, `#9` Kabul, `#10` Kabul.
- **`docs/calculation_module_plan.md` İçin Somut Değişiklik Önerisi:**
  - `§5 Araç 3 (corrected_age)` formülünü şu şekilde düzeltin: `GH < 37 hafta (< 259 gün) ise max(0, 280 - (GH × 7 + GG)); GH ≥ 37 hafta ise 0 gün`.
  - `§5` doğrulama vektörlerine sınır olgusu olarak `GH 37+0` (veya `39+2`) → `eksik 0 gün` test vektörü ekleyin.

---

### `K-E2` — `pediatric_gcs` `< 2 yaş` sözel yanıt 5 ve 4 puan tanımı karışıklığı
- **Gündeme Getiren Rol:** Pediatri Eğitim Görevlisi (`#5`)
- **Kısa Özet:** `§5 Araç 7`de `< 2 yaş` sözel yanıt `5` puan metni `"Gülümser / sesle izler / ağlaması avutulabilir"` olarak yazılmıştır. Pediatrik GKS'de `"ağlar ama avutulabilir"` **4 puan**, `"agular / gülümser / sesle izler"` **5 puan**dır; mevcut hali ağlayan süt çocuğunda toplam skoru `+1` yüksek (`8` yerine `9`) hesaplama riski yaratır.
- **3 Rolün Konsensus Kararı:** **Kabul (3/3 Oybirliği)** — `#8` Kabul, `#9` Kabul, `#10` Kabul.
- **`docs/calculation_module_plan.md` İçin Somut Değişiklik Önerisi:**
  - `§5 Araç 7 (pediatric_gcs)` `verbal` seçenek tanımlarını düzeltin:
    - `< 2 yaş` için **`5`**: `Agular / gülümser / sesle izler`
    - `< 2 yaş` için **`4`**: `Ağlar ama avutulabilir`

---

### `K-E3` — `westley_croup` siyanoz veya bilinç değişikliğinde yanlış "Orta krup" güveni
- **Gündeme Getiren Rol:** Pediatri Eğitim Görevlisi (`#5`)
- **Kısa Özet:** `§5 Araç 8`de `cyanosis` (4–5) veya `consciousness` (5) varken solunum yorgunluğu nedeniyle stridor ve çekilme azaldığında toplam skor `4–7` aralığında kalıp yalnızca `"Orta krup"` ve sarı gözlem uyarısı üretir; oysa krupta herhangi bir siyanoz veya bilinç değişikliği toplam puandan bağımsız acil hava yolu/solunum yetmezliği bulgusudur.
- **3 Rolün Konsensus Kararı:** **Kabul (3/3 Oybirliği)** — `#8` Kabul, `#9` Kabul, `#10` Kabul.
- **`docs/calculation_module_plan.md` İçin Somut Değişiklik Önerisi:**
  - `§5 Araç 8 (westley_croup)` Guardrails bölümüne şu bağımsız kuralı ekleyin: `cyanosis > 0 || consciousness > 0` durumunda toplam puandan bağımsız olarak **kırmızı kritik uyarı (`critical`, `includeInCopy: true`)** tetiklenir (acil hava yolu değerlendirmesi, oksijen ve nebülize epinefrin uyarısı).
  - `§7.1` testlerine düşük toplam skorlu ancak `cyanosis = 4` (toplam `4/17`) içeren olgu için kritik uyarının ve kopyalama `[UYARI]` satırının tetiklendiğini doğrulayan test ekleyin.

---

### `K-E4` — `holliday_segar` ve `dehydration_fluid` term yenidoğan (`≥ 3 kg`, `< 28 gün`) boşluğu
- **Gündeme Getiren Rol:** Pediatri Eğitim Görevlisi (`#5`)
- **Kısa Özet:** `W < 3 kg` uyarısı `3,0–4,5 kg` arasındaki normal tartılı term yenidoğanları (özellikle ilk hafta sıvı kısıtlaması gereken bebekleri) kapsamaz; AAP 2018 kılavuzu `< 28 gün` tüm yenidoğanları hariç tutar.
- **3 Rolün Konsensus Kararı:** **Sadeleştirerek Kabul (3/3 Oybirliği)** — `#8`, `#9` ve `#10` yaş girdisi eklenmeden ve `3–4,5 kg` süt çocuklarında sarı uyarı yorgunluğu yaratmadan, `W < 3 kg` uyarısının korunup `Hesapla` çıktı/yorum alanına tek cümlelik sabit not eklenmesinde birleşmiştir.
- **`docs/calculation_module_plan.md` İçin Somut Değişiklik Önerisi:**
  - `§5 Araç 4 (holliday_segar)` ve `§5 Araç 5 (dehydration_fluid)` Çıktılar / Guardrails bölümlerinde mevcut `W < 3 kg` sarı uyarısını koruyun; yeni yaş alanı veya `W < 4,5 kg` sarı uyarısı eklemeyin.
  - Her iki aracın `Hesapla` çıktı yorum/alt notuna şu sabit cümleyi ekleyin: *"28 gün altı yenidoğanlarda ağırlıktan bağımsız olarak uygulanmaz; yenidoğan sıvı protokolü esas alınmalıdır."*

---

### `K-F1` — Kırıcı göç sırası (`CALCULATOR_IDS` değişimi) ve eksik test/seed referansları
- **Gündeme Getiren Rol:** Google Firebase Yazılımcısı (`#6`)
- **Kısa Özet:** `§8`de `CALCULATOR_IDS` değişimi **F16.1**'de yapılıp `src/lib/pediatrics/*` **F16.2**'ye, arayüz **F16.3**'e, E2E güncellemesi **F16.4**'e bırakılmıştır. `src/lib/pediatrics/index.ts` ve `e2e/calculators.spec.ts` eski 5 `calc_*` ID'sine bağlı olduğu için F16.1 sonunda `typecheck`, `build` ve `test:e2e` kırılır. Ayrıca `§4.3.3`/`§8`de hesaplayıcı verisi içermeyen `scripts/seed-emulator.ts` anılmış, ancak `calc_holliday_segar` kullanan `functions/test/privacy.test.ts:129` unutulmuştur.
- **3 Rolün Konsensus Kararı:** **Kabul (3/3 Oybirliği)** — `#8` Kabul, `#9` Kabul, `#10` Kabul.
- **`docs/calculation_module_plan.md` İçin Somut Değişiklik Önerisi:**
  - `§8` F16 kırılımını yeniden düzenleyin: **F16.1** yalnızca kırıcı olmayan favori backend eklemelerini (`MemberDoc.favoriteCalculators`, `updateCalculatorFavorites`, `privacyService` + `ExportMemberDataResponse`) içersin; **`CALCULATOR_IDS` değişimi ise `src/lib/pediatrics/*` kataloğu, arayüz ve tüm testlerle (`calculators.test.ts`, `privacy.test.ts`, `e2e/calculators.spec.ts`) birlikte** kırılmasız geçişle yapılsın.
  - `§4.3.3` ve `§8`deki `scripts/seed-emulator.ts` ifadesini kaldırıp yerine `functions/test/privacy.test.ts` (satır `129`) güncellemesini ekleyin.

---

### `K-F2` — `exportMemberData` sözleşme boşluğu ve `bad-response` riski
- **Gündeme Getiren Rol:** Google Firebase Yazılımcısı (`#6`)
- **Kısa Özet:** `§4.3.2` `exportMemberData` yanıtına `profile.favoriteCalculators` eklerken `§4.1` `schemas.ts` listesinde `ExportMemberDataResponse` güncellenmemiştir. İstemcide `CALLABLES.exportMemberData.response.safeParse` çalıştığı için şema güncellenmezse alan sessizce kırpılır; `z.enum(CALCULATOR_IDS)` kullanılırsa da alanı olmayan (`undefined`) veya emekli ID taşıyan üyelerde KVKK dışa aktarımı `bad-response` hatası verir.
- **3 Rolün Konsensus Kararı:** **Kabul (3/3 Oybirliği)** — `#8` Kabul, `#9` Kabul, `#10` Kabul.
- **`docs/calculation_module_plan.md` İçin Somut Değişiklik Önerisi:**
  - `§4.1` (`schemas.ts`) ve `§4.3.2` içine `ExportMemberDataResponse.shape.profile` için `favoriteCalculators: z.array(z.string())` güncellemesini ekleyin.
  - `functions/src/privacyService.ts › exportMemberData` içinde eksik alanda `[]` varsayılanı (`Array.isArray(profile.favoriteCalculators) ? profile.favoriteCalculators : []`) döndürüleceğini belirtin ve `§7.2` `privacy.test.ts` kapsamına ekleyin.

---

### `K-F3` — `updateCalculatorFavorites` üzerinde gereksiz `rateLimit` karmaşıklığı
- **Gündeme Getiren Rol:** Google Firebase Yazılımcısı (`#6`)
- **Kısa Özet:** `RATE_LIMITS.calculatorFavorites` + `enforceRateLimit` çağrısı, aynı `users/{uid}` belgesine yazan `acceptConsent` veya `updateCalculatorConfig` gibi uçlarda olmayan gereksiz bir Firestore transaction'ı ekler ve peş peşe birkaç aracı favorileyen hekimi `resource-exhausted` ile bloklama riski taşır.
- **3 Rolün Konsensus Kararı:** **Kabul (3/3 Oybirliği)** — `#8` Kabul, `#9` Kabul, `#10` Kabul.
- **`docs/calculation_module_plan.md` İçin Somut Değişiklik Önerisi:**
  - `§4.1` (`functions/src/rateLimit.ts`), `§4.3.2` (`enforceRateLimit(actor, "calculatorFavorites")`) ve `§7.2` (`hız sınırı çalışır`) satırlarını kaldırın; yalnızca `defineCallable("updateCalculatorFavorites", "member", ...)` yapısını koruyun.

---

## 4. Opsiyonel İyileştirme ve Sadeleştirme Önerileri

İlk incelemelerde (`#4`, `#5`, `#6`) tartışmasız not düşülen tüm opsiyonel öneriler aşağıda özetlenmiştir:

| Kod | Rol | Kategori | Net Öneri | Zamanlama |
|---|---|---|---|---|
| **O-01** | Pediatri Asistanı (`#4`) | `İyileştirme` | 3–5 parametreli skor araçlarında (`pediatric_gcs`, `westley_croup`, `apgar_score`) `<select>` yerine seçenek metinleri görünür, mobilde alt alta sarılabilen tek tık radyo/buton grubu (`segmented`) kullanılması. | `Faz 1` |
| **O-02** | Pediatri Asistanı (`#4`) | `İyileştirme` | `dehydration_fluid` özet satırına girildiyse `Bolus: X mL düşüldü` bilgisinin; `corrected_age` özetine büyük bebekler için `ay + gün` karşılığının eklenmesi. | `Faz 1` |
| **O-03** | Pediatri Asistanı (`#4`) | `Sadeleştirme` | `apgar_score`daki sabit *"1. dk Apgar beklenmez"* `info` notunun üst uyarı kutusu yerine alt not olarak gösterilmesi; `schwartz_egfr`de `age < 1 yıl` girildiğinde `< 2 yıl` ve `< 1 yıl` uyarılarının tek birleşik uyarıda toplanması. | `Faz 1` |
| **O-04** | Pediatri Asistanı (`#4`) | `İyileştirme` | Masaüstünde `?tool=` yokken sağ panelin boş kalmaması için ilk favorinin (yoksa ilk aracın) varsayılan seçili gelmesi; mobilde liste-önce davranışının korunması. | `Faz 1` |
| **O-05** | Pediatri Eğitim Görevlisi (`#5`) | `İyileştirme` | `Referans §3` (`validityAndLimits`) metinlerine asistan eğitimi notları eklenmesi: (a) `corrected_age`: rutin aşılama takviminde kronolojik yaş kullanılır; (b) `holliday_segar` & `dehydration_fluid`: 28 gün–18 yaş izotonik idame (AAP 2018), DKA'da hızlı 8/16 sa plan kontrendikasyonu, devam eden kayıplar ve `K+` için idrar çıkışı şartı; (c) `schwartz_egfr`: `0,413` IDMS-izlenebilir enzimatik kreatinin varsayımı ve düşük kas kitlesi/ödemde aşırı tahmin uyarısı; (d) `bsa_mosteller`: VKİ'nin çocukta yaş/cinsiyet persentiliyle yorumlanacağı; (e) `westley_croup`: `Stridor = 2` için `"(steteskopsuz)"` netleştirmesi, epiglottit/yabancı cisim ayırıcı tanısı ve çocuğu ajite etmeme/abeslang kullanmama notu. | `Faz 1` |
| **O-06** | Pediatri Eğitim Görevlisi (`#5`) | `İyileştirme` | `apgar_score` `minute` alanının varsayılan `"5"` yerine boş/belirtilmemiş başlaması (veya zorunlu tek tık seçim olması) — 1. dakika skoru hesaplanırken epikrize yanlışlıkla `5. dk` kopyalanmasını önlemek için. | `Faz 1` |
| **O-07** | Firebase Yazılımcısı (`#6`) | `Sadeleştirme` | `CalculatorsWorkspace.tsx` içinde `<Suspense>` gerektiren `useSearchParams()` yerine `DoctorMaterials.tsx` desenindeki gibi `window.location.search` + `history.replaceState` kullanılması (Next.js 15 `next build` uyumu). | `Faz 1` |
| **O-08** | Firebase Yazılımcısı (`#6`) | `İyileştirme` | `ClinicSessionContext.tsx › toSession` içinde `favoriteCalculators` alanının `[]` varsayılıp geçerli `CALCULATOR_IDS` ile süzülmesi; `ClinicMemberSession` değişiminde etkilenecek `tests/unit/auth/{AccountSecurityPage,SessionGuard}.test.tsx` ve `tests/unit/nav/AppShell.test.tsx` test mock'larının da plana eklenmesi. | `Faz 1` |
| **O-09** | Firebase Yazılımcısı (`#6`) | `Sadeleştirme` | Her araçta `validate(raw)` tekrarlamak yerine `InputFieldDef` (`hardMin`/`hardMax`/`integerOnly`) tabanlı tek genel doğrulayıcı + yalnızca çapraz alan kuralları (`corrected_age`) için opsiyonel `validateExtra` kullanılması; Cloud Functions kullanmadığı için `CALCULATOR_CATEGORIES` sabitinin yalnızca `src/lib/pediatrics/` altında tutulması (`CLAUDE.md` kural 4). | `Faz 1` |
| **O-10** | Firebase Yazılımcısı (`#6`) | `Sadeleştirme` | `OutputVisual` içindeki `chart2d` tipinin şimdiden `src/lib/pediatrics/types.ts`'e eklenmeyip yalnızca ilgili grafik araçlarıyla birlikte tanımlanması. | `Faz 2` |
| **O-11** | Firebase Yazılımcısı (`#6`) | `İyileştirme` | `CALCULATOR_IDS` değişimi sonrası staging/prod'da yetim `calculators_config/calc_*` dokümanı kalmaması için `scripts/remove-attendance-device-data.ts` benzeri tek seferlik küçük bir temizlik/taşıma script'i bulundurulması. | `Faz 1` |
| **O-12** | Firebase Yazılımcısı (`#6`) | `İyileştirme` | `segmented` çoklu buton gruplarının `<Field>` (`<label htmlFor>`) yerine `role="radiogroup"` / `<fieldset>` ile bağlanması (`e2e/a11y.spec.ts` uyumu) ve favori yıldız düğmesinde `useAsyncAction` `pending` iken çift tıklamanın engellenmesi (`CLAUDE.md` kural 2 uyumu). *(Not: `#6`'daki `900px → 960px` hizalaması `K-A1` altında zorunlu karara alınmıştır.)* | `Faz 1` |

---

## 5. Onay Kontrol Listesi

Ana plan (`docs/calculation_module_plan.md`) güncellenirken aşağıdaki maddelerden uygulanmasını istediklerinizi seçebilirsiniz:

### A. Konsensus ile Kabul Edilen Kritik Düzeltmeler (Önerilen: Tümü Uygulansın)
- [ ] **`K-A1`**: Mobil geçiş `960px` (`AppShell` ile uyumlu); `Girdi | Çıktı` yan yana dizilim yalnız `≥ 1200px` ekranlarda.
- [ ] **`K-E1`**: `corrected_age` formülünde `GH ≥ 37 hafta` için prematürite eksiği doğrudan `0 gün` + sınır test vektörü.
- [ ] **`K-E2`**: `pediatric_gcs` `< 2 yaş` sözel `5` (`Agular / gülümser / sesle izler`) ve `4` (`Ağlar ama avutulabilir`) düzeltmesi.
- [ ] **`K-E3`**: `westley_croup`ta `cyanosis > 0 || consciousness > 0` için toplam puandan bağımsız kırmızı `critical` uyarı (`includeInCopy: true`).
- [ ] **`K-E4`**: `holliday_segar` ve `dehydration_fluid` çıktı alt notuna *"28 gün altı yenidoğanlarda ağırlıktan bağımsız olarak uygulanmaz"* cümlesi (`W < 3 kg` korunur, ek yaş girdisi veya sarı uyarı yok).
- [ ] **`K-F1`**: `F16.1` kırıcı olmayan favori backend'i ile sınırlanır; `CALCULATOR_IDS` değişimi katalog + arayüz + tüm testlerle (`privacy.test.ts:129` dahil) birlikte yapılır; `seed-emulator.ts` referansı kaldırılır.
- [ ] **`K-F2`**: `ExportMemberDataResponse.shape.profile` içine `favoriteCalculators: z.array(z.string())` eklenir; sunucuda eksik alanda `[]` dönülür.
- [ ] **`K-F3`**: `updateCalculatorFavorites` üzerinden `RATE_LIMITS.calculatorFavorites` ve `enforceRateLimit` kaldırılır.

### B. Opsiyonel İyileştirme ve Sadeleştirmeler (Seçimli)
- [ ] **`O-01`** (`Faz 1`): Skor araçlarında (`pGKS`, `Westley`, `Apgar`) açılır liste yerine tek tık radyo/buton grubu (`segmented`).
- [ ] **`O-02`** (`Faz 1`): `dehydration_fluid` özetine bolus düşüm notu; `corrected_age` özetine `ay + gün` eklemesi.
- [ ] **`O-03`** (`Faz 1`): `apgar_score` sabit bilgi notunu alta alma; `schwartz_egfr` `< 1` ve `< 2 yaş` uyarılarını tek kutuda birleştirme.
- [ ] **`O-04`** (`Faz 1`): Masaüstünde `?tool=` yokken ilk favoriyi (veya ilk aracı) varsayılan seçili açma.
- [ ] **`O-05`** (`Faz 1`): `Referans §3` içerisine 5 araçlık asistan eğitimi ve klinik kısıt ek notlarını işleme.
- [ ] **`O-06`** (`Faz 1`): `apgar_score` `minute` alanını `"5"` varsayılanı yerine boş/zorunlu seçimle başlatma.
- [ ] **`O-07`** (`Faz 1`): `useSearchParams()` yerine `window.location.search` + `history.replaceState` kullanımı.
- [ ] **`O-08`** (`Faz 1`): `toSession` içinde `favoriteCalculators` süzmesi ve mevcut auth/nav test mock güncellemelerini plana ekleme.
- [ ] **`O-09`** (`Faz 1`): Genel `InputFieldDef` doğrulayıcısı (`validateExtra` ile) ve `CALCULATOR_CATEGORIES` sabitini yalnız istemcide tutma.
- [ ] **`O-10`** (`Faz 2`): `chart2d` görsel tipini Faz 1 `types.ts`'ten çıkarıp Faz 2'ye erteleme.
- [ ] **`O-11`** (`Faz 1`): Eski `calculators_config/calc_*` dokümanları için tek seferlik temizlik/taşıma script'i planlama.
- [ ] **`O-12`** (`Faz 1`): `segmented` grupları `role="radiogroup"` / `<fieldset>` ile bağlama ve favori yıldız düğmesine `pending` çift tıklama kilidi koyma.
