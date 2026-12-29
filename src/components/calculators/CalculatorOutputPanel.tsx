"use client";

import { useId } from "react";
import { Alert } from "@/components/ui/Alert";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { DataTable } from "@/components/ui/DataTable";
import { EmptyState } from "@/components/ui/EmptyState";
import { useToast } from "@/components/ui/Toast";
import { cx } from "@/components/ui/cx";
import { formatClinicalCopySummary, type CalculatorResult } from "@/lib/pediatrics";
import { CalculatorVisuals } from "./CalculatorVisuals";

const DISCLAIMER =
  "Bu araç klinik karar destek amaçlıdır; tedavi kararları hastanın klinik durumu ve kurum protokolleri ile birlikte değerlendirilmelidir.";

export interface CalculatorOutputPanelProps {
  result: CalculatorResult | null;
  emptyDescription?: string;
}

/**
 * Çıktı Ekranı: kritik/uyarı bildirimleri (`critical → warning`), birincil metrik kartları,
 * değerlendirme özeti ve kaynak notu, saf SVG görseller, vurgulu referans tabloları,
 * HBYS / Epikriz özeti (başlıkta hızlı kopyalama + tam `<pre>` blok) ve katlanır klinik notlar (`info`).
 */
export function CalculatorOutputPanel({ result, emptyDescription }: CalculatorOutputPanelProps) {
  const toast = useToast();
  const baseId = useId();

  async function copyText(text: string, label: string) {
    try {
      await navigator.clipboard.writeText(text);
      toast.show(`${label} panoya kopyalandı.`, { tone: "success" });
    } catch {
      toast.show("Panoya kopyalanamadı. Tarayıcı pano iznini kontrol edin.", { tone: "critical" });
    }
  }

  if (!result) {
    return (
      <Card title="Hesaplama çıktısı" headingLevel={3}>
        <div className="calc-output-stack">
          <EmptyState
            title="Hesaplama bekleniyor"
            description={emptyDescription ?? "Sonuçları görmek için gerekli parametreleri girin."}
          />
          <p className="calc-disclaimer">{DISCLAIMER}</p>
        </div>
      </Card>
    );
  }

  const copySummary = formatClinicalCopySummary(result);

  const criticalWarnings = result.warnings.filter((w) => w.severity === "critical");
  const warningAlerts = result.warnings.filter((w) => w.severity === "warning");
  const topWarnings = [...criticalWarnings, ...warningAlerts];
  const infoNotes = result.warnings.filter((w) => w.severity === "info");

  const metricsBlock =
    result.metrics.length > 0 ? (
      <div className="calc-metrics-grid">
        {result.metrics.map((metric) => (
          <div
            key={metric.id}
            className={cx("calc-metric-card", metric.primary && "primary", metric.tone && `tone-${metric.tone}`)}
          >
            <span className="calc-metric-label">{metric.label}</span>
            <div className="calc-metric-value-row">
              <span className="calc-metric-value mono-num">{metric.valueText}</span>
              {metric.unit && <span className="calc-metric-unit">{metric.unit}</span>}
            </div>
            {metric.sublabel && <p className="calc-metric-sub">{metric.sublabel}</p>}
          </div>
        ))}
      </div>
    ) : null;

  const hasEvalSection = Boolean(
    result.interpretation || result.sourceNote || metricsBlock || (result.visuals && result.visuals.length > 0)
  );

  const visualsBlock =
    result.visuals && result.visuals.length > 0 ? <CalculatorVisuals visuals={result.visuals} /> : null;

  const evalSection = hasEvalSection ? (
    <section className="calc-eval-section" aria-label="Değerlendirme özeti ve kaynak notu">
      {metricsBlock}
      {result.interpretation && (
        <div className={cx("calc-interpretation", result.interpretation.tone && `tone-${result.interpretation.tone}`)}>
          {result.interpretation.title && <strong>{result.interpretation.title}</strong>}
          <p>{result.interpretation.text}</p>
          {result.sourceNote && <p className="calc-source-note">{result.sourceNote}</p>}
        </div>
      )}
      {!result.interpretation && result.sourceNote && (
        <p className="calc-source-note calc-source-note-standalone">{result.sourceNote}</p>
      )}
      {visualsBlock}
    </section>
  ) : null;

  const tablesBlock = result.tables?.map((table, idx) => {
    const highlightedRows = new Set(table.highlightRows ?? []);
    const highlightedCols = new Set(table.highlightColumns ?? []);
    return (
      <DataTable
        key={`${baseId}-tbl-${idx}`}
        caption={table.caption}
        columns={table.columns.map((col, cIdx) => ({
          key: `col-${cIdx}`,
          header: col,
          rowHeader: cIdx === 0,
          align: cIdx === 0 ? "start" : "end",
          highlight: highlightedCols.has(cIdx),
          cell: (row: { id: number; cells: string[] }) =>
            cIdx === 0 ? row.cells[cIdx] : <span className="mono-num">{row.cells[cIdx]}</span>,
        }))}
        rows={table.rows.map((cells, id) => ({ id, cells }))}
        rowKey={(r) => String(r.id)}
        isRowHighlighted={(_, rowIdx) => highlightedRows.has(rowIdx)}
      />
    );
  });

  const copyBox = (
    <section className="calc-copy-box" aria-label="HBYS ve epikriz özeti">
      <div className="calc-copy-header">
        <h4>HBYS / Epikriz özeti</h4>
        <Button size="sm" variant="secondary" onClick={() => copyText(copySummary, "Klinik özet")}>
          Klinik özeti kopyala
        </Button>
      </div>
      <pre className="calc-summary-preview">{copySummary}</pre>
    </section>
  );

  const infoNotesBlock =
    infoNotes.length > 0 ? (
      <details className="calc-info-notes">
        <summary className="calc-info-notes-summary">Klinik notlar ({infoNotes.length})</summary>
        <div className="calc-info-notes-list">
          {infoNotes.map((w) => (
            <Alert key={w.id} tone="info" title={w.title}>
              {w.message}
            </Alert>
          ))}
        </div>
      </details>
    ) : null;

  return (
    <Card
      title="Hesaplama çıktısı"
      headingLevel={3}
      actions={
        <Button size="sm" variant="secondary" onClick={() => copyText(copySummary, "Klinik özet")}>
          Özeti kopyala
        </Button>
      }
    >
      <div className="calc-output-stack">
        {topWarnings.length > 0 && (
          <div className="calc-warnings-stack">
            {topWarnings.map((w) => (
              <Alert key={w.id} tone={w.severity} title={w.title}>
                {w.message}
              </Alert>
            ))}
          </div>
        )}

        {evalSection}
        {tablesBlock}
        {copyBox}
        {infoNotesBlock}

        <p className="calc-disclaimer">{DISCLAIMER}</p>
      </div>
    </Card>
  );
}
