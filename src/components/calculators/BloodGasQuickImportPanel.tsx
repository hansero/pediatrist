"use client";

import {
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
  type ChangeEvent,
  type ClipboardEvent,
  type DragEvent,
} from "react";
import type { BloodGasImportParamId, BloodGasImportUnitId } from "@shared/constants";
import { Alert } from "@/components/ui/Alert";
import { Button } from "@/components/ui/Button";
import { StatusChip } from "@/components/ui/StatusChip";
import { extractBloodGasFromImage, toUserMessage } from "@/lib/firebase/callables";
import {
  BLOOD_GAS_IMPORT_PARAM_MAP,
  checkImportedBloodGasConsistency,
  parseBloodGasText,
  type ParsedBloodGasCandidate,
} from "@/lib/pediatrics/parsers/bloodGasTextParser";
import {
  extractPdfTextOrRenderPage,
  isImageFile,
  isPdfFile,
  isSupportedLabFile,
  type PreparedCloudImage,
} from "@/lib/pediatrics/parsers/labLocalExtractor";
import { formatTrClean, parseDecimalInput } from "@/lib/pediatrics/units";
import { LabImageCropper } from "./LabImageCropper";

export interface BloodGasQuickImportApplyPayload {
  entries: Array<{ paramId: BloodGasImportParamId; raw: string; unitId?: BloodGasImportUnitId }>;
}

export interface BloodGasQuickImportPanelProps {
  /** Kurumsal `config/security.enableCloudBloodGasImport` bayrağı açık mı? */
  cloudBloodGasImportEnabled: boolean;
  onApply: (payload: BloodGasQuickImportApplyPayload) => void;
}

interface EditableImportRow {
  paramId: BloodGasImportParamId;
  selected: boolean;
  rawValue: string;
  unitId?: BloodGasImportUnitId;
  unitInferred: boolean;
  unitAmbiguous: boolean;
  confidence: "high" | "medium";
  occurrenceCount: number;
  editedByUser: boolean;
}

type ImportSourceKind = "text_paste" | "pdf_text" | "cloud_vision";

/** Aktarım sonrası unutulan hasta verisi için otomatik bellek temizleme süresi (12 dk). */
const QUICK_IMPORT_AUTO_CLEAR_MS = 12 * 60 * 1000;

function toEditableRows(candidates: readonly ParsedBloodGasCandidate[]): EditableImportRow[] {
  return candidates.map((c) => {
    const ambiguous = Boolean(c.unitAmbiguous || (BLOOD_GAS_IMPORT_PARAM_MAP.get(c.paramId)?.units && !c.unitId));
    return {
      paramId: c.paramId,
      selected: !ambiguous,
      rawValue: c.rawValue,
      unitId: c.unitId,
      unitInferred: c.unitInferred,
      unitAmbiguous: ambiguous,
      confidence: c.confidence,
      occurrenceCount: c.occurrenceCount,
      editedByUser: false,
    };
  });
}

function validateRowValue(row: EditableImportRow): string | null {
  const meta = BLOOD_GAS_IMPORT_PARAM_MAP.get(row.paramId);
  if (!meta) return "Bilinmeyen parametre.";
  const parsed = parseDecimalInput(row.rawValue);
  if (parsed === null) return "Geçerli bir sayı girin.";
  if (meta.units && !row.unitId) return "Birim seçin.";
  const unit = row.unitId ? meta.units?.find((u) => u.id === row.unitId) : undefined;
  const canonical = unit ? unit.toCanonical(parsed) : parsed;
  if (canonical < meta.hardMin || canonical > meta.hardMax) {
    return `Sınır dışı (${formatTrClean(meta.hardMin, 2)}–${formatTrClean(meta.hardMax, 2)}${meta.canonicalUnit ? ` ${meta.canonicalUnit}` : ""}).`;
  }
  return null;
}

function sourceBadgeLabel(source: ImportSourceKind): string {
  if (source === "pdf_text") return "PDF metin katmanı (yerel)";
  if (source === "cloud_vision") return "Bulut görsel okuma (europe-west1)";
  return "Metin ayrıştırma (yerel)";
}

function CameraIcon() {
  return (
    <svg
      width={16}
      height={16}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={2}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="M14.5 4h-5L7 7H4a2 2 0 0 0-2 2v9a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2V9a2 2 0 0 0-2-2h-3l-2.5-3z" />
      <circle cx={12} cy={13} r={3} />
    </svg>
  );
}

/**
 * GEN-06 Kan Gazı Analizi Hızlı Aktar sekmesi:
 * - Metin yapıştırma (HBYS / e-Nabız / cihaz çıktısı) ve metin katmanlı PDF %100 tarayıcı belleğinde işlenir.
 * - Termal fiş fotoğrafı, ekran görüntüsü ve taranmış PDF için (ayrı `enableCloudBloodGasImport` bayrağı açıkken)
 *   zorunlu kırpma + 90° döndürme + karartma + EXIF temizleme + hekim teyidi sonrası yalnızca 16 sayısal parametre okunur.
 * - Onay tablosunda canlı Henderson-Hasselbalch (pH–pCO₂–HCO₃⁻) tutarlılık denetimi çalışır;
 *   örnek türü (ABG/VBG/CBG), solunumsal süreç ve yaş grubu asla otomatik değiştirilmez.
 */
export function BloodGasQuickImportPanel({ cloudBloodGasImportEnabled, onApply }: BloodGasQuickImportPanelProps) {
  const textareaId = useId();
  const fileInputId = useId();
  const cameraInputId = useId();
  const tableCaptionId = useId();
  const fileInputRef = useRef<HTMLInputElement>(null);
  const cameraInputRef = useRef<HTMLInputElement>(null);

  const [rawText, setRawText] = useState("");
  const [rows, setRows] = useState<EditableImportRow[]>([]);
  const [hasParsed, setHasParsed] = useState(false);
  const [unmatchedCount, setUnmatchedCount] = useState(0);
  const [sourceKind, setSourceKind] = useState<ImportSourceKind | null>(null);

  const [busy, setBusy] = useState(false);
  const [statusNote, setStatusNote] = useState<string | null>(null);
  const [extractError, setExtractError] = useState<string | null>(null);
  const [dragActive, setDragActive] = useState(false);
  const [pendingCrop, setPendingCrop] = useState<{ url: string; fileName: string } | null>(null);
  const [lastAppliedCount, setLastAppliedCount] = useState<number | null>(null);

  useEffect(() => {
    return () => {
      if (pendingCrop?.url) URL.revokeObjectURL(pendingCrop.url);
    };
  }, [pendingCrop]);

  useEffect(() => {
    if (lastAppliedCount === null) return;
    const timer = window.setTimeout(() => {
      setPendingCrop((prev) => {
        if (prev?.url) URL.revokeObjectURL(prev.url);
        return null;
      });
      setRawText("");
      setRows([]);
      setHasParsed(false);
      setUnmatchedCount(0);
      setSourceKind(null);
      setExtractError(null);
      setStatusNote(null);
      setLastAppliedCount(null);
    }, QUICK_IMPORT_AUTO_CLEAR_MS);
    return () => window.clearTimeout(timer);
  }, [lastAppliedCount]);

  function clearPendingCrop() {
    setPendingCrop((prev) => {
      if (prev?.url) URL.revokeObjectURL(prev.url);
      return null;
    });
  }

  function openImageInCropper(blob: Blob, fileName: string, note?: string) {
    if (!cloudBloodGasImportEnabled) {
      setExtractError(
        "Kan gazı bulut görsel okuma bu ortamda kapalıdır. Metin katmanlı PDF yükleyebilir veya HBYS / cihaz metnini sağdaki alana yapıştırabilirsiniz."
      );
      return;
    }
    const url = URL.createObjectURL(blob);
    setPendingCrop((prev) => {
      if (prev?.url) URL.revokeObjectURL(prev.url);
      return { url, fileName };
    });
    setStatusNote(note ?? null);
    setExtractError(null);
  }

  function runTextParse(textToParse: string, kind: ImportSourceKind = "text_paste") {
    setExtractError(null);
    const trimmed = textToParse.trim();
    if (!trimmed) {
      setRows([]);
      setHasParsed(false);
      setUnmatchedCount(0);
      setSourceKind(null);
      return;
    }
    const parsed = parseBloodGasText(trimmed);
    setRows(toEditableRows(parsed.candidates));
    setUnmatchedCount(parsed.unmatchedLines.length);
    setSourceKind(kind);
    setHasParsed(true);
  }

  async function processFile(file: File) {
    setExtractError(null);
    setStatusNote(null);

    if (!isSupportedLabFile(file)) {
      setExtractError("Desteklenmeyen dosya türü. PNG, JPEG, WebP fiş fotoğrafı/ekran görüntüsü veya PDF seçin.");
      return;
    }

    if (isPdfFile(file)) {
      setBusy(true);
      try {
        const res = await extractPdfTextOrRenderPage(file);
        if (res.kind === "text") {
          clearPendingCrop();
          setRawText(res.text);
          setStatusNote(res.note ?? null);
          runTextParse(res.text, "pdf_text");
        } else {
          openImageInCropper(res.blob, res.fileName, res.note);
        }
      } catch (err) {
        setExtractError(err instanceof Error ? err.message : "PDF okunamadı.");
      } finally {
        setBusy(false);
      }
      return;
    }

    if (isImageFile(file)) {
      openImageInCropper(file, file.name || "kan-gazi-gorsel.png");
    }
  }

  async function handleCloudRead(prepared: PreparedCloudImage) {
    setBusy(true);
    setExtractError(null);
    setStatusNote("Kırpılmış kan gazı tablosu europe-west1 üzerinden okunuyor…");
    try {
      const response = await extractBloodGasFromImage({
        imageBase64: prepared.base64,
        mimeType: prepared.mimeType,
        deidentificationConfirmed: true,
      });
      const nextRows: EditableImportRow[] = response.items.map((item) => {
        const meta = BLOOD_GAS_IMPORT_PARAM_MAP.get(item.paramId);
        const ambiguous = Boolean(meta?.units && !item.unitId);
        return {
          paramId: item.paramId,
          selected: !ambiguous,
          rawValue: formatTrClean(item.value, Math.max(meta?.decimals ?? 2, 2)),
          ...(item.unitId ? { unitId: item.unitId } : {}),
          unitInferred: item.unitInferred,
          unitAmbiguous: ambiguous,
          confidence: item.confidence,
          occurrenceCount: 1,
          editedByUser: false,
        };
      });
      setRows(nextRows);
      setUnmatchedCount(0);
      setSourceKind("cloud_vision");
      setHasParsed(true);
      clearPendingCrop();
      setStatusNote(
        nextRows.length > 0
          ? `${nextRows.length} kan gazı parametresi okundu (kaydedilmeden silindi). Değerleri ve birimleri doğrulayın.`
          : null
      );
    } catch (err) {
      setExtractError(toUserMessage(err));
      setStatusNote(null);
    } finally {
      setBusy(false);
    }
  }

  function handleFileChange(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (file) void processFile(file);
  }

  function handleDrop(event: DragEvent<HTMLDivElement>) {
    event.preventDefault();
    setDragActive(false);
    if (busy) return;
    const file = event.dataTransfer.files?.[0];
    if (file) void processFile(file);
  }

  function handlePanelPaste(event: ClipboardEvent<HTMLDivElement>) {
    if (busy) return;
    const items = event.clipboardData?.items;
    if (!items) return;
    for (const item of Array.from(items)) {
      if (item.kind === "file" && item.type.startsWith("image/")) {
        const file = item.getAsFile();
        if (file) {
          event.preventDefault();
          void processFile(file);
          return;
        }
      }
    }
  }

  function handleResetAll() {
    clearPendingCrop();
    setRawText("");
    setRows([]);
    setHasParsed(false);
    setUnmatchedCount(0);
    setSourceKind(null);
    setExtractError(null);
    setStatusNote(null);
    setLastAppliedCount(null);
  }

  function updateRow(paramId: BloodGasImportParamId, patch: Partial<EditableImportRow>) {
    setRows((prev) => prev.map((row) => (row.paramId === paramId ? { ...row, ...patch, editedByUser: true } : row)));
  }

  function toggleAllRows(selected: boolean) {
    setRows((prev) =>
      prev.map((row) => ({
        ...row,
        selected: selected ? !(row.unitAmbiguous && !row.unitId) : false,
      }))
    );
  }

  const rowErrors = useMemo(() => {
    const map = new Map<BloodGasImportParamId, string | null>();
    for (const row of rows) map.set(row.paramId, validateRowValue(row));
    return map;
  }, [rows]);

  const consistencyWarnings = useMemo(() => checkImportedBloodGasConsistency(rows), [rows]);

  const selectedRows = rows.filter((r) => r.selected);
  const selectedInvalidCount = selectedRows.filter((r) => rowErrors.get(r.paramId) !== null).length;
  const canApply = selectedRows.length > 0 && selectedInvalidCount === 0 && !busy;

  function handleConfirmApply() {
    if (!canApply) return;
    const entries = selectedRows.map((row) => ({
      paramId: row.paramId,
      raw: row.rawValue.trim(),
      ...(row.unitId ? { unitId: row.unitId } : {}),
    }));
    setLastAppliedCount(entries.length);
    onApply({ entries });
  }

  const imageOrPdfCard = (
    <section className="surface-card calc-import-card" aria-label="Fiş fotoğrafı, ekran görüntüsü veya PDF ile aktarım">
      <div className="calc-import-card-head">
        <h3>{cloudBloodGasImportEnabled ? "1. Fiş fotoğrafı, kamera veya PDF" : "2. Metin katmanlı PDF / Görsel"}</h3>
        <p className="ui-field-hint">
          {cloudBloodGasImportEnabled
            ? "Termal kan gazı fişini veya PDF'i yükleyin, telefon kamerasıyla çekin ya da Ctrl+V ile yapıştırın; göndermeden önce döndürme ve kırpma ekranı açılır."
            : "Metin katmanlı e-Nabız / HBYS PDF dosyalarını yerel olarak okuyabilirsiniz."}
        </p>
      </div>

      {!cloudBloodGasImportEnabled && (
        <Alert tone="info" title="Kan gazı bulut görsel okuma şu an kapalı">
          Fiş fotoğrafı ve ekran görüntüsü okuma (<code>europe-west1</code>) kurumsal KVKK onayı sonrası{" "}
          <code>config/security.enableCloudBloodGasImport</code> üzerinden etkinleştirilir. Bu arada metin katmanlı PDF
          veya metin yapıştırma alanını kullanabilirsiniz.
        </Alert>
      )}

      {pendingCrop ? (
        <LabImageCropper
          imageUrl={pendingCrop.url}
          fileName={pendingCrop.fileName}
          submitting={busy}
          enableRotate
          description="Yatay çekildiyse önce 90° döndürün; yalnızca kan gazı değer tablosunu çerçeve içine alıp hasta adı, TCKN, protokol no, barkod ve tarihi dışarıda bırakın veya karartın."
          imageAlt="Kırpılacak kan gazı sonuç görseli"
          onConfirmRead={handleCloudRead}
          onCancel={clearPendingCrop}
        />
      ) : (
        <div
          className={`calc-import-dropzone${dragActive ? " is-dragging" : ""}`}
          onDragOver={(e) => {
            e.preventDefault();
            if (!dragActive) setDragActive(true);
          }}
          onDragLeave={() => setDragActive(false)}
          onDrop={handleDrop}
        >
          <input
            ref={fileInputRef}
            id={fileInputId}
            type="file"
            accept={
              cloudBloodGasImportEnabled
                ? "image/png,image/jpeg,image/webp,image/bmp,image/heic,image/heif,application/pdf"
                : "application/pdf"
            }
            className="sr-only"
            onChange={handleFileChange}
            disabled={busy}
          />
          {cloudBloodGasImportEnabled && (
            <input
              ref={cameraInputRef}
              id={cameraInputId}
              type="file"
              accept="image/*"
              capture="environment"
              className="sr-only"
              aria-label="Kamera ile kan gazı fişi çek"
              onChange={handleFileChange}
              disabled={busy}
            />
          )}
          <p className="calc-import-drop-title">
            {cloudBloodGasImportEnabled
              ? "PNG, JPG, WebP fiş fotoğrafı veya PDF bırakın, Ctrl+V ile yapıştırın ya da kamerayla çekin"
              : "Metin katmanlı PDF dosyasını buraya bırakın"}
          </p>
          <div className="calc-import-drop-actions">
            <Button
              type="button"
              size="sm"
              variant="secondary"
              loading={busy}
              disabled={busy}
              onClick={() => fileInputRef.current?.click()}
            >
              {cloudBloodGasImportEnabled ? "Dosya seç (Görsel / PDF)" : "PDF seç"}
            </Button>
            {cloudBloodGasImportEnabled && (
              <Button
                type="button"
                size="sm"
                variant="secondary"
                loading={busy}
                disabled={busy}
                onClick={() => cameraInputRef.current?.click()}
              >
                <CameraIcon />
                Kamera ile çek
              </Button>
            )}
          </div>
        </div>
      )}

      {statusNote && (
        <p className="ui-field-hint" role="status" aria-live="polite">
          {statusNote}
        </p>
      )}
    </section>
  );

  const textPasteCard = (
    <section className="surface-card calc-import-card" aria-label="Metin yapıştırarak ayrıştırma">
      <div className="calc-import-card-head">
        <h3>
          {cloudBloodGasImportEnabled
            ? "2. Metin yapıştır (HBYS / e-Nabız / Cihaz)"
            : "1. Metin yapıştır (HBYS / e-Nabız / Cihaz)"}
        </h3>
        <p className="ui-field-hint">
          Radiometer, Siemens, Roche, GEM veya HBYS tablosunu yapıştırın; %100 yerel ayrıştırılır (tCO₂ ve SBC otomatik
          dışlanır).
        </p>
      </div>

      <label htmlFor={textareaId} className="sr-only">
        Kan gazı metin çıktısı
      </label>
      <textarea
        id={textareaId}
        className="form-textarea calc-import-textarea"
        rows={7}
        value={rawText}
        onChange={(e) => setRawText(e.target.value)}
        placeholder={`Örnek:\npH\t7,24\t(7,35-7,45)\npCO2\t26,0\tmmHg\t(35-45)\ncHCO3-(P)\t11,0\tmmol/L\t(22-26)\ncBase(B)\t-14,8\tmmol/L\ncNa+\t136\tmmol/L\ncCl-\t101\tmmol/L\ncK+\t4,8\tmmol/L\ncLac\t3,4\tmmol/L`}
        disabled={busy}
      />

      <div className="calc-import-text-actions">
        <Button
          type="button"
          size="sm"
          variant="primary"
          disabled={busy || rawText.trim().length === 0}
          onClick={() => runTextParse(rawText, "text_paste")}
        >
          Metni ayrıştır
        </Button>
        <Button
          type="button"
          size="sm"
          variant="ghost"
          disabled={busy || (rawText.length === 0 && rows.length === 0 && !pendingCrop)}
          onClick={handleResetAll}
        >
          Temizle
        </Button>
      </div>
    </section>
  );

  return (
    <div className="calc-import-stack" onPaste={handlePanelPaste}>
      <div className="calc-import-privacy-bar">
        <span>
          Veriler yalnızca tarayıcı belleğinde (RAM) işlenir; örnek türü (ABG/VBG/CBG) <strong>Hesapla</strong>{" "}
          sekmesinden seçilir.
        </span>
        <details className="calc-import-privacy-details">
          <summary>Teknik KVKK detayı</summary>
          <p className="ui-field-hint">
            Yapıştırılan metinler ve metin katmanlı PDF&apos;ler buluta çıkmaz.
            {cloudBloodGasImportEnabled
              ? " Fiş fotoğrafı / ekran görüntüsü okuma yalnızca zorunlu kırpma, 90° hizalama, EXIF temizleme ve kimliksizleştirme teyidi sonrası europe-west1 sunucusunda anlık işlenir ve 0 bayt depolamayla silinir."
              : " Kan gazı bulut görsel okuma kurumsal KVKK onayı sonrası ayrı bayrakla etkinleştirilmek üzere varsayılan olarak kapalıdır."}
          </p>
        </details>
      </div>

      {lastAppliedCount !== null && (
        <div className="calc-import-applied-bar" role="status">
          <span>✓ {lastAppliedCount} parametre Hesapla sekmesine aktarıldı.</span>
          <Button type="button" size="sm" variant="secondary" onClick={handleResetAll}>
            Yeni hasta için temizle
          </Button>
        </div>
      )}

      <div className="calc-import-sources">
        {cloudBloodGasImportEnabled ? (
          <>
            {imageOrPdfCard}
            {textPasteCard}
          </>
        ) : (
          <>
            {textPasteCard}
            {imageOrPdfCard}
          </>
        )}
      </div>

      {extractError && (
        <Alert tone="critical" title="Okuma hatası">
          {extractError}
        </Alert>
      )}

      {hasParsed && rows.length === 0 && (
        <Alert tone="warning" title="Kan gazı parametresi algılanamadı">
          İzinli 16 kan gazı parametresine (pH, pCO₂, aktüel HCO₃⁻, BE, Na⁺, Cl⁻, K⁺, iCa, Albümin, Laktat, Glukoz, pO₂,
          sO₂, FiO₂, COHb, MetHb) ait eşleşen değer bulunamadı.
        </Alert>
      )}

      {rows.length > 0 && (
        <section className="surface-card calc-import-review" aria-labelledby={tableCaptionId}>
          <div className="calc-import-review-head">
            <div>
              <div className="calc-import-review-title-row">
                <h3 id={tableCaptionId}>Onay ve Birim Doğrulama Tablosu</h3>
                {sourceKind && <StatusChip tone="info">{sourceBadgeLabel(sourceKind)}</StatusChip>}
              </div>
              <p className="ui-field-hint">
                {rows.length} / 16 parametre algılandı · {selectedRows.length} tanesi aktarım için seçili.
                {unmatchedCount > 0 ? ` (${unmatchedCount} ilgisiz satır dışarıda bırakıldı.)` : ""}
              </p>
            </div>
            <div className="calc-import-review-bulk">
              <Button type="button" size="sm" variant="ghost" onClick={() => toggleAllRows(true)}>
                Tümünü seç
              </Button>
              <Button type="button" size="sm" variant="ghost" onClick={() => toggleAllRows(false)}>
                Seçimi kaldır
              </Button>
            </div>
          </div>

          {consistencyWarnings.map((w) => (
            <Alert key={w.id} tone="warning" title={w.title}>
              {w.message}
            </Alert>
          ))}

          {selectedInvalidCount > 0 && (
            <Alert tone="critical" title="Düzeltilmesi gereken değerler var">
              Seçili satırlardan {selectedInvalidCount} tanesinde geçersiz veya sınır dışı değer bulunuyor.
            </Alert>
          )}

          <div role="region" aria-labelledby={tableCaptionId} className="calc-import-table-wrap">
            <table className="calc-import-table">
              <thead>
                <tr>
                  <th scope="col">Aktar</th>
                  <th scope="col">Parametre</th>
                  <th scope="col">Değer</th>
                  <th scope="col">Birim</th>
                  <th scope="col">Durum</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((row) => {
                  const meta = BLOOD_GAS_IMPORT_PARAM_MAP.get(row.paramId);
                  if (!meta) return null;
                  const error = rowErrors.get(row.paramId);
                  const rowInvalid = row.selected && error !== null;

                  return (
                    <tr
                      key={row.paramId}
                      className={rowInvalid ? "is-invalid" : !row.selected ? "is-muted" : undefined}
                    >
                      <td data-label="Aktar">
                        <input
                          type="checkbox"
                          className="calc-import-checkbox"
                          checked={row.selected}
                          aria-label={`${meta.label} parametresini aktar`}
                          onChange={(e) => updateRow(row.paramId, { selected: e.target.checked })}
                        />
                      </td>
                      <th scope="row" className="calc-import-param-cell">
                        <span>{meta.label}</span>
                        {row.occurrenceCount > 1 && (
                          <span className="ui-field-hint">Metinde {row.occurrenceCount} kez geçti</span>
                        )}
                      </th>
                      <td data-label="Değer">
                        <div className="calc-import-value-cell">
                          <input
                            type="text"
                            inputMode="decimal"
                            className={`form-input calc-import-num-input${rowInvalid ? " is-error" : ""}`}
                            value={row.rawValue}
                            aria-label={`${meta.label} değeri`}
                            aria-invalid={rowInvalid || undefined}
                            onChange={(e) => updateRow(row.paramId, { rawValue: e.target.value })}
                          />
                          {rowInvalid && (
                            <span className="calc-import-row-error" role="alert">
                              {error}
                            </span>
                          )}
                        </div>
                      </td>
                      <td data-label="Birim">
                        {meta.units ? (
                          <select
                            className={`form-select calc-import-unit-select${row.unitAmbiguous && !row.unitId ? " is-error" : ""}`}
                            value={row.unitId ?? ""}
                            aria-label={`${meta.label} birimi`}
                            aria-invalid={(row.unitAmbiguous && !row.unitId) || undefined}
                            onChange={(e) => {
                              const nextUnit = e.target.value as BloodGasImportUnitId | "";
                              updateRow(row.paramId, {
                                unitId: nextUnit || undefined,
                                unitInferred: false,
                                unitAmbiguous: !nextUnit,
                                ...(nextUnit ? { selected: true } : {}),
                              });
                            }}
                          >
                            {!row.unitId && <option value="">Birim seçin…</option>}
                            {meta.units.map((u) => (
                              <option key={u.id} value={u.id}>
                                {u.label}
                              </option>
                            ))}
                          </select>
                        ) : (
                          <span className="calc-import-unit-static">{meta.canonicalUnit || "—"}</span>
                        )}
                      </td>
                      <td data-label="Durum">
                        {rowInvalid ? (
                          <StatusChip tone="critical">
                            {error === "Birim seçin." ? "Birim seçin" : "Hatalı değer"}
                          </StatusChip>
                        ) : row.unitAmbiguous && !row.unitId ? (
                          <StatusChip tone="warning">Birim seçin</StatusChip>
                        ) : !row.selected ? (
                          <span className="ui-field-hint">Aktarılmayacak</span>
                        ) : row.editedByUser ? (
                          <StatusChip tone="info">Düzenlendi</StatusChip>
                        ) : row.unitInferred ? (
                          <StatusChip tone="warning">
                            {row.unitId
                              ? `Birim yok — ${meta.units?.find((u) => u.id === row.unitId)?.label ?? row.unitId} varsayıldı`
                              : "Birim tahmin edildi"}
                          </StatusChip>
                        ) : row.confidence === "medium" ? (
                          <StatusChip tone="warning">Kontrol edin</StatusChip>
                        ) : (
                          <StatusChip tone="success">Doğrulandı</StatusChip>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          <div className="calc-import-confirm-bar">
            <p className="ui-field-hint">
              Onayladığınızda yalnızca işaretli parametreler <strong>Hesapla</strong> formuna yazılır ve Yonca Yaprağı
              nomogramı güncellenir; örnek türü ve yaş grubu seçiminiz korunur.
            </p>
            <div className="calc-import-confirm-actions">
              <Button type="button" variant="primary" disabled={!canApply} onClick={handleConfirmApply}>
                Onayla ve Hesapla&apos;ya Aktar ({selectedRows.length} parametre)
              </Button>
            </div>
          </div>
        </section>
      )}
    </div>
  );
}
