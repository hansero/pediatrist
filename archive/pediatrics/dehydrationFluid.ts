/**
 * ARŞİV (2026-12-19): Bu araç yeniden tasarlanmak üzere aktif katalogdan çıkarıldı.
 * Yardımcı formüller (dehydrationDeficit, plan24hHydration) src/lib/pediatrics/formulas/fluids.ts içinde korunmaktadır.
 */
import { dehydrationDeficit, hollidaySegarMaintenance, plan24hHydration } from "../formulas/fluids";
import type { CalculatorDefinition, ClinicalWarning } from "../types";
import { WEIGHT_UNITS, formatTrClean, formatTrFixed } from "../units";
import { validateInputs } from "../validate";

const inputs: CalculatorDefinition["inputs"] = [
  {
    kind: "number",
    id: "weight",
    label: "Vücut ağırlığı",
    required: true,
    placeholder: "ör. 10",
    hint: "Sert sınır: > 0 ve ≤ 250 kg",
    canonicalUnit: "kg",
    units: WEIGHT_UNITS,
    defaultUnitId: "kg",
    hardMin: 0,
    exclusiveMin: true,
    hardMax: 250,
  },
  {
    kind: "number",
    id: "dehydrationPct",
    label: "Tahmini dehidratasyon yüzdesi",
    required: true,
    placeholder: "ör. 5",
    hint: "Hafif %3–5 · Orta %6–9 · Ağır ≥ %10 (sert sınır: %1–20)",
    canonicalUnit: "%",
    hardMin: 1,
    hardMax: 20,
  },
  {
    kind: "number",
    id: "bolusMl",
    label: "Verilen IV izotonik bolus",
    required: false,
    placeholder: "0",
    hint: "İsteğe bağlı, net defisitten düşülür (0–5.000 mL)",
    canonicalUnit: "mL",
    hardMin: 0,
    hardMax: 5000,
  },
  {
    kind: "number",
    id: "serumNa",
    label: "Serum sodyum (Na)",
    required: false,
    placeholder: "ör. 138",
    hint: "İsteğe bağlı; disnatremi uyarısı için (90–200 mEq/L)",
    canonicalUnit: "mEq/L",
    hardMin: 90,
    hardMax: 200,
  },
];

export const dehydrationFluidTool: CalculatorDefinition = {
  id: "dehydration_fluid",
  code: "SIVI-02",
  title: "Dehidratasyon Defisit ve İdame Sıvı Planı",
  shortTitle: "Dehidratasyon Sıvı",
  category: "fluids",
  categoryLabel: "Sıvı ve Elektrolit",
  summary: "Holliday-Segar idame + net sıvı açığı üzerinden ilk 8 saat ve sonraki 16 saat infüzyon planı.",
  keywords: [
    "dehidratasyon",
    "defisit",
    "rehidratasyon",
    "idame",
    "8 saat",
    "16 saat",
    "sodyum",
    "hipernatremi",
    "bolus",
  ],
  inputs,
  formulaSummary: [
    "1) İdame (mL/24 sa) = Holliday-Segar(W_kg)",
    "2) Brüt defisit (mL) = W_kg × Dehidratasyon_% × 10; Net defisit = maks(0, Brüt defisit − Verilen bolus)",
    "3) İlk 8 saat toplam = (0,5 × Net defisit) + (İdame ÷ 3) → Hız = Toplam ÷ 8",
    "4) Sonraki 16 saat toplam = (0,5 × Net defisit) + (2 × İdame ÷ 3) → Hız = Toplam ÷ 16",
  ],
  validityAndLimits: [
    "28 gün altı yenidoğanlarda ağırlıktan bağımsız olarak uygulanmaz; yenidoğan sıvı protokolü esas alınmalıdır.",
    "Diyabetik ketoasidoz (DKA) olgularında hızlı 8/16 saatlik rehidratasyon planı kontrendikedir; DKA'ya özgü 48 saatlik yavaş sıvı protokolü uygulanır.",
    "Hipernatremide (Na > 150 mEq/L) defisitin 24 saatte kapatılması serebral ödem riski taşır; 48 saatlik yavaş düzeltme planlanmalıdır.",
    "Devam eden kayıplar (ishal, kusma, nazogastrik drenaj) bu plana ayrıca eklenmelidir; idame sıvısına potasyum (K+) eklenmeden önce hastanın idrar çıkışı doğrulanmalıdır.",
  ],
  references: [
    {
      citation:
        "Holliday MA, Segar WE. The maintenance need for water in parenteral fluid therapy. Pediatrics. 1957;19(5):823–832.",
      year: 1957,
      pmid: "13431307",
    },
    {
      citation:
        "Santillanes G, Rose E. Evaluation and Management of Dehydration in Children. Emerg Med Clin North Am. 2018;36(2):259–273.",
      year: 2018,
      doi: "10.1016/j.emc.2017.12.004",
      pmid: "29622321",
    },
  ],
  validate: (raw) => validateInputs(inputs, raw),
  compute: (canonical) => {
    const weightKg = canonical.weight as number;
    const dehydrationPct = canonical.dehydrationPct as number;
    const bolusMl = (canonical.bolusMl as number | null) ?? 0;
    const serumNa = canonical.serumNa as number | null;

    const maint = hollidaySegarMaintenance(weightKg);
    const deficit = dehydrationDeficit(weightKg, dehydrationPct, bolusMl);
    const plan = plan24hHydration(maint.dailyMl, deficit.netDeficitMl);

    const first8hRateText = formatTrFixed(plan.first8hHourlyMl, 1);
    const first8hTotalText = formatTrFixed(plan.first8hTotalMl, 0);
    const next16hRateText = formatTrFixed(plan.next16hHourlyMl, 1);
    const next16hTotalText = formatTrFixed(plan.next16hTotalMl, 0);
    const maintText = formatTrFixed(maint.dailyMl, 0);
    const netDeficitText = formatTrFixed(deficit.netDeficitMl, 0);
    const grossDeficitText = formatTrFixed(deficit.grossDeficitMl, 0);
    const bolusText = formatTrFixed(bolusMl, 0);
    const total24hText = formatTrFixed(plan.total24hMl, 0);
    const weightText = formatTrClean(weightKg, 2);
    const pctText = formatTrClean(dehydrationPct, 1);

    const warnings: ClinicalWarning[] = [];
    if (serumNa !== null && serumNa > 150) {
      warnings.push({
        id: "hypernatremia",
        severity: "critical",
        title: `Hipernatremik dehidratasyon (Na ${formatTrClean(serumNa, 1)} mEq/L > 150)`,
        message:
          "Defisiti 24 saatte kapatmak serebral ödem riski doğurur! 48 saatlik yavaş düzeltme planı uygulanmalıdır.",
        includeInCopy: true,
      });
    } else if (serumNa !== null && serumNa < 130) {
      warnings.push({
        id: "hyponatremia",
        severity: "warning",
        title: `Hiponatremik dehidratasyon (Na ${formatTrClean(serumNa, 1)} mEq/L < 130)`,
        message: "Sodyum yükselme hızı saatlik ≤ 0,5 mEq/L (24 saatte ≤ 8–10 mEq/L) ile sınırlandırılmalıdır.",
        includeInCopy: true,
      });
    }

    if (dehydrationPct >= 10) {
      warnings.push({
        id: "severe_dehydration",
        severity: "warning",
        title: "Ağır dehidratasyon (≥ %10)",
        message: "Öncelikle hemodinamik stabilizasyon ve IV izotonik bolus gereksinimi değerlendirilmelidir.",
      });
    }

    if (deficit.bolusExceededDeficit) {
      warnings.push({
        id: "bolus_covers_deficit",
        severity: "info",
        title: "Bolus brüt defisiti karşıladı",
        message:
          "Verilen bolus miktarı hesaplanan brüt defisiti karşılamakta veya aşmaktadır; kalan net defisit 0 mL olarak planlanmıştır.",
      });
    }

    if (weightKg < 3) {
      warnings.push({
        id: "holliday_under_3kg",
        severity: "warning",
        title: "3 kg altı yenidoğan uyarısı",
        message:
          "3 kg altındaki yenidoğanlarda (özellikle ilk haftada) Holliday-Segar yerine postnatal gün ve gestasyonel yaşa özgü yenidoğan sıvı protokolü uygulanmalıdır.",
      });
    }
    if (maint.dailyMl > 2400) {
      warnings.push({
        id: "holliday_adult_cap",
        severity: "warning",
        title: "İdame erişkin tavanı (> 2.400 mL/24 sa)",
        message:
          "Günlük idame 2.400 mL/24 sa (100 mL/sa) erişkin tavanını aşmaktadır; çoğu klinik protokolde üst sınır olarak 2.400 mL/gün uygulanır.",
      });
    }

    const bolusSuffix = bolusMl > 0 ? ` · Bolus: ${bolusText} mL düşüldü` : "";

    return {
      metrics: [
        {
          id: "first8hRate",
          label: "İlk 8 Saat İnfüzyon Hızı",
          valueText: first8hRateText,
          unit: "mL/sa",
          sublabel: `Toplam ${first8hTotalText} mL`,
          primary: true,
          tone: "info",
          copyText: `${first8hRateText} mL/sa (${first8hTotalText} mL)`,
        },
        {
          id: "next16hRate",
          label: "Sonraki 16 Saat İnfüzyon Hızı",
          valueText: next16hRateText,
          unit: "mL/sa",
          sublabel: `Toplam ${next16hTotalText} mL`,
          primary: true,
          tone: "info",
          copyText: `${next16hRateText} mL/sa (${next16hTotalText} mL)`,
        },
        {
          id: "maintenance24h",
          label: "24 Saatlik İdame",
          valueText: maintText,
          unit: "mL",
          copyText: `${maintText} mL`,
        },
        {
          id: "netDeficit",
          label: "Net Defisit",
          valueText: netDeficitText,
          unit: "mL",
          sublabel: `Brüt: ${grossDeficitText} mL · Bolus: ${bolusText} mL`,
          copyText: `${netDeficitText} mL`,
        },
        {
          id: "total24h",
          label: "24 Saatlik Toplam Plan (Bolus hariç)",
          valueText: total24hText,
          unit: "mL",
          copyText: `${total24hText} mL`,
        },
      ],
      interpretation: {
        title: "Yaş grubu kısıtı",
        text: "28 gün altı yenidoğanlarda ağırlıktan bağımsız olarak uygulanmaz; yenidoğan sıvı protokolü esas alınmalıdır.",
        tone: "info",
      },
      tables: [
        {
          caption: "Zaman dilimlerine göre sıvı dağılımı",
          columns: ["Zaman dilimi", "İdame payı (mL)", "Defisit payı (mL)", "Toplam hacim (mL)", "Saatlik hız (mL/sa)"],
          rows: [
            [
              "İlk 8 saat",
              formatTrFixed(plan.first8hMaintenanceMl, 0),
              formatTrFixed(plan.first8hDeficitMl, 0),
              first8hTotalText,
              first8hRateText,
            ],
            [
              "Sonraki 16 saat",
              formatTrFixed(plan.next16hMaintenanceMl, 0),
              formatTrFixed(plan.next16hDeficitMl, 0),
              next16hTotalText,
              next16hRateText,
            ],
            ["24 saat toplam", maintText, netDeficitText, total24hText, "—"],
          ],
        },
      ],
      visuals: [
        {
          kind: "stackedBar",
          title: "İlk 8 saat ve Sonraki 16 saat sıvı bileşimi",
          unit: "mL",
          bars: [
            {
              label: "İlk 8 sa",
              totalLabel: `${first8hTotalText} mL (${first8hRateText} mL/sa)`,
              segments: [
                { label: "İdame (1/3)", value: plan.first8hMaintenanceMl, tone: "info" },
                { label: "Defisit (%50)", value: plan.first8hDeficitMl, tone: "warning" },
              ],
            },
            {
              label: "Sonraki 16 sa",
              totalLabel: `${next16hTotalText} mL (${next16hRateText} mL/sa)`,
              segments: [
                { label: "İdame (2/3)", value: plan.next16hMaintenanceMl, tone: "info" },
                { label: "Defisit (%50)", value: plan.next16hDeficitMl, tone: "warning" },
              ],
            },
          ],
        },
      ],
      warnings,
      steps: [
        {
          label: "Adım 1 — 24 Saatlik İdame (Holliday-Segar)",
          expression: `Holliday-Segar(${weightText} kg)`,
          resultText: `${maintText} mL/24 sa`,
        },
        {
          label: "Adım 2 — Brüt ve Net Defisit",
          expression: `(${weightText} × ${pctText} × 10) − ${bolusText}`,
          resultText: `Brüt ${grossDeficitText} mL → Net ${netDeficitText} mL`,
        },
        {
          label: "Adım 3 — İlk 8 Saat Planı",
          expression: `(0,5 × ${netDeficitText}) + (${maintText} ÷ 3) = ${formatTrFixed(plan.first8hTotalMl, 1)} mL ÷ 8 sa`,
          resultText: `${first8hRateText} mL/sa (${first8hTotalText} mL)`,
        },
        {
          label: "Adım 4 — Sonraki 16 Saat Planı",
          expression: `(0,5 × ${netDeficitText}) + (2 × ${maintText} ÷ 3) = ${formatTrFixed(plan.next16hTotalMl, 1)} mL ÷ 16 sa`,
          resultText: `${next16hRateText} mL/sa (${next16hTotalText} mL)`,
        },
      ],
      summaryLine: `Dehidratasyon Sıvı Planı (${weightText} kg, %${pctText} defisit${bolusSuffix}): İlk 8 sa ${first8hRateText} mL/sa (${first8hTotalText} mL), Sonraki 16 sa ${next16hRateText} mL/sa (${next16hTotalText} mL)`,
    };
  },
};
