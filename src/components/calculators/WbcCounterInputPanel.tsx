"use client";

import { useCallback, useEffect, useId, useMemo, useRef, useState } from "react";
import { Alert } from "@/components/ui/Alert";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { Dialog } from "@/components/ui/Dialog";
import { Field } from "@/components/ui/Field";
import { cx } from "@/components/ui/cx";
import {
  OTHER_CELL_PRESETS,
  WBC_CELL_IDS,
  WBC_CELL_META,
  WBC_GRID_ORDER,
  WBC_MILESTONES,
  sanitizeOtherCellLabel,
  type WbcCellId,
  type WbcMilestone,
  type WbcNrbcMode,
} from "@/lib/pediatrics/formulas/wbcCounter";
import type { CalculatorDefinition, RawInputValues } from "@/lib/pediatrics/types";
import { formatTrFixed } from "@/lib/pediatrics/units";
import { playWbcClickTone, playWbcMilestoneChime, triggerWbcVibration } from "@/lib/pediatrics/wbcFeedback";
import { WbcCellIcon } from "./WbcCellIcon";

const MAX_UNDO_HISTORY = 200;
const MAX_CELL_COUNT = 9999;

const HOTKEY_TO_CELL: Record<string, WbcCellId> = {
  "1": "stab",
  "2": "seg",
  "3": "lym",
  "4": "baso",
  "5": "eos",
  "6": "mono",
  "7": "nrbc",
  "8": "other1",
  "9": "other2",
};

interface UndoEntry {
  cellId: WbcCellId;
  prevCount: number;
}

export interface WbcCounterInputPanelProps {
  tool: CalculatorDefinition;
  rawValues: RawInputValues;
  touched: Record<string, boolean>;
  fieldErrors: Record<string, string>;
  formError?: string;
  onChangeValue: (fieldId: string, raw: string) => void;
  onChangeUnit: (fieldId: string, unitId: string) => void;
  onBlurField: (fieldId: string) => void;
  onReset: () => void;
}

function parseNonNegInt(raw: string | undefined): number {
  const n = Number(raw ?? "0");
  if (!Number.isFinite(n) || n < 0) return 0;
  return Math.min(MAX_CELL_COUNT, Math.floor(n));
}

function isEditableElement(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  const tag = target.tagName;
  if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT") return true;
  return target.isContentEditable;
}

/**
 * Etkileşimli Periferik Yayma Lökosit Sayacı (GEN-05):
 * - 3×3 dokunmatik/tıklamalı hücre ızgarası + Numpad (1–9) mikroskop klavye kısayolları.
 * - 50 / 100 / 200 ilerleme halkaları ve seçilebilir hedef uyarısı.
 * - Artır/Azalt modu, Geri Al (Undo) yığını, Doğrudan Sayı Girişi, özelleştirilebilir Diğer 1/2 etiketi.
 * - Varsayılan pediatrik standart `nRBC Hariç` + tek tıkla `nRBC Dahil` geçişi.
 * - Hasta kimliği veya kalıcı arşiv yok; yalnızca sade RAM ekran gösterimi.
 */
export function WbcCounterInputPanel({
  tool,
  rawValues,
  touched,
  fieldErrors,
  formError,
  onChangeValue,
  onChangeUnit,
  onBlurField,
  onReset,
}: WbcCounterInputPanelProps) {
  const baseId = useId();
  const [direction, setDirection] = useState<"up" | "down">("up");
  const [editMode, setEditMode] = useState(false);
  const [undoStack, setUndoStack] = useState<UndoEntry[]>([]);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [soundEnabled, setSoundEnabled] = useState(true);
  const [vibrationEnabled, setVibrationEnabled] = useState(true);
  const [milestoneAlerts, setMilestoneAlerts] = useState<Record<WbcMilestone, boolean>>({
    50: false,
    100: true,
    200: true,
  });
  const [activeMilestone, setActiveMilestone] = useState<WbcMilestone | null>(null);
  const [confirmResetOpen, setConfirmResetOpen] = useState(false);

  // Doğrudan sayı girişi (ve Diğer 1/2 etiket düzenleme) diyaloğu
  const [editingCell, setEditingCell] = useState<WbcCellId | null>(null);
  const [directCountText, setDirectCountText] = useState("");
  const [directLabelText, setDirectLabelText] = useState("");
  const [directError, setDirectError] = useState<string | null>(null);
  const directInputRef = useRef<HTMLInputElement>(null);

  const nrbcMode: WbcNrbcMode = rawValues.nrbcMode?.raw === "included" ? "included" : "excluded";

  const counts = useMemo(() => {
    const out = {} as Record<WbcCellId, number>;
    for (const id of WBC_CELL_IDS) {
      out[id] = parseNonNegInt(rawValues[id]?.raw);
    }
    return out;
  }, [rawValues]);

  const wbcCounted =
    counts.stab + counts.seg + counts.lym + counts.baso + counts.eos + counts.mono + counts.other1 + counts.other2;
  const nrbcCounted = counts.nrbc;
  const totalAllCounted = wbcCounted + nrbcCounted;
  const activeTotal = nrbcMode === "excluded" ? wbcCounted : totalAllCounted;

  const other1Label = sanitizeOtherCellLabel(rawValues.other1Label?.raw, WBC_CELL_META.other1.shortLabel);
  const other2Label = sanitizeOtherCellLabel(rawValues.other2Label?.raw, WBC_CELL_META.other2.shortLabel);

  const wbcField = tool.inputs.find((f) => f.id === "wbc");
  const wbcEntry = rawValues.wbc ?? { raw: "", unitId: "per_ul" };
  const wbcUnitId = wbcEntry.unitId ?? "per_ul";
  const wbcError =
    Boolean(fieldErrors.wbc) && (Boolean(touched.wbc) || wbcEntry.raw.trim() !== "") ? fieldErrors.wbc : undefined;

  const getCellShortLabel = useCallback(
    (id: WbcCellId): string => {
      if (id === "other1") return other1Label;
      if (id === "other2") return other2Label;
      return WBC_CELL_META[id].shortLabel;
    },
    [other1Label, other2Label]
  );

  const applyCellUpdate = useCallback(
    (cellId: WbcCellId, nextCount: number, feedbackDirection: "up" | "down" | "silent") => {
      const clamped = Math.max(0, Math.min(MAX_CELL_COUNT, Math.floor(nextCount)));
      const prevCount = counts[cellId];
      if (clamped === prevCount) return;

      const delta = clamped - prevCount;
      const affectsActiveTotal = nrbcMode === "included" || cellId !== "nrbc";
      const prevActive = activeTotal;
      const nextActive = affectsActiveTotal ? prevActive + delta : prevActive;

      setUndoStack((prev) => [...prev.slice(-(MAX_UNDO_HISTORY - 1)), { cellId, prevCount }]);
      onChangeValue(cellId, String(clamped));

      // Hedef eşik kontrolü (yalnızca artarken geçilen en yüksek aktif eşik)
      let hitMilestone: WbcMilestone | null = null;
      if (affectsActiveTotal && delta > 0) {
        for (const m of WBC_MILESTONES) {
          if (milestoneAlerts[m] && prevActive < m && nextActive >= m) {
            hitMilestone = m;
          }
        }
      }

      if (hitMilestone !== null) {
        setActiveMilestone(hitMilestone);
        if (soundEnabled) playWbcMilestoneChime();
        if (vibrationEnabled) triggerWbcVibration("milestone");
      } else if (feedbackDirection !== "silent") {
        if (soundEnabled) playWbcClickTone(cellId, feedbackDirection);
        if (vibrationEnabled) triggerWbcVibration("tap");
      }
    },
    [activeTotal, counts, milestoneAlerts, nrbcMode, onChangeValue, soundEnabled, vibrationEnabled]
  );

  const handleCellTap = useCallback(
    (cellId: WbcCellId) => {
      const current = counts[cellId];
      if (direction === "up") {
        if (current >= MAX_CELL_COUNT) return;
        applyCellUpdate(cellId, current + 1, "up");
      } else {
        if (current <= 0) return;
        applyCellUpdate(cellId, current - 1, "down");
      }
    },
    [applyCellUpdate, counts, direction]
  );

  const handleUndo = useCallback(() => {
    if (undoStack.length === 0) return;
    const last = undoStack[undoStack.length - 1];
    setUndoStack((prev) => prev.slice(0, -1));
    onChangeValue(last.cellId, String(last.prevCount));
    if (vibrationEnabled) triggerWbcVibration("tap");
  }, [onChangeValue, undoStack, vibrationEnabled]);

  const handlePerformReset = useCallback(() => {
    setUndoStack([]);
    setDirection("up");
    setActiveMilestone(null);
    setConfirmResetOpen(false);
    onReset();
  }, [onReset]);

  const handleResetRequest = useCallback(() => {
    if (totalAllCounted === 0 && !wbcEntry.raw.trim()) {
      handlePerformReset();
      return;
    }
    setConfirmResetOpen(true);
  }, [handlePerformReset, totalAllCounted, wbcEntry.raw]);

  // Mikroskop klavye / Numpad kısayolları (1–9, -, Backspace / Ctrl+Z)
  useEffect(() => {
    function onKeyDown(e: KeyboardEvent) {
      if (editingCell !== null || activeMilestone !== null || confirmResetOpen) return;
      if (isEditableElement(e.target)) return;

      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "z") {
        if (undoStack.length > 0) {
          e.preventDefault();
          handleUndo();
        }
        return;
      }

      if (e.ctrlKey || e.metaKey || e.altKey) return;

      if (e.key === "Backspace") {
        if (undoStack.length > 0) {
          e.preventDefault();
          handleUndo();
        }
        return;
      }

      if (e.key === "-" || e.code === "NumpadSubtract") {
        e.preventDefault();
        setDirection((prev) => (prev === "up" ? "down" : "up"));
        return;
      }

      const digitMatch = /^Numpad([1-9])$/.exec(e.code);
      const digit = digitMatch ? digitMatch[1] : e.key;
      const cellId = HOTKEY_TO_CELL[digit];
      if (cellId) {
        e.preventDefault();
        handleCellTap(cellId);
      }
    }

    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [activeMilestone, confirmResetOpen, editingCell, handleCellTap, handleUndo, undoStack.length]);

  function openDirectDialog(cellId: WbcCellId) {
    setEditingCell(cellId);
    setDirectCountText(String(counts[cellId]));
    setDirectLabelText(cellId === "other1" ? other1Label : cellId === "other2" ? other2Label : "");
    setDirectError(null);
  }

  function submitDirectDialog(e: React.FormEvent) {
    e.preventDefault();
    if (!editingCell) return;
    const trimmed = directCountText.trim();
    if (!/^\d{1,4}$/.test(trimmed)) {
      setDirectError("0 ile 9999 arasında tam sayı girin.");
      return;
    }
    const parsed = Number(trimmed);
    if (editingCell === "other1") {
      onChangeValue("other1Label", sanitizeOtherCellLabel(directLabelText, WBC_CELL_META.other1.shortLabel));
    } else if (editingCell === "other2") {
      onChangeValue("other2Label", sanitizeOtherCellLabel(directLabelText, WBC_CELL_META.other2.shortLabel));
    }
    applyCellUpdate(editingCell, parsed, "silent");
    setEditingCell(null);
  }

  return (
    <Card
      title="Lökosit sayacı"
      headingLevel={3}
      actions={
        <div className="wbc-card-actions">
          <Button
            size="sm"
            variant={editMode ? "primary" : "secondary"}
            aria-pressed={editMode}
            onClick={() => setEditMode((prev) => !prev)}
          >
            {editMode ? "Düzenleme açık" : "Elle düzelt"}
          </Button>
          <Button
            size="sm"
            variant={settingsOpen ? "primary" : "secondary"}
            aria-expanded={settingsOpen}
            aria-controls={`${baseId}-settings`}
            onClick={() => setSettingsOpen((prev) => !prev)}
          >
            Ayarlar
          </Button>
          <Button size="sm" variant="secondary" onClick={handleResetRequest}>
            Sıfırla
          </Button>
        </div>
      }
    >
      <div className="wbc-counter-stack">
        {formError && <Alert tone="critical">{formError}</Alert>}

        {/* Hedef ilerleme halkaları (50 / 100 / 200) */}
        <div className="wbc-milestones" role="group" aria-label="Hedef sayım ilerleme göstergeleri">
          {WBC_MILESTONES.map((target) => {
            const pct = Math.min(1, activeTotal / target);
            const reached = activeTotal >= target;
            const alertOn = milestoneAlerts[target];
            const radius = 17;
            const circumference = 2 * Math.PI * radius;
            const offset = circumference * (1 - pct);
            return (
              <button
                key={target}
                type="button"
                className={cx("wbc-milestone-item", reached && "reached", alertOn && "alert-on")}
                aria-pressed={alertOn}
                aria-label={`${target} hedef bildirimi ${alertOn ? "açık" : "kapalı"}${reached ? " (ulaşıldı)" : ""}`}
                title={
                  alertOn
                    ? `${target} hedef bildirimi açık (%${formatTrFixed(pct * 100, 0)}) — kapatmak için tıklayın`
                    : `${target} hedef bildirimi kapalı (%${formatTrFixed(pct * 100, 0)}) — açmak için tıklayın`
                }
                onClick={() => setMilestoneAlerts((prev) => ({ ...prev, [target]: !prev[target] }))}
              >
                <svg viewBox="0 0 42 42" className="wbc-milestone-ring" aria-hidden="true">
                  <circle cx="21" cy="21" r={radius} className="wbc-ring-track" />
                  <circle
                    cx="21"
                    cy="21"
                    r={radius}
                    className="wbc-ring-fill"
                    strokeDasharray={circumference}
                    strokeDashoffset={offset}
                    transform="rotate(-90 21 21)"
                  />
                </svg>
                <span className="wbc-milestone-label mono-num">{reached ? `✓${target}` : target}</span>
              </button>
            );
          })}
        </div>

        {/* Ana sayaç kontrol çubuğu */}
        <div className="wbc-control-bar">
          <div className="wbc-direction-switch" role="group" aria-label="Sayım yönü">
            <button
              type="button"
              className={cx("wbc-dir-btn", direction === "up" && "active-up")}
              aria-pressed={direction === "up"}
              onClick={() => setDirection("up")}
            >
              + Artır
            </button>
            <button
              type="button"
              className={cx("wbc-dir-btn", direction === "down" && "active-down")}
              aria-pressed={direction === "down"}
              onClick={() => setDirection("down")}
            >
              − Azalt
            </button>
          </div>

          <div className="wbc-total-display" aria-live="polite" aria-atomic="true">
            <span className="wbc-total-number mono-num" data-testid="wbc-active-total">
              {activeTotal}
            </span>
            <span className="wbc-total-caption">
              {nrbcMode === "excluded"
                ? nrbcCounted > 0
                  ? `WBC (+ ${nrbcCounted} nRBC)`
                  : "WBC (nRBC hariç)"
                : "Toplam (nRBC dahil)"}
            </span>
          </div>

          <Button
            size="sm"
            variant="secondary"
            disabled={undoStack.length === 0}
            onClick={handleUndo}
            title="Son işlemi geri al (Backspace veya Ctrl+Z)"
          >
            ↶ Geri Al
          </Button>
        </div>

        {/* Tek tık nRBC sayım modu seçici */}
        <div className="wbc-mode-bar" role="group" aria-label="nRBC sayım modu">
          <button
            type="button"
            className={cx("wbc-mode-btn", nrbcMode === "excluded" && "active")}
            aria-pressed={nrbcMode === "excluded"}
            onClick={() => onChangeValue("nrbcMode", "excluded")}
          >
            nRBC Hariç (Pediatrik Standart)
          </button>
          <button
            type="button"
            className={cx("wbc-mode-btn", nrbcMode === "included" && "active")}
            aria-pressed={nrbcMode === "included"}
            onClick={() => onChangeValue("nrbcMode", "included")}
          >
            nRBC Toplama Dahil
          </button>
        </div>

        {/* Açılır Ayarlar paneli (Ses, Titreşim, Eşik Bildirimleri) */}
        {settingsOpen && (
          <section id={`${baseId}-settings`} className="wbc-settings-panel" aria-label="Sayaç ayarları">
            <div className="wbc-settings-row">
              <span className="wbc-settings-title">Hedef bildirimleri</span>
              <div className="wbc-settings-chips">
                {WBC_MILESTONES.map((m) => (
                  <button
                    key={m}
                    type="button"
                    className={cx("calc-chip", milestoneAlerts[m] && "active")}
                    aria-pressed={milestoneAlerts[m]}
                    onClick={() => setMilestoneAlerts((prev) => ({ ...prev, [m]: !prev[m] }))}
                  >
                    {m}
                  </button>
                ))}
              </div>
            </div>
            <div className="wbc-settings-row">
              <span className="wbc-settings-title">Geri bildirim</span>
              <div className="wbc-settings-chips">
                <button
                  type="button"
                  className={cx("calc-chip", soundEnabled && "active")}
                  aria-pressed={soundEnabled}
                  onClick={() => setSoundEnabled((prev) => !prev)}
                >
                  Ses: {soundEnabled ? "Açık" : "Kapalı"}
                </button>
                <button
                  type="button"
                  className={cx("calc-chip", vibrationEnabled && "active")}
                  aria-pressed={vibrationEnabled}
                  onClick={() => setVibrationEnabled((prev) => !prev)}
                >
                  Titreşim: {vibrationEnabled ? "Açık" : "Kapalı"}
                </button>
              </div>
            </div>
            <p className="ui-field-hint">
              Klavye kısayolları: Numpad / 1–9 hücre sayar, <code>-</code> artır/azalt değiştirir,{" "}
              <code>Backspace</code> veya <code>Ctrl+Z</code> geri alır.
            </p>
          </section>
        )}

        {/* 3×3 Hücre Düğme Izgarası */}
        <div
          className={cx("wbc-cell-grid", editMode && "is-edit-mode")}
          role="group"
          aria-label="Hücre sayım düğmeleri"
        >
          {WBC_GRID_ORDER.map((cellId) => {
            const meta = WBC_CELL_META[cellId];
            const count = counts[cellId];
            const label = getCellShortLabel(cellId);
            const actionVerb = editMode ? "doğrudan düzenle" : direction === "up" ? "artır" : "azalt";
            return (
              <div key={cellId} className={cx("wbc-cell-tile", count > 0 && "has-count")}>
                <button
                  type="button"
                  className={cx("wbc-cell-btn", direction === "down" && "mode-down", editMode && "mode-edit")}
                  aria-label={`${label} (${meta.codeLabel}): ${count} — ${actionVerb} (tuş ${meta.hotkey})`}
                  onClick={() => (editMode ? openDirectDialog(cellId) : handleCellTap(cellId))}
                  onContextMenu={(e) => {
                    e.preventDefault();
                    openDirectDialog(cellId);
                  }}
                >
                  <span className="wbc-cell-hotkey" aria-hidden="true">
                    {meta.hotkey}
                  </span>
                  <span className={cx("wbc-cell-badge mono-num", count > 0 && "nonzero")} aria-hidden="true">
                    {count}
                  </span>
                  <WbcCellIcon cellId={cellId} className="wbc-cell-svg" />
                  <span className="wbc-cell-name">{label}</span>
                  <span className="wbc-cell-code">{meta.codeLabel}</span>
                </button>

                <button
                  type="button"
                  className="wbc-cell-edit-btn"
                  aria-label={`${label} için doğrudan sayı gir`}
                  title="Doğrudan sayı gir (veya sağ tıkla)"
                  onClick={() => openDirectDialog(cellId)}
                >
                  ✎
                </button>
              </div>
            );
          })}
        </div>

        <p className="ui-field-hint wbc-hotkey-bar">
          Kısayol: <code>1–9</code> say · <code>-</code> artır/azalt · <code>Backspace</code> geri al · hedef halkasına
          tıklayarak bildirim aç/kapat.
        </p>

        {/* İsteğe bağlı Toplam WBC girişi (/µL ↔ 10⁹/L) */}
        {wbcField && wbcField.kind === "number" && (
          <Field label={wbcField.label} hint={wbcField.hint} error={wbcError} required={false}>
            {(p) => (
              <div className="calc-input-row">
                <input
                  {...p}
                  type="text"
                  inputMode="decimal"
                  autoComplete="off"
                  autoCorrect="off"
                  spellCheck={false}
                  placeholder={wbcUnitId === "e9_l" ? "ör. 12,5" : "ör. 12500"}
                  className="form-input calc-mono-input"
                  value={wbcEntry.raw}
                  onChange={(e) => onChangeValue("wbc", e.target.value)}
                  onBlur={() => onBlurField("wbc")}
                />
                <div className="calc-unit-switch" role="group" aria-label="Toplam Lökosit (WBC) birimi">
                  {wbcField.units?.map((unit) => {
                    const selected = wbcUnitId === unit.id;
                    return (
                      <button
                        key={unit.id}
                        type="button"
                        className={cx("calc-unit-btn", selected && "active")}
                        aria-pressed={selected}
                        onClick={() => onChangeUnit("wbc", unit.id)}
                      >
                        {unit.label}
                      </button>
                    );
                  })}
                </div>
              </div>
            )}
          </Field>
        )}
      </div>

      {/* Hedef sayıma ulaşma diyaloğu */}
      <Dialog
        open={activeMilestone !== null}
        onClose={() => setActiveMilestone(null)}
        title={`Toplam sayım ${activeMilestone ?? ""} oldu`}
        description={
          nrbcMode === "excluded"
            ? `${activeMilestone ?? ""} lökosit sayım hedefine ulaşıldı. Sağdaki sonuç tablosunu ve HBYS özetini inceleyebilir veya sayıma devam edebilirsiniz.`
            : `${activeMilestone ?? ""} toplam hücre sayım hedefine ulaşıldı. Sonuçları inceleyebilir veya sayıma devam edebilirsiniz.`
        }
        role="alertdialog"
      >
        <div className="ui-dialog-actions">
          <Button type="button" onClick={() => setActiveMilestone(null)}>
            Tamam, devam et
          </Button>
        </div>
      </Dialog>

      {/* Doğrudan sayı girişi ve Diğer 1/2 etiket düzenleme diyaloğu */}
      <Dialog
        open={editingCell !== null}
        onClose={() => setEditingCell(null)}
        title={editingCell ? `Doğrudan sayı girişi — ${getCellShortLabel(editingCell)}` : "Doğrudan sayı girişi"}
        initialFocusRef={directInputRef}
      >
        <form className="auth-stack" onSubmit={submitDirectDialog} noValidate>
          {directError && <Alert tone="critical">{directError}</Alert>}
          <Field label="Hücre sayısı" hint="0 ile 9999 arasında tam sayı girin." required>
            {(p) => (
              <input
                {...p}
                ref={directInputRef}
                type="text"
                inputMode="numeric"
                autoComplete="off"
                className="form-input calc-mono-input"
                value={directCountText}
                onChange={(e) => {
                  setDirectCountText(e.target.value);
                  setDirectError(null);
                }}
              />
            )}
          </Field>

          {editingCell && WBC_CELL_META[editingCell].customizable && (
            <div className="wbc-direct-label-box">
              <Field label="Hücre etiketi (isteğe bağlı)" hint="En fazla 24 karakter; hızlı ön ayar seçebilirsiniz.">
                {(p) => (
                  <input
                    {...p}
                    type="text"
                    maxLength={24}
                    autoComplete="off"
                    className="form-input"
                    value={directLabelText}
                    onChange={(e) => setDirectLabelText(e.target.value)}
                  />
                )}
              </Field>
              <div className="wbc-settings-chips" role="group" aria-label="Hızlı hücre etiketi ön ayarları">
                {OTHER_CELL_PRESETS.map((preset) => (
                  <button
                    key={preset}
                    type="button"
                    className={cx("calc-chip", directLabelText === preset && "active")}
                    onClick={() => setDirectLabelText(preset)}
                  >
                    {preset}
                  </button>
                ))}
              </div>
            </div>
          )}

          <div className="ui-dialog-actions">
            <Button type="button" variant="secondary" onClick={() => setEditingCell(null)}>
              Vazgeç
            </Button>
            <Button type="submit">Uygula</Button>
          </div>
        </form>
      </Dialog>

      {/* Sıfırlama onay diyaloğu */}
      <Dialog
        open={confirmResetOpen}
        onClose={() => setConfirmResetOpen(false)}
        title="Sayacı sıfırla"
        description={`Mevcut sayım (${totalAllCounted} hücre) ve girilen WBC değeri tamamen temizlenecektir.`}
        role="alertdialog"
      >
        <div className="ui-dialog-actions">
          <Button type="button" variant="secondary" onClick={() => setConfirmResetOpen(false)}>
            Vazgeç
          </Button>
          <Button type="button" variant="danger" onClick={handlePerformReset}>
            Evet, sıfırla
          </Button>
        </div>
      </Dialog>
    </Card>
  );
}
