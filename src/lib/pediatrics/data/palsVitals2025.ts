/**
 * AHA/AAP PALS 2025 (Lasa et al., Circulation 2025;152(16_suppl_2):S479–S537, doi:10.1161/CIR.0000000000001368)
 * yaş gruplarına göre uyanık kalp hızı, solunum hızı ve hipotansiyon (SKB 5. persentil) eşikleri.
 */

export type PalsAgeGroupId = "neonate" | "infant" | "toddler" | "preschool" | "school_age" | "adolescent";

export interface PalsVitalGroup {
  id: PalsAgeGroupId;
  label: string;
  ageRangeLabel: string;
  hrMin: number;
  hrMax: number;
  rrMin: number;
  rrMax: number;
  hypotensionFormulaLabel: string;
}

export const PALS_2025_VITAL_GROUPS: readonly PalsVitalGroup[] = [
  {
    id: "neonate",
    label: "Yenidoğan",
    ageRangeLabel: "< 28 gün",
    hrMin: 100,
    hrMax: 205,
    rrMin: 30,
    rrMax: 60,
    hypotensionFormulaLabel: "< 60 mmHg",
  },
  {
    id: "infant",
    label: "Süt Çocuğu",
    ageRangeLabel: "1–12 ay (28 gün–< 1 yaş)",
    hrMin: 100,
    hrMax: 190,
    rrMin: 30,
    rrMax: 53,
    hypotensionFormulaLabel: "< 70 mmHg",
  },
  {
    id: "toddler",
    label: "Oyun Çocuğu",
    ageRangeLabel: "1–2 yaş",
    hrMin: 98,
    hrMax: 140,
    rrMin: 22,
    rrMax: 37,
    hypotensionFormulaLabel: "< 70 + (2 × yaş)",
  },
  {
    id: "preschool",
    label: "Okul Öncesi",
    ageRangeLabel: "3–5 yaş",
    hrMin: 80,
    hrMax: 120,
    rrMin: 20,
    rrMax: 28,
    hypotensionFormulaLabel: "< 70 + (2 × yaş)",
  },
  {
    id: "school_age",
    label: "Okul Çağı",
    ageRangeLabel: "6–11 yaş",
    hrMin: 75,
    hrMax: 118,
    rrMin: 18,
    rrMax: 25,
    hypotensionFormulaLabel: "< 70 + (2 × yaş) (≥10 yaş: < 90)",
  },
  {
    id: "adolescent",
    label: "Adolesan",
    ageRangeLabel: "12–15 yaş",
    hrMin: 60,
    hrMax: 100,
    rrMin: 12,
    rrMax: 20,
    hypotensionFormulaLabel: "< 90 mmHg",
  },
];
