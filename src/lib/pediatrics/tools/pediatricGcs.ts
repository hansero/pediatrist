import { calculatePediatricGcs } from "../formulas/scores";
import type { CalculatorDefinition, ClinicalWarning, SelectOption } from "../types";
import { validateInputs } from "../validate";

const EYE_OPTIONS: SelectOption[] = [
  { value: "4", label: "4 — Spontan" },
  { value: "3", label: "3 — Sözel uyaranla" },
  { value: "2", label: "2 — Ağrılı uyaranla" },
  { value: "1", label: "1 — Yanıt yok" },
];

const VERBAL_LT2_OPTIONS: SelectOption[] = [
  { value: "5", label: "5 — Agular / gülümser / sese yönelir / etkileşim kurar" },
  { value: "4", label: "4 — Ağlar ama avutulabilir / uygunsuz etkileşim" },
  { value: "3", label: "3 — Tutarsız avutulabilir / inler" },
  { value: "2", label: "2 — Avutulamaz / ajite" },
  { value: "1", label: "1 — Sözel yanıt yok" },
];

const VERBAL_GE2_OPTIONS: SelectOption[] = [
  { value: "5", label: "5 — Oryante / uygun konuşur" },
  { value: "4", label: "4 — Konfüze konuşma" },
  { value: "3", label: "3 — Uygunsuz kelimeler" },
  { value: "2", label: "2 — Anlaşılmaz sesler" },
  { value: "1", label: "1 — Yanıt yok" },
];

const MOTOR_LT2_OPTIONS: SelectOption[] = [
  { value: "6", label: "6 — Normal spontan hareket" },
  { value: "5", label: "5 — Dokunmayla geri çekme" },
  { value: "4", label: "4 — Ağrıyla geri çekme" },
  { value: "3", label: "3 — Anormal fleksiyon (dekortike)" },
  { value: "2", label: "2 — Anormal ekstansiyon (deserebre)" },
  { value: "1", label: "1 — Yanıt yok" },
];

const MOTOR_GE2_OPTIONS: SelectOption[] = [
  { value: "6", label: "6 — Emirlere uyar" },
  { value: "5", label: "5 — Ağrıyı lokalize eder" },
  { value: "4", label: "4 — Ağrıyla geri çekme" },
  { value: "3", label: "3 — Anormal fleksiyon (dekortike)" },
  { value: "2", label: "2 — Anormal ekstansiyon (deserebre)" },
  { value: "1", label: "1 — Yanıt yok" },
];

const inputs: CalculatorDefinition["inputs"] = [
  {
    kind: "segmented",
    id: "ageGroup",
    label: "Yaş grubu",
    required: true,
    defaultValue: "ge2",
    options: [
      { value: "lt2", label: "< 2 yaş (Sözel dönem öncesi)" },
      { value: "ge2", label: "≥ 2 yaş" },
    ],
  },
  {
    kind: "segmented",
    id: "eye",
    label: "Göz açma (G)",
    required: true,
    options: EYE_OPTIONS,
  },
  {
    kind: "segmented",
    id: "verbal",
    label: "Sözel yanıt (S)",
    required: true,
    options: VERBAL_GE2_OPTIONS,
    optionsFor: (raw) => (raw.ageGroup?.raw === "lt2" ? VERBAL_LT2_OPTIONS : VERBAL_GE2_OPTIONS),
  },
  {
    kind: "segmented",
    id: "motor",
    label: "Motor yanıt (M)",
    required: true,
    options: MOTOR_GE2_OPTIONS,
    optionsFor: (raw) => (raw.ageGroup?.raw === "lt2" ? MOTOR_LT2_OPTIONS : MOTOR_GE2_OPTIONS),
  },
];

export const pediatricGcsTool: CalculatorDefinition = {
  id: "pediatric_gcs",
  code: "SKOR-01",
  title: "Pediatrik Glasgow Koma Skalası (pGKS)",
  shortTitle: "Pediatrik GKS (pGKS)",
  category: "emergency_scores",
  categoryLabel: "Acil ve Skorlar",
  summary: "2 yaş altı ve 2 yaş üstü çocuklara uyarlanmış göz, sözel ve motor bilinç değerlendirmesi (3–15).",
  keywords: ["pgks", "gks", "gcs", "glasgow", "koma", "bilinç", "nöroloji", "travma"],
  inputs,
  formulaSummary: [
    "pGKS Toplam = Göz açma (1–4) + Sözel yanıt (1–5) + Motor yanıt (1–6) ∈ [3, 15]",
    "Şiddet sınıflaması: 13–15 Hafif · 9–12 Orta · 3–8 Ağır (koma düzeyi)",
  ],
  validityAndLimits: [
    "2 yaş altında sözel dönem öncesi bebeklerde güncel ACS NTDS / PECARN skalası kullanılır (5: gülümser/etkileşim kurar, 4: avutulabilir ağlama, 3: tutarsız avutulabilir/inler, 2: avutulamaz/ajite).",
    "Entübe hastalarda sözel puan alınamaz; klinik kayıtta bileşen notasyonu (G/S/M) ve entübasyon durumu ayrıca belirtilmelidir.",
    "Sedatif, nöromusküler bloker kullanımı veya derin hipotermi skoru yapay olarak düşürebilir.",
  ],
  references: [
    {
      citation:
        "Teasdale G, Jennett B. Assessment of coma and impaired consciousness. A practical scale. Lancet. 1974;2(7872):81–84.",
      year: 1974,
      doi: "10.1016/S0140-6736(74)91639-0",
    },
    {
      citation:
        "Borgialli DA, Mahajan P, Hoyle JD Jr, et al.; Pediatric Emergency Care Applied Research Network (PECARN). Performance of the Pediatric Glasgow Coma Scale Score in the Evaluation of Children With Blunt Head Trauma. Acad Emerg Med. 2016;23(8):878–884.",
      year: 2016,
      doi: "10.1111/acem.13014",
      pmid: "27197686",
    },
  ],
  validate: (raw) => validateInputs(inputs, raw),
  compute: (canonical) => {
    const ageGroup = canonical.ageGroup as string;
    const eye = Number(canonical.eye);
    const verbal = Number(canonical.verbal);
    const motor = Number(canonical.motor);

    const res = calculatePediatricGcs({ eye, verbal, motor });
    const ageLabel = ageGroup === "lt2" ? "< 2 yaş" : "≥ 2 yaş";

    const warnings: ClinicalWarning[] = [];
    if (res.total <= 8) {
      warnings.push({
        id: "pgks_severe",
        severity: "critical",
        title: "pGKS ≤ 8 — Ağır bilinç değişikliği / koma düzeyi",
        message:
          "Hava yolu koruması (endotrakeal entübasyon hazırlığı) ve acil resüsitasyon/nöroloji değerlendirmesi gerekir.",
        includeInCopy: true,
      });
    } else if (res.total <= 12) {
      warnings.push({
        id: "pgks_moderate",
        severity: "warning",
        title: "Orta düzeyde bilinç etkilenmesi (pGKS 9–12)",
        message: "Yakın nörolojik izlem ve etiyolojik değerlendirme önerilir.",
      });
    }

    return {
      metrics: [
        {
          id: "pgcsTotal",
          label: "pGKS Toplam Skoru",
          valueText: `${res.total} / 15`,
          sublabel: res.notation,
          primary: true,
          tone: res.tone,
          copyText: `${res.total}/15 (${res.notation})`,
        },
        {
          id: "pgcsSeverity",
          label: "Şiddet Sınıfı",
          valueText: res.label,
          sublabel: `Yaş uyarlaması: ${ageLabel}`,
          tone: res.tone,
          copyText: res.label,
        },
      ],
      visuals: [
        {
          kind: "gauge",
          title: "Pediatrik GKS şiddet skalası (3–15)",
          min: 3,
          max: 15,
          value: res.total,
          valueLabel: `${res.total} / 15 (${res.label})`,
          bands: [
            { from: 3, to: 8, label: "Ağır (3–8)", tone: "critical" },
            { from: 8, to: 12, label: "Orta (9–12)", tone: "warning" },
            { from: 12, to: 15, label: "Hafif (13–15)", tone: "info" },
          ],
          note: "Düşük skor daha ağır bilinç bozukluğunu gösterir (≤ 8 koma eşiği).",
        },
      ],
      warnings,
      steps: [
        { label: "Adım 1 — Göz açma (G)", expression: `G = ${eye}`, resultText: `${eye} / 4` },
        { label: `Adım 2 — Sözel yanıt (S, ${ageLabel})`, expression: `S = ${verbal}`, resultText: `${verbal} / 5` },
        { label: `Adım 3 — Motor yanıt (M, ${ageLabel})`, expression: `M = ${motor}`, resultText: `${motor} / 6` },
        {
          label: "Adım 4 — Toplam Skor",
          expression: `${eye} + ${verbal} + ${motor}`,
          resultText: `${res.total} / 15 (${res.notation} — ${res.label})`,
        },
      ],
      summaryLine: `pGKS (${ageLabel}): ${res.total}/15 (${res.notation} — ${res.label})`,
    };
  },
};
