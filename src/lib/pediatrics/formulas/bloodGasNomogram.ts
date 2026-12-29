import type { AcidBaseNomogramRegionId } from "../types";

/**
 * Klasik Asit-Baz Nomogramı ("Yonca Yaprağı") — Arbus 1973 / Goldberg 1973 / DuBose.
 *
 * Tüm pCO₂ izobarları ve üst [H⁺] ekseni Henderson-Hasselbalch denkleminden
 * matematiksel olarak üretilir; 6 güven bandı ve Normal elipsi aynı (pH, HCO₃⁻)
 * koordinat sisteminde tanımlanarak hem SVG çiziminde hem ray-casting bölge
 * sınıflamasında tek doğruluk kaynağı (single source of truth) olarak kullanılır.
 */

export const NOMOGRAM_PH_MIN = 7.0;
export const NOMOGRAM_PH_MAX = 7.8;
export const NOMOGRAM_HCO3_MIN = 0;
export const NOMOGRAM_HCO3_MAX = 60;

export const NOMOGRAM_PCO2_ISOBARS = [10, 15, 20, 25, 30, 35, 40, 50, 60, 70, 80, 90, 100, 110, 120] as const;
export const NOMOGRAM_H_PLUS_TICKS = [100, 90, 80, 70, 60, 50, 40, 30, 20] as const;

export interface NomogramPoint {
  ph: number;
  hco3: number;
}

export interface NomogramBandDef {
  id: Exclude<AcidBaseNomogramRegionId, "normal" | "mixed_or_borderline">;
  label: string;
  shortLines: readonly string[];
  summary: string;
  labelAnchor: NomogramPoint;
  polygon: readonly NomogramPoint[];
}

export const NOMOGRAM_NORMAL_ELLIPSE = {
  cxPh: 7.4,
  cyHco3: 24.0,
  rxPh: 0.05,
  ryHco3: 2.0,
} as const;

/**
 * Arbus (1973) & DuBose %95 güven bantları — (pH, HCO₃⁻) koordinat uzayında kalibre edilmiş 6 yaprak.
 */
export const NOMOGRAM_BANDS: readonly NomogramBandDef[] = [
  {
    id: "acute_resp_acidosis",
    label: "Akut Respiratuvar Asidoz Bandı",
    shortLines: ["Akut resp.", "asidoz"],
    summary: "Akut CO₂ retansiyonu ve sınırlı tamponlama (+1 mmol/L HCO₃⁻ / +10 mmHg pCO₂) bandıyla uyumludur.",
    labelAnchor: { ph: 7.21, hco3: 26.8 },
    polygon: [
      { ph: 7.35, hco3: 25.8 },
      { ph: 7.25, hco3: 27.6 },
      { ph: 7.14, hco3: 30.0 },
      { ph: 7.09, hco3: 26.2 },
      { ph: 7.22, hco3: 24.4 },
      { ph: 7.35, hco3: 23.2 },
    ],
  },
  {
    id: "chronic_resp_acidosis",
    label: "Kronik Respiratuvar Asidoz Bandı",
    shortLines: ["Kronik resp.", "asidoz"],
    summary: "Renal bikarbonat tutulumu gelişmiş kronik respiratuvar asidoz güven bandıyla uyumludur.",
    labelAnchor: { ph: 7.31, hco3: 41.5 },
    polygon: [
      { ph: 7.35, hco3: 26.0 },
      { ph: 7.28, hco3: 34.0 },
      { ph: 7.21, hco3: 42.5 },
      { ph: 7.33, hco3: 54.0 },
      { ph: 7.38, hco3: 42.0 },
      { ph: 7.42, hco3: 26.0 },
    ],
  },
  {
    id: "metabolic_alkalosis",
    label: "Metabolik Alkaloz Bandı",
    shortLines: ["Metabolik", "alkaloz"],
    summary: "Primer bikarbonat artışı ve beklenen hipoventilasyon kompansasyonu bandıyla uyumludur.",
    labelAnchor: { ph: 7.535, hco3: 42.5 },
    polygon: [
      { ph: 7.42, hco3: 26.0 },
      { ph: 7.47, hco3: 36.0 },
      { ph: 7.5, hco3: 46.0 },
      { ph: 7.52, hco3: 54.5 },
      { ph: 7.63, hco3: 55.0 },
      { ph: 7.6, hco3: 44.0 },
      { ph: 7.55, hco3: 34.0 },
      { ph: 7.45, hco3: 25.0 },
    ],
  },
  {
    id: "acute_resp_alkalosis",
    label: "Akut Respiratuvar Alkaloz Bandı",
    shortLines: ["Akut resp.", "alkaloz"],
    summary: "Akut hiperventilasyon (pCO₂ düşüşü ve hafif bikarbonat azalması) güven bandıyla uyumludur.",
    labelAnchor: { ph: 7.595, hco3: 20.4 },
    polygon: [
      { ph: 7.45, hco3: 24.5 },
      { ph: 7.6, hco3: 22.0 },
      { ph: 7.74, hco3: 19.8 },
      { ph: 7.66, hco3: 16.8 },
      { ph: 7.55, hco3: 19.0 },
      { ph: 7.45, hco3: 22.0 },
    ],
  },
  {
    id: "chronic_resp_alkalosis",
    label: "Kronik Respiratuvar Alkaloz Bandı",
    shortLines: ["Kronik resp.", "alkaloz"],
    summary: "Renal bikarbonat atılımının eşlik ettiği kronik respiratuvar alkaloz bandıyla uyumludur.",
    labelAnchor: { ph: 7.505, hco3: 16.6 },
    polygon: [
      { ph: 7.45, hco3: 22.0 },
      { ph: 7.55, hco3: 19.0 },
      { ph: 7.66, hco3: 16.8 },
      { ph: 7.6, hco3: 14.2 },
      { ph: 7.49, hco3: 13.8 },
      { ph: 7.42, hco3: 16.8 },
      { ph: 7.4, hco3: 22.0 },
    ],
  },
  {
    id: "metabolic_acidosis",
    label: "Metabolik Asidoz Bandı",
    shortLines: ["Metabolik", "asidoz"],
    summary: "Primer bikarbonat kaybı ve Winters uyumlu solunumsal kompansasyon bandıyla uyumludur.",
    labelAnchor: { ph: 7.215, hco3: 8.6 },
    polygon: [
      { ph: 7.35, hco3: 22.0 },
      { ph: 7.3, hco3: 16.0 },
      { ph: 7.22, hco3: 11.0 },
      { ph: 7.12, hco3: 7.5 },
      { ph: 7.0, hco3: 5.0 },
      { ph: 7.0, hco3: 2.5 },
      { ph: 7.1, hco3: 3.0 },
      { ph: 7.2, hco3: 4.5 },
      { ph: 7.3, hco3: 9.0 },
      { ph: 7.35, hco3: 14.0 },
      { ph: 7.4, hco3: 22.0 },
    ],
  },
];

/** Henderson-Hasselbalch: pH ve pCO₂ (mmHg) değerinden teorik plazma [HCO₃⁻] (mmol/L). */
export function calculateHhHco3(ph: number, pco2MmHg: number): number {
  return 0.03 * pco2MmHg * 10 ** (ph - 6.1);
}

/** Henderson-Hasselbalch: [HCO₃⁻] (mmol/L) ve pCO₂ (mmHg) değerinden teorik pH. */
export function calculateHhPh(hco3: number, pco2MmHg: number): number {
  return 6.1 + Math.log10(hco3 / (0.03 * pco2MmHg));
}

/** [H⁺] (nmol/L) → pH dönüşümü (üst eksen işaretleri için). */
export function hPlusToPh(hPlusNmol: number): number {
  return 9 - Math.log10(hPlusNmol);
}

/** pH → [H⁺] (nmol/L) dönüşümü. */
export function phToHPlus(ph: number): number {
  return 10 ** (9 - ph);
}

/**
 * Verilen pCO₂ (mmHg) için nomogram sınırları ([7.0, 7.8] × [0, 60]) içinde kalan
 * Henderson-Hasselbalch izobar eğrisi noktalarını ve etiket konumunu üretir.
 */
export function generatePco2IsobarPoints(pco2MmHg: number, stepPh: number = 0.01): NomogramPoint[] {
  const points: NomogramPoint[] = [];
  const phAtTop = calculateHhPh(NOMOGRAM_HCO3_MAX, pco2MmHg);
  const phEnd = Math.min(NOMOGRAM_PH_MAX, phAtTop);

  for (let ph = NOMOGRAM_PH_MIN; ph <= phEnd + 1e-9; ph += stepPh) {
    const clampedPh = Math.min(ph, phEnd);
    const hco3 = calculateHhHco3(clampedPh, pco2MmHg);
    if (hco3 >= NOMOGRAM_HCO3_MIN && hco3 <= NOMOGRAM_HCO3_MAX + 1e-6) {
      points.push({ ph: clampedPh, hco3: Math.min(NOMOGRAM_HCO3_MAX, hco3) });
    }
  }

  // Üst sınıra (HCO₃⁻ = 60) veya sağ sınıra (pH = 7.8) tam temas noktası ekle
  if (points.length > 0) {
    const last = points[points.length - 1];
    if (phAtTop <= NOMOGRAM_PH_MAX && phAtTop >= NOMOGRAM_PH_MIN && Math.abs(last.hco3 - NOMOGRAM_HCO3_MAX) > 0.05) {
      points.push({ ph: phAtTop, hco3: NOMOGRAM_HCO3_MAX });
    } else if (phAtTop > NOMOGRAM_PH_MAX && Math.abs(last.ph - NOMOGRAM_PH_MAX) > 1e-4) {
      const hco3AtRight = calculateHhHco3(NOMOGRAM_PH_MAX, pco2MmHg);
      if (hco3AtRight <= NOMOGRAM_HCO3_MAX) {
        points.push({ ph: NOMOGRAM_PH_MAX, hco3: hco3AtRight });
      }
    }
  }

  return points;
}

/** Ray-casting point-in-polygon testi (kenar üstü noktalar dahil). */
export function isPointInPolygon(point: NomogramPoint, polygon: readonly NomogramPoint[]): boolean {
  let inside = false;
  for (let i = 0, j = polygon.length - 1; i < polygon.length; j = i++) {
    const xi = polygon[i].ph;
    const yi = polygon[i].hco3;
    const xj = polygon[j].ph;
    const yj = polygon[j].hco3;

    // Kenar üstü yakınlık kontrolü
    const dx = xj - xi;
    const dy = yj - yi;
    const segLenSq = dx * dx + dy * dy;
    if (segLenSq > 0) {
      const t = Math.max(0, Math.min(1, ((point.ph - xi) * dx + (point.hco3 - yi) * dy) / segLenSq));
      const projPh = xi + t * dx;
      const projHco3 = yi + t * dy;
      if (Math.abs(point.ph - projPh) <= 1e-4 && Math.abs(point.hco3 - projHco3) <= 0.02) {
        return true;
      }
    }

    const intersect =
      yi > point.hco3 !== yj > point.hco3 && point.ph < ((xj - xi) * (point.hco3 - yi)) / (yj - yi) + xi;
    if (intersect) inside = !inside;
  }
  return inside;
}

export interface NomogramRegionMatch {
  regionId: AcidBaseNomogramRegionId;
  label: string;
  summary: string;
  outOfBounds: boolean;
}

/**
 * (pH, HCO₃⁻) noktasını Arbus/DuBose "Yonca Yaprağı" bölgelerine kesin olarak sınıflar.
 */
export function classifyNomogramRegion(ph: number, hco3: number): NomogramRegionMatch {
  const outOfBounds =
    ph < NOMOGRAM_PH_MIN || ph > NOMOGRAM_PH_MAX || hco3 < NOMOGRAM_HCO3_MIN || hco3 > NOMOGRAM_HCO3_MAX;

  const normDx = (ph - NOMOGRAM_NORMAL_ELLIPSE.cxPh) / NOMOGRAM_NORMAL_ELLIPSE.rxPh;
  const normDy = (hco3 - NOMOGRAM_NORMAL_ELLIPSE.cyHco3) / NOMOGRAM_NORMAL_ELLIPSE.ryHco3;
  if (normDx * normDx + normDy * normDy <= 1.0001) {
    return {
      regionId: "normal",
      label: "Normal Asit-Baz Bölgesi",
      summary: "Koordinat arteriyel normal asit-baz elipsi (pH 7,35–7,45; HCO₃⁻ 22–26 mmol/L) içindedir.",
      outOfBounds,
    };
  }

  for (const band of NOMOGRAM_BANDS) {
    if (isPointInPolygon({ ph, hco3 }, band.polygon)) {
      return {
        regionId: band.id,
        label: band.label,
        summary: band.summary,
        outOfBounds,
      };
    }
  }

  return {
    regionId: "mixed_or_borderline",
    label: "Karma Bozukluk / Bant Dışı Bölge",
    summary:
      "Nokta tekil güven bantlarının dışındadır; karma asit-baz bozukluğu, yetersiz kompansasyon veya preanalitik/örnek türü kayması değerlendirilmelidir.",
    outOfBounds,
  };
}
