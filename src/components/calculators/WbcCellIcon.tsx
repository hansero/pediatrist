"use client";

import type { WbcCellId } from "@/lib/pediatrics/formulas/wbcCounter";

export interface WbcCellIconProps {
  cellId: WbcCellId;
  className?: string;
}

/**
 * Dış teliften tamamen bağımsız, Wright-Giemsa / Romanowsky periferik yayma morfolojisine
 * uygun özgün saf SVG kan hücresi illüstrasyonları (GEN-07 WBC Counter).
 */
export function WbcCellIcon({ cellId, className }: WbcCellIconProps) {
  return (
    <svg viewBox="0 0 100 100" className={className} aria-hidden="true" focusable="false">
      {cellId === "stab" && <StabCell />}
      {cellId === "seg" && <SegCell />}
      {cellId === "lym" && <LymCell />}
      {cellId === "baso" && <BasoCell />}
      {cellId === "eos" && <EosCell />}
      {cellId === "mono" && <MonoCell />}
      {cellId === "nrbc" && <NrbcCell />}
      {cellId === "other1" && <OtherCell accent="#D97706" />}
      {cellId === "other2" && <OtherCell accent="#64748B" />}
    </svg>
  );
}

/** Çomak (Bant) Nötrofil: düzgün at nalı / C biçimli boğumsuz çekirdek, açık pembe-lila sitoplazma. */
function StabCell() {
  return (
    <>
      <circle cx="50" cy="50" r="45" fill="#F2E7F5" stroke="#D5BFE0" strokeWidth="2.5" />
      {/* İnce nötrofilik granüller */}
      <g fill="#C9A8D8" opacity="0.7">
        <circle cx="24" cy="30" r="1.6" />
        <circle cx="77" cy="27" r="1.5" />
        <circle cx="80" cy="65" r="1.7" />
        <circle cx="23" cy="70" r="1.6" />
        <circle cx="50" cy="79" r="1.8" />
        <circle cx="48" cy="54" r="1.5" />
        <circle cx="66" cy="80" r="1.5" />
        <circle cx="33" cy="80" r="1.5" />
      </g>
      {/* At nalı çekirdek */}
      <path
        d="M 28 69 C 18 52, 24 23, 50 22 C 76 23, 82 52, 72 69 C 66 78, 56 72, 60 62 C 66 49, 62 35, 50 35 C 38 35, 34 49, 40 62 C 44 72, 34 78, 28 69 Z"
        fill="#7E22A8"
        stroke="#58147A"
        strokeWidth="1.5"
      />
      {/* Kromatin yoğunlaşmaları */}
      <g fill="#531075" opacity="0.55">
        <ellipse cx="34" cy="40" rx="4.5" ry="3" transform="rotate(-35 34 40)" />
        <ellipse cx="52" cy="28" rx="5.5" ry="2.8" />
        <ellipse cx="68" cy="42" rx="4.5" ry="3" transform="rotate(40 68 42)" />
        <ellipse cx="67" cy="63" rx="3.5" ry="2.5" transform="rotate(-25 67 63)" />
        <ellipse cx="33" cy="63" rx="3.5" ry="2.5" transform="rotate(25 33 63)" />
      </g>
    </>
  );
}

/** Parçalı (Segment) Nötrofil: ince kromatin iplikleriyle bağlı 4 loblu çekirdek. */
function SegCell() {
  return (
    <>
      <circle cx="50" cy="50" r="45" fill="#F2E7F5" stroke="#D5BFE0" strokeWidth="2.5" />
      <g fill="#C9A8D8" opacity="0.72">
        <circle cx="24" cy="28" r="1.6" />
        <circle cx="78" cy="30" r="1.5" />
        <circle cx="81" cy="56" r="1.7" />
        <circle cx="20" cy="58" r="1.6" />
        <circle cx="50" cy="50" r="1.6" />
        <circle cx="72" cy="79" r="1.5" />
        <circle cx="28" cy="79" r="1.6" />
      </g>
      {/* Kromatin bağlantı köprüleri */}
      <path
        d="M 41 28 C 30 33, 27 42, 30 49 M 34 62 C 39 70, 46 73, 52 72 M 62 68 C 70 63, 73 53, 70 44"
        fill="none"
        stroke="#5E1782"
        strokeWidth="2.4"
        strokeLinecap="round"
      />
      {/* 4 belirgin lob */}
      <ellipse
        cx="52"
        cy="25"
        rx="14"
        ry="8.5"
        transform="rotate(-10 52 25)"
        fill="#7E22A8"
        stroke="#58147A"
        strokeWidth="1.4"
      />
      <ellipse
        cx="29"
        cy="54"
        rx="9"
        ry="12.5"
        transform="rotate(-15 29 54)"
        fill="#7E22A8"
        stroke="#58147A"
        strokeWidth="1.4"
      />
      <ellipse
        cx="52"
        cy="75"
        rx="13"
        ry="8.5"
        transform="rotate(8 52 75)"
        fill="#7E22A8"
        stroke="#58147A"
        strokeWidth="1.4"
      />
      <ellipse
        cx="73"
        cy="48"
        rx="9.5"
        ry="13"
        transform="rotate(14 73 48)"
        fill="#7E22A8"
        stroke="#58147A"
        strokeWidth="1.4"
      />
      {/* Kromatin dokusu */}
      <g fill="#531075" opacity="0.55">
        <circle cx="50" cy="24" r="3.2" />
        <circle cx="28" cy="52" r="3.2" />
        <circle cx="53" cy="75" r="3.2" />
        <circle cx="74" cy="46" r="3.2" />
      </g>
    </>
  );
}

/** Lenfosit: hücrenin büyük bölümünü kaplayan yoğun yuvarlak koyu mor çekirdek ve ince açık mavi sitoplazma halkası. */
function LymCell() {
  return (
    <>
      <circle cx="50" cy="50" r="44" fill="#DCECF9" stroke="#A6C8E8" strokeWidth="2.5" />
      <circle cx="48" cy="51" r="33" fill="#5B1DA8" stroke="#3E117A" strokeWidth="1.8" />
      {/* Kaba kromatin kümeleri */}
      <g fill="#3A0E73" opacity="0.55">
        <ellipse cx="38" cy="40" rx="8" ry="5.5" transform="rotate(-25 38 40)" />
        <ellipse cx="58" cy="44" rx="7.5" ry="5" transform="rotate(20 58 44)" />
        <ellipse cx="44" cy="62" rx="9" ry="5.5" transform="rotate(12 44 62)" />
        <ellipse cx="62" cy="60" rx="6" ry="4.5" transform="rotate(-15 62 60)" />
      </g>
      <circle cx="40" cy="36" r="4" fill="#8C52D6" opacity="0.3" />
    </>
  );
}

/** Bazofil: çekirdeği kısmen örten iri koyu lacivert-mor bazofilik granüller. */
function BasoCell() {
  return (
    <>
      <circle cx="50" cy="50" r="45" fill="#ECE7F7" stroke="#C5B8E3" strokeWidth="2.5" />
      {/* Altta kalan iki loblu çekirdek */}
      <path
        d="M 32 34 C 46 22, 68 28, 70 46 C 72 64, 56 76, 38 72 C 26 69, 25 56, 36 52 C 47 48, 49 42, 38 42 C 28 42, 24 38, 32 34 Z"
        fill="#8A4BC2"
        opacity="0.72"
      />
      {/* İri koyu bazofilik granüller */}
      <g fill="#1E1B5E">
        <circle cx="24" cy="34" r="4.2" />
        <circle cx="36" cy="24" r="4.5" />
        <circle cx="52" cy="20" r="4.3" />
        <circle cx="68" cy="26" r="4.4" />
        <circle cx="78" cy="40" r="4.2" />
        <circle cx="80" cy="56" r="4.5" />
        <circle cx="72" cy="72" r="4.3" />
        <circle cx="56" cy="80" r="4.6" />
        <circle cx="38" cy="79" r="4.4" />
        <circle cx="24" cy="68" r="4.2" />
        <circle cx="19" cy="51" r="4.3" />
        <circle cx="39" cy="39" r="4.5" />
        <circle cx="56" cy="36" r="4.2" />
        <circle cx="65" cy="52" r="4.6" />
        <circle cx="48" cy="55" r="4.4" />
        <circle cx="33" cy="59" r="4.2" />
        <circle cx="55" cy="66" r="4.1" />
        <circle cx="45" cy="29" r="3.4" />
        <circle cx="70" cy="39" r="3.5" />
        <circle cx="29" cy="45" r="3.4" />
      </g>
    </>
  );
}

/** Eozinofil: gözlük biçimli iki loblu mor çekirdek ve parlak kırmızı-turuncu eozinofilik granüller. */
function EosCell() {
  return (
    <>
      <circle cx="50" cy="50" r="45" fill="#FBEAE8" stroke="#EAB7B1" strokeWidth="2.5" />
      {/* İki loblu çekirdek */}
      <path
        d="M 30 42 C 25 27, 46 21, 52 34 C 55 41, 46 46, 50 52 C 54 58, 63 54, 68 62 C 75 73, 56 82, 46 72 C 39 65, 43 56, 40 50 C 37 45, 32 47, 30 42 Z"
        fill="#7A28B3"
        stroke="#561784"
        strokeWidth="1.5"
      />
      {/* Parlak turuncu-kırmızı granüller */}
      <g fill="#DC2626" opacity="0.9">
        <circle cx="23" cy="34" r="4.1" />
        <circle cx="20" cy="49" r="4.3" />
        <circle cx="25" cy="65" r="4.2" />
        <circle cx="34" cy="76" r="4.1" />
        <circle cx="66" cy="24" r="4.2" />
        <circle cx="76" cy="35" r="4.4" />
        <circle cx="80" cy="50" r="4.2" />
        <circle cx="76" cy="66" r="4.1" />
        <circle cx="61" cy="44" r="3.8" />
        <circle cx="69" cy="48" r="3.9" />
        <circle cx="31" cy="55" r="3.8" />
        <circle cx="57" cy="29" r="3.7" />
        <circle cx="41" cy="20" r="3.6" />
        <circle cx="56" cy="80" r="3.7" />
      </g>
      <g fill="#F97316" opacity="0.8">
        <circle cx="28" cy="24" r="3.2" />
        <circle cx="72" cy="74" r="3.2" />
        <circle cx="63" cy="35" r="3.1" />
        <circle cx="29" cy="46" r="3.1" />
        <circle cx="39" cy="68" r="3.1" />
      </g>
    </>
  );
}

/** Monosit: geniş gri-mavi sitoplazma, böbrek/fasulye biçimli girintili çekirdek ve belirgin vakuoller. */
function MonoCell() {
  return (
    <>
      <circle cx="50" cy="50" r="46" fill="#E3E8F2" stroke="#B6C3D9" strokeWidth="2.5" />
      {/* Böbrek biçimli girintili çekirdek */}
      <path
        d="M 27 68 C 19 52, 23 27, 45 23 C 66 19, 81 36, 77 56 C 73 74, 58 78, 52 67 C 49 60, 56 54, 52 47 C 48 41, 39 45, 38 54 C 37 64, 32 76, 27 68 Z"
        fill="#8E3AB8"
        stroke="#67238C"
        strokeWidth="1.5"
      />
      {/* Dantelsi kromatin dokusu */}
      <g fill="#B36CD6" opacity="0.45">
        <ellipse cx="44" cy="33" rx="9" ry="4" transform="rotate(-15 44 33)" />
        <ellipse cx="64" cy="44" rx="7" ry="4.5" transform="rotate(35 64 44)" />
        <ellipse cx="63" cy="62" rx="6" ry="3.5" transform="rotate(-20 63 62)" />
      </g>
      {/* Sitoplazmik vakuoller */}
      <circle cx="37" cy="24" r="3.4" fill="#FFFFFF" stroke="#B6C3D9" strokeWidth="1" />
      <circle cx="46" cy="77" r="2.8" fill="#FFFFFF" stroke="#B6C3D9" strokeWidth="1" />
    </>
  );
}

/** Çekirdekli Eritrosit (nRBC / Ortokromatik Normoblast): pürüzsüz pembe-gri sitoplazma ve yoğun piknotik koyu yuvarlak çekirdek. */
function NrbcCell() {
  return (
    <>
      <circle cx="50" cy="50" r="44" fill="#EAE2EC" stroke="#C9B9CE" strokeWidth="2.5" />
      <circle cx="50" cy="50" r="37" fill="#F2E8ED" opacity="0.7" />
      {/* Yoğun piknotik yuvarlak çekirdek */}
      <circle cx="50" cy="50" r="21" fill="#3B0D7A" stroke="#250652" strokeWidth="1.8" />
      <circle cx="44" cy="43" r="5" fill="#6326B5" opacity="0.45" />
    </>
  );
}

/** Özelleştirilebilir Diğer 1 / Diğer 2 hücre karosu (blast, atipik lenfosit vb. için nötr morfoloji simgesi). */
function OtherCell({ accent }: { accent: string }) {
  return (
    <>
      <rect x="8" y="8" width="84" height="84" rx="18" fill="#F1F5F9" stroke="#CBD5E1" strokeWidth="2.5" />
      <circle
        cx="50"
        cy="50"
        r="28"
        fill="none"
        stroke={accent}
        strokeWidth="2.5"
        strokeDasharray="6 5"
        opacity="0.75"
      />
      <circle cx="50" cy="50" r="14" fill={accent} opacity="0.2" />
      <path d="M 50 41 V 59 M 41 50 H 59" stroke={accent} strokeWidth="3" strokeLinecap="round" />
    </>
  );
}
