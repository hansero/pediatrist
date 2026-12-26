"use client";

import type { Tone } from "@/components/ui/cx";
import { formatTrClean, formatTrFixed, type OutputVisual } from "@/lib/pediatrics";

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
