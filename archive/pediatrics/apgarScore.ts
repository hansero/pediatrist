/**
 * ARŞİV (2026-12-20): İleride organize edilecek Yenidoğan Hesaplamaları paneline taşınmak üzere aktif katalogdan çıkarıldı.
 * Yardımcı formül (calculateApgarTotal) src/lib/pediatrics/formulas/neonatal.ts içinde korunmaktadır.
 */
import { calculateApgarTotal } from "../formulas/neonatal";
import type { CalculatorDefinition, ClinicalWarning } from "../types";
import { validateInputs } from "../validate";

const inputs: CalculatorDefinition["inputs"] = [
  {
    // O-06: Varsayılan "5" yok; yanlışlıkla 1. dk yerine 5. dk kopyalanmasını önler.
    kind: "segmented",
    id: "minute",
    label: "Değerlendirme dakikası",
    required: false,
    hint: "İsteğe bağlı (epikriz özetine eklenir)",
    options: [
      { value: "1", label: "1. dk" },
      { value: "5", label: "5. dk" },
      { value: "10", label: "10. dk" },
      { value: "15", label: "15. dk" },
      { value: "20", label: "20. dk" },
    ],
  },
  {
    kind: "segmented",
    id: "appearance",
    label: "Renk (Appearance)",
    required: true,
    options: [
      { value: "0", label: "0 — Yaygın siyanoz / soluk" },
      { value: "1", label: "1 — Akrosiyanoz (gövde pembe, uçlar mor)" },
      { value: "2", label: "2 — Tamamen pembe" },
    ],
  },
  {
    kind: "segmented",
    id: "pulse",
    label: "Kalp atım hızı (Pulse)",
    required: true,
    options: [
      { value: "0", label: "0 — Yok" },
      { value: "1", label: "1 — < 100 /dk" },
      { value: "2", label: "2 — ≥ 100 /dk" },
    ],
  },
  {
    kind: "segmented",
    id: "grimace",
    label: "Refleks yanıtı (Grimace)",
    required: true,
    options: [
      { value: "0", label: "0 — Yanıt yok" },
      { value: "1", label: "1 — Yüz buruşturma" },
      { value: "2", label: "2 — Öksürme / hapşırma / ağlama" },
    ],
  },
  {
    kind: "segmented",
    id: "activity",
    label: "Kas tonusu (Activity)",
    required: true,
    options: [
      { value: "0", label: "0 — Gevşek / hipotonik" },
      { value: "1", label: "1 — Ekstremitelerde hafif fleksiyon" },
      { value: "2", label: "2 — Aktif hareket" },
    ],
  },
  {
    kind: "segmented",
    id: "respiration",
    label: "Solunum çabası (Respiration)",
    required: true,
    options: [
      { value: "0", label: "0 — Yok" },
      { value: "1", label: "1 — Yavaş / düzensiz / zayıf ağlama" },
      { value: "2", label: "2 — Düzenli solunum / güçlü ağlama" },
    ],
  },
];

export const apgarScoreTool: CalculatorDefinition = {
  id: "apgar_score",
  code: "YD-02",
  title: "Apgar Skoru",
  shortTitle: "Apgar Skoru",
  category: "neonatology",
  categoryLabel: "Neonatoloji",
  summary: "Doğum sonrası 5 fizyolojik bulgu üzerinden yenidoğan uyumunun değerlendirilmesi (0–10).",
  keywords: ["apgar", "yenidoğan", "doğum", "resüsitasyon", "nabız", "tonus", "solunum"],
  inputs,
  formulaSummary: [
    "Apgar Toplam = Renk (0–2) + Kalp atım hızı (0–2) + Refleks (0–2) + Kas tonusu (0–2) + Solunum (0–2) ∈ [0, 10]",
    "AAP/ACOG (2015) sınıflaması: 7–10 Güven verici · 4–6 Orta düzeyde anormal · 0–3 Düşük",
  ],
  validityAndLimits: [
    "Apgar skoru resüsitasyona başlama kararı için kullanılmaz; yenidoğan resüsitasyonu doğum anında klinik değerlendirme ile derhal başlatılır.",
    "5. dakika skoru < 7 ise NRP protokolüne göre 20. dakikaya kadar her 5 dakikada bir yeniden skorlama yapılır.",
    "Gestasyonel immatürite (prematürite), maternal sedasyon/anestezi, konjenital nöromusküler hastalıklar ve resüsitasyon girişimleri skoru etkileyebilir; tek başına uzun dönem nörogelişimsel prognoz belirteci değildir.",
  ],
  references: [
    {
      citation:
        "Apgar V. A proposal for a new method of evaluation of the newborn infant. Curr Res Anesth Analg. 1953;32(4):260–267.",
      year: 1953,
      pmid: "13083014",
    },
    {
      citation:
        "American Academy of Pediatrics Committee on Fetus and Newborn; American College of Obstetricians and Gynecologists Committee on Obstetric Practice. The Apgar Score. Pediatrics. 2015;136(4):819–822.",
      year: 2015,
      doi: "10.1542/peds.2015-2651",
      pmid: "26416932",
    },
  ],
  validate: (raw) => validateInputs(inputs, raw),
  compute: (canonical) => {
    const minute = canonical.minute as string | null;
    const appearance = Number(canonical.appearance);
    const pulse = Number(canonical.pulse);
    const grimace = Number(canonical.grimace);
    const activity = Number(canonical.activity);
    const respiration = Number(canonical.respiration);

    const res = calculateApgarTotal({ appearance, pulse, grimace, activity, respiration });

    const warnings: ClinicalWarning[] = [];
    if (res.total <= 3) {
      warnings.push({
        id: "apgar_low",
        severity: "critical",
        title: "Düşük Apgar skoru (0–3)",
        message:
          "Derhal NRP algoritmasına göre aktif resüsitasyon ve 5'er dakikalık aralarla (20. dk'ya dek) yeniden skorlama gerekir.",
        includeInCopy: true,
      });
    } else if (res.total <= 6) {
      warnings.push({
        id: "apgar_moderate",
        severity: "warning",
        title: "Orta düzeyde anormal Apgar (4–6)",
        message:
          "Solunum desteği ve resüsitasyon yanıtı değerlendirilmelidir; 5. dk skoru < 7 ise her 5 dakikada bir tekrarlanır.",
        includeInCopy: true,
      });
    }

    const minuteLabel = minute ? `${minute}. dk` : "Dakika belirtilmedi";
    const minuteCopyPrefix = minute ? ` (${minute}. dk)` : "";

    return {
      metrics: [
        {
          id: "apgarTotal",
          label: "Apgar Skoru",
          valueText: minute ? `${minute}. dk: ${res.total}/10` : `${res.total} / 10`,
          sublabel: res.label,
          primary: true,
          tone: res.tone,
          copyText: `${minute ? `${minute}. dk: ` : ""}${res.total}/10`,
        },
        {
          id: "apgarCategory",
          label: "AAP/ACOG Sınıflaması",
          valueText: res.label,
          sublabel: minuteLabel,
          tone: res.tone,
          copyText: res.label,
        },
      ],
      // O-03: Sabit "1. dk Apgar beklenmez" notu üst uyarı kutusu yerine alt yorum alanında gösterilir.
      interpretation: {
        title: `${res.label} (${res.total}/10)`,
        text: "Yenidoğan resüsitasyonu başlatmak için 1. dakika Apgar skoru beklenmez.",
        tone: res.tone === "success" ? "info" : res.tone,
      },
      tables: [
        {
          caption: "Apgar bileşen puanları (A/P/G/Ac/R)",
          columns: ["Bileşen", "Puan"],
          rows: [
            ["Renk (Appearance)", String(appearance)],
            ["Kalp atım hızı (Pulse)", String(pulse)],
            ["Refleks yanıtı (Grimace)", String(grimace)],
            ["Kas tonusu (Activity)", String(activity)],
            ["Solunum çabası (Respiration)", String(respiration)],
          ],
        },
      ],
      visuals: [
        {
          kind: "gauge",
          title: "Apgar skoru bandı (0–10)",
          min: 0,
          max: 10,
          value: res.total,
          valueLabel: `${res.total} / 10 (${res.label})`,
          bands: [
            { from: 0, to: 3, label: "Düşük (0–3)", tone: "critical" },
            { from: 3, to: 6, label: "Orta (4–6)", tone: "warning" },
            { from: 6, to: 10, label: "Güven verici (7–10)", tone: "success" },
          ],
          note: "Yüksek skor doğum sonrası daha iyi fizyolojik adaptasyonu gösterir.",
        },
      ],
      warnings,
      steps: [
        {
          label: "Adım 1 — Kardiyorespiratuvar Bileşenler (Pulse + Respiration)",
          expression: `${pulse} + ${respiration}`,
          resultText: `${pulse + respiration} / 4`,
        },
        {
          label: "Adım 2 — Nöromusküler ve Perfüzyon (Renk + Refleks + Tonus)",
          expression: `${appearance} + ${grimace} + ${activity}`,
          resultText: `${appearance + grimace + activity} / 6`,
        },
        {
          label: "Adım 3 — Toplam Apgar Skoru",
          expression: `${appearance} + ${pulse} + ${grimace} + ${activity} + ${respiration}`,
          resultText: `${res.total} / 10 (${res.label})`,
        },
      ],
      summaryLine: `Apgar${minuteCopyPrefix}: ${res.total}/10 (${res.label} — Renk:${appearance}, Nabız:${pulse}, Refleks:${grimace}, Tonus:${activity}, Solunum:${respiration})`,
    };
  },
};
