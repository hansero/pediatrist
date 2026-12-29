// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { BloodGasQuickImportPanel } from "@/components/calculators/BloodGasQuickImportPanel";
import { CbcQuickImportPanel } from "@/components/calculators/CbcQuickImportPanel";

describe("QuickImportPanels — Orta Yol RAM, OCR kapalı sıra ve birimsiz kan gazı güvenliği", () => {
  afterEach(() => {
    cleanup();
    vi.useRealTimers();
  });

  it("OCR kapalıyken CBC ve Kan Gazı panellerinde Metin yapıştır kartı 1. sırada görünür", () => {
    const { rerender } = render(<CbcQuickImportPanel cloudCbcImportEnabled={false} onApply={vi.fn()} />);
    const cbcHeadings = screen.getAllByRole("heading", { level: 3 }).map((h) => h.textContent);
    expect(cbcHeadings[0]).toContain("1. Metin yapıştır");
    expect(cbcHeadings[1]).toContain("2. Metin katmanlı PDF");

    rerender(<BloodGasQuickImportPanel cloudBloodGasImportEnabled={false} onApply={vi.fn()} />);
    const bgHeadings = screen.getAllByRole("heading", { level: 3 }).map((h) => h.textContent);
    expect(bgHeadings[0]).toContain("1. Metin yapıştır");
    expect(bgHeadings[1]).toContain("2. Metin katmanlı PDF");
  });

  it("Kan Gazı Pratik Orta Yol: çakışan birimsiz değer seçimsiz ve Birim seçin kilitli gelir; birim seçilince aktarılır", () => {
    const onApply = vi.fn();
    render(<BloodGasQuickImportPanel cloudBloodGasImportEnabled={false} onApply={onApply} />);

    fireEvent.change(screen.getByLabelText("Kan gazı metin çıktısı"), {
      target: { value: "pH 7,28\npCO2 42\nGlukoz 25" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Metni ayrıştır" }));

    // pCO2=42 açık Türkiye aralığı → seçili + "Birim yok — mmHg varsayıldı"
    const pco2Row = screen.getByRole("row", { name: /pCO₂/ });
    expect((within(pco2Row).getByRole("checkbox") as HTMLInputElement).checked).toBe(true);
    expect(within(pco2Row).getByText("Birim yok — mmHg varsayıldı")).toBeTruthy();

    // Glukoz=25 çakışan aralık → seçimsiz (☐) + "Birim seçin"
    const gluRow = screen.getByRole("row", { name: /Glukoz/ });
    const gluCheckbox = within(gluRow).getByRole("checkbox") as HTMLInputElement;
    expect(gluCheckbox.checked).toBe(false);
    expect(within(gluRow).getByText("Birim seçin")).toBeTruthy();

    // Birim seçmeden işaretlenirse aktarım düğmesi devre dışı kalır
    fireEvent.click(gluCheckbox);
    const applyBtn = screen.getByRole("button", { name: /Onayla ve Hesapla'ya Aktar/ }) as HTMLButtonElement;
    expect(applyBtn.disabled).toBe(true);

    // mg/dL seçilince geçerli olur ve aktarım açılır
    fireEvent.change(within(gluRow).getByRole("combobox", { name: "Glukoz birimi" }), { target: { value: "mg_dl" } });
    expect(applyBtn.disabled).toBe(false);

    fireEvent.click(applyBtn);
    expect(onApply).toHaveBeenCalledTimes(1);
    expect(onApply.mock.calls[0][0].entries).toEqual(
      expect.arrayContaining([
        { paramId: "ph", raw: "7,28" },
        { paramId: "pco2", raw: "42", unitId: "mmhg" },
        { paramId: "glucose", raw: "25", unitId: "mg_dl" },
      ])
    );

    // Aktarım sonrası orta yol şeridi: tek tıkla "Yeni hasta için temizle"
    expect(screen.getByText(/3 parametre Hesapla sekmesine aktarıldı/)).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Yeni hasta için temizle" }));
    expect(screen.queryByRole("row", { name: /Glukoz/ })).toBeNull();
    expect((screen.getByLabelText("Kan gazı metin çıktısı") as HTMLTextAreaElement).value).toBe("");
  });

  it("Aktarım sonrası 12 dakika işlem yapılmazsa bellek otomatik temizlenir", () => {
    vi.useFakeTimers();
    const onApply = vi.fn();
    render(<CbcQuickImportPanel cloudCbcImportEnabled={false} onApply={onApply} />);

    fireEvent.change(screen.getByLabelText("Tam kan sayımı metin çıktısı"), {
      target: { value: "Hb\t12,4\tg/dL" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Metni ayrıştır" }));
    fireEvent.click(screen.getByRole("button", { name: /Onayla ve Hesapla'ya Aktar/ }));
    expect(screen.getByText(/1 parametre Hesapla sekmesine aktarıldı/)).toBeTruthy();

    act(() => {
      vi.advanceTimersByTime(12 * 60 * 1000 + 100);
    });
    expect(screen.queryByText(/parametre Hesapla sekmesine aktarıldı/)).toBeNull();
    expect((screen.getByLabelText("Tam kan sayımı metin çıktısı") as HTMLTextAreaElement).value).toBe("");
  });
});
