/**
 * Laboratuvar Hızlı Aktar (GEN-05 CBC & GEN-08 Kan Gazı) — istemci dosya hazırlama,
 * 90° döndürme ve EXIF temizleme yardımcıları.
 *
 * - Metin katmanlı PDF dosyaları %100 yerel olarak (`/pdfjs/pdf.worker.min.mjs`) okunur; buluta çıkmaz.
 * - Taranmış PDF'lerin ilk sayfası bellek içi kanvasa çizilip zorunlu kırpma/karartma ekranına aktarılır.
 * - Kırpılan, döndürülen ve karartılan görsel tarayıcıda `<canvas>` üzerinden yeniden kodlanır;
 *   telefon/kamera EXIF (cihaz, konum, çekim saati) ve PDF üstverileri tamamen silinir.
 */

export interface NormalizedRect {
  /** 0..1 arası sol kenar oranı */
  x: number;
  /** 0..1 arası üst kenar oranı */
  y: number;
  /** 0..1 arası genişlik oranı */
  w: number;
  /** 0..1 arası yükseklik oranı */
  h: number;
}

export type QuarterTurn = 0 | 90 | 180 | 270;

export type PdfPrepResult =
  { kind: "text"; text: string; note?: string } | { kind: "image_blob"; blob: Blob; fileName: string; note: string };

export interface PreparedCloudImage {
  base64: string;
  mimeType: "image/jpeg";
  byteLength: number;
  width: number;
  height: number;
}

const MAX_INPUT_FILE_BYTES = 20 * 1024 * 1024; // 20 MB ham giriş sınırı
const MAX_CLOUD_IMAGE_BYTES = 1_900_000; // Sunucu 2 MB limitinin altında güvenli marj
const MAX_OUTPUT_DIMENSION = 1600;
const MAX_PDF_TEXT_PAGES = 3;
const MIN_PDF_TEXT_CHARS = 20;

const SUPPORTED_IMAGE_TYPES = new Set([
  "image/png",
  "image/jpeg",
  "image/webp",
  "image/bmp",
  "image/heic",
  "image/heif",
]);

export function isPdfFile(file: File): boolean {
  return file.type === "application/pdf" || file.name.toLocaleLowerCase("tr-TR").endsWith(".pdf");
}

export function isImageFile(file: File): boolean {
  if (SUPPORTED_IMAGE_TYPES.has(file.type)) return true;
  return /\.(?:png|jpe?g|webp|bmp|heic|heif)$/i.test(file.name);
}

export function isSupportedLabFile(file: File): boolean {
  return isPdfFile(file) || isImageFile(file);
}

interface PdfTextItemLike {
  str?: string;
  transform?: number[];
}

function groupPdfItemsIntoLines(items: readonly unknown[]): string[] {
  const tokens: Array<{ x: number; y: number; text: string }> = [];
  for (const raw of items) {
    const item = raw as PdfTextItemLike;
    if (typeof item.str !== "string") continue;
    const text = item.str.trim();
    if (!text) continue;
    const transform = Array.isArray(item.transform) ? item.transform : [1, 0, 0, 1, 0, 0];
    const x = Number(transform[4] ?? 0);
    const y = Number(transform[5] ?? 0);
    tokens.push({ x, y, text });
  }

  tokens.sort((a, b) => {
    if (Math.abs(b.y - a.y) > 3) return b.y - a.y;
    return a.x - b.x;
  });

  const rows: Array<{ y: number; cells: Array<{ x: number; text: string }> }> = [];
  for (const token of tokens) {
    const existing = rows.find((r) => Math.abs(r.y - token.y) <= 3.5);
    if (existing) {
      existing.cells.push({ x: token.x, text: token.text });
    } else {
      rows.push({ y: token.y, cells: [{ x: token.x, text: token.text }] });
    }
  }

  return rows.map((row) =>
    row.cells
      .sort((a, b) => a.x - b.x)
      .map((c) => c.text)
      .join("\t")
  );
}

function canvasToBlob(canvas: HTMLCanvasElement, mimeType: string, quality: number): Promise<Blob> {
  return new Promise((resolve, reject) => {
    canvas.toBlob(
      (blob) => {
        if (blob) resolve(blob);
        else reject(new Error("Görsel tarayıcıda yeniden kodlanamadı."));
      },
      mimeType,
      quality
    );
  });
}

function blobToBase64(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const result = typeof reader.result === "string" ? reader.result : "";
      const commaIdx = result.indexOf(",");
      if (commaIdx < 0) {
        reject(new Error("Görsel verisi kodlanamadı."));
        return;
      }
      resolve(result.slice(commaIdx + 1));
    };
    reader.onerror = () => reject(new Error("Görsel okunamadı."));
    reader.readAsDataURL(blob);
  });
}

/**
 * PDF dosyasından yerel `pdfjs-dist` ile metin katmanını çıkarır.
 * Metin katmanı boşsa (taranmış PDF) ilk sayfayı kırpma ekranına aktarmak üzere görsele dönüştürür.
 */
export async function extractPdfTextOrRenderPage(file: File): Promise<PdfPrepResult> {
  if (file.size === 0) throw new Error("Seçilen PDF dosyası boş görünüyor.");
  if (file.size > MAX_INPUT_FILE_BYTES) {
    throw new Error("Dosya boyutu 20 MB sınırını aşıyor. Lütfen yalnızca ilgili sonuç sayfasını seçin.");
  }

  const pdfjs = await import("pdfjs-dist");
  pdfjs.GlobalWorkerOptions.workerSrc = "/pdfjs/pdf.worker.min.mjs";

  const buffer = await file.arrayBuffer();
  const loadingTask = pdfjs.getDocument({
    data: new Uint8Array(buffer),
    standardFontDataUrl: "/pdfjs/standard_fonts/",
    useSystemFonts: false,
  });

  const doc = await loadingTask.promise;
  try {
    const pageLimit = Math.min(doc.numPages, MAX_PDF_TEXT_PAGES);
    const allLines: string[] = [];

    for (let pageNo = 1; pageNo <= pageLimit; pageNo += 1) {
      const page = await doc.getPage(pageNo);
      const textContent = await page.getTextContent();
      allLines.push(...groupPdfItemsIntoLines(textContent.items));
      page.cleanup();
    }

    const joined = allLines.join("\n").trim();
    if (joined.length >= MIN_PDF_TEXT_CHARS) {
      return {
        kind: "text",
        text: joined,
        note:
          doc.numPages > MAX_PDF_TEXT_PAGES
            ? `PDF metin katmanı yerel olarak okundu (ilk ${MAX_PDF_TEXT_PAGES} sayfa).`
            : "PDF metin katmanı yerel olarak okundu (buluta gönderilmedi).",
      };
    }

    const firstPage = await doc.getPage(1);
    try {
      const viewport = firstPage.getViewport({ scale: 2 });
      const canvas = document.createElement("canvas");
      canvas.width = Math.ceil(viewport.width);
      canvas.height = Math.ceil(viewport.height);
      const ctx = canvas.getContext("2d");
      if (!ctx) throw new Error("Tarayıcı çizim bağlamı başlatılamadı.");

      await firstPage.render({ canvas, canvasContext: ctx, viewport }).promise;
      const blob = await canvasToBlob(canvas, "image/jpeg", 0.92);
      canvas.width = 0;
      canvas.height = 0;

      return {
        kind: "image_blob",
        blob,
        fileName: file.name.replace(/\.pdf$/i, ".jpg"),
        note: "Taranmış PDF algılandı. Göndermeden önce yalnızca sonuç tablosunu kırpın ve kimlik alanlarını dışarıda bırakın.",
      };
    } finally {
      firstPage.cleanup();
    }
  } finally {
    await doc.cleanup().catch(() => undefined);
    await loadingTask.destroy().catch(() => undefined);
  }
}

/**
 * Görseli saat yönünde `rotationDeg` (0/90/180/270) döndürerek yeni bir JPEG blob URL üretir.
 * Yatay çekilmiş termal kan gazı fişlerini kırpma öncesi dikey konuma getirmek için kullanılır.
 */
export async function rotateImageBlob(sourceUrl: string, deltaDeg: 90 | 270): Promise<Blob> {
  const img = await new Promise<HTMLImageElement>((resolve, reject) => {
    const el = new Image();
    el.onload = () => resolve(el);
    el.onerror = () => reject(new Error("Görsel döndürme için yüklenemedi."));
    el.src = sourceUrl;
  });

  const natW = img.naturalWidth;
  const natH = img.naturalHeight;
  if (natW <= 0 || natH <= 0) throw new Error("Görsel boyutları okunamadı.");

  const canvas = document.createElement("canvas");
  canvas.width = natH;
  canvas.height = natW;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Tarayıcı çizim bağlamı başlatılamadı.");

  ctx.fillStyle = "#ffffff";
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.translate(canvas.width / 2, canvas.height / 2);
  ctx.rotate((deltaDeg * Math.PI) / 180);
  ctx.drawImage(img, -natW / 2, -natH / 2);

  const blob = await canvasToBlob(canvas, "image/jpeg", 0.94);
  canvas.width = 0;
  canvas.height = 0;
  return blob;
}

/**
 * Seçili kırpma bölgesini ve siyah karartma kutularını yeni bir `<canvas>` üzerinde yeniden kodlar.
 * Tüm EXIF (konum, cihaz, tarih) ve PDF üstverileri bu işlemle tamamen temizlenir.
 */
export async function cropAndStripImageToBase64(
  image: HTMLImageElement,
  crop: NormalizedRect,
  redactions: readonly NormalizedRect[]
): Promise<PreparedCloudImage> {
  const natW = image.naturalWidth;
  const natH = image.naturalHeight;
  if (natW <= 0 || natH <= 0) {
    throw new Error("Görsel boyutları okunamadı.");
  }

  const sx = Math.max(0, Math.min(natW - 1, Math.round(crop.x * natW)));
  const sy = Math.max(0, Math.min(natH - 1, Math.round(crop.y * natH)));
  const sw = Math.max(16, Math.min(natW - sx, Math.round(crop.w * natW)));
  const sh = Math.max(16, Math.min(natH - sy, Math.round(crop.h * natH)));

  const scale = Math.min(1, MAX_OUTPUT_DIMENSION / Math.max(sw, sh));
  const outW = Math.max(16, Math.round(sw * scale));
  const outH = Math.max(16, Math.round(sh * scale));

  const canvas = document.createElement("canvas");
  canvas.width = outW;
  canvas.height = outH;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Tarayıcı çizim bağlamı başlatılamadı.");

  ctx.fillStyle = "#ffffff";
  ctx.fillRect(0, 0, outW, outH);
  ctx.drawImage(image, sx, sy, sw, sh, 0, 0, outW, outH);

  ctx.fillStyle = "#000000";
  for (const box of redactions) {
    const rx = (box.x * natW - sx) * scale;
    const ry = (box.y * natH - sy) * scale;
    const rw = box.w * natW * scale;
    const rh = box.h * natH * scale;
    if (rw > 1 && rh > 1) {
      ctx.fillRect(rx, ry, rw, rh);
    }
  }

  let quality = 0.9;
  let blob = await canvasToBlob(canvas, "image/jpeg", quality);
  while (blob.size > MAX_CLOUD_IMAGE_BYTES && quality > 0.5) {
    quality -= 0.12;
    blob = await canvasToBlob(canvas, "image/jpeg", quality);
  }

  canvas.width = 0;
  canvas.height = 0;

  if (blob.size > MAX_CLOUD_IMAGE_BYTES) {
    throw new Error("Kırpılmış görsel 2 MB sınırını aşıyor. Lütfen yalnızca sonuç tablosunu daha dar kırpın.");
  }

  const base64 = await blobToBase64(blob);
  return {
    base64,
    mimeType: "image/jpeg",
    byteLength: blob.size,
    width: outW,
    height: outH,
  };
}
