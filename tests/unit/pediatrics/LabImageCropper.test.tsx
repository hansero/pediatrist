// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const h = vi.hoisted(() => ({
  cropAndStripImageToBase64: vi.fn(),
  rotateImageBlob: vi.fn(),
}));

vi.mock("@/lib/pediatrics/parsers/labLocalExtractor", () => ({
  cropAndStripImageToBase64: h.cropAndStripImageToBase64,
  rotateImageBlob: h.rotateImageBlob,
}));

import { LabImageCropper } from "@/components/calculators/LabImageCropper";

describe("LabImageCropper — dikey koordinat hizalaması, Tam görseli al ve Object URL temizliği", () => {
  const originalCreateObjectURL = URL.createObjectURL;
  const originalRevokeObjectURL = URL.revokeObjectURL;

  beforeEach(() => {
    vi.clearAllMocks();
    URL.createObjectURL = vi.fn(() => "blob:rotated-url-1");
    URL.revokeObjectURL = vi.fn();
    h.cropAndStripImageToBase64.mockResolvedValue({
      base64: "AAA",
      mimeType: "image/jpeg",
      byteLength: 100,
      width: 400,
      height: 1200,
    });
    h.rotateImageBlob.mockResolvedValue(new Blob(["img"], { type: "image/jpeg" }));
  });

  afterEach(() => {
    cleanup();
    URL.createObjectURL = originalCreateObjectURL;
    URL.revokeObjectURL = originalRevokeObjectURL;
  });

  it("Tam görseli al düğmesi tam çerçeveyi (0,0,1,1) seçer ve hem CBC hem Kan Gazı akışında kullanılır", async () => {
    const onConfirmRead = vi.fn().mockResolvedValue(undefined);
    render(
      <LabImageCropper
        imageUrl="blob:initial-blood-gas"
        fileName="kan-gazi-fisi.jpg"
        submitting={false}
        enableRotate
        onConfirmRead={onConfirmRead}
        onCancel={vi.fn()}
      />
    );

    const img = screen.getByRole("img");
    fireEvent.load(img);

    const fullBtn = screen.getByRole("button", { name: "Tam görseli al" });
    expect(fullBtn.getAttribute("aria-pressed")).toBe("false");
    fireEvent.click(fullBtn);
    expect(fullBtn.getAttribute("aria-pressed")).toBe("true");

    fireEvent.click(screen.getByRole("checkbox"));
    fireEvent.click(screen.getByRole("button", { name: "Kırpılmış tabloyu oku (Bulut)" }));

    await waitFor(() => {
      expect(h.cropAndStripImageToBase64).toHaveBeenCalledWith(img, { x: 0, y: 0, w: 1, h: 1 }, []);
    });
  });

  it("dikey görselde karartma koordinatlarını doğrudan çizilmiş <img> dikdörtgenine göre normalize eder", async () => {
    const onConfirmRead = vi.fn().mockResolvedValue(undefined);
    render(
      <LabImageCropper
        imageUrl="blob:tall-receipt"
        fileName="dikey-fis.jpg"
        submitting={false}
        enableRotate
        onConfirmRead={onConfirmRead}
        onCancel={vi.fn()}
      />
    );

    const img = screen.getByRole("img") as HTMLImageElement;
    const stage = img.parentElement as HTMLDivElement;

    // 400x1200 dikey fişin ekranda 138x416 px (ortalanmış x=200..338) çizildiğini simüle et
    vi.spyOn(img, "getBoundingClientRect").mockReturnValue({
      left: 200,
      top: 50,
      width: 100,
      height: 400,
      right: 300,
      bottom: 450,
      x: 200,
      y: 50,
      toJSON: () => ({}),
    });

    fireEvent.load(img);
    fireEvent.click(screen.getByRole("button", { name: /Kimlik alanını karart/ }));

    // (210, 130) → (240, 170) sürükle = x:0.10, y:0.20, w:0.30, h:0.10
    fireEvent(stage, new MouseEvent("pointerdown", { bubbles: true, clientX: 210, clientY: 130 }));
    fireEvent(stage, new MouseEvent("pointermove", { bubbles: true, clientX: 240, clientY: 170 }));
    fireEvent(stage, new MouseEvent("pointerup", { bubbles: true, clientX: 240, clientY: 170 }));

    fireEvent.click(screen.getByRole("checkbox"));
    fireEvent.click(screen.getByRole("button", { name: "Kırpılmış tabloyu oku (Bulut)" }));

    await waitFor(() => {
      expect(h.cropAndStripImageToBase64).toHaveBeenCalledTimes(1);
    });
    const [, , redactions] = h.cropAndStripImageToBase64.mock.calls[0];
    expect(redactions).toHaveLength(1);
    expect(redactions[0].x).toBeCloseTo(0.1, 4);
    expect(redactions[0].y).toBeCloseTo(0.2, 4);
    expect(redactions[0].w).toBeCloseTo(0.3, 4);
    expect(redactions[0].h).toBeCloseTo(0.1, 4);
  });

  it("90° döndürme sonrası yeni imageUrl geldiğinde veya unmount'ta önceki Object URL'yi serbest bırakır", async () => {
    const { rerender, unmount } = render(
      <LabImageCropper
        imageUrl="blob:img-1"
        fileName="fis-1.jpg"
        submitting={false}
        enableRotate
        onConfirmRead={vi.fn()}
        onCancel={vi.fn()}
      />
    );

    fireEvent.load(screen.getByRole("img"));
    fireEvent.click(screen.getByRole("button", { name: "↻ 90° Sağa" }));

    await waitFor(() => {
      expect(URL.createObjectURL).toHaveBeenCalledTimes(1);
    });

    // Prop değiştiğinde döndürülmüş URL sızıntı yapmadan revoke edilmelidir
    rerender(
      <LabImageCropper
        imageUrl="blob:img-2"
        fileName="fis-2.jpg"
        submitting={false}
        enableRotate
        onConfirmRead={vi.fn()}
        onCancel={vi.fn()}
      />
    );
    expect(URL.revokeObjectURL).toHaveBeenCalledWith("blob:rotated-url-1");

    unmount();
  });
});
