/**
 * ARŞİV (2026-12-20): İleride organize edilecek Yenidoğan Hesaplamaları paneline taşınmak üzere aktif katalogdan çıkarıldı.
 * Yardımcı formül (calculateCorrectedAge) src/lib/pediatrics/formulas/neonatal.ts içinde korunmaktadır.
 */
import { TERM_EQUIVALENT_DAYS, calculateCorrectedAge } from "../formulas/neonatal";
import type { CalculatorDefinition, ClinicalWarning } from "../types";
import { diffDaysUtc, formatGaNotation, formatMonthsAndDays, formatWeeksAndDays } from "../units";
import { validateInputs } from "../validate";

const MAX_CHRONOLOGICAL_DAYS = 6575; // ~18 yıl

const inputs: CalculatorDefinition["inputs"] = [
  {
    kind: "number",
    id: "gestationalWeeks",
    label: "Doğum gebelik haftası",
    required: true,
    placeholder: "ör. 28",
    hint: "Tam sayı (20–43 hafta)",
    canonicalUnit: "hafta",
    hardMin: 20,
    hardMax: 43,
    integerOnly: true,
  },
  {
    kind: "number",
    id: "gestationalDays",
    label: "Ek gebelik günü",
    required: false,
    placeholder: "0",
    hint: "İsteğe bağlı, varsayılan 0 (0–6 gün)",
    canonicalUnit: "gün",
    hardMin: 0,
    hardMax: 6,
    integerOnly: true,
  },
  {
    kind: "date",
    id: "birthDate",
    label: "Doğum tarihi",
    required: true,
  },
  {
    kind: "date",
    id: "evaluationDate",
    label: "Değerlendirme tarihi",
    required: true,
    defaultToday: true,
  },
];

export const correctedAgeTool: CalculatorDefinition = {
  id: "corrected_age",
  code: "YD-01",
  title: "Prematüre Düzeltilmiş Yaş",
  shortTitle: "Prematüre Düz. Yaş",
  category: "neonatology",
  categoryLabel: "Neonatoloji",
  summary: "Gestasyonel yaş ve doğum tarihine göre düzeltilmiş yaş, kronolojik yaş ve postmenstrüel yaş (PMY).",
  keywords: [
    "prematüre",
    "preterm",
    "düzeltilmiş yaş",
    "gebelik haftası",
    "postmenstrüel",
    "pmy",
    "kronolojik",
    "yenidoğan",
  ],
  inputs,
  formulaSummary: [
    "Term eşdeğeri = 40 hafta (280 gün); term sınırı = 37 hafta (259 gün).",
    "Prematürite eksiği (gün): GH < 37 hafta ise maks(0, 280 − (GH × 7 + GG)); GH ≥ 37 hafta ise 0 gün.",
    "Düzeltilmiş yaş (gün) = Kronolojik yaş (gün) − Prematürite eksiği (gün).",
    "Postmenstrüel yaş (PMY, gün) = Doğum gebelik yaşı (gün) + Kronolojik yaş (gün).",
  ],
  validityAndLimits: [
    "37 hafta 0 gün ve üzeri doğumlar term kabul edilir; AAP perinatal terminoloji kılavuzuna göre yaş düzeltmesi yapılmaz.",
    "Düzeltilmiş yaş 40 haftalık term eşdeğeri öncesinde (< 0 gün) negatif çıkar; bu dönemde büyüme/gelişim değerlendirmesinde Postmenstrüel Yaş (PMY) kullanılmalıdır.",
    "Klinik pratikte düzeltilmiş yaş genellikle 24 aya (2 yaşa) kadar kullanılır; sonrasında kronolojik yaş esas alınır.",
    "Rutin çocukluk çağı aşılama takviminde düzeltilmiş yaş değil, kronolojik (takvim) yaş uygulanır.",
  ],
  references: [
    {
      citation:
        "Engle WA; American Academy of Pediatrics Committee on Fetus and Newborn. Age terminology during the perinatal period. Pediatrics. 2004;114(5):1362–1364.",
      year: 2004,
      doi: "10.1542/peds.2004-1915",
      pmid: "15520122",
    },
  ],
  validate: (raw) =>
    validateInputs(inputs, raw, (canonical) => {
      const birth = canonical.birthDate as string;
      const evalDate = canonical.evaluationDate as string;
      const days = diffDaysUtc(birth, evalDate);
      if (days === null) {
        return { fieldErrors: { evaluationDate: "Tarih farkı hesaplanamadı." } };
      }
      if (days < 0) {
        return { fieldErrors: { evaluationDate: "Değerlendirme tarihi doğum tarihinden önce olamaz." } };
      }
      if (days > MAX_CHRONOLOGICAL_DAYS) {
        return { fieldErrors: { evaluationDate: "Kronolojik yaş en fazla 18 yıl (6.575 gün) olabilir." } };
      }
      return null;
    }),
  compute: (canonical) => {
    const gestationalWeeks = canonical.gestationalWeeks as number;
    const gestationalDays = (canonical.gestationalDays as number | null) ?? 0;
    const birthDate = canonical.birthDate as string;
    const evaluationDate = canonical.evaluationDate as string;
    const chronologicalDays = diffDaysUtc(birthDate, evaluationDate) ?? 0;

    const res = calculateCorrectedAge({
      gestationalWeeks,
      gestationalDays,
      chronologicalDays,
    });

    const correctedPrimary =
      res.correctedDays < 0
        ? `Term eşdeğerine ${Math.abs(res.correctedDays)} gün kaldı`
        : res.correctedDays >= 30
          ? formatMonthsAndDays(res.correctedDays)
          : formatWeeksAndDays(res.correctedDays);

    const correctedSublabel =
      res.correctedDays < 0
        ? `${formatWeeksAndDays(Math.abs(res.correctedDays))} kaldı (PMY esas alınır)`
        : `${formatWeeksAndDays(res.correctedDays)} (${res.correctedDays} gün)`;

    const chronoPrimary =
      chronologicalDays >= 30 ? formatMonthsAndDays(chronologicalDays) : formatWeeksAndDays(chronologicalDays);
    const chronoSublabel = `${formatWeeksAndDays(chronologicalDays)} (${chronologicalDays} gün)`;

    const pmaWeeks = Math.floor(res.postmenstrualDays / 7);
    const pmaRemDays = res.postmenstrualDays % 7;
    const pmaLabel = `${pmaWeeks} hafta ${pmaRemDays} gün`;
    const pmaGa = formatGaNotation(res.postmenstrualDays);

    const deficitText = formatWeeksAndDays(res.prematurityDeficitDays);

    const warnings: ClinicalWarning[] = [];
    if (res.isTerm) {
      warnings.push({
        id: "corrected_age_term",
        severity: "warning",
        title: "Term doğum (GH ≥ 37 hafta)",
        message:
          "37 hafta ve üzeri doğumlar term kabul edilir; AAP kılavuzuna göre yaş düzeltmesi uygulanmaz (prematürite eksiği 0 gün).",
      });
    }
    if (res.correctedDays < 0) {
      warnings.push({
        id: "corrected_age_preterm_pma",
        severity: "info",
        title: "Term eşdeğerine henüz ulaşılmadı",
        message:
          "Bebek henüz 40 haftalık term eşdeğerine ulaşmamıştır; büyüme ve gelişim değerlendirmesinde Postmenstrüel Yaş (PMY) kullanılmalıdır.",
      });
    }
    if (res.correctedDays > 730) {
      warnings.push({
        id: "corrected_age_over_24m",
        severity: "info",
        title: "24 ay sonrası değerlendirme",
        message:
          "Düzeltilmiş yaş klinik pratikte genellikle 24 aya (2 yaşa) kadar kullanılır; 24 ay sonrasında kronolojik yaş esas alınır.",
      });
    }

    const summaryCorrectedPart =
      res.correctedDays < 0
        ? `Term'e ${Math.abs(res.correctedDays)} gün var`
        : res.correctedDays >= 30
          ? `${formatWeeksAndDays(res.correctedDays)} (${formatMonthsAndDays(res.correctedDays)})`
          : formatWeeksAndDays(res.correctedDays);

    return {
      metrics: [
        {
          id: "correctedAge",
          label: "Düzeltilmiş Yaş",
          valueText: correctedPrimary,
          sublabel: correctedSublabel,
          primary: true,
          tone: res.correctedDays < 0 ? "info" : "success",
          copyText: correctedPrimary,
        },
        {
          id: "chronologicalAge",
          label: "Kronolojik (Takvim) Yaş",
          valueText: chronoPrimary,
          sublabel: chronoSublabel,
          primary: true,
          copyText: chronoPrimary,
        },
        {
          id: "pma",
          label: "Postmenstrüel Yaş (PMY)",
          valueText: pmaLabel,
          sublabel: `${pmaGa} (${res.postmenstrualDays} gün)`,
          copyText: `${pmaLabel} (PMY ${pmaGa})`,
        },
        {
          id: "deficit",
          label: "Prematürite Eksiği",
          valueText: deficitText,
          sublabel: `${res.prematurityDeficitDays} gün`,
          copyText: deficitText,
        },
      ],
      tables: [
        {
          caption: "Yaş bileşenleri karşılaştırması",
          columns: ["Parametre", "Hafta / Ay", "Toplam gün"],
          rows: [
            ["Doğum gebelik yaşı", `${gestationalWeeks}+${gestationalDays}`, `${res.gestationalAgeDays} gün`],
            ["Kronolojik yaş", formatWeeksAndDays(chronologicalDays), `${chronologicalDays} gün`],
            ["Prematürite eksiği", deficitText, `${res.prematurityDeficitDays} gün`],
            [
              "Düzeltilmiş yaş",
              res.correctedDays < 0
                ? `−${formatWeeksAndDays(Math.abs(res.correctedDays))}`
                : formatWeeksAndDays(res.correctedDays),
              `${res.correctedDays} gün`,
            ],
            ["Postmenstrüel yaş (PMY)", pmaGa, `${res.postmenstrualDays} gün`],
          ],
        },
      ],
      warnings,
      steps: [
        {
          label: "Adım 1 — Doğum Gebelik Yaşı (gün)",
          expression: `(${gestationalWeeks} × 7) + ${gestationalDays}`,
          resultText: `${res.gestationalAgeDays} gün`,
        },
        {
          label: "Adım 2 — Prematürite Eksiği",
          expression: res.isTerm
            ? `GH ${gestationalWeeks}+${gestationalDays} ≥ 37+0 (term) → 0`
            : `${TERM_EQUIVALENT_DAYS} − ${res.gestationalAgeDays}`,
          resultText: `${res.prematurityDeficitDays} gün (${deficitText})`,
        },
        {
          label: "Adım 3 — Kronolojik ve Düzeltilmiş Yaş",
          expression: `${chronologicalDays} − ${res.prematurityDeficitDays}`,
          resultText: `${res.correctedDays} gün (${correctedPrimary})`,
        },
        {
          label: "Adım 4 — Postmenstrüel Yaş (PMY)",
          expression: `${res.gestationalAgeDays} + ${chronologicalDays}`,
          resultText: `${res.postmenstrualDays} gün (${pmaGa})`,
        },
      ],
      summaryLine: `Düzeltilmiş yaş (GH ${gestationalWeeks}+${gestationalDays}, Kronolojik ${formatWeeksAndDays(chronologicalDays)}): ${summaryCorrectedPart} (PMY ${pmaGa})`,
    };
  },
};
