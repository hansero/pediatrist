// @vitest-environment jsdom
import { act, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ToastProvider } from "@/components/ui/Toast";
import type { CalculatorNote } from "@/lib/pediatrics/config";

const h = vi.hoisted(() => ({
  notes: new Map<string, CalculatorNote>(),
  updateCalculatorFavorites: vi.fn(),
  updateCalculatorConfig: vi.fn(),
  writeText: vi.fn(),
}));

vi.mock("@/lib/pediatrics/config", () => ({
  useCalculatorNotes: () => ({ status: "ready", data: h.notes, error: null }),
}));

vi.mock("@/lib/firebase/callables", () => ({
  updateCalculatorFavorites: (...args: unknown[]) => h.updateCalculatorFavorites(...args),
  updateCalculatorConfig: (...args: unknown[]) => h.updateCalculatorConfig(...args),
}));

const { CalculatorsWorkspace } = await import("@/components/calculators/CalculatorsWorkspace");

function renderWorkspace(
  props: { isAdmin?: boolean; favoriteIds?: Array<"bsa_costeff" | "iv_maintenance_fluid"> } = {}
) {
  return render(
    <ToastProvider>
      <CalculatorsWorkspace isAdmin={props.isAdmin ?? false} favoriteIds={props.favoriteIds ?? []} />
    </ToastProvider>
  );
}

beforeEach(() => {
  h.notes = new Map();
  h.updateCalculatorFavorites.mockReset();
  h.updateCalculatorConfig.mockReset();
  h.writeText.mockReset().mockResolvedValue(undefined);
  window.history.replaceState(null, "", "/calculators");
  Object.defineProperty(window, "matchMedia", {
    writable: true,
    value: vi.fn().mockImplementation((query: string) => ({
      matches: query.includes("min-width: 960px"),
      media: query,
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
    })),
  });
  Object.defineProperty(navigator, "clipboard", {
    writable: true,
    value: { writeText: h.writeText },
  });
});

afterEach(() => {
  vi.restoreAllMocks();
});

function selectTool(pattern: RegExp) {
  const toggleBtn = screen.queryByRole("button", { name: /^Tüm araçlar \(/ });
  if (toggleBtn) {
    fireEvent.click(toggleBtn);
  }
  const panel = document.querySelector(".calc-catalog-panel") as HTMLElement;
  expect(panel).toBeTruthy();
  fireEvent.click(within(panel).getByRole("button", { name: pattern }));
}

describe("CalculatorsWorkspace (F16.3)", () => {
  it("canlı hesaplama yapar, geçersiz girdide eski çıktıyı temizler ve araç değişiminde girdileri sıfırlar", () => {
    renderWorkspace();

    const weightInput = screen.getByRole("textbox", { name: /Vücut ağırlığı/ });
    fireEvent.change(weightInput, { target: { value: "12,5" } });
    expect(screen.getByText("0,56")).toBeTruthy();

    // Geçersiz değer (0) girilince eski çıktı anında temizlenir ve alan hatası görünür
    fireEvent.change(weightInput, { target: { value: "0" } });
    expect(screen.queryByText("0,56")).toBeNull();
    expect(screen.getByText("Hesaplama bekleniyor")).toBeTruthy();
    expect(screen.getByText(/değerinden büyük olmalıdır/)).toBeTruthy();

    // Geçerli değer sonrası Referans sekmesinde canlı adım çözümü ve geri dönüşte girdi koruması
    fireEvent.change(weightInput, { target: { value: "12" } });
    expect(screen.getByText("0,54")).toBeTruthy();
    fireEvent.click(screen.getByRole("tab", { name: "Referans" }));
    expect(screen.getByText("(4 × 12) + 7")).toBeTruthy();
    fireEvent.click(screen.getByRole("tab", { name: "Hesapla" }));
    expect((screen.getByRole("textbox", { name: /Vücut ağırlığı/ }) as HTMLInputElement).value).toBe("12");

    // Başka araca geçip geri dönünce önceki girdi tamamen sıfırlanır (RAM izolasyonu)
    selectTool(/İdame Mayi/);
    selectTool(/VYA — Costeff/);
    expect((screen.getByRole("textbox", { name: /Vücut ağırlığı/ }) as HTMLInputElement).value).toBe("");
    expect(screen.queryByText("0,54")).toBeNull();
  });

  it("2 düzeyli kopyalama: Westley kritik uyarısını klinik özete ekler ve tekil metrik kopyalar", async () => {
    renderWorkspace();
    selectTool(/Westley Krup Skoru/);

    fireEvent.click(
      within(screen.getByRole("group", { name: /İnspiratuvar stridor/ })).getByRole("radio", { name: /0 — Yok/ })
    );
    fireEvent.click(
      within(screen.getByRole("group", { name: /Göğüs duvarı çekilmesi/ })).getByRole("radio", { name: /0 — Yok/ })
    );
    fireEvent.click(
      within(screen.getByRole("group", { name: /Hava girişi/ })).getByRole("radio", { name: /0 — Normal/ })
    );
    fireEvent.click(
      within(screen.getByRole("group", { name: /Siyanoz/ })).getByRole("radio", { name: /4 — Ajitasyonla/ })
    );
    fireEvent.click(
      within(screen.getByRole("group", { name: /Bilinç düzeyi/ })).getByRole("radio", { name: /0 — Normal/ })
    );

    expect(screen.getByText("4 / 17")).toBeTruthy();

    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: "Klinik özeti kopyala" }));
    });
    expect(h.writeText).toHaveBeenCalledTimes(1);
    expect(h.writeText.mock.calls[0][0]).toContain("Westley Krup Skoru: 4/17");
    expect(h.writeText.mock.calls[0][0]).toContain("[UYARI: Siyanoz veya bilinç değişikliği mevcut!");

    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: /Kopyala \(Westley Krup Skoru\)/ }));
    });
    expect(h.writeText).toHaveBeenCalledTimes(2);
    expect(h.writeText.mock.calls[1][0]).toBe("4/17 (Orta krup)");
  });

  it("favori düğmesi pending süresince çift tıklamayı engeller ve sunucu yanıtını bekler", async () => {
    let resolveFav!: (val: { favoriteIds: string[] }) => void;
    h.updateCalculatorFavorites.mockImplementation(
      () =>
        new Promise((resolve) => {
          resolveFav = resolve;
        })
    );

    renderWorkspace();
    const favBtn = screen.getByRole("button", { name: "☆ Favoriye ekle" });
    fireEvent.click(favBtn);
    fireEvent.click(favBtn);

    expect(h.updateCalculatorFavorites).toHaveBeenCalledTimes(1);
    expect(favBtn.getAttribute("aria-busy")).toBe("true");

    await act(async () => {
      resolveFav({ favoriteIds: ["bsa_costeff"] });
    });
    expect(screen.getByText("Favorilere eklendi.")).toBeTruthy();
  });

  it("Mayi Kontrolü (SIVI-02): sessiz eksik girdi, visibleWhen/defaultValue temizleme, canlı çıktı ve 4.000 mL engeli", () => {
    renderWorkspace();
    selectTool(/Mayi Kontrolü/);

    // Yalnızca kilo girildiğinde kırmızı form hatası değil, Çıktı panelinde sessiz boş durum açıklaması görünür
    fireEvent.change(screen.getByRole("textbox", { name: /Vücut ağırlığı/ }), { target: { value: "10" } });
    const formStack = document.querySelector(".calc-form-stack") as HTMLElement;
    expect(within(formStack).queryByRole("alert")).toBeNull();
    expect(screen.getByText("Mayi bileşenlerini girin.")).toBeTruthy();

    // visibleWhen: yöntem değiştikçe ilgili alan görünür; "Girdileri temizle" varsayılanlara döner
    expect(screen.queryByRole("textbox", { name: /Günlük sıvı hedefi \(VYA\)/ })).toBeNull();
    fireEvent.click(
      within(screen.getByRole("group", { name: /Hedef sıvı yöntemi/ })).getByRole("radio", { name: "VYA tabanlı" })
    );
    const bsaField = screen.getByRole("textbox", { name: /Günlük sıvı hedefi \(VYA\)/ }) as HTMLInputElement;
    expect(bsaField.value).toBe("1500");
    fireEvent.change(bsaField, { target: { value: "1800" } });

    fireEvent.click(
      within(screen.getByRole("group", { name: /Hedef sıvı yöntemi/ })).getByRole("radio", { name: "Kilo tabanlı" })
    );
    expect(screen.queryByRole("textbox", { name: /Günlük sıvı hedefi \(VYA\)/ })).toBeNull();
    expect((screen.getByRole("textbox", { name: /Günlük sıvı hedefi \(kilo\)/ }) as HTMLInputElement).value).toBe(
      "100"
    );

    fireEvent.click(screen.getByRole("button", { name: "Girdileri temizle" }));
    expect((screen.getByRole("textbox", { name: /Mayi infüzyon süresi/ }) as HTMLInputElement).value).toBe("24");
    fireEvent.click(
      within(screen.getByRole("group", { name: /Hedef sıvı yöntemi/ })).getByRole("radio", { name: "VYA tabanlı" })
    );
    expect((screen.getByRole("textbox", { name: /Günlük sıvı hedefi \(VYA\)/ }) as HTMLInputElement).value).toBe(
      "1500"
    );

    // Temel olgu çıktısı
    fireEvent.click(
      within(screen.getByRole("group", { name: /Hedef sıvı yöntemi/ })).getByRole("radio", { name: "Holliday-Segar" })
    );
    fireEvent.change(screen.getByRole("textbox", { name: /Vücut ağırlığı/ }), { target: { value: "10" } });
    fireEvent.change(screen.getByRole("textbox", { name: /%0,9 NaCl/ }), { target: { value: "480" } });
    fireEvent.change(screen.getByRole("textbox", { name: /%10 Dekstroz/ }), { target: { value: "500" } });
    fireEvent.change(screen.getByRole("textbox", { name: /KCl %7,5/ }), { target: { value: "20" } });

    // Sadeleştirilmiş çıktı düzeni: metrik kartları yok, HBYS özeti tabloların üstünde, Mayi infüzyon hızı tabloda,
    // Damar yolu uyumu açıklaması en alttaki tablonun hemen altında.
    expect(document.querySelector(".calc-metrics-grid")).toBeNull();
    const copyBox = document.querySelector(".calc-copy-box") as HTMLElement;
    const tables = Array.from(document.querySelectorAll(".calc-output-stack table"));
    expect(tables).toHaveLength(4);
    expect(copyBox.compareDocumentPosition(tables[0]) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(within(tables[0] as HTMLElement).getByText("Mayi infüzyon hızı")).toBeTruthy();
    expect(within(tables[0] as HTMLElement).getByText("41,7 mL/sa (24 sa)")).toBeTruthy();

    const interpretation = document.querySelector(".calc-interpretation") as HTMLElement;
    expect(tables[3].compareDocumentPosition(interpretation) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(within(interpretation).getByText("Damar yolu uyumu: Periferik")).toBeTruthy();
    expect(within(copyBox).getByText(/Mayi Kontrolü \(10 kg, 1\.000 mL \/ 24 sa/)).toBeTruthy();

    // 4.000 mL sert engel: kırmızı uyarı görünür ve önceki çıktı temizlenir
    fireEvent.change(screen.getByRole("textbox", { name: /Ayrı verilen diğer sıvılar/ }), {
      target: { value: "3100" },
    });
    expect(within(formStack).getByRole("alert").textContent).toContain("4.000 mL");
    expect(screen.queryByText("Mayi infüzyon hızı")).toBeNull();
    expect(document.querySelector(".calc-copy-box")).toBeNull();
  });

  it("VYA — Haycock (ANT-03) ve CKiD U25 eGFR (NEF-02): canlı hesaplama ve sistatin C birleşik güncelleme", () => {
    renderWorkspace();

    selectTool(/VYA — Haycock/);
    fireEvent.change(screen.getByRole("textbox", { name: /Boy/ }), { target: { value: "100" } });
    fireEvent.change(screen.getByRole("textbox", { name: /Vücut ağırlığı/ }), { target: { value: "16" } });
    expect(screen.getByText("0,67")).toBeTruthy();

    selectTool(/CKiD U25 eGFR/);
    fireEvent.click(within(screen.getByRole("group", { name: /Cinsiyet/ })).getByRole("radio", { name: "Erkek" }));
    fireEvent.change(screen.getByRole("textbox", { name: /Yaş/ }), { target: { value: "15" } });
    fireEvent.change(screen.getByRole("textbox", { name: /Boy/ }), { target: { value: "170" } });
    fireEvent.change(screen.getByRole("textbox", { name: /Serum kreatinin/ }), { target: { value: "0,9" } });
    expect(screen.getByText("84,1")).toBeTruthy();

    fireEvent.change(screen.getByRole("textbox", { name: /Serum sistatin C/ }), { target: { value: "1,0" } });
    expect(screen.getByText("85,6")).toBeTruthy();
    expect(screen.getByText("CKiD U25 Birleşik eGFR (Kr + SisC)")).toBeTruthy();
  });

  it("İdame Mayi (SIVI-01): HBYS-first düzeni, KCl mod geçişi (mEq/L ↔ cc/kg/gün) ve zorunlu idrar uyarısı", () => {
    renderWorkspace();
    selectTool(/İdame Mayi/);

    fireEvent.change(screen.getByRole("textbox", { name: /Vücut ağırlığı/ }), { target: { value: "15" } });
    const copyBox = document.querySelector(".calc-copy-box") as HTMLElement;
    const metricsGrid = document.querySelector(".calc-metrics-grid") as HTMLElement;
    expect(copyBox.compareDocumentPosition(metricsGrid) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(within(copyBox).getByText(/1\.250 mL\/24 sa \(52,1 mL\/sa\)/)).toBeTruthy();
    expect(screen.getByText("İdrar çıkışı ve potasyum kontrolü")).toBeTruthy();

    fireEvent.click(
      within(screen.getByRole("group", { name: /Eklenen potasyum/ })).getByRole("radio", { name: "mEq/L" })
    );
    fireEvent.change(screen.getByRole("textbox", { name: /Eklenen KCl konsantrasyonu/ }), { target: { value: "20" } });
    expect(screen.getByText("İdrar çıkışı doğrulaması zorunludur (potasyumlu mayi)")).toBeTruthy();
    expect(
      within(document.querySelector(".calc-copy-box") as HTMLElement).getByText(/\+ %7,5 KCl 25,0 mL/)
    ).toBeTruthy();

    fireEvent.click(
      within(screen.getByRole("group", { name: /Eklenen potasyum/ })).getByRole("radio", { name: "cc/kg/gün" })
    );
    fireEvent.change(screen.getByRole("textbox", { name: /Eklenen KCl dozu/ }), { target: { value: "2" } });
    expect(
      within(document.querySelector(".calc-copy-box") as HTMLElement).getByText(/\+ %7,5 KCl 30,0 mL/)
    ).toBeTruthy();
  });

  it("üst katalog çubuğu: masaüstünde kapalı başlar, arama/kategori/düğme ile açılır, Escape ile kapanır ve favoriler görünür kalır", () => {
    renderWorkspace({ favoriteIds: ["bsa_costeff", "iv_maintenance_fluid"] });

    // Masaüstünde aktif araç hemen görünür, katalog kapalıdır
    expect(document.querySelector(".calc-catalog-panel")).toBeNull();
    expect(screen.getByRole("heading", { level: 2, name: /Vücut Yüzey Alanı \(VYA\) — Costeff/ })).toBeTruthy();

    // Favoriler şeridi katalog kapalıyken bile görünür ve tek tıkla araç değiştirir
    const favRegion = screen.getByRole("region", { name: "Favori hesaplayıcılar" });
    fireEvent.click(within(favRegion).getByRole("button", { name: /İdame Mayi/ }));
    expect(screen.getByRole("heading", { level: 2, name: /İdame Mayi Planlayıcı/ })).toBeTruthy();
    expect(document.querySelector(".calc-catalog-panel")).toBeNull();

    // "Tüm araçlar" düğmesi açar/kapatır; Escape kapatıp odağı düğmeye döndürür
    const toggleBtn = screen.getByRole("button", { name: /^Tüm araçlar \(/ });
    expect(toggleBtn.getAttribute("aria-expanded")).toBe("false");
    fireEvent.click(toggleBtn);
    expect(document.querySelector(".calc-catalog-panel")).toBeTruthy();
    const hideBtn = screen.getByRole("button", { name: /^Kataloğu gizle/ });
    expect(hideBtn.getAttribute("aria-expanded")).toBe("true");
    hideBtn.focus();
    fireEvent.keyDown(hideBtn, { key: "Escape" });
    expect(document.querySelector(".calc-catalog-panel")).toBeNull();
    expect(document.activeElement).toBe(screen.getByRole("button", { name: /^Tüm araçlar \(/ }));

    // Arama yazınca katalog otomatik açılır; araç seçince kapanır ve arama temizlenir
    const searchInput = screen.getByRole("searchbox", { name: "Ara" }) as HTMLInputElement;
    fireEvent.change(searchInput, { target: { value: "vya" } });
    const panelAfterSearch = document.querySelector(".calc-catalog-panel") as HTMLElement;
    expect(panelAfterSearch).toBeTruthy();
    expect(panelAfterSearch.querySelectorAll(".calc-tool-btn")).toHaveLength(3);
    fireEvent.click(within(panelAfterSearch).getByRole("button", { name: /VYA — Haycock/ }));
    expect(document.querySelector(".calc-catalog-panel")).toBeNull();
    expect(searchInput.value).toBe("");

    // Kategori çipine tıklayınca katalog otomatik açılır
    fireEvent.click(
      within(screen.getByRole("group", { name: "Kategori süzgeci" })).getByRole("button", { name: "Nefroloji" })
    );
    const panelAfterCategory = document.querySelector(".calc-catalog-panel") as HTMLElement;
    expect(panelAfterCategory).toBeTruthy();
    expect(panelAfterCategory.querySelectorAll(".calc-tool-btn")).toHaveLength(2);
  });

  it("mobil görünümde (< 960px) katalog açık başlar, araç seçilince kapanır", () => {
    Object.defineProperty(window, "matchMedia", {
      writable: true,
      value: vi.fn().mockImplementation((query: string) => ({
        matches: false,
        media: query,
        addEventListener: vi.fn(),
        removeEventListener: vi.fn(),
      })),
    });

    renderWorkspace();
    const panel = document.querySelector(".calc-catalog-panel") as HTMLElement;
    expect(panel).toBeTruthy();
    expect(screen.queryByRole("heading", { level: 2, name: /VYA — Costeff/ })).toBeNull();
    expect(screen.queryByRole("button", { name: /^Tüm araçlar \(/ })).toBeNull();

    fireEvent.click(within(panel).getByRole("button", { name: /VYA — Costeff/ }));
    expect(document.querySelector(".calc-catalog-panel")).toBeNull();
    expect(screen.getByRole("heading", { level: 2, name: /Vücut Yüzey Alanı \(VYA\) — Costeff/ })).toBeTruthy();
    expect(screen.getByRole("button", { name: /^Tüm araçlar \(/ })).toBeTruthy();
  });

  it("R1 Referans sekmesi: İdame Mayi KÜB PDF ve RCH kılavuz bağlantıları ile erişim tarihini çizer", () => {
    renderWorkspace();
    selectTool(/İdame Mayi/);
    fireEvent.click(screen.getByRole("tab", { name: "Referans" }));

    const refPanel = screen.getByRole("tabpanel", { name: "Referans" });
    const kubLinks = within(refPanel).getAllByRole("link", { name: "TİTCK KÜB (PDF)" });
    expect(kubLinks.length).toBeGreaterThanOrEqual(10);
    expect(kubLinks[0].getAttribute("target")).toBe("_blank");
    expect(kubLinks[0].getAttribute("rel")).toBe("noopener noreferrer");

    const rchLink = within(refPanel).getByRole("link", { name: "RCH Kılavuzu" });
    expect(rchLink.getAttribute("href")).toBe("https://www.rch.org.au/clinicalguide/guideline_index/Hypokalaemia/");
    expect(within(refPanel).getAllByText(/\(Erişim: 19\.12\.2026\)/).length).toBeGreaterThanOrEqual(11);
  });
});
