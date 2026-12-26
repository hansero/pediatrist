import { defineBoolean, defineInt, defineSecret, defineString } from "firebase-functions/params";

/**
 * Çalışma zamanı güvenlik parametreleri (D13).
 *
 * MFA ve e-posta doğrulama zorunlulukları burada DEĞİL: kurallar da uygulayabilsin diye tek kaynakları
 * Firestore `config/security` dokümanıdır (N8, D20, D21; `shared/security.ts`).
 *
 * Varsayılanlar GÜVENLİ taraftadır (true). Emülatörde `functions/.env.demo-pediatrist`
 * ile kapatılır. Gerçek projede deploy sırasında değer sorulursa `true` bırakılmalıdır.
 *
 * Not: `onCall({ enforceAppCheck })` yalnızca sabit boolean kabul eder; bu yüzden App Check
 * zorunluluğu `guards.ts` içinde (F1.3) bu parametre okunarak çalışma anında uygulanır.
 * Parametre değerleri yalnızca handler içinde `.value()` ile okunmalıdır (modül yüklenirken değil).
 */
export const ENFORCE_APP_CHECK = defineBoolean("ENFORCE_APP_CHECK", {
  default: true,
  description: "Callable'larda geçerli App Check token'ı zorunlu olsun mu?",
});

/**
 * Denetim kayıtlarının saklama süresi (gün; F9.2). Her kayıt yazılırken `expireAt = şimdi + süre` alır ve
 * Firestore TTL politikası (firestore.indexes.json → `audit_logs.expireAt`) süresi dolanı siler.
 * Varsayılan 2 yıl; KURUMUN saklama politikasına göre değiştirilmelidir (DEPLOY.md). Değişiklik yalnızca
 * sonradan yazılan kayıtları etkiler.
 */
export const AUDIT_RETENTION_DAYS = defineInt("AUDIT_RETENTION_DAYS", {
  default: 730,
  description: "Denetim kayıtları kaç gün saklansın? (kurum politikası; varsayılan 730 = 2 yıl)",
});

/**
 * Denetim kayıtlarındaki IP özetinin tuzu (F9.2). Secret Manager'da tutulur
 * (`firebase functions:secrets:set AUDIT_IP_SALT`, en az 16 karakter rastgele değer). Tuz yoksa IP özeti
 * yazılmaz (tuzsuz özet geri çevrilebilir). Emülatörde `functions/.secret.local` sabit bir test tuzu verir.
 */
export const AUDIT_IP_SALT = defineSecret("AUDIT_IP_SALT");

/**
 * GEN-05 CBC bulut görsel okuma (Seçenek C) için yapılandırılabilir Vertex AI model kimliği.
 * Yalnızca `config/security.enableCloudCbcImport === true` olduğunda kullanılır.
 */
export const CBC_VERTEX_MODEL = defineString("CBC_VERTEX_MODEL", {
  default: "gemini-3-flash-preview",
  description: "GEN-05 CBC bulut görsel okuma için Vertex AI model adı",
});

/**
 * GEN-05 CBC bulut görsel okuma (Seçenek C) için Vertex AI uç nokta konumu.
 * Gemini 3 preview modelleri `global` uç noktasında servis edilir; GA model açıldığında `europe-west1` yapılabilir.
 */
export const CBC_VERTEX_LOCATION = defineString("CBC_VERTEX_LOCATION", {
  default: "global",
  description: "GEN-05 CBC bulut görsel okuma için Vertex AI uç nokta konumu (ör. global veya europe-west1)",
});
