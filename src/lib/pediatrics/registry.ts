import { resolveCalculatorId } from "@shared/constants";
import { bloodGasAnalysisTool } from "./tools/bloodGasAnalysis";
import { fluidCalculatorTool } from "./tools/fluidCalculator";
import { fluidCheckTool } from "./tools/fluidCheck";
import { immunoglobulinsTool } from "./tools/immunoglobulins";
import { ivMaintenanceFluidTool } from "./tools/ivMaintenanceFluid";
import { lymphocyteSubsetsTool } from "./tools/lymphocyteSubsets";
import { pediatricBpTool } from "./tools/pediatricBp";
import { pediatricBsaTool } from "./tools/pediatricBsa";
import { pediatricCbcTool } from "./tools/pediatricCbc";
import { pediatricEgfrTool } from "./tools/pediatricEgfr";
import { pediatricGcsTool } from "./tools/pediatricGcs";
import { pediatricReticulocyteTool } from "./tools/pediatricReticulocyte";
import { vitalSignsTool } from "./tools/vitalSigns";
import { wbcCounterTool } from "./tools/wbcCounter";
import { westleyCroupTool } from "./tools/westleyCroup";
import {
  PEDIATRIC_CALCULATOR_IDS,
  type CalculatorCategory,
  type CalculatorDefinition,
  type CalculatorResult,
  type PediatricCalculatorId,
  type RawInputValues,
} from "./types";
import { localTodayIso, normalizeTrSearch } from "./units";

const TOOLS: Record<PediatricCalculatorId, CalculatorDefinition> = {
  pediatric_bsa: pediatricBsaTool,
  vital_signs: vitalSignsTool,
  pediatric_cbc: pediatricCbcTool,
  pediatric_reticulocyte: pediatricReticulocyteTool,
  wbc_counter: wbcCounterTool,
  blood_gas_analysis: bloodGasAnalysisTool,
  iv_maintenance_fluid: ivMaintenanceFluidTool,
  fluid_check: fluidCheckTool,
  fluid_calculator: fluidCalculatorTool,
  pediatric_egfr: pediatricEgfrTool,
  pediatric_bp: pediatricBpTool,
  pediatric_gcs: pediatricGcsTool,
  westley_croup: westleyCroupTool,
  immunoglobulins: immunoglobulinsTool,
  lymphocyte_subsets: lymphocyteSubsetsTool,
};

/** Aktif pediatri hesaplayıcı kataloğu (`PEDIATRIC_CALCULATOR_IDS` sırasıyla). */
export const PEDIATRIC_CALCULATORS: readonly CalculatorDefinition[] = PEDIATRIC_CALCULATOR_IDS.map((id) => TOOLS[id]);

export const PEDIATRIC_CALCULATORS_BY_ID: ReadonlyMap<PediatricCalculatorId, CalculatorDefinition> = new Map(
  PEDIATRIC_CALCULATORS.map((tool) => [tool.id, tool])
);

export function getCalculatorById(id: string): CalculatorDefinition | undefined {
  return PEDIATRIC_CALCULATORS_BY_ID.get(id as PediatricCalculatorId);
}

/** Aktif veya birleştirilmiş eski bir kimliği (örn. `bsa_haycock`, `ckid_u25_egfr`) güncel araca çözer. */
export function resolveCalculatorTool(id: string): CalculatorDefinition | undefined {
  const canonicalId = resolveCalculatorId(id);
  return canonicalId ? PEDIATRIC_CALCULATORS_BY_ID.get(canonicalId) : undefined;
}

/**
 * Türkçe harf ve aksan duyarsız katalog süzgeci (arama terimi + kategori çipi).
 */
export function filterCalculators(query: string, category: CalculatorCategory | "all" = "all"): CalculatorDefinition[] {
  const term = normalizeTrSearch(query);
  return PEDIATRIC_CALCULATORS.filter((tool) => {
    if (category !== "all" && tool.category !== category) return false;
    if (!term) return true;
    const haystack = normalizeTrSearch(
      [tool.code, tool.title, tool.shortTitle, tool.categoryLabel, tool.summary, ...tool.keywords].join(" ")
    );
    return haystack.includes(term);
  });
}

/**
 * HBYS / epikriz kopyalama metni: ana özet satırı + kopyalamaya dahil kritik/önemli uyarılar.
 */
export function formatClinicalCopySummary(result: CalculatorResult): string {
  const copyWarnings = result.warnings.filter((w) => w.includeInCopy).map((w) => `[UYARI: ${w.title} — ${w.message}]`);
  return copyWarnings.length > 0 ? `${result.summaryLine}\n${copyWarnings.join("\n")}` : result.summaryLine;
}

/**
 * Bir araç seçildiğinde veya "Girdileri temizle" tıklandığında tam sıfırlanmış RAM başlangıç durumu üretir.
 * İsteğe bağlı `initialOverrides` ile eski URL takma adlarından (ör. `?tool=bsa_haycock`) başlangıç yöntemi seçilebilir.
 */
export function createInitialRawInputs(
  tool: CalculatorDefinition,
  todayIso: string = localTodayIso(),
  initialOverrides?: Partial<Record<string, string>>
): RawInputValues {
  const raw: RawInputValues = {};
  for (const field of tool.inputs) {
    const override = initialOverrides?.[field.id];
    if (field.kind === "number") {
      raw[field.id] = {
        raw: override ?? field.defaultValue ?? "",
        ...(field.units && field.units.length > 0 ? { unitId: field.defaultUnitId ?? field.units[0].id } : {}),
      };
    } else if (field.kind === "select" || field.kind === "segmented") {
      raw[field.id] = { raw: override ?? field.defaultValue ?? "" };
    } else if (field.kind === "date") {
      raw[field.id] = { raw: override ?? (field.defaultToday ? todayIso : "") };
    }
  }
  return raw;
}
