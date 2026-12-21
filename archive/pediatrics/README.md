# Arşivlenmiş Pediatri Hesaplayıcıları

Bu klasör, üzerinde yeniden çalışılmak üzere aktif `/calculators` kataloğundan geçici olarak çıkarılmış araç tanımlarını saklar. `tsconfig.json`, `eslint.config.mjs` ve `.prettierignore` kapsamında derleme/lint/biçimlendirme dışındadır.

| Önceki Kod | ID | Araç Adı | Arşiv Tarihi | Not |
| --- | --- | --- | --- | --- |
| `SIVI-02` | `dehydration_fluid` | Dehidratasyon Defisit ve İdame Sıvı Planı | 2026-12-19 | `dehydrationDeficit` ve `plan24hHydration` yardımcı fonksiyonları `src/lib/pediatrics/formulas/fluids.ts` içinde korunmaktadır. |
| `YD-01` | `corrected_age` | Prematüre Düzeltilmiş Yaş | 2026-12-20 | İleride organize edilecek `Yenidoğan Hesaplamaları` paneline taşınmak üzere arşivlendi; `calculateCorrectedAge` yardımcı fonksiyonu `src/lib/pediatrics/formulas/neonatal.ts` içinde korunmaktadır. |
| `YD-02` | `apgar_score` | Apgar Skoru | 2026-12-20 | İleride organize edilecek `Yenidoğan Hesaplamaları` paneline taşınmak üzere arşivlendi; `calculateApgarTotal` yardımcı fonksiyonu `src/lib/pediatrics/formulas/neonatal.ts` içinde korunmaktadır. |
