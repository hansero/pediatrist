import { CALCULATOR_CODES } from "@shared/constants";
import { calculateWestleyCroup } from "../formulas/scores";
import type { CalculatorDefinition, ClinicalWarning } from "../types";
import { validateInputs } from "../validate";

const inputs: CalculatorDefinition["inputs"] = [
  {
    kind: "segmented",
    id: "stridor",
    label: "İnspiratuvar stridor",
    required: true,
    options: [
      { value: "0", label: "0 — Yok" },
      { value: "1", label: "1 — Yalnızca ajitasyonla" },
      { value: "2", label: "2 — İstirahatte duyulur (steteskopsuz)" },
    ],
  },
  {
    kind: "segmented",
    id: "retractions",
    label: "Göğüs duvarı çekilmesi",
    required: true,
    options: [
      { value: "0", label: "0 — Yok" },
      { value: "1", label: "1 — Hafif" },
      { value: "2", label: "2 — Orta" },
      { value: "3", label: "3 — Ağır" },
    ],
  },
  {
    kind: "segmented",
    id: "airEntry",
    label: "Hava girişi",
    required: true,
    options: [
      { value: "0", label: "0 — Normal" },
      { value: "1", label: "1 — Azalmış" },
      { value: "2", label: "2 — Belirgin azalmış" },
    ],
  },
  {
    kind: "segmented",
    id: "cyanosis",
    label: "Siyanoz",
    required: true,
    options: [
      { value: "0", label: "0 — Yok" },
      { value: "4", label: "4 — Ajitasyonla" },
      { value: "5", label: "5 — İstirahatte" },
    ],
  },
  {
    kind: "segmented",
    id: "consciousness",
    label: "Bilinç düzeyi",
    required: true,
    options: [
      { value: "0", label: "0 — Normal (uyku dahil)" },
      { value: "5", label: "5 — Oryantasyon bozukluğu / letarji" },
    ],
  },
];

export const westleyCroupTool: CalculatorDefinition = {
  id: "westley_croup",
  code: CALCULATOR_CODES.westley_croup,
  title: "Westley Krup Skoru",
  shortTitle: "Westley Krup Skoru",
  category: "emergency_scores",
  categoryLabel: "Acil ve Skorlar",
  summary: "Akut laringotrakeobronşitte (krup) 5 klinik bulgu üzerinden 0–17 puanlık şiddet değerlendirmesi.",
  keywords: ["westley", "krup", "croup", "stridor", "laringotrakeobronşit", "solunum", "epiglottit"],
  inputs,
  formulaSummary: [
    "Westley Skoru = Stridor (0–2) + Çekilme (0–3) + Hava girişi (0–2) + Siyanoz (0/4/5) + Bilinç (0/5) ∈ [0, 17]",
    "Şiddet aralıkları (Johnson, 2014): 0–2 Hafif · 3–5 Orta · 6–11 Ağır · 12–17 Solunum yetmezliği tehdidi",
    "Güvenlik kuralı: Toplam skordan bağımsız olarak siyanoz (> 0) veya bilinç değişikliği (> 0) varlığı doğrudan kritik kırmızı uyarı tetikler.",
  ],
  validityAndLimits: [
    "Stridor = 2 puanı hastaya steteskop yaklaştırmadan, istirahatte çıplak kulakla duyulan inspiratuvar stridoru ifade eder.",
    "Atipik bulgularda (yüksek ateş, salya akması, toksik görünüm, hızlı kötüleşme veya ani başlangıç) epiglottit, bakteriyel trakeit ve yabancı cisim aspirasyonu ayırıcı tanısı mutlaka düşünülmelidir.",
    "Şüpheli olgularda çocuğu ajite edecek girişimlerden (zorla yatırma, orofarenksi abeslang ile muayene) kaçınılmalıdır; ajitasyon hava yolu obstrüksiyonunu ağırlaştırabilir.",
  ],
  references: [
    {
      citation:
        "Westley, C. R., Cotton, E. K., & Brooks, J. G. (1978). Nebulized racemic epinephrine by IPPB for the treatment of croup: A double-blind study. American Journal of Diseases of Children, 132(5), 484–487.",
      year: 1978,
      doi: "10.1001/archpedi.1978.02120300044008",
      pmid: "347921",
    },
    {
      citation:
        "Bjornson, C. L., & Johnson, D. W. (2013). Croup in children. Canadian Medical Association Journal, 185(15), 1317–1323.",
      year: 2013,
      doi: "10.1503/cmaj.121645",
      pmid: "23939212",
      url: "https://pmc.ncbi.nlm.nih.gov/articles/PMC3796596/",
      urlLabel: "PMC Tam Metin (Açık Erişim)",
      accessedDate: "20.12.2026",
    },
    {
      citation: "Johnson, D. W. (2014). Croup. BMJ Clinical Evidence, 2014, Article 0321.",
      year: 2014,
      pmid: "25263284",
      url: "https://pmc.ncbi.nlm.nih.gov/articles/PMC4178284/",
      urlLabel: "PMC Tam Metin — Westley Tablosu",
      accessedDate: "20.12.2026",
    },
  ],
  validate: (raw) => validateInputs(inputs, raw),
  compute: (canonical) => {
    const stridor = Number(canonical.stridor);
    const retractions = Number(canonical.retractions);
    const airEntry = Number(canonical.airEntry);
    const cyanosis = Number(canonical.cyanosis);
    const consciousness = Number(canonical.consciousness);

    const res = calculateWestleyCroup({ stridor, retractions, airEntry, cyanosis, consciousness });

    const warnings: ClinicalWarning[] = [];
    // K-E3: Siyanoz veya bilinç değişikliği toplam skordan bağımsız kritik kırmızı uyarı tetikler.
    if (res.hasRedFlag) {
      warnings.push({
        id: "westley_red_flag",
        severity: "critical",
        title: "Siyanoz veya bilinç değişikliği mevcut!",
        message:
          "Solunum yorgunluğu nedeniyle stridor/çekilme azalmış olsa bile acil hava yolu değerlendirmesi, oksijen desteği ve nebülize epinefrin gerekir.",
        includeInCopy: true,
      });
    }

    if (res.total >= 12) {
      warnings.push({
        id: "westley_impending_failure",
        severity: "critical",
        title: "Westley ≥ 12 — Solunum yetmezliği tehdidi",
        message:
          "Acil yoğun bakım/hava yolu ekibi desteği, nebülize epinefrin ve sistemik kortikosteroid açısından acil müdahale gerekir.",
        includeInCopy: true,
      });
    } else if (res.total >= 6) {
      warnings.push({
        id: "westley_severe",
        severity: "critical",
        title: "Ağır krup (Westley 6–11)",
        message:
          "Yakın monitörizasyon, nebülize epinefrin ve parenteral/oral deksametazon açısından acil klinik değerlendirme gerekir.",
        includeInCopy: true,
      });
    } else if (res.total >= 3 && !res.hasRedFlag) {
      warnings.push({
        id: "westley_moderate",
        severity: "warning",
        title: "Orta krup (Westley 3–5)",
        message: "Kortikosteroid tedavisi ve klinik gözlem (yanıta göre nebülize epinefrin) açısından değerlendirin.",
      });
    }

    return {
      metrics: [
        {
          id: "westleyTotal",
          label: "Westley Krup Skoru",
          valueText: `${res.total} / 17`,
          sublabel: res.label,
          primary: true,
          tone: res.tone,
        },
        {
          id: "westleySeverity",
          label: "Klinik Şiddet",
          valueText: res.hasRedFlag && res.total < 6 ? `${res.label} (Kırmızı bayrak)` : res.label,
          tone: res.tone,
        },
      ],
      sourceNote: "Kaynak: Westley ve ark. (1978) · Johnson (2014)",
      tables: [
        {
          caption: "Westley bileşen puanları",
          columns: ["Bileşen", "Puan"],
          rows: [
            ["İnspiratuvar stridor", String(stridor)],
            ["Göğüs duvarı çekilmesi", String(retractions)],
            ["Hava girişi", String(airEntry)],
            ["Siyanoz", String(cyanosis)],
            ["Bilinç düzeyi", String(consciousness)],
          ],
        },
      ],
      visuals: [
        {
          kind: "gauge",
          title: "Westley krup şiddet skalası (0–17)",
          min: 0,
          max: 17,
          value: res.total,
          valueLabel: `${res.total} / 17 (${res.shortLabel})`,
          bands: [
            { from: 0, to: 2, label: "Hafif (0–2)", tone: "success" },
            { from: 2, to: 5, label: "Orta (3–5)", tone: "warning" },
            { from: 5, to: 11, label: "Ağır (6–11)", tone: "critical" },
            { from: 11, to: 17, label: "Yetmezlik tehdidi (12–17)", tone: "critical" },
          ],
          note: "Yüksek skor daha ağır üst hava yolu obstrüksiyonunu gösterir.",
        },
      ],
      warnings,
      steps: [
        {
          label: "Adım 1 — Üst Hava Yolu ve Solunum Çabası",
          expression: `Stridor (${stridor}) + Çekilme (${retractions}) + Hava girişi (${airEntry})`,
          resultText: `${stridor + retractions + airEntry} puan`,
        },
        {
          label: "Adım 2 — Hipoksemi / Bilinç Bulguları",
          expression: `Siyanoz (${cyanosis}) + Bilinç (${consciousness})`,
          resultText: `${cyanosis + consciousness} puan`,
        },
        {
          label: "Adım 3 — Toplam Westley Skoru",
          expression: `${stridor} + ${retractions} + ${airEntry} + ${cyanosis} + ${consciousness}`,
          resultText: `${res.total} / 17 (${res.label})`,
        },
      ],
      summaryLine: `Westley Krup Skoru: ${res.total}/17 (${res.label} — Stridor: ${stridor}, Çekilme: ${retractions}, Hava: ${airEntry}, Siyanoz: ${cyanosis}, Bilinç: ${consciousness})`,
    };
  },
};
