# GEN-08 Kan Gazı Analizi Bulut Görsel Okuma — KVKK / BGYS Teknik Bilgi Notu

> **Amaç:** `GEN-08` (`blood_gas_analysis`) aracındaki **Hızlı Aktar — Bulut Görsel Okuma (Seçenek C)** özelliğinin veri akışını, sıfır saklama garantisini ve `GEN-05` CBC'den bağımsız kurumsal etkinleştirme adımlarını özetler. Nihai hukuki değerlendirme ve aktarım dayanağı kurum hukuk birimi / KVKK sorumlusu onayına tabidir.

---

## 1. Veri Akış Diyagramı (DFD) — Depolama: 0 Bayt

```text
[Hekim Tarayıcısı (RAM)]
  1. Termal fiş fotoğrafı / ekran görüntüsü / taranmış PDF (1. sayfa) yüklenir veya Ctrl+V ile yapıştırılır
  2. Zorunlu 90° Hizalama + Kırpma + Siyah Kutu Karartma (varsayılan: üst %20 kimlik bandı dışarıda)
  3. <canvas> yeniden kodlama → EXIF (cihaz, GPS, çekim saati) ve PDF üstverisi tamamen silinir
  4. Hekim kimliksizleştirme teyit kutusu ("hasta adı, TCKN, protokol no, barkod ve tarih yok")
         │
         │ HTTPS + MFA ID Token + App Check Token
         ▼
[Cloud Functions v2 — europe-west1 (`extractBloodGasFromImage`)]
  • Yetki: aktif üye + MFA + e-posta doğrulama + `panel:calculators`
  • Ayrı Özellik Bayrağı: `config/security.enableCloudBloodGasImport === true` (varsayılan: false)
  • İkili doğrulama (kota tüketiminden önce): ≤ 2 MB + JPEG/PNG/WebP sihirli bayt kontrolü (yalnızca RAM)
  • Hız sınırı: kullanıcı başına 5 istek/dk ve 50 istek/gün (`bloodGasCloudImportMinute` / `Daily`)
  • Cloud Storage yazımı: YOK (0 bayt) · Firestore içerik yazımı: YOK · Log içeriği: YOK
         │
         │ Google Cloud Vertex AI (CBC_VERTEX_LOCATION; varsayılan: global, kurumsal hizmet hesabı)
         ▼
[Google Cloud Vertex AI — `gemini-3-flash-preview`]
  • Kurumsal GCP şartları: istem ve görseller model eğitiminde KULLANILMAZ
  • Prompt/Response logging kapalı + Zero Data Retention (ZDR) etkinleştirilebilir
  • Çıktı şeması: yalnızca 16 kan gazı sayısal parametresi ve birimi (serbest metin yok; tCO₂ ve SBC dışlanır)
         │
         │ Sıkı 16 parametrelik allowlist (`sanitizeExtractedBloodGasItems`) + zod doğrulama
         ▼
[Hekim Tarayıcısı (RAM)]
  • Zorunlu Onay ve Birim Doğrulama Tablosu + canlı Henderson-Hasselbalch (pH–pCO₂–HCO₃⁻) ön kontrolü
  • Onay sonrası yalnızca seçili parametreler `Hesapla` sekmesine ve SVG Yonca Yaprağı nomogramına aktarılır
  • Örnek türü (ABG/VBG/CBG), solunumsal süreç ve yaş grubu hiçbir zaman otomatik değiştirilmez
  • Denetim kaydı (`audit_logs`): `BLOOD_GAS_CLOUD_IMPORT_USED` — yalnızca meta bilgi (`itemCount`, `imageBytes`, `mimeType`, `region`, `vertexLocation`, `model`)
```

---

## 2. Etkinleştirme Öncesi Kurumsal Kontrol Listesi

1. **GCP IAM & API:** Cloud Functions çalışma zamanı hizmet hesabında `roles/aiplatform.user` ve projede `aiplatform.googleapis.com` etkin olmalıdır (`GEN-05` CBC ile ortak GCP altyapısı).
2. **Vertex AI ZDR & KVKK Md. 9:** `CBC_VERTEX_LOCATION` (AB GA modeli açıldığında `europe-west1`) için Zero Data Retention ve kurumsal veri işleme sözleşmesini doğrulayın.
3. **Ayrı Özellik Bayrağını Açma:** Kurumsal onay tamamlandığında Firestore `config/security` dokümanında aşağıdaki alanı `true` yapın (`enableCloudCbcImport` bayrağından bağımsızdır):
   ```json
   {
     "enableCloudBloodGasImport": true
   }
   ```
   Bayrak `false` (veya tanımsız) olduğu sürece bulut çağrısı hem arayüzde hem sunucuda kapalı kalır; yerel HBYS/cihaz metin yapıştırma ve metin katmanlı PDF okuma kesintisiz çalışmaya devam eder.
