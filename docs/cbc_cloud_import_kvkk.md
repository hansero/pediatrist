# GEN-05 Tam Kan Sayımı (CBC) Bulut Görsel Okuma — KVKK / BGYS Teknik Bilgi Notu

> **Amaç:** `GEN-05` (`pediatric_cbc`) aracındaki **Hızlı Aktar — Bulut Görsel Okuma (Seçenek C)** özelliğinin veri akışını, sıfır saklama garantisini ve kurumsal etkinleştirme adımlarını özetler. Nihai hukuki değerlendirme ve aktarım dayanağı kurum hukuk birimi / KVKK sorumlusu onayına tabidir.

---

## 1. Veri Akış Diyagramı (DFD) — Depolama: 0 Bayt

```text
[Hekim Tarayıcısı (RAM)]
  1. Ekran görüntüsü / taranmış PDF (1. sayfa) yüklenir veya Ctrl+V ile yapıştırılır
  2. Zorunlu Kırpma + Siyah Kutu Karartma (varsayılan: üst %20 kimlik bandı dışarıda)
  3. <canvas> yeniden kodlama → EXIF (cihaz, GPS, tarih) ve PDF üstverisi tamamen silinir
  4. Hekim kimliksizleştirme teyit kutusu ("hasta adı, TCKN, protokol, barkod, tarih yok")
         │
         │ HTTPS + MFA ID Token + App Check Token
         ▼
[Cloud Functions v2 — europe-west1 (`extractCbcFromImage`)]
  • Yetki: aktif üye + MFA + e-posta doğrulama + `panel:calculators`
  • Özellik bayrağı: `config/security.enableCloudCbcImport === true` (varsayılan: false)
  • Hız sınırı: kullanıcı başına 5 istek/dk ve 50 istek/gün
  • İkili doğrulama: ≤ 2 MB + JPEG/PNG/WebP sihirli bayt kontrolü (yalnızca RAM)
  • Cloud Storage yazımı: YOK (0 bayt) · Firestore içerik yazımı: YOK · Log içeriği: YOK
         │
         │ Google Cloud Vertex AI (CBC_VERTEX_LOCATION; varsayılan: global, kurumsal hizmet hesabı)
         ▼
[Google Cloud Vertex AI — global (`gemini-3-flash-preview`)]
  • Gemini 3 preview modelleri Google Cloud'da yalnızca `global` uç noktasında servis edilir;
    eski 2.x modelleri yeni projelerde emekli/kapalıdır. AB bölgesinde GA model açıldığında
    `CBC_VERTEX_LOCATION=europe-west1` ile kod değiştirmeden AB'ye alınabilir.
  • Kurumsal GCP şartları: istem ve görseller model eğitiminde KULLANILMAZ
  • Prompt/Response logging kapalı + Zero Data Retention (ZDR) etkinleştirilebilir
  • Çıktı şeması: yalnızca 21 CBC sayısal parametresi ve birimi (serbest metin yok)
         │
         │ Sıkı 21 parametrelik allowlist + zod doğrulama
         ▼
[Hekim Tarayıcısı (RAM)]
  • Zorunlu Onay ve Birim Doğrulama Tablosu (değer/birim düzenleme + canlı #/% ön kontrolü)
  • Onay sonrası yalnızca seçili CBC parametreleri `Hesapla` sekmesine aktarılır
  • Yaş ve cinsiyet bilgileri hiçbir zaman okunmaz; manuel girilir
  • Denetim kaydı (`audit_logs`): yalnızca meta bilgi (`itemCount`, `imageBytes`, `mimeType`, `region`, `vertexLocation`, `model`)
```

---

## 2. Etkinleştirme Öncesi Kurumsal Kontrol Listesi

1. **GCP IAM Yetkisi:** Cloud Functions çalışma zamanı hizmet hesabına (`<project>@appspot.gserviceaccount.com` veya özel SA) **`Vertex AI User` (`roles/aiplatform.user`)** rolünü verin ve projede **Vertex AI API (`aiplatform.googleapis.com`)** servisini etkinleştirin.
2. **Vertex AI Zero Data Retention (ZDR):** Google Cloud kurumsal hesap temsilcisi / Cloud Console üzerinden ilgili uç nokta (`CBC_VERTEX_LOCATION`, şu an `global`; GA açıldığında `europe-west1`) için Vertex AI ZDR ve prompt/response logging kapalı yapılandırmasını doğrulayın. Not: Cloud Function'ın kendisi `europe-west1`'de çalışır ve 0 bayt depolama yapar; model çıkarımı `global` kullanırken AB dışındaki GCP veri merkezlerine yönlenebilir.
3. **KVKK Md. 9 ve Aydınlatma Metni:** Kurumun Google Cloud Veri İşleme Sözleşmesi (CDPA) / KVKK Standart Sözleşme bildirimini tamamlayın; gerekiyorsa `functions/src/shared/consent.ts` içindeki aydınlatma metnini güncelleyip sürümü artırın.
4. **Özellik Bayrağını Açma:** Kurumsal onay tamamlandığında Firestore `config/security` dokümanında aşağıdaki alanı `true` yapın:
   ```json
   {
     "enableCloudCbcImport": true
   }
   ```
   Bayrak `false` (veya tanımsız) olduğu sürece bulut çağrısı hem arayüzde hem sunucuda kapalı kalır; yerel HBYS/e-Nabız metin yapıştırma ve metin katmanlı PDF okuma kesintisiz çalışmaya devam eder.
