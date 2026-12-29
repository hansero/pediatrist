import { bloodGasAnalysisTool } from "./tools/bloodGasAnalysis";
import { bsaCosteffTool } from "./tools/bsaCosteff";
import { bsaHaycockTool } from "./tools/bsaHaycock";
import { bsaMostellerTool } from "./tools/bsaMosteller";
import { ckidU25EgfrTool } from "./tools/ckidU25Egfr";
import { fluidCalculatorTool } from "./tools/fluidCalculator";
import { fluidCheckTool } from "./tools/fluidCheck";
import { immunoglobulinsTool } from "./tools/immunoglobulins";
import { ivMaintenanceFluidTool } from "./tools/ivMaintenanceFluid";
import { lymphocyteSubsetsTool } from "./tools/lymphocyteSubsets";
import { pediatricBpTool } from "./tools/pediatricBp";
import { pediatricCbcTool } from "./tools/pediatricCbc";
import { pediatricGcsTool } from "./tools/pediatricGcs";
import { pediatricReticulocyteTool } from "./tools/pediatricReticulocyte";
import { schwartzEgfrTool } from "./tools/schwartzEgfr";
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
  bsa_costeff: bsaCosteffTool,
  bsa_mosteller: bsaMostellerTool,
  bsa_haycock: bsaHaycockTool,
  vital_signs: vitalSignsTool,
  pediatric_cbc: pediatricCbcTool,
  pediatric_reticulocyte: pediatricReticulocyteTool,
  wbc_counter: wbcCounterTool,
  blood_gas_analysis: bloodGasAnalysisTool,
  iv_maintenance_fluid: ivMaintenanceFluidTool,
  fluid_check: fluidCheckTool,
  fluid_calculator: fluidCalculatorTool,
  schwartz_egfr: schwartzEgfrTool,
  ckid_u25_egfr: ckidU25EgfrTool,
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
 */
export function createInitialRawInputs(tool: CalculatorDefinition, todayIso: string = localTodayIso()): RawInputValues {
  const raw: RawInputValues = {};
  for (const field of tool.inputs) {
    if (field.kind === "number") {
      raw[field.id] = {
        raw: field.defaultValue ?? "",
        ...(field.units && field.units.length > 0 ? { unitId: field.defaultUnitId ?? field.units[0].id } : {}),
      };
    } else if (field.kind === "select" || field.kind === "segmented") {
      raw[field.id] = { raw: field.defaultValue ?? "" };
    } else if (field.kind === "date") {
      raw[field.id] = { raw: field.defaultToday ? todayIso : "" };
    }
  }
  return raw;
}
