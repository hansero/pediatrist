"use client";

import { useId, useRef, useState, type PointerEvent } from "react";
import { Button } from "@/components/ui/Button";
import { StatusChip } from "@/components/ui/StatusChip";
import {
  cropAndStripImageToBase64,
  type NormalizedRect,
  type PreparedCloudImage,
} from "@/lib/pediatrics/parsers/cbcLocalExtractor";

export interface CbcImageCropperProps {
  imageUrl: string;
  fileName: string;
  submitting: boolean;
  onConfirmRead: (prepared: PreparedCloudImage) => Promise<void>;
  onCancel: () => void;
}

type ToolMode = "crop" | "redact";

/** Varsayılan kırpma: üst %20 hasta başlığı/TCKN bandını dışarıda bırakır. */
const DEFAULT_CROP: NormalizedRect = { x: 0.03, y: 0.2, w: 0.94, h: 0.76 };
const MIN_RECT_SIZE = 0.04;

function clamp01(v: number): number {
  return Math.max(0, Math.min(1, v));
}

function normalizeDragRect(startX: number, startY: number, curX: number, curY: number): NormalizedRect {
  const x1 = clamp01(Math.min(startX, curX));
  const y1 = clamp01(Math.min(startY, curY));
  const x2 = clamp01(Math.max(startX, curX));
  const y2 = clamp01(Math.max(startY, curY));
  return { x: x1, y: y1, w: x2 - x1, h: y2 - y1 };
}

/**
 * Zorunlu kırpma, karartma ve EXIF temizleme ekranı (Seçenek C gizlilik kalkanı).
 * Görsel asla doğrudan gönderilmez: hekim önce yalnızca parametre tablosunu çerçeveler,
 * gerekiyorsa kalan kimlik alanlarını siyah kutuyla karartır ve kimliksizleştirme teyidi verir.
 */
export function CbcImageCropper({ imageUrl, fileName, submitting, onConfirmRead, onCancel }: CbcImageCropperProps) {
  const imgRef = useRef<HTMLImageElement>(null);
  const stageRef = useRef<HTMLDivElement>(null);
  const attestId = useId();

  const [mode, setMode] = useState<ToolMode>("crop");
  const [crop, setCrop] = useState<NormalizedRect>(DEFAULT_CROP);
  const [redactions, setRedactions] = useState<NormalizedRect[]>([]);
  const [draftRect, setDraftRect] = useState<NormalizedRect | null>(null);
  const [dragOrigin, setDragOrigin] = useState<{ x: number; y: number } | null>(null);
  const [attested, setAttested] = useState(false);
  const [imageReady, setImageReady] = useState(false);
  const [prepError, setPrepError] = useState<string | null>(null);

  function getRelativePoint(event: PointerEvent<HTMLDivElement>): { x: number; y: number } | null {
    const rect = stageRef.current?.getBoundingClientRect();
    if (!rect || rect.width <= 0 || rect.height <= 0) return null;
    return {
      x: clamp01((event.clientX - rect.left) / rect.width),
      y: clamp01((event.clientY - rect.top) / rect.height),
    };
  }

  function handlePointerDown(event: PointerEvent<HTMLDivElement>) {
    if (submitting || !imageReady) return;
    const pt = getRelativePoint(event);
    if (!pt) return;
    event.currentTarget.setPointerCapture?.(event.pointerId);
    setDragOrigin(pt);
    setDraftRect({ x: pt.x, y: pt.y, w: 0, h: 0 });
  }

  function handlePointerMove(event: PointerEvent<HTMLDivElement>) {
    if (!dragOrigin) return;
    const pt = getRelativePoint(event);
    if (!pt) return;
    setDraftRect(normalizeDragRect(dragOrigin.x, dragOrigin.y, pt.x, pt.y));
  }

  function handlePointerUp(event: PointerEvent<HTMLDivElement>) {
    if (!dragOrigin) return;
    const pt = getRelativePoint(event);
    const finalRect = pt ? normalizeDragRect(dragOrigin.x, dragOrigin.y, pt.x, pt.y) : draftRect;
    setDragOrigin(null);
    setDraftRect(null);

    if (!finalRect || finalRect.w < MIN_RECT_SIZE || finalRect.h < MIN_RECT_SIZE) return;
    if (mode === "crop") {
      setCrop(finalRect);
    } else {
      setRedactions((prev) => [...prev, finalRect]);
    }
  }

  function updateCropEdge(edge: "top" | "bottom" | "left" | "right", pctValue: number) {
    const val = clamp01(pctValue / 100);
    setCrop((prev) => {
      const right = prev.x + prev.w;
      const bottom = prev.y + prev.h;
      if (edge === "top") {
        const nextY = Math.min(val, bottom - MIN_RECT_SIZE);
        return { ...prev, y: nextY, h: bottom - nextY };
      }
      if (edge === "bottom") {
        const nextBottom = Math.max(val, prev.y + MIN_RECT_SIZE);
        return { ...prev, h: nextBottom - prev.y };
      }
      if (edge === "left") {
        const nextX = Math.min(val, right - MIN_RECT_SIZE);
        return { ...prev, x: nextX, w: right - nextX };
      }
      const nextRight = Math.max(val, prev.x + MIN_RECT_SIZE);
      return { ...prev, w: nextRight - prev.x };
    });
  }

  async function handleSubmit() {
    if (!attested || submitting || !imgRef.current) return;
    setPrepError(null);
    try {
      const prepared = await cropAndStripImageToBase64(imgRef.current, crop, redactions);
      await onConfirmRead(prepared);
    } catch (err) {
      setPrepError(err instanceof Error ? err.message : "Görsel hazırlanamadı.");
    }
  }

  const activeCrop = mode === "crop" && draftRect && draftRect.w >= 0.01 && draftRect.h >= 0.01 ? draftRect : crop;

  return (
    <div className="calc-cropper">
      <div className="calc-cropper-head">
        <div>
          <strong>Kırpma ve Kimlik Gizleme Adımı</strong>
          <p className="field-hint">
            Yalnızca hemogram değer tablosunu çerçeve içine alın; hasta adı, TCKN, protokol no, barkod ve tarihi
            dışarıda bırakın veya siyah kutuyla karartın.
          </p>
        </div>
        <StatusChip tone="info">{fileName}</StatusChip>
      </div>

      <div className="calc-cropper-toolbar" role="toolbar" aria-label="Kırpma ve karartma araçları">
        <Button
          type="button"
          size="sm"
          variant={mode === "crop" ? "primary" : "secondary"}
          aria-pressed={mode === "crop"}
          disabled={submitting}
          onClick={() => setMode("crop")}
        >
          Tablo çerçevesini seç (Kırp)
        </Button>
        <Button
          type="button"
          size="sm"
          variant={mode === "redact" ? "primary" : "secondary"}
          aria-pressed={mode === "redact"}
          disabled={submitting}
          onClick={() => setMode("redact")}
        >
          Kimlik alanını karart ({redactions.length})
        </Button>
        <Button
          type="button"
          size="sm"
          variant="ghost"
          disabled={submitting}
          onClick={() => setCrop({ x: 0.02, y: 0.25, w: 0.96, h: 0.72 })}
        >
          Üst %25&apos;i kes
        </Button>
        <Button
          type="button"
          size="sm"
          variant="ghost"
          disabled={submitting}
          onClick={() => setCrop({ x: 0, y: 0, w: 1, h: 1 })}
        >
          Tüm görsel
        </Button>
        {redactions.length > 0 && (
          <Button
            type="button"
            size="sm"
            variant="ghost"
            disabled={submitting}
            onClick={() => setRedactions((prev) => prev.slice(0, -1))}
          >
            Son karartmayı geri al
          </Button>
        )}
      </div>

      <div
        ref={stageRef}
        className={`calc-cropper-stage${mode === "redact" ? " is-redact" : ""}`}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
      >
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          ref={imgRef}
          src={imageUrl}
          alt="Kırpılacak tam kan sayımı görseli"
          className="calc-cropper-img"
          draggable={false}
          onLoad={() => setImageReady(true)}
        />

        {/* Kırpma dışı karartma şeritleri */}
        <div
          className="calc-cropper-shade"
          style={{ insetBlockStart: 0, insetInlineStart: 0, inlineSize: "100%", blockSize: `${activeCrop.y * 100}%` }}
        />
        <div
          className="calc-cropper-shade"
          style={{
            insetBlockStart: `${(activeCrop.y + activeCrop.h) * 100}%`,
            insetInlineStart: 0,
            inlineSize: "100%",
            blockSize: `${Math.max(0, 1 - activeCrop.y - activeCrop.h) * 100}%`,
          }}
        />
        <div
          className="calc-cropper-shade"
          style={{
            insetBlockStart: `${activeCrop.y * 100}%`,
            insetInlineStart: 0,
            inlineSize: `${activeCrop.x * 100}%`,
            blockSize: `${activeCrop.h * 100}%`,
          }}
        />
        <div
          className="calc-cropper-shade"
          style={{
            insetBlockStart: `${activeCrop.y * 100}%`,
            insetInlineStart: `${(activeCrop.x + activeCrop.w) * 100}%`,
            inlineSize: `${Math.max(0, 1 - activeCrop.x - activeCrop.w) * 100}%`,
            blockSize: `${activeCrop.h * 100}%`,
          }}
        />

        {/* Aktif kırpma çerçevesi */}
        <div
          className="calc-cropper-frame"
          style={{
            insetInlineStart: `${activeCrop.x * 100}%`,
            insetBlockStart: `${activeCrop.y * 100}%`,
            inlineSize: `${activeCrop.w * 100}%`,
            blockSize: `${activeCrop.h * 100}%`,
          }}
        />

        {/* Karartma kutuları */}
        {redactions.map((box, idx) => (
          <div
            key={idx}
            className="calc-cropper-redaction"
            style={{
              insetInlineStart: `${box.x * 100}%`,
              insetBlockStart: `${box.y * 100}%`,
              inlineSize: `${box.w * 100}%`,
              blockSize: `${box.h * 100}%`,
            }}
          />
        ))}
        {mode === "redact" && draftRect && draftRect.w > 0.005 && draftRect.h > 0.005 && (
          <div
            className="calc-cropper-redaction is-draft"
            style={{
              insetInlineStart: `${draftRect.x * 100}%`,
              insetBlockStart: `${draftRect.y * 100}%`,
              inlineSize: `${draftRect.w * 100}%`,
              blockSize: `${draftRect.h * 100}%`,
            }}
          />
        )}
      </div>

      <details className="calc-cropper-a11y">
        <summary>Klavye ile hassas kırpma kenarları</summary>
        <div className="calc-cropper-sliders">
          <label>
            Üst kesim (%{Math.round(crop.y * 100)})
            <input
              type="range"
              min={0}
              max={90}
              value={Math.round(crop.y * 100)}
              disabled={submitting}
              onChange={(e) => updateCropEdge("top", Number(e.target.value))}
            />
          </label>
          <label>
            Alt sınır (%{Math.round((crop.y + crop.h) * 100)})
            <input
              type="range"
              min={10}
              max={100}
              value={Math.round((crop.y + crop.h) * 100)}
              disabled={submitting}
              onChange={(e) => updateCropEdge("bottom", Number(e.target.value))}
            />
          </label>
          <label>
            Sol kesim (%{Math.round(crop.x * 100)})
            <input
              type="range"
              min={0}
              max={90}
              value={Math.round(crop.x * 100)}
              disabled={submitting}
              onChange={(e) => updateCropEdge("left", Number(e.target.value))}
            />
          </label>
          <label>
            Sağ sınır (%{Math.round((crop.x + crop.w) * 100)})
            <input
              type="range"
              min={10}
              max={100}
              value={Math.round((crop.x + crop.w) * 100)}
              disabled={submitting}
              onChange={(e) => updateCropEdge("right", Number(e.target.value))}
            />
          </label>
        </div>
      </details>

      <label htmlFor={attestId} className="calc-cropper-attest">
        <input
          id={attestId}
          type="checkbox"
          className="calc-import-checkbox"
          checked={attested}
          disabled={submitting}
          onChange={(e) => setAttested(e.target.checked)}
        />
        <span>
          Kırpılan görselde <strong>hasta adı, TCKN, protokol no, barkod ve tarih bulunmadığını</strong> doğruladım.
          Görselin yalnızca geçici bellekte (EXIF temizlenmiş olarak, <code>europe-west1</code>) okunup kaydedilmeden
          silineceğini biliyorum.
        </span>
      </label>

      {prepError && (
        <p className="calc-import-row-error" role="alert">
          {prepError}
        </p>
      )}

      <div className="calc-import-drop-actions">
        <Button
          type="button"
          size="sm"
          variant="primary"
          loading={submitting}
          disabled={!attested || submitting || !imageReady}
          onClick={() => void handleSubmit()}
        >
          Kırpılmış tabloyu oku (Bulut)
        </Button>
        <Button type="button" size="sm" variant="ghost" disabled={submitting} onClick={onCancel}>
          Görseli kaldır
        </Button>
      </div>
    </div>
  );
}
