"use client";

import { useId } from "react";
import type { Tone } from "@/components/ui/cx";
import { formatTrClean, formatTrFixed, type OutputVisual } from "@/lib/pediatrics";
import {
  NOMOGRAM_BANDS,
  NOMOGRAM_HCO3_MAX,
  NOMOGRAM_HCO3_MIN,
  NOMOGRAM_H_PLUS_TICKS,
  NOMOGRAM_NORMAL_ELLIPSE,
  NOMOGRAM_PCO2_ISOBARS,
  NOMOGRAM_PH_MAX,
  NOMOGRAM_PH_MIN,
  generatePco2IsobarPoints,
  hPlusToPh,
  type NomogramPoint,
} from "@/lib/pediatrics/formulas/bloodGasNomogram";

const TONE_BG: Record<Tone, string> = {
  success: "var(--status-success-bg)",
  warning: "var(--status-warning-bg)",
  critical: "var(--status-critical-bg)",
  info: "var(--status-info-bg)",
};

const TONE_FG: Record<Tone, string> = {
  success: "var(--status-success)",
  warning: "var(--status-warning)",
  critical: "var(--status-critical)",
  info: "var(--status-info)",
};

const SEGMENT_COLOR: Record<"info" | "warning" | "success", string> = {
  info: "var(--clinical-primary)",
  warning: "var(--status-warning)",
  success: "var(--status-success)",
};

/**
 * Hesaplayıcı çıktı görselleri (F16.3): harici kütüphane olmadan saf erişilebilir SVG bileşenleri.
 * Her görsel `<figure>` + `<figcaption>` + `role="img"` + metin lejantıyla birlikte sunulur.
 */
export function CalculatorVisuals({ visuals }: { visuals: OutputVisual[] }) {
  if (visuals.length === 0) return null;
  return (
    <div className="calc-visuals-stack">
      {visuals.map((visual, idx) => {
        if (visual.kind === "gauge") return <RangeGaugeVisual key={`${visual.kind}-${idx}`} visual={visual} />;
        if (visual.kind === "donut") return <DonutChartVisual key={`${visual.kind}-${idx}`} visual={visual} />;
        if (visual.kind === "acidBaseNomogram") {
          return <AcidBaseNomogramVisual key={`${visual.kind}-${idx}`} visual={visual} />;
        }
        return <StackedBarVisual key={`${visual.kind}-${idx}`} visual={visual} />;
      })}
    </div>
  );
}

function RangeGaugeVisual({ visual }: { visual: Extract<OutputVisual, { kind: "gauge" }> }) {
  const width = 420;
  const padX = 16;
  const barY = 34;
  const barH = 18;
  const barW = width - padX * 2;
  const span = Math.max(1e-6, visual.max - visual.min);

  const toX = (v: number) => {
    const clamped = Math.min(visual.max, Math.max(visual.min, v));
    return padX + ((clamped - visual.min) / span) * barW;
  };

  const markerX = toX(visual.value);
  const labelX = Math.min(width - padX - 4, Math.max(padX + 4, markerX));
  const anchor = markerX < padX + 56 ? "start" : markerX > width - padX - 56 ? "end" : "middle";

  const ticks = Array.from(new Set([visual.min, ...visual.bands.flatMap((b) => [b.from, b.to]), visual.max])).sort(
    (a, b) => a - b
  );

  return (
    <figure className="calc-visual-card">
      <figcaption className="calc-visual-title">{visual.title}</figcaption>
      <svg
        role="img"
        aria-label={`${visual.title}: ${visual.valueLabel}`}
        viewBox={`0 0 ${width} 84`}
        className="calc-svg"
      >
        {visual.bands.map((band, idx) => {
          const x1 = toX(band.from);
          const x2 = toX(band.to);
          return (
            <rect
              key={`${band.label}-${idx}`}
              x={x1}
              y={barY}
              width={Math.max(2, x2 - x1)}
              height={barH}
              fill={TONE_BG[band.tone]}
              stroke={TONE_FG[band.tone]}
              strokeWidth={1}
            />
          );
        })}

        <text
          x={labelX}
          y={15}
          textAnchor={anchor}
          fontSize="12"
          fontWeight="700"
          fill="var(--text-primary)"
          style={{ fontFamily: "var(--font-mono)" }}
        >
          {visual.valueLabel}
        </text>
        <polygon
          points={`${markerX - 5},${barY - 9} ${markerX + 5},${barY - 9} ${markerX},${barY - 2}`}
          fill="var(--text-primary)"
        />
        <line
          x1={markerX}
          y1={barY - 2}
          x2={markerX}
          y2={barY + barH + 3}
          stroke="var(--text-primary)"
          strokeWidth={2}
        />

        {ticks.map((t, i) => {
          const x = toX(t);
          const tickAnchor = i === 0 ? "start" : i === ticks.length - 1 ? "end" : "middle";
          return (
            <text
              key={t}
              x={x}
              y={barY + barH + 17}
              textAnchor={tickAnchor}
              fontSize="10"
              fill="var(--text-secondary)"
              style={{ fontFamily: "var(--font-mono)" }}
            >
              {formatTrClean(t, 1)}
            </text>
          );
        })}
      </svg>

      <ul className="calc-visual-legend">
        {visual.bands.map((band, idx) => (
          <li key={`${band.label}-${idx}`} className="calc-legend-item">
            <span className="calc-legend-dot" style={{ backgroundColor: TONE_FG[band.tone] }} aria-hidden="true" />
            <span>{band.label}</span>
          </li>
        ))}
      </ul>
      {visual.note && <p className="ui-field-hint">{visual.note}</p>}
    </figure>
  );
}

function StackedBarVisual({ visual }: { visual: Extract<OutputVisual, { kind: "stackedBar" }> }) {
  const width = 420;
  const barX = 96;
  const barMaxW = 196;
  const rowHeight = 38;
  const height = 24 + visual.bars.length * rowHeight;

  const maxTotal = Math.max(
    1,
    ...visual.bars.map((bar) => bar.segments.reduce((sum, seg) => sum + Math.max(0, seg.value), 0))
  );

  const legendMap = new Map<string, "info" | "warning" | "success">();
  for (const bar of visual.bars) {
    for (const seg of bar.segments) {
      if (!legendMap.has(seg.label)) legendMap.set(seg.label, seg.tone);
    }
  }

  return (
    <figure className="calc-visual-card">
      <figcaption className="calc-visual-title">{visual.title}</figcaption>
      <svg
        role="img"
        aria-label={`${visual.title}: ${visual.bars.map((b) => `${b.label} ${b.totalLabel}`).join("; ")}`}
        viewBox={`0 0 ${width} ${height}`}
        className="calc-svg"
      >
        {visual.bars.map((bar, rowIdx) => {
          const y = 14 + rowIdx * rowHeight;
          let currentX = barX;
          return (
            <g key={bar.label}>
              <text x={4} y={y + 15} fontSize="11.5" fontWeight="600" fill="var(--text-primary)">
                {bar.label}
              </text>
              <rect
                x={barX}
                y={y + 2}
                width={barMaxW}
                height={18}
                rx={4}
                fill="var(--bg-surface-subtle)"
                stroke="var(--border-subtle)"
              />
              {bar.segments.map((seg, segIdx) => {
                const segW = (Math.max(0, seg.value) / maxTotal) * barMaxW;
                const x = currentX;
                currentX += segW;
                if (segW <= 0) return null;
                return (
                  <rect
                    key={`${seg.label}-${segIdx}`}
                    x={x}
                    y={y + 2}
                    width={segW}
                    height={18}
                    fill={SEGMENT_COLOR[seg.tone]}
                  />
                );
              })}
              <text
                x={barX + barMaxW + 8}
                y={y + 15}
                fontSize="11"
                fill="var(--text-secondary)"
                style={{ fontFamily: "var(--font-mono)" }}
              >
                {bar.totalLabel}
              </text>
            </g>
          );
        })}
      </svg>

      <ul className="calc-visual-legend">
        {[...legendMap.entries()].map(([label, tone]) => (
          <li key={label} className="calc-legend-item">
            <span className="calc-legend-dot" style={{ backgroundColor: SEGMENT_COLOR[tone] }} aria-hidden="true" />
            <span>{label}</span>
          </li>
        ))}
      </ul>
    </figure>
  );
}

function DonutChartVisual({ visual }: { visual: Extract<OutputVisual, { kind: "donut" }> }) {
  const size = 196;
  const cx = size / 2;
  const cy = size / 2;
  const radius = 68;
  const strokeWidth = 30;
  const circumference = 2 * Math.PI * radius;
  const totalValue = Math.max(
    1e-6,
    visual.slices.reduce((sum, s) => sum + Math.max(0, s.value), 0)
  );

  let cumulativeFraction = 0;
  const segments = visual.slices.map((slice) => {
    const fraction = Math.max(0, slice.value) / totalValue;
    const dashLen = fraction * circumference;
    const dashOffset = -cumulativeFraction * circumference;
    cumulativeFraction += fraction;
    return { slice, dashLen, dashOffset };
  });

  const ariaSummary = visual.slices.map((s) => s.detailText).join(", ");

  return (
    <figure className="calc-visual-card">
      <figcaption className="calc-visual-title">{visual.title}</figcaption>
      <div className="calc-donut-layout">
        <svg
          role="img"
          aria-label={`${visual.title}: ${ariaSummary}`}
          viewBox={`0 0 ${size} ${size}`}
          className="calc-donut-svg"
        >
          <circle cx={cx} cy={cy} r={radius} fill="none" stroke="var(--bg-surface-subtle)" strokeWidth={strokeWidth} />
          {segments.map(({ slice, dashLen, dashOffset }) => (
            <circle
              key={slice.id}
              cx={cx}
              cy={cy}
              r={radius}
              fill="none"
              stroke={slice.color}
              strokeWidth={strokeWidth}
              strokeDasharray={`${dashLen} ${circumference}`}
              strokeDashoffset={dashOffset}
              transform={`rotate(-90 ${cx} ${cy})`}
            />
          ))}
          <text
            x={cx}
            y={visual.centerSublabel ? cy - 2 : cy + 6}
            textAnchor="middle"
            fontSize="24"
            fontWeight="700"
            fill="var(--text-primary)"
            style={{ fontFamily: "var(--font-mono)" }}
          >
            {visual.centerLabel}
          </text>
          {visual.centerSublabel && (
            <text x={cx} y={cy + 16} textAnchor="middle" fontSize="11.5" fontWeight="600" fill="var(--text-secondary)">
              {visual.centerSublabel}
            </text>
          )}
        </svg>

        <ul className="calc-donut-legend">
          {visual.slices.map((slice) => (
            <li key={slice.id} className="calc-donut-legend-item">
              <span className="calc-legend-dot" style={{ backgroundColor: slice.color }} aria-hidden="true" />
              <span className="calc-donut-legend-name">{slice.label}</span>
              <span className="calc-donut-legend-val mono-num">
                %{formatTrFixed(slice.pct, 1)} ({slice.value})
              </span>
            </li>
          ))}
        </ul>
      </div>
      {visual.note && <p className="ui-field-hint">{visual.note}</p>}
    </figure>
  );
}

/**
 * Tam vektörize Asit-Baz Nomogramı ("Yonca Yaprağı" — Arbus 1973 / DuBose).
 * Henderson-Hasselbalch pCO₂ izobarları, 6 güven bandı yaprağı + Normal elipsi ve
 * hasta koordinatı işaretlemesi saf erişilebilir SVG olarak çizilir.
 */
function AcidBaseNomogramVisual({ visual }: { visual: Extract<OutputVisual, { kind: "acidBaseNomogram" }> }) {
  const clipId = useId();

  const width = 600;
  const height = 472;
  const plotLeft = 62;
  const plotRight = 548;
  const plotTop = 58;
  const plotBottom = 410;
  const plotW = plotRight - plotLeft;
  const plotH = plotBottom - plotTop;

  const toX = (ph: number) => plotLeft + ((ph - NOMOGRAM_PH_MIN) / (NOMOGRAM_PH_MAX - NOMOGRAM_PH_MIN)) * plotW;
  const toY = (hco3: number) =>
    plotBottom - ((hco3 - NOMOGRAM_HCO3_MIN) / (NOMOGRAM_HCO3_MAX - NOMOGRAM_HCO3_MIN)) * plotH;

  const clampPh = (ph: number) => Math.min(NOMOGRAM_PH_MAX, Math.max(NOMOGRAM_PH_MIN, ph));
  const clampHco3 = (hco3: number) => Math.min(NOMOGRAM_HCO3_MAX, Math.max(NOMOGRAM_HCO3_MIN, hco3));

  const pointsToPath = (pts: readonly NomogramPoint[], close = false) => {
    if (pts.length === 0) return "";
    const body = pts
      .map((p, i) => `${i === 0 ? "M" : "L"} ${toX(p.ph).toFixed(1)},${toY(p.hco3).toFixed(1)}`)
      .join(" ");
    return close ? `${body} Z` : body;
  };

  const phMajorTicks = [7.0, 7.1, 7.2, 7.3, 7.4, 7.5, 7.6, 7.7, 7.8];
  const phMinorTicks = [7.05, 7.15, 7.25, 7.35, 7.45, 7.55, 7.65, 7.75];
  const hco3Ticks = [0, 4, 8, 12, 16, 20, 24, 28, 32, 36, 40, 44, 48, 52, 56, 60];

  const isobars = NOMOGRAM_PCO2_ISOBARS.map((pco2) => {
    const pts = generatePco2IsobarPoints(pco2, 0.01);
    const last = pts[pts.length - 1];
    const hitsTop = last ? Math.abs(last.hco3 - NOMOGRAM_HCO3_MAX) < 0.25 : false;
    return { pco2, path: pointsToPath(pts, false), last, hitsTop };
  });

  const normCx = toX(NOMOGRAM_NORMAL_ELLIPSE.cxPh);
  const normCy = toY(NOMOGRAM_NORMAL_ELLIPSE.cyHco3);
  const normRx = (NOMOGRAM_NORMAL_ELLIPSE.rxPh / (NOMOGRAM_PH_MAX - NOMOGRAM_PH_MIN)) * plotW;
  const normRy = (NOMOGRAM_NORMAL_ELLIPSE.ryHco3 / (NOMOGRAM_HCO3_MAX - NOMOGRAM_HCO3_MIN)) * plotH;

  const markerX = toX(clampPh(visual.ph));
  const markerY = toY(clampHco3(visual.hco3));
  const hhMarkerY = toY(clampHco3(visual.hhHco3));

  const markerColor =
    visual.regionId === "normal"
      ? "var(--status-success)"
      : visual.regionId === "mixed_or_borderline"
        ? "var(--status-warning)"
        : "var(--status-critical)";

  const markerSymbol =
    visual.regionId === "normal" ? "✓" : visual.regionId === "mixed_or_borderline" ? "▲" : "✕";

  // Koordinat etiketi kutusunun eksen dışına taşmaması için otomatik konumlama
  const badgeW = 156;
  const badgeH = 22;
  const placeLeft = markerX > plotRight - badgeW - 14;
  const badgeX = placeLeft
    ? Math.max(plotLeft + 4, markerX - badgeW - 10)
    : Math.min(plotRight - badgeW - 4, markerX + 10);
  const badgeY = markerY < plotTop + 34 ? markerY + 10 : markerY - badgeH - 10;

  const sampleBadge =
    visual.sampleType === "venous"
      ? "Venöz (VBG) — ABG bantları referans alınmıştır"
      : visual.sampleType === "capillary"
        ? "Kapiller (CBG) — ABG bantları referans alınmıştır"
        : "Arteriyel (ABG) referans nomogramı";

  const ariaDescription = [
    `${visual.title}.`,
    `Hasta koordinatı: pH ${formatTrFixed(visual.ph, 3)}, HCO₃⁻ ${formatTrFixed(visual.hco3, 1)} mmol/L, pCO₂ ${formatTrFixed(visual.pco2, 1)} mmHg.`,
    `Tespit edilen nomogram bölgesi: ${visual.regionLabel}.`,
    visual.outOfBounds ? "Değer grafik sınırları dışında olduğu için kenara sabitlenmiştir." : "",
  ]
    .filter(Boolean)
    .join(" ");

  return (
    <figure className="calc-visual-card calc-nomogram-card">
      <div className="calc-nomogram-head">
        <figcaption className="calc-visual-title">{visual.title}</figcaption>
        <span className="calc-nomogram-sample-pill">{sampleBadge}</span>
      </div>

      <svg
        role="img"
        aria-label={ariaDescription}
        viewBox={`0 0 ${width} ${height}`}
        className="calc-svg calc-nomogram-svg"
      >
        <defs>
          <clipPath id={clipId}>
            <rect x={plotLeft} y={plotTop} width={plotW} height={plotH} />
          </clipPath>
        </defs>

        {/* Plot zemini */}
        <rect
          x={plotLeft}
          y={plotTop}
          width={plotW}
          height={plotH}
          fill="var(--bg-surface)"
          stroke="var(--border-strong)"
          strokeWidth={1.2}
        />

        {/* Izgara çizgileri */}
        <g stroke="var(--border-subtle)" strokeWidth={0.7}>
          {phMinorTicks.map((t) => (
            <line
              key={`ph-min-${t}`}
              x1={toX(t)}
              y1={plotTop}
              x2={toX(t)}
              y2={plotBottom}
              strokeDasharray="2 3"
              opacity={0.65}
            />
          ))}
          {phMajorTicks.map((t) => (
            <line key={`ph-maj-${t}`} x1={toX(t)} y1={plotTop} x2={toX(t)} y2={plotBottom} />
          ))}
          {hco3Ticks.map((t) => (
            <line key={`hco3-${t}`} x1={plotLeft} y1={toY(t)} x2={plotRight} y2={toY(t)} />
          ))}
        </g>

        {/* 6 Yonca Yaprağı Güven Bandı (ayrı vektörize poligonlar) */}
        <g clipPath={`url(#${clipId})`}>
          {NOMOGRAM_BANDS.map((band) => {
            const isActive = visual.regionId === band.id;
            return (
              <path
                key={band.id}
                d={pointsToPath(band.polygon, true)}
                className={isActive ? "calc-nomogram-band is-active" : "calc-nomogram-band"}
              />
            );
          })}

          {/* Henderson-Hasselbalch pCO₂ İzobarları */}
          {isobars.map(({ pco2, path }) => (
            <path
              key={`iso-${pco2}`}
              d={path}
              fill="none"
              stroke={pco2 === 40 ? "var(--text-secondary)" : "var(--text-muted)"}
              strokeWidth={pco2 === 40 ? 1.25 : 0.8}
              strokeOpacity={pco2 === 40 ? 0.85 : 0.55}
            />
          ))}

          {/* Merkez Normal Elipsi */}
          <ellipse
            cx={normCx}
            cy={normCy}
            rx={normRx}
            ry={normRy}
            className={visual.regionId === "normal" ? "calc-nomogram-normal is-active" : "calc-nomogram-normal"}
          />

          {/* Band Etiketleri */}
          {NOMOGRAM_BANDS.map((band) => {
            const isActive = visual.regionId === band.id;
            const lx = toX(band.labelAnchor.ph);
            const ly = toY(band.labelAnchor.hco3);
            const boxW = 74;
            const boxH = band.shortLines.length * 11.5 + 6;
            return (
              <g key={`lbl-${band.id}`} pointerEvents="none">
                <rect
                  x={lx - boxW / 2}
                  y={ly - boxH / 2}
                  width={boxW}
                  height={boxH}
                  rx={3}
                  fill="var(--bg-surface)"
                  fillOpacity={isActive ? 0.94 : 0.84}
                  stroke={isActive ? "var(--clinical-primary)" : "var(--border-subtle)"}
                  strokeWidth={isActive ? 1 : 0.6}
                />
                {band.shortLines.map((line, i) => (
                  <text
                    key={line}
                    x={lx}
                    y={ly - (band.shortLines.length - 1) * 5.5 + i * 11.5 + 3}
                    textAnchor="middle"
                    fontSize="9.5"
                    fontWeight={isActive ? "700" : "600"}
                    fill={isActive ? "var(--clinical-primary)" : "var(--text-primary)"}
                  >
                    {line}
                  </text>
                ))}
              </g>
            );
          })}

          <text
            x={normCx}
            y={normCy + 3.5}
            textAnchor="middle"
            fontSize="9.5"
            fontWeight="700"
            fill={visual.regionId === "normal" ? "var(--status-success)" : "var(--text-primary)"}
          >
            Normal
          </text>

          {/* Kesikli eksen kılavuz çizgileri */}
          <line
            x1={markerX}
            y1={markerY}
            x2={markerX}
            y2={plotBottom}
            stroke={markerColor}
            strokeWidth={1}
            strokeDasharray="3 3"
            opacity={0.75}
          />
          <line
            x1={plotLeft}
            y1={markerY}
            x2={markerX}
            y2={markerY}
            stroke={markerColor}
            strokeWidth={1}
            strokeDasharray="3 3"
            opacity={0.75}
          />

          {/* Henderson-Hasselbalch uyumsuzluğu varsa hayalet nokta */}
          {visual.hhMismatch && (
            <g>
              <line
                x1={markerX}
                y1={markerY}
                x2={markerX}
                y2={hhMarkerY}
                stroke="var(--status-warning)"
                strokeWidth={1.3}
                strokeDasharray="3 2"
              />
              <circle
                cx={markerX}
                cy={hhMarkerY}
                r={5}
                fill="var(--bg-surface)"
                stroke="var(--status-warning)"
                strokeWidth={2}
              />
            </g>
          )}

          {/* Hasta Noktası İşaretçisi (renk + şekil ayrımı: Normal=daire, Karma=üçgen, Tekil anormal=kare) */}
          <circle cx={markerX} cy={markerY} r={8.5} fill={markerColor} fillOpacity={0.2} />
          {visual.regionId === "normal" ? (
            <circle cx={markerX} cy={markerY} r={5} fill={markerColor} stroke="var(--bg-surface)" strokeWidth={1.8} />
          ) : visual.regionId === "mixed_or_borderline" ? (
            <polygon
              points={`${markerX},${markerY - 6} ${markerX + 5.8},${markerY + 4.5} ${markerX - 5.8},${markerY + 4.5}`}
              fill={markerColor}
              stroke="var(--bg-surface)"
              strokeWidth={1.5}
            />
          ) : (
            <rect
              x={markerX - 4.8}
              y={markerY - 4.8}
              width={9.6}
              height={9.6}
              rx={1.5}
              fill={markerColor}
              stroke="var(--bg-surface)"
              strokeWidth={1.6}
            />
          )}

          {/* Koordinat Etiket Kutusu */}
          <g>
            <rect
              x={badgeX}
              y={badgeY}
              width={badgeW}
              height={badgeH}
              rx={4}
              fill="var(--bg-surface)"
              stroke={markerColor}
              strokeWidth={1.2}
            />
            <text
              x={badgeX + badgeW / 2}
              y={badgeY + 14.5}
              textAnchor="middle"
              fontSize="10"
              fontWeight="700"
              fill="var(--text-primary)"
              style={{ fontFamily: "var(--font-mono)" }}
            >
              pH {formatTrFixed(visual.ph, 3)} · HCO₃⁻ {formatTrFixed(visual.hco3, 1)}
            </text>
          </g>
        </g>

        {/* pCO₂ İzobar Etiketleri (plot üst ve sağ kenarında) */}
        <g fontSize="9" fill="var(--text-secondary)" style={{ fontFamily: "var(--font-mono)" }}>
          {isobars.map(({ pco2, last, hitsTop }) => {
            if (!last) return null;
            if (hitsTop) {
              const lx = toX(last.ph);
              if (lx < plotLeft + 10 || lx > plotRight - 6) return null;
              return (
                <text
                  key={`isolbl-${pco2}`}
                  x={lx}
                  y={plotTop + 11}
                  textAnchor="middle"
                  fontWeight={pco2 === 40 ? "700" : "500"}
                >
                  {pco2}
                </text>
              );
            }
            const ly = toY(last.hco3);
            if (ly < plotTop + 14 || ly > plotBottom - 6) return null;
            return (
              <text
                key={`isolbl-${pco2}`}
                x={plotRight + 5}
                y={ly + 3}
                textAnchor="start"
                fontWeight={pco2 === 40 ? "700" : "500"}
              >
                {pco2}
              </text>
            );
          })}
        </g>

        {/* Üst Eksen: [H⁺] (nmol/L) */}
        <g fontSize="9.5" fill="var(--text-secondary)" style={{ fontFamily: "var(--font-mono)" }}>
          {NOMOGRAM_H_PLUS_TICKS.map((h) => {
            const x = toX(hPlusToPh(h));
            if (x < plotLeft - 2 || x > plotRight + 2) return null;
            return (
              <g key={`hplus-${h}`}>
                <line x1={x} y1={plotTop - 4} x2={x} y2={plotTop} stroke="var(--text-secondary)" strokeWidth={1} />
                <text x={x} y={plotTop - 8} textAnchor="middle">
                  {h}
                </text>
              </g>
            );
          })}
        </g>
        <text
          x={(plotLeft + plotRight) / 2}
          y={24}
          textAnchor="middle"
          fontSize="10.5"
          fontWeight="600"
          fill="var(--text-secondary)"
        >
          Arteriyel [H⁺] (nmol/L)
        </text>

        {/* Alt Eksen: pH */}
        <g fontSize="10" fill="var(--text-primary)" style={{ fontFamily: "var(--font-mono)" }}>
          {phMajorTicks.map((t) => (
            <text key={`ph-lbl-${t}`} x={toX(t)} y={plotBottom + 16} textAnchor="middle">
              {formatTrFixed(t, 1)}
            </text>
          ))}
        </g>
        <text
          x={(plotLeft + plotRight) / 2}
          y={452}
          textAnchor="middle"
          fontSize="11"
          fontWeight="600"
          fill="var(--text-primary)"
        >
          Arteriyel Kan pH
        </text>

        {/* Sol Eksen: [HCO₃⁻] */}
        <g fontSize="9.5" fill="var(--text-primary)" style={{ fontFamily: "var(--font-mono)" }}>
          {hco3Ticks
            .filter((t) => t % 8 === 0 || t === 60 || t === 24)
            .map((t) => (
              <text key={`hco3-lbl-${t}`} x={plotLeft - 7} y={toY(t) + 3.5} textAnchor="end">
                {t}
              </text>
            ))}
        </g>
        <text
          x={18}
          y={(plotTop + plotBottom) / 2}
          textAnchor="middle"
          fontSize="10.5"
          fontWeight="600"
          fill="var(--text-primary)"
          transform={`rotate(-90 18 ${(plotTop + plotBottom) / 2})`}
        >
          Plazma [HCO₃⁻] (mmol/L)
        </text>

        {/* Sağ Kenar Etiketi: pCO₂ */}
        <text
          x={586}
          y={(plotTop + plotBottom) / 2}
          textAnchor="middle"
          fontSize="10"
          fontWeight="600"
          fill="var(--text-secondary)"
          transform={`rotate(90 586 ${(plotTop + plotBottom) / 2})`}
        >
          pCO₂ İzobarları (mmHg)
        </text>
      </svg>

      {/* Renk-bağımsız metin + sembol lejantı ve bölge özeti */}
      <div className="calc-nomogram-summary">
        <div className="calc-nomogram-region-row">
          <span
            className="calc-nomogram-symbol"
            style={{ color: markerColor, borderColor: markerColor }}
            aria-hidden="true"
          >
            {markerSymbol}
          </span>
          <strong>{visual.regionLabel}</strong>
          <span className="mono-num calc-nomogram-coords">
            pH {formatTrFixed(visual.ph, 3)} · pCO₂ {formatTrFixed(visual.pco2, 1)} mmHg · HCO₃⁻{" "}
            {formatTrFixed(visual.hco3, 1)} mmol/L
          </span>
        </div>
        <p className="ui-field-hint">{visual.regionSummary}</p>
        {visual.hhMismatch && (
          <p className="ui-field-hint">
            Kesikli halka, girilen pH ve pCO₂ ile Henderson-Hasselbalch denkleminden beklenen HCO₃⁻ (
            {formatTrFixed(visual.hhHco3, 1)} mmol/L) konumunu gösterir.
          </p>
        )}
      </div>

      {visual.note && <p className="ui-field-hint">{visual.note}</p>}
    </figure>
  );
}
