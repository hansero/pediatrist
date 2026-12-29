"use client";

import React, { useRef, useState } from "react";
import { LIMITS } from "@shared/constants";
import { Alert } from "@/components/ui/Alert";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { Dialog } from "@/components/ui/Dialog";
import { Field } from "@/components/ui/Field";
import { useToast } from "@/components/ui/Toast";
import { useAsyncAction } from "@/hooks/useAsyncAction";
import { updateCalculatorConfig } from "@/lib/firebase/callables";
import type { CalculatorDefinition, CalculatorResult } from "@/lib/pediatrics";
import type { CalculatorNote } from "@/lib/pediatrics/config";

const dateFormat = new Intl.DateTimeFormat("tr-TR", { dateStyle: "medium", timeStyle: "short" });

export interface CalculatorReferencePanelProps {
  tool: CalculatorDefinition;
  result: CalculatorResult | null;
  note: CalculatorNote | null;
  notesLoading: boolean;
  isAdmin: boolean;
  onEditNote?: () => void;
}

/**
 * Referans Ekranı (F16.3): 5 standart şeffaflık bölümü — formül, girilen değerlerle canlı adım çözüm,
 * geçerlilik/kısıtlar, bilimsel kaynaklar ve kurumun protokol notu (`calculators_config/{id}`).
 */
export function CalculatorReferencePanel({
  tool,
  result,
  note,
  notesLoading,
  isAdmin,
  onEditNote,
}: CalculatorReferencePanelProps) {
  return (
    <Card title={`${tool.shortTitle} — Referans ve Protokol`} headingLevel={3}>
      <div className="calc-ref-stack">
        {tool.summary && <p className="calc-ref-summary">{tool.summary}</p>}
        <section className="calc-ref-section">
          <h4>1. Formül ve algoritma</h4>
          <ul className="calc-ref-list">
            {tool.formulaSummary.map((line, i) => (
              <li key={i}>{line}</li>
            ))}
          </ul>
        </section>

        <section className="calc-ref-section">
          <h4>2. Canlı adım adım çözüm</h4>
          {result ? (
            <ol className="calc-steps-list">
              {result.steps.map((step, i) => (
                <li key={i} className="calc-step-item">
                  <span className="calc-step-label">{step.label}</span>
                  <span className="calc-step-expr mono-num">{step.expression}</span>
                  <strong className="calc-step-res mono-num">= {step.resultText}</strong>
                </li>
              ))}
            </ol>
          ) : (
            <p className="page-header-subtitle">
              Girilen değerlerle canlı adım adım çözümü görmek için Hesapla sekmesinden gerekli parametreleri girin.
            </p>
          )}
        </section>

        <section className="calc-ref-section">
          <h4>3. Geçerlilik aralığı, varsayımlar ve kısıtlar</h4>
          <ul className="calc-ref-list">
            {tool.validityAndLimits.map((item, i) => (
              <li key={i}>{item}</li>
            ))}
          </ul>
        </section>

        <section className="calc-ref-section">
          <h4>4. Bilimsel yayınlar ve kılavuzlar</h4>
          <ul className="calc-ref-list">
            {tool.references.map((ref, i) => (
              <li key={i}>
                <span>{ref.citation}</span>
                {ref.accessedDate && <span className="calc-ref-accessed"> (Erişim: {ref.accessedDate})</span>}
                {(ref.doi || ref.pmid || ref.url) && (
                  <span className="calc-ref-links">
                    {ref.doi && (
                      <a href={`https://doi.org/${ref.doi}`} target="_blank" rel="noopener noreferrer">
                        DOI: {ref.doi}
                        <span className="sr-only"> (yeni sekmede açılır)</span>
                      </a>
                    )}
                    {ref.pmid && (
                      <a
                        href={`https://pubmed.ncbi.nlm.nih.gov/${ref.pmid}/`}
                        target="_blank"
                        rel="noopener noreferrer"
                      >
                        PMID: {ref.pmid}
                        <span className="sr-only"> (yeni sekmede açılır)</span>
                      </a>
                    )}
                    {ref.url && (
                      <a href={ref.url} target="_blank" rel="noopener noreferrer">
                        {ref.urlLabel ?? "Kaynak"}
                        <span className="sr-only"> (yeni sekmede açılır)</span>
                      </a>
                    )}
                  </span>
                )}
              </li>
            ))}
          </ul>
        </section>

        <section className="calculator-note" aria-label={`${tool.title}: klinik protokol notu`}>
          <h4>5. Kurumun klinik protokol notu</h4>
          {notesLoading ? (
            <p className="page-header-subtitle">Yükleniyor…</p>
          ) : note ? (
            <>
              <p className="calculator-note-text">{note.protocolNote}</p>
              <p className="page-header-subtitle">
                {note.updatedByName || "Eğitim sorumlusu"}
                {note.updatedAtMs ? ` · ${dateFormat.format(note.updatedAtMs)}` : ""}
              </p>
            </>
          ) : (
            <p className="page-header-subtitle">Eğitim sorumlusu henüz protokol notu eklemedi.</p>
          )}
          {isAdmin && onEditNote && (
            <div className="ui-actions">
              <Button size="sm" variant="secondary" onClick={onEditNote}>
                {note ? "Notu düzenle" : "Not ekle"}
                <span className="sr-only"> ({tool.title})</span>
              </Button>
            </div>
          )}
        </section>
      </div>
    </Card>
  );
}

export function NoteDialog({
  tool,
  current,
  onClose,
}: {
  tool: CalculatorDefinition | null;
  current: string;
  onClose: () => void;
}) {
  const toast = useToast();
  const [text, setText] = useState(current);
  const save = useAsyncAction(updateCalculatorConfig);
  const ref = useRef<HTMLTextAreaElement>(null);

  function close() {
    if (save.pending) return;
    onClose();
  }

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!tool) return;
    const res = await save.run({ calculatorId: tool.id, protocolNote: text });
    if (res) {
      toast.show(res.cleared ? "Protokol notu kaldırıldı." : "Protokol notu kaydedildi.", { tone: "success" });
      onClose();
    }
  }

  return (
    <Dialog
      open={tool !== null}
      onClose={close}
      title="Klinik protokol notu"
      description={tool?.title}
      initialFocusRef={ref}
      dismissible={!save.pending}
    >
      <form className="auth-stack" onSubmit={onSubmit} noValidate>
        {save.error && <Alert tone="critical">{save.error}</Alert>}
        <Field
          label="Protokol notu"
          hint={`Kurum protokolüne yönlendiren kısa not (en fazla ${LIMITS.protocolNoteLength} karakter). Boş bırakılırsa not kaldırılır.`}
        >
          {(p) => (
            <textarea
              {...p}
              ref={ref}
              className="form-textarea"
              rows={5}
              value={text}
              onChange={(e) => setText(e.target.value)}
            />
          )}
        </Field>
        <div className="ui-dialog-actions">
          <Button variant="secondary" onClick={close} disabled={save.pending}>
            Vazgeç
          </Button>
          <Button type="submit" loading={save.pending} loadingText="Kaydediliyor…">
            Kaydet
          </Button>
        </div>
      </form>
    </Dialog>
  );
}
