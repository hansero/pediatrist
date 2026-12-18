import { hollidaySegarMaintenance } from "../formulas/fluids";
import type { CalculatorDefinition, ClinicalWarning } from "../types";
import { WEIGHT_UNITS, formatTrClean, formatTrFixed } from "../units";
import { validateInputs } from "../validate";

const inputs: CalculatorDefinition["inputs"] = [
  {
    kind: "number",
    id: "weight",
    label: "Vücut ağırlığı",
    required: true,
    placeholder: "ör. 15",
    hint: "Sert sınır: > 0 ve ≤ 250 kg",
    canonicalUnit: "kg",
    units: WEIGHT_UNITS,
    defaultUnitId: "kg",
    hardMin: 0,
    exclusiveMin: true,
    hardMax: 250,
  },
];

export const hollidaySegarTool: CalculatorDefinition = {
  id: "holliday_segar",
  code: "SIVI-01",
  title: "Holliday-Segar İdame Sıvısı",
  shortTitle: "Holliday-Segar İdame",
  category: "fluids",
  categoryLabel: "Sıvı ve Elektrolit",
  summary: "100-50-20 kuralına göre 24 saatlik idame sıvısı, ağırlık dilimi dökümü ve saatlik infüzyon hızı.",
  keywords: ["holliday", "segar", "idame", "sıvı", "4-2-1", "100-50-20", "mayi", "infüzyon"],
  inputs,
  formulaSummary: [
    "0–10 kg: ilk 10 kg'a kadar 100 mL/kg/24 sa",
    "10–20 kg: 10 kg üzerindeki kısım için 50 mL/kg/24 sa",
    "> 20 kg: 20 kg üzerindeki kısım için 20 mL/kg/24 sa",
    "Saatlik infüzyon hızı (mL/sa) = Günlük toplam idame (mL/24 sa) ÷ 24 (pratik 4-2-1 kuralıyla ~%4 yuvarlama farkı içerir: örn. 4 mL/kg/sa × 24 = 96 mL vs 100 mL/24 sa).",
  ],
  validityAndLimits: [
    "28 gün–18 yaş arası çocuklarda izotonik idame sıvı tedavisi (AAP 2018 kılavuzu) için temel hacim hesaplamasıdır; 28 gün altı yenidoğanlarda uygulanmaz.",
    "SIADH, kalp yetmezliği, akut/kronik böbrek yetmezliği veya artmış kafa içi basıncı gibi durumlarda sıvı kısıtlaması gerekebilir.",
    "Günlük toplam 2.400 mL/24 sa (100 mL/sa) erişkin tavanını aşan büyük çocuk ve adölesanlarda çoğu protokolde üst sınır 2.400 mL/gün olarak uygulanır.",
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
        "Feld LG, Neuspiel DR, Foster BA, et al. Clinical Practice Guideline: Maintenance Intravenous Fluids in Children. Pediatrics. 2018;142(6):e20183083.",
      year: 2018,
      doi: "10.1542/peds.2018-3083",
      pmid: "30478247",
    },
  ],
  validate: (raw) => validateInputs(inputs, raw),
  compute: (canonical) => {
    const weightKg = canonical.weight as number;
    const res = hollidaySegarMaintenance(weightKg);

    const dailyText = formatTrFixed(res.dailyMl, 0);
    const hourlyText = formatTrFixed(res.hourlyMl, 1);
    const rule421Text = formatTrFixed(res.rule421HourlyMl, 1);
    const weightText = formatTrClean(weightKg, 2);

    const warnings: ClinicalWarning[] = [];
    if (weightKg < 3) {
      warnings.push({
        id: "holliday_under_3kg",
        severity: "warning",
        title: "3 kg altı yenidoğan uyarısı",
        message:
          "3 kg altındaki yenidoğanlarda (özellikle ilk haftada) Holliday-Segar yerine postnatal gün ve gestasyonel yaşa özgü yenidoğan sıvı protokolü uygulanmalıdır.",
      });
    }
    if (res.dailyMl > 2400) {
      warnings.push({
        id: "holliday_adult_cap",
        severity: "warning",
        title: "Erişkin tavanı (> 2.400 mL/24 sa) aşıldı",
        message:
          "Günlük idame 2.400 mL/24 sa (100 mL/sa) erişkin tavanını aşmaktadır; çoğu klinik protokolde üst sınır olarak 2.400 mL/gün uygulanır.",
      });
    }

    return {
      metrics: [
        {
          id: "dailyMl",
          label: "24 Saatlik İdame Sıvısı",
          valueText: dailyText,
          unit: "mL/24 sa",
          primary: true,
          tone: "info",
          copyText: `${dailyText} mL/24 sa`,
        },
        {
          id: "hourlyMl",
          label: "Saatlik İnfüzyon Hızı",
          valueText: hourlyText,
          unit: "mL/sa",
          sublabel: `4-2-1 pratik kuralı: ${rule421Text} mL/sa`,
          primary: true,
          copyText: `${hourlyText} mL/sa`,
        },
      ],
      interpretation: {
        title: "Yaş grubu kısıtı",
        text: "28 gün altı yenidoğanlarda ağırlıktan bağımsız olarak uygulanmaz; yenidoğan sıvı protokolü esas alınmalıdır.",
        tone: "info",
      },
      tables: [
        {
          caption: "Ağırlık dilimlerine göre idame sıvısı dökümü",
          columns: ["Ağırlık dilimi", "Dilim ağırlığı (kg)", "Katsayı (mL/kg/gün)", "Dilim hacmi (mL/24 sa)"],
          rows: [
            ["0–10 kg", formatTrClean(res.tier1Kg, 2), "100", formatTrFixed(res.tier1Ml, 0)],
            ["10–20 kg", formatTrClean(res.tier2Kg, 2), "50", formatTrFixed(res.tier2Ml, 0)],
            ["> 20 kg", formatTrClean(res.tier3Kg, 2), "20", formatTrFixed(res.tier3Ml, 0)],
          ],
        },
      ],
      warnings,
      steps: [
        {
          label: "Adım 1 — İlk 0–10 kg Dilimi",
          expression: `${formatTrClean(res.tier1Kg, 2)} kg × 100 mL/kg`,
          resultText: `${formatTrFixed(res.tier1Ml, 0)} mL`,
        },
        {
          label: "Adım 2 — 10–20 kg Dilimi",
          expression: `${formatTrClean(res.tier2Kg, 2)} kg × 50 mL/kg`,
          resultText: `${formatTrFixed(res.tier2Ml, 0)} mL`,
        },
        {
          label: "Adım 3 — 20 kg Üzeri Dilim",
          expression: `${formatTrClean(res.tier3Kg, 2)} kg × 20 mL/kg`,
          resultText: `${formatTrFixed(res.tier3Ml, 0)} mL`,
        },
        {
          label: "Adım 4 — 24 Saatlik Toplam ve Saatlik Hız",
          expression: `${dailyText} mL ÷ 24 sa`,
          resultText: `${dailyText} mL/24 sa (${hourlyText} mL/sa)`,
        },
      ],
      summaryLine: `Holliday-Segar İdame (${weightText} kg): ${dailyText} mL/24 sa (${hourlyText} mL/sa)`,
    };
  },
};
