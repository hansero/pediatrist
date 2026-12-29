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
import { Alert } from "@/components/ui/Alert";
import { Button } from "@/components/ui/Button";
import { StatusChip } from "@/components/ui/StatusChip";
import { extractCbcFromImage, toUserMessage } from "@/lib/firebase/callables";
import type { CbcParamId } from "@/lib/pediatrics/data/caliperCbc2020";
import {
  extractPdfTextOrRenderPage,
  isImageFile,
  isPdfFile,
  isSupportedCbcFile,
  type PreparedCloudImage,
} from "@/lib/pediatrics/parsers/cbcLocalExtractor";
import {
  CBC_IMPORT_PARAM_MAP,
  checkImportedCbcConsistency,
  parseCbcText,
  type ParsedCbcCandidate,
} from "@/lib/pediatrics/parsers/cbcTextParser";
import { formatTrClean, parseDecimalInput } from "@/lib/pediatrics/units";
import { CbcImageCropper } from "./CbcImageCropper";

export interface CbcQuickImportApplyPayload {
  entries: Array<{ paramId: CbcParamId; raw: string; unitId?: string }>;
}

export interface CbcQuickImportPanelProps {
  /** Kurumsal `config/security.enableCloudCbcImport` bayrağı açık mı? */
  cloudCbcImportEnabled: boolean;
  onApply: (payload: CbcQuickImportApplyPayload) => void;
}

interface EditableImportRow {
  paramId: CbcParamId;
  selected: boolean;
  rawValue: string;
  unitId?: string;
  unitInferred: boolean;
  confidence: "high" | "medium";
  occurrenceCount: number;
  editedByUser: boolean;
}

type ImportSourceKind = "text_paste" | "pdf_text" | "cloud_vision";

/** Aktarım sonrası unutulan hasta verisi için otomatik bellek temizleme süresi (12 dk). */
const QUICK_IMPORT_AUTO_CLEAR_MS = 12 * 60 * 1000;

function toEditableRows(candidates: readonly ParsedCbcCandidate[]): EditableImportRow[] {
  return candidates.map((c) => ({
    paramId: c.paramId,
    selected: true,
    rawValue: c.rawValue,
    unitId: c.unitId,
    unitInferred: c.unitInferred,
    confidence: c.confidence,
    occurrenceCount: c.occurrenceCount,
    editedByUser: false,
  }));
}

function formatCloudNumeric(value: number, unitId?: string | null): string {
  if (unitId === "per_ul" && Number.isInteger(value)) return String(value);
  return formatTrClean(value, 3);
}

function validateRowValue(row: EditableImportRow): string | null {
  const meta = CBC_IMPORT_PARAM_MAP.get(row.paramId);
  if (!meta) return "Bilinmeyen parametre.";
  const parsed = parseDecimalInput(row.rawValue);
  if (parsed === null) return "Geçerli bir sayı girin.";
  const unit = row.unitId ? meta.units?.find((u) => u.id === row.unitId) : undefined;
  const canonical = unit ? unit.toCanonical(parsed) : parsed;
  if (canonical < meta.hardMin || canonical > meta.hardMax) {
    return `Sınır dışı (${formatTrClean(meta.hardMin, 0)}–${formatTrClean(meta.hardMax, 0)} ${meta.canonicalUnit}).`;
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
 * GEN-03 Tam Kan Sayımı (CBC) Hızlı Aktar sekmesi:
 * - Metin yapıştırma (HBYS / e-Nabız) ve metin katmanlı PDF %100 yerel tarayıcı belleğinde ayrıştırılır.
 * - Ekran görüntüsü ve taranmış PDF için (Seçenek C, `config/security.enableCloudCbcImport` açıkken)
 *   zorunlu kırpma + karartma + EXIF temizleme + hekim teyidi sonrası `europe-west1` Vertex AI üzerinden
 *   yalnızca 21 sayısal CBC parametresi okunur (0 bayt depolama).
 * - Hesaplama motoruna aktarmadan önce kullanıcı onayı ve birim/değer doğrulama tablosu zorunludur;
 *   yaş ve cinsiyet bilgileri hiçbir zaman otomatik çıkarılmaz.
 */
export function CbcQuickImportPanel({ cloudCbcImportEnabled, onApply }: CbcQuickImportPanelProps) {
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
    if (!cloudCbcImportEnabled) {
      setExtractError(
        "Bulut görsel okuma bu ortamda kapalıdır. Metin katmanlı PDF yükleyebilir veya HBYS / e-Nabız metnini sağdaki alana yapıştırabilirsiniz."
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
    const parsed = parseCbcText(trimmed);
    setRows(toEditableRows(parsed.candidates));
    setUnmatchedCount(parsed.unmatchedLines.length);
    setSourceKind(kind);
    setHasParsed(true);
  }

  async function processFile(file: File) {
    setExtractError(null);
    setStatusNote(null);

    if (!isSupportedCbcFile(file)) {
      setExtractError("Desteklenmeyen dosya türü. PNG, JPEG, WebP ekran görüntüsü veya PDF dosyası seçin.");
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
      openImageInCropper(file, file.name || "yapıştırılan-görsel.png");
    }
  }

  async function handleCloudRead(prepared: PreparedCloudImage) {
    setBusy(true);
    setExtractError(null);
    setStatusNote("Kırpılmış tablo europe-west1 üzerinden okunuyor…");
    try {
      const response = await extractCbcFromImage({
        imageBase64: prepared.base64,
        mimeType: prepared.mimeType,
        deidentificationConfirmed: true,
      });
      const nextRows: EditableImportRow[] = response.items.map((item) => ({
        paramId: item.paramId,
        selected: true,
        rawValue: formatCloudNumeric(item.value, item.unitId),
        ...(item.unitId ? { unitId: item.unitId } : {}),
        unitInferred: item.unitInferred,
        confidence: item.confidence,
        occurrenceCount: 1,
        editedByUser: false,
      }));
      setRows(nextRows);
      setUnmatchedCount(0);
      setSourceKind("cloud_vision");
      setHasParsed(true);
      clearPendingCrop();
      setStatusNote(
        nextRows.length > 0
          ? `${nextRows.length} parametre okundu (kaydedilmeden silindi). Aktarmadan önce değerleri ve birimleri doğrulayın.`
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
    if (file) {
      void processFile(file);
    }
  }

  function handleDrop(event: DragEvent<HTMLDivElement>) {
    event.preventDefault();
    setDragActive(false);
    if (busy) return;
    const file = event.dataTransfer.files?.[0];
    if (file) {
      void processFile(file);
    }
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

  function updateRow(paramId: CbcParamId, patch: Partial<EditableImportRow>) {
    setRows((prev) => prev.map((row) => (row.paramId === paramId ? { ...row, ...patch, editedByUser: true } : row)));
  }

  function toggleAllRows(selected: boolean) {
    setRows((prev) => prev.map((row) => ({ ...row, selected })));
  }

  const rowErrors = useMemo(() => {
    const map = new Map<CbcParamId, string | null>();
    for (const row of rows) {
      map.set(row.paramId, validateRowValue(row));
    }
    return map;
  }, [rows]);

  const consistencyWarnings = useMemo(() => checkImportedCbcConsistency(rows), [rows]);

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
    <section className="surface-card calc-import-card" aria-label="Ekran görüntüsü veya PDF ile aktarım">
      <div className="calc-import-card-head">
        <h3>{cloudCbcImportEnabled ? "1. Ekran görüntüsü, kamera veya PDF" : "2. Metin katmanlı PDF / Görsel"}</h3>
        <p className="ui-field-hint">
          {cloudCbcImportEnabled
            ? "Hemogram görselini veya PDF'i yükleyin, telefon kamerasıyla çekin ya da Ctrl+V ile yapıştırın; göndermeden önce döndürme ve kırpma ekranı açılır."
            : "Metin katmanlı e-Nabız / HBYS PDF dosyalarını yerel olarak okuyabilirsiniz."}
        </p>
      </div>

      {!cloudCbcImportEnabled && (
        <Alert tone="info" title="Bulut görsel okuma şu an kapalı">
          Ekran görüntüsü ve taranmış PDF okuma (<code>europe-west1</code>) kurumsal KVKK onayı sonrası{" "}
          <code>config/security</code> üzerinden etkinleştirilir. Bu arada metin katmanlı PDF veya metin yapıştırma
          alanını kullanabilirsiniz.
        </Alert>
      )}

      {pendingCrop ? (
        <CbcImageCropper
          imageUrl={pendingCrop.url}
          fileName={pendingCrop.fileName}
          submitting={busy}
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
              cloudCbcImportEnabled
                ? "image/png,image/jpeg,image/webp,image/bmp,image/heic,image/heif,application/pdf"
                : "application/pdf"
            }
            className="sr-only"
            onChange={handleFileChange}
            disabled={busy}
          />
          {cloudCbcImportEnabled && (
            <input
              ref={cameraInputRef}
              id={cameraInputId}
              type="file"
              accept="image/*"
              capture="environment"
              className="sr-only"
              aria-label="Kamera ile hemogram fotoğrafı çek"
              onChange={handleFileChange}
              disabled={busy}
            />
          )}
          <p className="calc-import-drop-title">
            {cloudCbcImportEnabled
              ? "PNG, JPG, WebP veya PDF dosyasını bırakın, Ctrl+V ile yapıştırın ya da kamerayla çekin"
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
              {cloudCbcImportEnabled ? "Dosya seç (Görsel / PDF)" : "PDF seç"}
            </Button>
            {cloudCbcImportEnabled && (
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
        <h3>{cloudCbcImportEnabled ? "2. Metin yapıştır (HBYS / e-Nabız)" : "1. Metin yapıştır (HBYS / e-Nabız)"}</h3>
        <p className="ui-field-hint">
          Laboratuvar tablosundan kopyaladığınız satırları yapıştırın; %100 yerel olarak ayrıştırılır ve referans
          aralıkları ayıklanır.
        </p>
      </div>

      <label htmlFor={textareaId} className="sr-only">
        Tam kan sayımı metin çıktısı
      </label>
      <textarea
        id={textareaId}
        className="form-textarea calc-import-textarea"
        rows={7}
        value={rawText}
        onChange={(e) => setRawText(e.target.value)}
        placeholder={`Örnek:\nHemoglobin (HGB)\t12,4\tg/dL\t11,5-14,5\nMCV\t82,1\tfL\t77,4-89,9\nWBC\t7,2\t10^3/uL\t4,2-10,2\nPLT\t280\t10^3/uL\t212-480\nNötrofil #\t3,8\t10^3/uL\nNötrofil %\t52,4\t%`}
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
          Veriler yalnızca tarayıcı belleğinde (RAM) işlenir; yaş ve cinsiyet <strong>Hesapla</strong> sekmesinden
          girilir.
        </span>
        <details className="calc-import-privacy-details">
          <summary>Teknik KVKK detayı</summary>
          <p className="ui-field-hint">
            Yapıştırılan metinler ve metin katmanlı PDF&apos;ler buluta çıkmaz.
            {cloudCbcImportEnabled
              ? " Görsel okuma yalnızca zorunlu kırpma, EXIF temizleme ve kimliksizleştirme teyidi sonrası europe-west1 sunucusunda anlık işlenir ve 0 bayt depolamayla silinir."
              : " Bulut görsel okuma kurumsal KVKK onayı sonrası etkinleştirilmek üzere varsayılan olarak kapalıdır."}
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
        {cloudCbcImportEnabled ? (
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
        <Alert tone="warning" title="CBC parametresi algılanamadı">
          Standart 21 tam kan sayımı parametresine (Hb, Hct, RBC, MCV, MCH, MCHC, RDW, PLT, MPV, WBC ve lökosit formülü)
          ait eşleşen değer bulunamadı. Görsel kullanıyorsanız sonuç tablosunu daha net kırpıp tekrar deneyin veya metni
          üstteki alandan düzenleyin.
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
                {rows.length} / 21 parametre algılandı · {selectedRows.length} tanesi aktarım için seçili.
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
              Seçili satırlardan {selectedInvalidCount} tanesinde geçersiz veya sınır dışı değer bulunuyor. Aktarımdan
              önce değeri düzeltin veya satırın işaretini kaldırın.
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
                  const meta = CBC_IMPORT_PARAM_MAP.get(row.paramId);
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
                            className="form-select calc-import-unit-select"
                            value={row.unitId ?? meta.defaultUnitId}
                            aria-label={`${meta.label} birimi`}
                            onChange={(e) => updateRow(row.paramId, { unitId: e.target.value, unitInferred: false })}
                          >
                            {meta.units.map((u) => (
                              <option key={u.id} value={u.id}>
                                {u.label}
                              </option>
                            ))}
                          </select>
                        ) : (
                          <span className="calc-import-unit-static">{meta.canonicalUnit}</span>
                        )}
                      </td>
                      <td data-label="Durum">
                        {rowInvalid ? (
                          <StatusChip tone="critical">Hatalı değer</StatusChip>
                        ) : !row.selected ? (
                          <span className="ui-field-hint">Aktarılmayacak</span>
                        ) : row.editedByUser ? (
                          <StatusChip tone="info">Düzenlendi</StatusChip>
                        ) : row.unitInferred ? (
                          <StatusChip tone="warning">Birim tahmin edildi</StatusChip>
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
              Onayladığınızda yalnızca işaretli parametreler <strong>Hesapla</strong> formuna yazılır ve sonuç ekranına
              geçilir; yaş ve cinsiyet alanları değişmez.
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
