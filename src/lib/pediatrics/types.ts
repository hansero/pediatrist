import type { Tone } from "@/components/ui/cx";

/**
 * Faz 1 pediatri hesaplama motorunun 9 atomik araç kimliği.
 * Not: `functions/src/shared/constants.ts › CALCULATOR_IDS` F16.3'te atomik olarak bu listeye geçirilir (`K-F1`).
 */
export const PEDIATRIC_CALCULATOR_IDS = [
  "bsa_costeff",
  "bsa_mosteller",
  "corrected_age",
  "holliday_segar",
  "dehydration_fluid",
  "schwartz_egfr",
  "pediatric_gcs",
  "westley_croup",
  "apgar_score",
] as const;

export type PediatricCalculatorId = (typeof PEDIATRIC_CALCULATOR_IDS)[number];

export type CalculatorCategory = "anthropometry" | "fluids" | "nephrology" | "neonatology" | "emergency_scores";

export const CALCULATOR_CATEGORIES: ReadonlyArray<{ id: CalculatorCategory; label: string }> = [
  { id: "anthropometry", label: "Antropometri" },
  { id: "fluids", label: "Sıvı ve Elektrolit" },
  { id: "nephrology", label: "Nefroloji" },
  { id: "neonatology", label: "Neonatoloji" },
  { id: "emergency_scores", label: "Acil ve Skorlar" },
];

export interface UnitOption {
  id: string;
  label: string;
  /** Girdiyi formülün kanonik birimine çevirir. */
  toCanonical: (value: number) => number;
  /** Hata mesajları için kanonik birimdeki alt/üst sınırı kullanıcı birimine çevirir. */
  fromCanonical?: (canonicalValue: number) => number;
}

export interface SelectOption {
  value: string;
  label: string;
  description?: string;
}

export type InputFieldDef =
  | {
      kind: "number";
      id: string;
      label: string;
      required: boolean;
      placeholder?: string;
      hint?: string;
      canonicalUnit: string;
      units?: UnitOption[];
      defaultUnitId?: string;
      hardMin?: number;
      exclusiveMin?: boolean;
      hardMax?: number;
      integerOnly?: boolean;
    }
  | {
      kind: "select" | "segmented";
      id: string;
      label: string;
      required: boolean;
      hint?: string;
      defaultValue?: string;
      options: SelectOption[];
      /** Bağımlı alanlara (örn. pGKS yaş grubuna) göre seçenek metinlerini uyarlar. */
      optionsFor?: (raw: RawInputValues) => SelectOption[];
    }
  | {
      kind: "date";
      id: string;
      label: string;
      required: boolean;
      hint?: string;
      defaultToday?: boolean;
    };

/** Kullanıcının formda tuttuğu ham (yalnızca RAM) alan değerleri. */
export type RawInputValues = Record<string, { raw: string; unitId?: string }>;

/** Ayrıştırılmış ve kanonik birime çevrilmiş değerler (örn. kg, cm, mg/dL, YYYY-MM-DD). */
export type CanonicalInputs = Record<string, number | string | null>;

export type ValidationResult =
  { ok: true; canonical: CanonicalInputs } | { ok: false; fieldErrors: Record<string, string>; formError?: string };

export interface CalculationStep {
  label: string;
  expression: string;
  resultText: string;
}

export interface ClinicalWarning {
  id: string;
  severity: "info" | "warning" | "critical";
  title: string;
  message: string;
  /** `true` ise HBYS'ye kopyalanan klinik özete `[UYARI: ...]` satırı olarak eklenir. */
  includeInCopy?: boolean;
}

export interface OutputMetric {
  id: string;
  label: string;
  valueText: string;
  unit?: string;
  sublabel?: string;
  primary?: boolean;
  tone?: Tone;
  copyText: string;
}

export interface OutputTable {
  caption: string;
  columns: string[];
  rows: string[][];
}

/**
 * Faz 1 görsel tipleri (`O-10`: `chart2d` Faz 2 Bilirubin/Persentil eğrileriyle birlikte eklenecektir).
 */
export type OutputVisual =
  | {
      kind: "gauge";
      title: string;
      min: number;
      max: number;
      value: number;
      valueLabel: string;
      bands: Array<{ from: number; to: number; label: string; tone: Tone }>;
      note?: string;
    }
  | {
      kind: "stackedBar";
      title: string;
      unit: string;
      bars: Array<{
        label: string;
        totalLabel: string;
        segments: Array<{ label: string; value: number; tone: "info" | "warning" | "success" }>;
      }>;
    };

export interface CalculatorResult {
  metrics: OutputMetric[];
  interpretation?: { title?: string; text: string; tone?: Tone };
  tables?: OutputTable[];
  visuals?: OutputVisual[];
  warnings: ClinicalWarning[];
  steps: CalculationStep[];
  /** HBYS / epikriz için kısa şablon (uyarılar `formatClinicalCopySummary` ile eklenir). */
  summaryLine: string;
}

export interface ScientificReference {
  citation: string;
  year: number;
  doi?: string;
  pmid?: string;
  url?: string;
}

export interface CalculatorDefinition {
  id: PediatricCalculatorId;
  code: string;
  title: string;
  shortTitle: string;
  category: CalculatorCategory;
  categoryLabel: string;
  summary: string;
  keywords: string[];
  inputs: InputFieldDef[];
  /** Formülü ve sabitleri açıklar (Referans Ekranı §1). */
  formulaSummary: string[];
  /** Geçerlilik aralığı, varsayımlar ve klinik kısıtlar (Referans Ekranı §3). */
  validityAndLimits: string[];
  /** Bilimsel kaynaklar (Referans Ekranı §4). */
  references: ScientificReference[];
  /** Ham girdileri doğrular; alan bazlı sert hata mesajları veya kanonik girdiler döner. */
  validate: (raw: RawInputValues) => ValidationResult;
  /** Saf deterministik hesaplama fonksiyonu (veya sabit fonksiyon zinciri). */
  compute: (canonical: CanonicalInputs) => CalculatorResult;
}
