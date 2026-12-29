import { CALCULATOR_IDS, type CalculatorId } from "@shared/constants";
import type { Tone } from "@/components/ui/cx";

/** Pediatri hesaplama motorunun 15 aktif araç kimliği (`@shared/constants` tek kaynaktır). */
export const PEDIATRIC_CALCULATOR_IDS = CALCULATOR_IDS;

export type PediatricCalculatorId = CalculatorId;

export type CalculatorCategory = "anthropometry" | "fluids" | "nephrology" | "immunology" | "emergency_scores";

export const CALCULATOR_CATEGORIES: ReadonlyArray<{ id: CalculatorCategory; label: string }> = [
  { id: "anthropometry", label: "Genel" },
  { id: "fluids", label: "Sıvı ve Elektrolit" },
  { id: "nephrology", label: "Nefroloji" },
  { id: "immunology", label: "İmmünoloji" },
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

/** Koşullu alan görünürlüğü: `false` ise alan çizilmez ve doğrulanmaz (kanonik değeri `null`). */
export type VisibleWhen = (raw: RawInputValues) => boolean;

export interface InputFieldGroup {
  id: string;
  label: string;
  /** Grup içindeki tüm sayısal alanlar aynı tek birimi paylaşıyorsa başlıkta bir kez gösterilir (örn. "mL"). */
  sharedUnit?: string;
  /** Grup ızgara sütun hedefi (varsayılan 2). */
  columns?: 2 | 3;
  /** İsteğe bağlı alan grupları katlanır (`<details>`) olarak açılıp kapatılabilir. */
  collapsible?: boolean;
  /** `collapsible: true` iken varsayılan olarak kapalı başlasın mı? */
  defaultCollapsed?: boolean;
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
      defaultValue?: string;
      hardMin?: number;
      exclusiveMin?: boolean;
      hardMax?: number;
      integerOnly?: boolean;
      visibleWhen?: VisibleWhen;
      group?: InputFieldGroup;
      /** Grup içinde tam satır kaplar (`grid-column: 1 / -1`). */
      fullWidth?: boolean;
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
      visibleWhen?: VisibleWhen;
      group?: InputFieldGroup;
      fullWidth?: boolean;
    }
  | {
      kind: "date";
      id: string;
      label: string;
      required: boolean;
      hint?: string;
      defaultToday?: boolean;
      visibleWhen?: VisibleWhen;
      group?: InputFieldGroup;
      fullWidth?: boolean;
    };

/** Kullanıcının formda tuttuğu ham (yalnızca RAM) alan değerleri. */
export type RawInputValues = Record<string, { raw: string; unitId?: string }>;

/** Ayrıştırılmış ve kanonik birime çevrilmiş değerler (örn. kg, cm, mg/dL, YYYY-MM-DD). */
export type CanonicalInputs = Record<string, number | string | null>;

export type ValidationResult =
  | { ok: true; canonical: CanonicalInputs }
  | {
      ok: false;
      fieldErrors: Record<string, string>;
      formError?: string;
      /** Hata değil eksik girdi: formda kırmızı uyarı çizilmez, Çıktı boş durumunda gösterilir. */
      incomplete?: string;
    };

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
}

export interface OutputTable {
  caption: string;
  columns: string[];
  rows: string[][];
  /** Hafif koyu tonla vurgulanacak 0-tabanlı satır indeksleri. */
  highlightRows?: number[];
  /** Hafif koyu tonla vurgulanacak 0-tabanlı sütun indeksleri. */
  highlightColumns?: number[];
}

export type AcidBaseNomogramRegionId =
  | "normal"
  | "acute_resp_acidosis"
  | "chronic_resp_acidosis"
  | "metabolic_acidosis"
  | "metabolic_alkalosis"
  | "acute_resp_alkalosis"
  | "chronic_resp_alkalosis"
  | "mixed_or_borderline";

/**
 * Hesaplayıcı görsel tipleri (saf erişilebilir SVG; harici grafik kütüphanesi kullanılmaz).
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
    }
  | {
      kind: "donut";
      title: string;
      centerLabel: string;
      centerSublabel?: string;
      slices: Array<{
        id: string;
        label: string;
        value: number;
        pct: number;
        color: string;
        detailText: string;
      }>;
      note?: string;
    }
  | {
      kind: "acidBaseNomogram";
      title: string;
      sampleType: "arterial" | "venous" | "capillary";
      ph: number;
      hco3: number;
      pco2: number;
      hhHco3: number;
      hhMismatch: boolean;
      regionId: AcidBaseNomogramRegionId;
      regionLabel: string;
      regionSummary: string;
      outOfBounds: boolean;
      note?: string;
    };

export interface CalculatorResult {
  metrics: OutputMetric[];
  interpretation?: { title?: string; text: string; tone?: Tone };
  /** Değerlendirme özeti altında gösterilecek kısa kaynak notu. */
  sourceNote?: string;
  tables?: OutputTable[];
  visuals?: OutputVisual[];
  warnings: ClinicalWarning[];
  steps: CalculationStep[];
  /** HBYS / epikriz için kısa şablon (uyarılar `formatClinicalCopySummary` ile eklenir). */
  summaryLine: string;
}

export interface ScientificReference {
  citation: string;
  year?: number;
  doi?: string;
  pmid?: string;
  url?: string;
  urlLabel?: string;
  accessedDate?: string;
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
  /** `"wbc_counter"` ise sol panelde etkileşimli hücre sayacı çizilir; varsayılan standart formdur. */
  inputMode?: "form" | "wbc_counter";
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
