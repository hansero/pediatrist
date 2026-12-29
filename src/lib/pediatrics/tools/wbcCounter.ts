import { CALCULATOR_CODES } from "@shared/constants";
import {
  WBC_CELL_IDS,
  WBC_CELL_META,
  evaluateWbcCounter,
  sanitizeOtherCellLabel,
  type WbcCellId,
  type WbcCounts,
  type WbcNrbcMode,
} from "../formulas/wbcCounter";
import type {
  CalculationStep,
  CalculatorDefinition,
  ClinicalWarning,
  InputFieldDef,
  OutputMetric,
  OutputTable,
  OutputVisual,
  UnitOption,
} from "../types";
import { formatTrClean, formatTrFixed } from "../units";
import { validateInputs } from "../validate";

const WBC_UNITS: UnitOption[] = [
  { id: "per_ul", label: "/µL", toCanonical: (v) => v, fromCanonical: (v) => v },
  { id: "e9_l", label: "10⁹/L", toCanonical: (v) => v * 1000, fromCanonical: (v) => v / 1000 },
];

const countFields: InputFieldDef[] = WBC_CELL_IDS.map((id) => ({
  kind: "number",
  id,
  label: WBC_CELL_META[id].fullLabel,
  required: true,
  canonicalUnit: "hücre",
  defaultValue: "0",
  hardMin: 0,
  hardMax: 9999,
  integerOnly: true,
}));

const inputs: InputFieldDef[] = [
  ...countFields,
  {
    kind: "segmented",
    id: "nrbcMode",
    label: "nRBC sayım modu",
    required: true,
    defaultValue: "excluded",
    options: [
      { value: "excluded", label: "nRBC Hariç (Standart Pediatrik)" },
      { value: "included", label: "nRBC Toplama Dahil" },
    ],
  },
  {
    kind: "number",
    id: "wbc",
    label: "Toplam Lökosit (WBC)",
    required: false,
    placeholder: "ör. 12500",
    hint: "İsteğe bağlı: mutlak hücre sayıları (/µL ve 10⁹/L) ile ANC hesabı için girin.",
    canonicalUnit: "/µL",
    units: WBC_UNITS,
    defaultUnitId: "per_ul",
    hardMin: 0,
    exclusiveMin: true,
    hardMax: 2_000_000,
  },
];

function formatInt(n: number): string {
  return formatTrFixed(Math.floor(n), 0);
}

export const wbcCounterTool: CalculatorDefinition = {
  id: "wbc_counter",
  code: CALCULATOR_CODES.wbc_counter,
  title: "Periferik Yayma — Lökosit Formül Sayacı (WBC Counter)",
  shortTitle: "WBC Sayacı (Yayma)",
  category: "anthropometry",
  categoryLabel: "Genel",
  summary:
    "Mikroskop başında dokunmatik ve Numpad (1–9) destekli periferik yayma lökosit formül sayacı; oran (%), mutlak sayı (/µL, 10⁹/L), ANC, I/T oranı ve nRBC düzeltilmiş WBC hesabı.",
  keywords: [
    "wbc",
    "wbc counter",
    "lökosit",
    "yayma",
    "periferik yayma",
    "formül",
    "diferansiyel",
    "sayaç",
    "nötrofil",
    "çomak",
    "stab",
    "parçalı",
    "seg",
    "lenfosit",
    "monosit",
    "eozinofil",
    "bazofil",
    "nrbc",
    "normoblast",
    "düzeltilmiş wbc",
    "anc",
    "sola kayma",
    "blast",
  ],
  inputMode: "wbc_counter",
  inputs,
  formulaSummary: [
    "Pediatrik standart mod (nRBC Hariç — CLSI H20-A2): Lökosit paydası (N) yalnızca 8 lökosit kategorisinin (Çomak, Parçalı, Lenfosit, Bazofil, Eozinofil, Monosit, Diğer 1, Diğer 2) toplamıdır; nRBC ayrı olarak 100 lökosit başına (nRBC / 100 WBC) raporlanır.",
    "Düzeltilmiş WBC (nRBC > 0 iken): Düzeltilmiş WBC = Ham WBC × [100 / (100 + nRBC/100 WBC)] = Ham WBC × [Lökosit Sayımı / (Lökosit Sayımı + nRBC)].",
    "Alternatif mod (nRBC Toplama Dahil): nRBC dahil tüm 9 hücre tek paydada toplanır; her hücrenin yüzdesi (sayı / toplam × 100) biçiminde hesaplanır.",
    "Mutlak hücre sayıları (/µL): Her hücre tipi için (Düzeltilmiş WBC × Oran) tam sayıya aşağı yuvarlanır; 10⁹/L değeri (/µL ÷ 1.000) olarak sunulur.",
    "Klinik indeksler: Mutlak Nötrofil Sayısı (ANC) = Mutlak Parçalı + Mutlak Çomak; İmmatür/Total Nötrofil (I/T) Oranı = Çomak / (Çomak + Parçalı).",
  ],
  validityAndLimits: [
    "Standart manuel periferik yayma lökosit formülü için en az 100 hücre (belirgin lökositozda veya kesinlik gerektiğinde 200 hücre) sayılması önerilir; düşük sayımlarda Rümke binom güven aralıkları belirgin şekilde genişler.",
    "Otomatik hematoloji analizörleri çekirdekli eritrositleri (nRBC) lökosit kanalında sayabilir; nRBC ≥ 5 / 100 WBC durumunda düzeltilmiş WBC değerinin kullanılması ve yerel laboratuvar cihazının otomatik nRBC düzeltmesi yapıp yapmadığının doğrulanması gerekir.",
    "Mutlak sayılar tam sayıya aşağı yuvarlandığından tek tek hücre mutlak sayılarının toplamı toplam WBC değerinden birkaç hücre/µL düşük kalabilir.",
    "I/T ≥ 0,20 sola kayma eşiği klasik olarak yenidoğan sepsisi taramasından türetilmiştir; büyük çocuklarda özgüllüğü düşüktür. Hesap yalnızca Çomak / (Çomak + Parçalı) üzerinden yapılır ve Diğer 1/2 alanlarına girilen miyelosit/metamiyelosit/promiyelosit gibi immatür miyeloid öncülleri kapsamaz.",
    "Bu araç yalnızca geçici bellek (RAM) üzerinde çalışır; hasta kimliği, protokol numarası veya sayım geçmişi hiçbir depolama alanına kaydedilmez.",
  ],
  references: [
    {
      citation:
        "Clinical and Laboratory Standards Institute (CLSI). (2007). Reference Leukocyte (WBC) Differential Count (Proportional) and Evaluation of Instrumental Methods; Approved Standard—Second Edition (CLSI document H20-A2). Wayne, PA: CLSI.",
      year: 2007,
    },
    {
      citation:
        "Bain, B. J. (2021). Blood Cells: A Practical Guide (6th ed.). Wiley-Blackwell. (Manual differential counts, nRBC correction, and neutrophil left shift assessment).",
      year: 2021,
    },
    {
      citation:
        "Rümke, C. L. (1979). The statistically expected variability in differential leukocyte counting. In J. A. Koepke (Ed.), Differential Leukocyte Counting (pp. 39–45). College of American Pathologists.",
      year: 1979,
    },
    {
      citation:
        "Orkin, S. H., Fisher, D. E., Ginsburg, D., Look, A. T., Lux, S. E., & Nathan, D. G. (2015). Nathan and Oski's Hematology and Oncology of Infancy and Childhood (8th ed.). Elsevier.",
      year: 2015,
    },
    {
      citation:
        "Chabot-Richards, D. S., Zhang, Q. Y., & George, T. I. (2023). Automated hematology & peripheral blood smear review. In N. Rifai (Ed.), Tietz Textbook of Laboratory Medicine (7th ed.). Elsevier.",
      year: 2023,
    },
  ],
  validate: (raw) =>
    validateInputs(inputs, raw, (canonical, rawValues) => {
      const nrbcMode = (canonical.nrbcMode as WbcNrbcMode | null) ?? "excluded";
      let wbcCounted = 0;
      for (const id of WBC_CELL_IDS) {
        const count = Number(canonical[id] ?? 0);
        if (id !== "nrbc") wbcCounted += count;
      }
      const nrbcCounted = Number(canonical.nrbc ?? 0);

      canonical.other1Label = sanitizeOtherCellLabel(rawValues.other1Label?.raw, WBC_CELL_META.other1.fullLabel);
      canonical.other2Label = sanitizeOtherCellLabel(rawValues.other2Label?.raw, WBC_CELL_META.other2.fullLabel);

      if (wbcCounted + nrbcCounted === 0) {
        return {
          incomplete:
            "Hücre sayımına başlamak için soldaki hücre düğmelerine dokunun veya klavye Numpad (1–9) tuşlarını kullanın.",
        };
      }
      if (nrbcMode === "excluded" && wbcCounted === 0 && nrbcCounted > 0) {
        return {
          incomplete:
            "nRBC Hariç modunda oran hesabı için en az 1 lökosit sayın veya 'nRBC Toplama Dahil' moduna geçin.",
        };
      }
      return null;
    }),
  compute: (canonical) => {
    const counts = {} as WbcCounts;
    for (const id of WBC_CELL_IDS) {
      counts[id] = Number(canonical[id] ?? 0);
    }
    const nrbcMode = (canonical.nrbcMode as WbcNrbcMode) ?? "excluded";
    const wbcPerUl = (canonical.wbc as number | null) ?? null;
    const other1Label = (canonical.other1Label as string | null) ?? WBC_CELL_META.other1.fullLabel;
    const other2Label = (canonical.other2Label as string | null) ?? WBC_CELL_META.other2.fullLabel;

    const ev = evaluateWbcCounter({ counts, nrbcMode, wbcPerUl, other1Label, other2Label });
    const modeTag = ev.nrbcMode === "excluded" ? "nRBC hariç" : "nRBC dahil";

    // Metrik kartları
    const metrics: OutputMetric[] = [
      {
        id: "total_count",
        label: ev.nrbcMode === "excluded" ? "Sayılan Lökosit (WBC)" : "Toplam Sayım (nRBC Dahil)",
        valueText: formatInt(ev.activeTotal),
        unit: "hücre",
        sublabel:
          ev.nrbcMode === "excluded" && ev.nrbcCounted > 0 && ev.nrbcPer100Wbc !== null
            ? `+ ${formatInt(ev.nrbcCounted)} nRBC (${formatTrFixed(ev.nrbcPer100Wbc, 1)} / 100 WBC)`
            : ev.nrbcMode === "excluded"
              ? "nRBC hariç standart payda"
              : "nRBC toplam paydaya dahil",
        primary: true,
        tone: ev.activeTotal >= 100 ? "success" : "info",
      },
      {
        id: "neutrophil_summary",
        label: ev.ancPerUl !== null ? "Mutlak Nötrofil (ANC)" : "Toplam Nötrofil (Parçalı + Çomak)",
        valueText: ev.ancPerUl !== null ? formatInt(ev.ancPerUl) : `%${formatTrFixed(ev.totalNeutrophilPct, 1)}`,
        unit: ev.ancPerUl !== null ? "/µL" : undefined,
        sublabel:
          ev.ancPerUl !== null
            ? `${formatTrFixed(ev.ancPerUl / 1000, 2)} ×10⁹/L · %${formatTrFixed(ev.totalNeutrophilPct, 1)} (Parçalı ${formatInt(counts.seg)} + Çomak ${formatInt(counts.stab)})`
            : `${formatInt(ev.totalNeutrophilCount)} / ${formatInt(ev.activeTotal)} hücre`,
        primary: true,
        tone: ev.flags.severeNeutropenia ? "critical" : ev.flags.moderateNeutropenia ? "warning" : undefined,
      },
    ];

    if (ev.rawWbcPerUl !== null && ev.nrbcCounted > 0 && ev.correctedWbcPerUl !== null) {
      metrics.push({
        id: "corrected_wbc",
        label: "Düzeltilmiş WBC",
        valueText: formatInt(ev.correctedWbcPerUl),
        unit: "/µL",
        sublabel: `Ham WBC: ${formatInt(ev.rawWbcPerUl)} /µL (${formatTrFixed(ev.correctedWbcPerUl / 1000, 2)} ×10⁹/L)`,
        tone: ev.flags.significantNrbc ? "warning" : "info",
      });
    }

    if (ev.itRatio !== null && counts.stab > 0) {
      metrics.push({
        id: "it_ratio",
        label: "I/T Oranı (Çomak / Toplam Nötr.)",
        valueText: formatTrFixed(ev.itRatio, 2),
        sublabel:
          ev.itRatio >= 0.2
            ? "≥ 0,20 — Sola kayma eşiği üzerinde (özellikle yenidoğan sepsisinde anlamlı; Diğer immatür öncüller hariç)"
            : "< 0,20 — Sola kayma eşiği altında (yalnız çomak; Diğer immatür öncüller hariç)",
        tone: ev.itRatio >= 0.2 ? "warning" : undefined,
      });
    }

    // Donut görsel (paydadaki > 0 hücreler)
    const chartRows = ev.rows.filter((r) => r.count > 0 && r.ratioPct !== null);
    const visuals: OutputVisual[] =
      chartRows.length > 0
        ? [
            {
              kind: "donut",
              title: `Lökosit Formül Dağılımı (${modeTag})`,
              centerLabel: formatInt(ev.activeTotal),
              centerSublabel: ev.nrbcMode === "excluded" ? "WBC" : "hücre",
              slices: chartRows.map((r) => ({
                id: r.id,
                label: r.shortLabel,
                value: r.count,
                pct: r.ratioPct!,
                color: r.color,
                detailText: `${r.shortLabel}: %${formatTrFixed(r.ratioPct!, 1)} (${formatInt(r.count)})`,
              })),
              note:
                ev.nrbcMode === "excluded" && ev.nrbcCounted > 0 && ev.nrbcPer100Wbc !== null
                  ? `nRBC payda dışında tutulmuştur: ${formatInt(ev.nrbcCounted)} hücre (${formatTrFixed(ev.nrbcPer100Wbc, 1)} / 100 WBC).`
                  : undefined,
            },
          ]
        : [];

    // Formül tablosu
    const hasWbc = ev.rawWbcPerUl !== null;
    const tableColumns = hasWbc
      ? ["Hücre", "Sayı", "Oran (%)", "Mutlak (/µL)", "Mutlak (10⁹/L)"]
      : ["Hücre", "Sayı", "Oran (%)"];

    const tableRows: string[][] = ev.rows.map((r) => {
      const ratioText =
        r.ratioPct !== null
          ? `%${formatTrFixed(r.ratioPct, 1)}`
          : ev.nrbcPer100Wbc !== null
            ? `${formatTrFixed(ev.nrbcPer100Wbc, 1)} / 100 WBC`
            : "—";
      if (!hasWbc) {
        return [r.displayLabel, formatInt(r.count), ratioText];
      }
      return [
        r.displayLabel,
        formatInt(r.count),
        ratioText,
        r.absPerUl !== null ? formatInt(r.absPerUl) : "—",
        r.absE9L !== null ? formatTrFixed(r.absE9L, 2) : "—",
      ];
    });

    const highlightRows: number[] = [];
    // Özet satırları
    const totalNeutRowIdx = tableRows.length;
    highlightRows.push(totalNeutRowIdx);
    if (!hasWbc) {
      tableRows.push([
        "Toplam Nötrofil (Parçalı + Çomak)",
        formatInt(ev.totalNeutrophilCount),
        `%${formatTrFixed(ev.totalNeutrophilPct, 1)}`,
      ]);
      tableRows.push([
        ev.nrbcMode === "excluded" ? "Toplam Sayılan Lökosit (Payda)" : "Toplam Sayılan Hücre (Payda)",
        formatInt(ev.activeTotal),
        "%100,0",
      ]);
    } else {
      tableRows.push([
        "Toplam Nötrofil (ANC = Parçalı + Çomak)",
        formatInt(ev.totalNeutrophilCount),
        `%${formatTrFixed(ev.totalNeutrophilPct, 1)}`,
        ev.ancPerUl !== null ? formatInt(ev.ancPerUl) : "—",
        ev.ancPerUl !== null ? formatTrFixed(ev.ancPerUl / 1000, 2) : "—",
      ]);
      tableRows.push([
        ev.nrbcMode === "excluded" ? "Toplam Sayılan Lökosit (Payda)" : "Toplam Sayılan Hücre (Payda)",
        formatInt(ev.activeTotal),
        "%100,0",
        ev.nrbcCounted > 0 && ev.correctedWbcPerUl !== null
          ? `${formatInt(ev.correctedWbcPerUl)} (düz.)`
          : formatInt(ev.rawWbcPerUl!),
        ev.nrbcCounted > 0 && ev.correctedWbcPerUl !== null
          ? formatTrFixed(ev.correctedWbcPerUl / 1000, 2)
          : formatTrFixed(ev.rawWbcPerUl! / 1000, 2),
      ]);
    }

    const tables: OutputTable[] = [
      {
        caption: `Periferik Yayma Formül Tablosu (${modeTag}${hasWbc ? ` · Ham WBC ${formatInt(ev.rawWbcPerUl!)} /µL` : ""})`,
        columns: tableColumns,
        rows: tableRows,
        highlightRows,
      },
    ];

    // Klinik uyarılar
    const warnings: ClinicalWarning[] = [];

    if (ev.flags.lowCount) {
      warnings.push({
        id: "wbc_low_count",
        severity: "info",
        title: `Eksik sayım (N = ${formatInt(ev.activeTotal)} < 100)`,
        message:
          "Standart manuel periferik yayma formülü için en az 100 (lökositozda 200) hücre sayılması önerilir; düşük sayımda örnekleme değişkenliği yüksektir.",
      });
    }

    if (ev.flags.severeNeutropenia && ev.ancPerUl !== null) {
      warnings.push({
        id: "wbc_severe_neutropenia",
        severity: "critical",
        title: "Ağır nötropeni (ANC < 500 /µL)",
        message: `Hesaplanan mutlak nötrofil sayısı ${formatInt(ev.ancPerUl)} /µL (${formatTrFixed(ev.ancPerUl / 1000, 2)} ×10⁹/L). Ateş varlığında febril nötropeni protokolü derhal değerlendirilmelidir.`,
        includeInCopy: true,
      });
    } else if (ev.flags.moderateNeutropenia && ev.ancPerUl !== null) {
      warnings.push({
        id: "wbc_moderate_neutropenia",
        severity: "warning",
        title: "Orta nötropeni (ANC 500–999 /µL)",
        message: `Hesaplanan mutlak nötrofil sayısı ${formatInt(ev.ancPerUl)} /µL; enfeksiyon riski açısından klinik korelasyon ve izlem önerilir.`,
        includeInCopy: true,
      });
    }

    if (ev.flags.significantNrbc && ev.nrbcPer100Wbc !== null) {
      const corrMsg =
        ev.correctedWbcPerUl !== null && ev.rawWbcPerUl !== null
          ? ` Düzeltilmiş WBC: ${formatInt(ev.correctedWbcPerUl)} /µL (Ham: ${formatInt(ev.rawWbcPerUl)} /µL).`
          : "";
      warnings.push({
        id: "wbc_significant_nrbc",
        severity: "warning",
        title: `Belirgin çekirdekli eritrosit (${formatTrFixed(ev.nrbcPer100Wbc, 1)} nRBC / 100 WBC)`,
        message: `Yüksek nRBC varlığında otomatik analizör lökosit sayımını yalancı yüksek raporlayabilir.${corrMsg} Hemoliz, ağır anemi, hipoksi veya yenidoğan fizyolojisi açısından değerlendirin.`,
        includeInCopy: true,
      });
    }

    if (ev.flags.leftShift) {
      const stabPct = ev.byId.get("stab")!.ratioPct ?? 0;
      const itText = ev.itRatio !== null ? `I/T: ${formatTrFixed(ev.itRatio, 2)}` : "";
      warnings.push({
        id: "wbc_left_shift",
        severity: "warning",
        title: "Sola kayma / Bantemi bulgusu",
        message: `Çomak oranı %${formatTrFixed(stabPct, 1)}${itText ? ` (${itText})` : ""}. I/T ≥ 0,20 eşiği ağırlıklı olarak yenidoğan sepsisi taramasında anlamlıdır ve Diğer alanına girilen immatür miyeloid öncülleri kapsamaz; bakteriyel enfeksiyon veya kemik iliği yanıtı açısından klinik korelasyon önerilir.`,
        includeInCopy: true,
      });
    }

    if (ev.flags.hasOtherCells) {
      const otherSummary = [
        counts.other1 > 0 ? `${other1Label}: ${formatInt(counts.other1)}` : null,
        counts.other2 > 0 ? `${other2Label}: ${formatInt(counts.other2)}` : null,
      ]
        .filter(Boolean)
        .join(", ");
      warnings.push({
        id: "wbc_other_cells",
        severity: "info",
        title: "Diğer / Atipik hücre kaydedildi",
        message: `${otherSummary}. Blast, atipik lenfosit veya immatür miyeloid öncül şüphesi varsa morfolojik açıklama ve hematoloji konsültasyonu önerilir.`,
      });
    }

    // Canlı adım adım çözüm
    const steps: CalculationStep[] = [
      {
        label: "Adım 1 — Sayım paydası",
        expression:
          ev.nrbcMode === "excluded"
            ? `Lökositler = ${formatInt(ev.wbcCounted)} (nRBC = ${formatInt(ev.nrbcCounted)} payda dışı)`
            : `Tüm hücreler = ${formatInt(ev.wbcCounted)} lökosit + ${formatInt(ev.nrbcCounted)} nRBC`,
        resultText: `${formatInt(ev.activeTotal)} hücre`,
      },
    ];

    if (ev.nrbcCounted > 0 && ev.nrbcPer100Wbc !== null) {
      steps.push({
        label: "Adım 2 — 100 lökosit başına nRBC",
        expression: `(${formatInt(ev.nrbcCounted)} ÷ ${formatInt(ev.wbcCounted)}) × 100`,
        resultText: `${formatTrFixed(ev.nrbcPer100Wbc, 1)} nRBC / 100 WBC`,
      });
    }

    if (ev.rawWbcPerUl !== null) {
      if (ev.nrbcCounted > 0 && ev.correctedWbcPerUl !== null && ev.exactCorrectedWbcPerUl !== null) {
        steps.push({
          label: "Adım 3 — Düzeltilmiş WBC (tam sayıya aşağı yuvarlanmış)",
          expression: `floor(${formatInt(ev.rawWbcPerUl)} × ${formatInt(ev.wbcCounted)} ÷ ${formatInt(ev.totalAllCounted)}) = floor(${formatTrFixed(ev.exactCorrectedWbcPerUl, 2)})`,
          resultText: `${formatInt(ev.correctedWbcPerUl)} /µL`,
        });
      }
      if (ev.ancPerUl !== null) {
        const segAbs = ev.byId.get("seg")!.absPerUl ?? 0;
        const stabAbs = ev.byId.get("stab")!.absPerUl ?? 0;
        steps.push({
          label: "Mutlak Nötrofil Sayısı (ANC)",
          expression: `Parçalı (${formatInt(segAbs)}) + Çomak (${formatInt(stabAbs)})`,
          resultText: `${formatInt(ev.ancPerUl)} /µL (${formatTrFixed(ev.ancPerUl / 1000, 2)} ×10⁹/L)`,
        });
      }
    }

    if (ev.itRatio !== null && counts.stab > 0) {
      steps.push({
        label: "İmmatür / Total Nötrofil (I/T) Oranı",
        expression: `${formatInt(counts.stab)} ÷ (${formatInt(counts.stab)} + ${formatInt(counts.seg)})`,
        resultText: formatTrFixed(ev.itRatio, 2),
      });
    }

    // HBYS / Epikriz özeti (hasta kimliği içermez)
    const coreOrder: WbcCellId[] = ["seg", "stab", "lym", "mono", "eos", "baso", "other1", "other2"];
    const pctParts = coreOrder
      .map((id) => ev.byId.get(id)!)
      .filter((r) => r.count > 0 || ["seg", "stab", "lym", "mono", "eos", "baso"].includes(r.id))
      .map((r) => `${r.shortLabel} %${formatTrFixed(r.ratioPct ?? 0, 1)}`);

    if (ev.nrbcCounted > 0) {
      const nrbcRow = ev.byId.get("nrbc")!;
      pctParts.push(
        ev.nrbcMode === "excluded" && ev.nrbcPer100Wbc !== null
          ? `nRBC ${formatTrFixed(ev.nrbcPer100Wbc, 1)}/100 WBC`
          : `nRBC %${formatTrFixed(nrbcRow.ratioPct ?? 0, 1)}`
      );
    }

    const wbcParts: string[] = [];
    if (ev.rawWbcPerUl !== null) {
      if (ev.nrbcCounted > 0 && ev.correctedWbcPerUl !== null) {
        wbcParts.push(
          `Ham WBC: ${formatInt(ev.rawWbcPerUl)} /µL → Düzeltilmiş WBC: ${formatInt(ev.correctedWbcPerUl)} /µL`
        );
      } else {
        wbcParts.push(`WBC: ${formatInt(ev.rawWbcPerUl)} /µL`);
      }
      if (ev.ancPerUl !== null) {
        wbcParts.push(`ANC: ${formatInt(ev.ancPerUl)} /µL (${formatTrClean(ev.ancPerUl / 1000, 2)} ×10⁹/L)`);
      }
    }
    if (ev.itRatio !== null && counts.stab > 0) {
      wbcParts.push(`I/T: ${formatTrFixed(ev.itRatio, 2)}`);
    }

    const summaryLine =
      `Periferik Yayma Formülü (N=${formatInt(ev.activeTotal)}, ${modeTag}): ${pctParts.join(" · ")}` +
      (wbcParts.length > 0 ? ` | ${wbcParts.join(" · ")}` : "");

    return {
      metrics,
      visuals,
      tables,
      warnings,
      steps,
      summaryLine,
      sourceNote:
        "Oranlar (%) aktif paydaya göre 1 ondalıkla; mutlak hücre sayıları (/µL) tam sayıya aşağı yuvarlanarak hesaplanır.",
    };
  },
};
