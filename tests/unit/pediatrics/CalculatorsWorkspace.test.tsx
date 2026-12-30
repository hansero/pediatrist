// @vitest-environment jsdom
import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ToastProvider } from "@/components/ui/Toast";
import type { CalculatorNote } from "@/lib/pediatrics/config";

const h = vi.hoisted(() => ({
  notes: new Map<string, CalculatorNote>(),
  updateCalculatorFavorites: vi.fn(),
  updateCalculatorConfig: vi.fn(),
  extractCbcFromImage: vi.fn(),
  extractBloodGasFromImage: vi.fn(),
  writeText: vi.fn(),
  trackPageView: vi.fn(),
}));

vi.mock("@/lib/pediatrics/config", () => ({
  useCalculatorNotes: () => ({ status: "ready", data: h.notes, error: null }),
}));

vi.mock("@/lib/firebase/callables", () => ({
  updateCalculatorFavorites: (...args: unknown[]) => h.updateCalculatorFavorites(...args),
  updateCalculatorConfig: (...args: unknown[]) => h.updateCalculatorConfig(...args),
  extractCbcFromImage: (...args: unknown[]) => h.extractCbcFromImage(...args),
  extractBloodGasFromImage: (...args: unknown[]) => h.extractBloodGasFromImage(...args),
  toUserMessage: (err: unknown) => (err instanceof Error ? err.message : "Hata"),
}));

vi.mock("@/lib/firebase/analytics", async () => {
  const actual = await vi.importActual<typeof import("@/lib/firebase/analytics")>("@/lib/firebase/analytics");
  return {
    ...actual,
    trackPageView: (...args: unknown[]) => h.trackPageView(...args),
  };
});

const { CalculatorsWorkspace } = await import("@/components/calculators/CalculatorsWorkspace");

function renderWorkspace(
  props: {
    isAdmin?: boolean;
    favoriteIds?: Array<"pediatric_bsa" | "iv_maintenance_fluid">;
    cloudCbcImportEnabled?: boolean;
    cloudBloodGasImportEnabled?: boolean;
  } = {}
) {
  return render(
    <ToastProvider>
      <CalculatorsWorkspace
        isAdmin={props.isAdmin ?? false}
        favoriteIds={props.favoriteIds ?? []}
        cloudCbcImportEnabled={props.cloudCbcImportEnabled ?? false}
        cloudBloodGasImportEnabled={props.cloudBloodGasImportEnabled ?? false}
      />
    </ToastProvider>
  );
}

beforeEach(() => {
  h.notes = new Map();
  h.updateCalculatorFavorites.mockReset();
  h.updateCalculatorConfig.mockReset();
  h.extractCbcFromImage.mockReset();
  h.extractBloodGasFromImage.mockReset();
  h.writeText.mockReset().mockResolvedValue(undefined);
  h.trackPageView.mockReset();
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
    selectTool(/VYA \(Costeff/);
    expect((screen.getByRole("textbox", { name: /Vücut ağırlığı/ }) as HTMLInputElement).value).toBe("");
    expect(screen.queryByText("0,54")).toBeNull();
  });

  it("kopyalama: Westley kritik uyarısını HBYS özetine ekler ve tekil metrik kopyala düğmesi göstermez", async () => {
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
    expect(screen.queryByRole("button", { name: /^Kopyala/ })).toBeNull();

    const copyBox = document.querySelector(".calc-copy-box") as HTMLElement;
    const evalSection = document.querySelector(".calc-eval-section") as HTMLElement;
    // Birleşik çıktı sırası: Birincil Metrik & Yorum → Tablolar → HBYS <pre> (başlıkta tek tık Özeti kopyala)
    expect(evalSection.compareDocumentPosition(copyBox) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();

    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: "Özeti kopyala" }));
    });
    expect(h.writeText).toHaveBeenCalledTimes(1);

    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: "Klinik özeti kopyala" }));
    });
    expect(h.writeText).toHaveBeenCalledTimes(2);
    expect(h.writeText.mock.calls[1][0]).toContain("Westley Krup Skoru: 4/17");
    expect(h.writeText.mock.calls[1][0]).toContain("[UYARI: Siyanoz veya bilinç değişikliği mevcut!");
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
      resolveFav({ favoriteIds: ["pediatric_bsa"] });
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
    const methodSelect = screen.getByRole("combobox", { name: /Hedef sıvı yöntemi/ }) as HTMLSelectElement;
    expect(within(methodSelect).queryByRole("option", { name: "Seçiniz…" })).toBeNull();
    fireEvent.change(methodSelect, { target: { value: "bsa" } });
    const bsaField = screen.getByRole("textbox", { name: /Günlük sıvı hedefi \(VYA\)/ }) as HTMLInputElement;
    expect(bsaField.value).toBe("1500");
    fireEvent.change(bsaField, { target: { value: "1800" } });

    fireEvent.change(methodSelect, { target: { value: "kg" } });
    expect(screen.queryByRole("textbox", { name: /Günlük sıvı hedefi \(VYA\)/ })).toBeNull();
    expect((screen.getByRole("textbox", { name: /Günlük sıvı hedefi \(kilo\)/ }) as HTMLInputElement).value).toBe(
      "100"
    );

    fireEvent.click(screen.getByRole("button", { name: "Girdileri temizle" }));
    expect((screen.getByRole("textbox", { name: /Mayi infüzyon süresi/ }) as HTMLInputElement).value).toBe("24");
    fireEvent.change(screen.getByRole("combobox", { name: /Hedef sıvı yöntemi/ }), { target: { value: "bsa" } });
    expect((screen.getByRole("textbox", { name: /Günlük sıvı hedefi \(VYA\)/ }) as HTMLInputElement).value).toBe(
      "1500"
    );

    // Kompakt bileşen grupları (ortak birim başlıkta)
    const naGroup = screen.getByRole("group", { name: "Sodyum (NaCl) (mL)" });
    expect(within(naGroup).getByRole("textbox", { name: /%0,9 NaCl/ })).toBeTruthy();
    expect(within(naGroup).getByRole("textbox", { name: /%3 NaCl/ })).toBeTruthy();
    const bicarbGroup = screen.getByRole("group", { name: "Bikarbonat (NaHCO₃) (mL)" });
    expect(within(bicarbGroup).getByRole("textbox", { name: /%4,2 NaHCO₃/ })).toBeTruthy();
    expect(within(bicarbGroup).getByRole("textbox", { name: /%8,4 NaHCO₃/ })).toBeTruthy();
    const kGroup = screen.getByRole("group", { name: "Potasyum (mL)" });
    expect(within(kGroup).getByRole("textbox", { name: /KCl %7,5/ })).toBeTruthy();
    expect(within(kGroup).getByRole("textbox", { name: /KPO₄ — Kaliphos/ })).toBeTruthy();
    const dexGroup = screen.getByRole("group", { name: "Dekstroz (mL)" });
    expect(within(dexGroup).getAllByRole("textbox")).toHaveLength(5);

    // Temel olgu çıktısı
    fireEvent.change(screen.getByRole("combobox", { name: /Hedef sıvı yöntemi/ }), {
      target: { value: "holliday_segar" },
    });
    fireEvent.change(screen.getByRole("textbox", { name: /Vücut ağırlığı/ }), { target: { value: "10" } });
    fireEvent.change(screen.getByRole("textbox", { name: /%0,9 NaCl/ }), { target: { value: "480" } });
    fireEvent.change(screen.getByRole("textbox", { name: /%10 Dekstroz/ }), { target: { value: "500" } });
    fireEvent.change(screen.getByRole("textbox", { name: /KCl %7,5/ }), { target: { value: "20" } });

    // Birleşik çıktı düzeni: 4 özet metrik kartı + değerlendirme → referans tablolar → HBYS özeti
    const metricsGrid = document.querySelector(".calc-metrics-grid") as HTMLElement;
    expect(metricsGrid).toBeTruthy();
    expect(metricsGrid.querySelectorAll(".calc-metric-card")).toHaveLength(4);
    const copyBox = document.querySelector(".calc-copy-box") as HTMLElement;
    const interpretation = document.querySelector(".calc-interpretation") as HTMLElement;
    const tables = Array.from(document.querySelectorAll(".calc-output-stack table"));
    expect(tables).toHaveLength(4);
    expect(metricsGrid.compareDocumentPosition(interpretation) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(interpretation.compareDocumentPosition(tables[0]) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(tables[0].compareDocumentPosition(copyBox) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(within(tables[0] as HTMLElement).getByText("Mayi infüzyon hızı")).toBeTruthy();
    expect(within(tables[0] as HTMLElement).getByText("41,7 mL/sa (24 sa)")).toBeTruthy();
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

  it("Birleşik VYA (GEN-01: Costeff → Haycock) ve Pediatrik eGFR (NEF-01: Schwartz → CKiD U25): canlı geçiş ve sistatin C birleşik güncelleme", () => {
    renderWorkspace();

    // Varsayılan Costeff açık; Haycock yöntemine geçip hesapla
    fireEvent.click(
      within(screen.getByRole("group", { name: /Formül yöntemi/ })).getByRole("radio", { name: "Haycock" })
    );
    fireEvent.change(screen.getByRole("textbox", { name: /Boy/ }), { target: { value: "100" } });
    fireEvent.change(screen.getByRole("textbox", { name: /Vücut ağırlığı/ }), { target: { value: "16" } });
    expect(screen.getByText("0,67")).toBeTruthy();

    // Pediatrik eGFR: varsayılan Bedside Schwartz → CKiD U25 geçişi
    selectTool(/Pediatrik eGFR/);
    fireEvent.click(
      within(screen.getByRole("group", { name: /eGFR denklemi/ })).getByRole("radio", { name: "CKiD U25 (2021)" })
    );
    fireEvent.click(within(screen.getByRole("group", { name: /Cinsiyet/ })).getByRole("radio", { name: "Erkek" }));
    fireEvent.change(screen.getByRole("textbox", { name: /Yaş/ }), { target: { value: "15" } });
    fireEvent.change(screen.getByRole("textbox", { name: /Boy/ }), { target: { value: "170" } });
    fireEvent.change(screen.getByRole("textbox", { name: /Serum kreatinin/ }), { target: { value: "0,9" } });
    expect(screen.getByText("84,1")).toBeTruthy();

    fireEvent.change(screen.getByRole("textbox", { name: /Serum sistatin C/ }), { target: { value: "1,0" } });
    expect(screen.getByText("85,6")).toBeTruthy();
    expect(screen.getByText("CKiD U25 Birleşik eGFR (Kr + SisC)")).toBeTruthy();
  });

  it("İdame Mayi (SIVI-01): Metrik-first düzeni, katlanır Klinik notlar, KCl mod geçişi (mEq/L ↔ cc/kg/gün) ve zorunlu idrar uyarısı", () => {
    renderWorkspace();
    selectTool(/İdame Mayi/);

    fireEvent.change(screen.getByRole("textbox", { name: /Vücut ağırlığı/ }), { target: { value: "15" } });
    const copyBox = document.querySelector(".calc-copy-box") as HTMLElement;
    const metricsGrid = document.querySelector(".calc-metrics-grid") as HTMLElement;
    expect(metricsGrid.compareDocumentPosition(copyBox) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(within(copyBox).getByText(/1\.250 mL\/24 sa \(52,1 mL\/sa\)/)).toBeTruthy();
    // info seviyesi uyarılar katlanır Klinik notlar (<details>) içine alınır
    const infoNotes = document.querySelector("details.calc-info-notes") as HTMLDetailsElement;
    expect(infoNotes).toBeTruthy();
    expect(within(infoNotes).getByText("İdrar çıkışı ve potasyum kontrolü")).toBeTruthy();

    fireEvent.change(screen.getByRole("combobox", { name: /Eklenen potasyum/ }), { target: { value: "meq_l" } });
    fireEvent.change(screen.getByRole("textbox", { name: /Eklenen KCl konsantrasyonu/ }), { target: { value: "20" } });
    expect(screen.getByText("İdrar çıkışı doğrulaması zorunludur (potasyumlu mayi)")).toBeTruthy();
    expect(
      within(document.querySelector(".calc-copy-box") as HTMLElement).getByText(/\+ %7,5 KCl 25,0 mL/)
    ).toBeTruthy();
    expect(within(document.querySelector(".calc-copy-box") as HTMLElement).getByText(/Na: 154 mEq\/L/)).toBeTruthy();

    fireEvent.change(screen.getByRole("combobox", { name: /Eklenen potasyum/ }), { target: { value: "cc_kg" } });
    fireEvent.change(screen.getByRole("textbox", { name: /Eklenen KCl dozu/ }), { target: { value: "2" } });
    expect(
      within(document.querySelector(".calc-copy-box") as HTMLElement).getByText(/\+ %7,5 KCl 30,0 mL/)
    ).toBeTruthy();
  });

  it("üst katalog çubuğu: masaüstünde kapalı başlar, arama/kategori/düğme ile açılır, Escape ile kapanır ve favoriler görünür kalır", () => {
    renderWorkspace({ favoriteIds: ["pediatric_bsa", "iv_maintenance_fluid"] });

    // Masaüstünde aktif araç hemen görünür, katalog kapalıdır
    expect(document.querySelector(".calc-catalog-panel")).toBeNull();
    expect(screen.getByRole("heading", { level: 2, name: /Vücut Yüzey Alanı \(VYA\)/ })).toBeTruthy();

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
    expect(panelAfterSearch.querySelectorAll(".calc-tool-btn")).toHaveLength(1);
    fireEvent.click(within(panelAfterSearch).getByRole("button", { name: /VYA \(Costeff/ }));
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
    expect(screen.queryByRole("heading", { level: 2, name: /Vücut Yüzey Alanı \(VYA\)/ })).toBeNull();
    expect(screen.queryByRole("button", { name: /^Tüm araçlar \(/ })).toBeNull();

    fireEvent.click(within(panel).getByRole("button", { name: /VYA \(Costeff/ }));
    expect(document.querySelector(".calc-catalog-panel")).toBeNull();
    expect(screen.getByRole("heading", { level: 2, name: /Vücut Yüzey Alanı \(VYA\)/ })).toBeTruthy();
    expect(screen.getByRole("button", { name: /^Tüm araçlar \(/ })).toBeTruthy();
  });

  it("R1 Referans sekmesi: İdame Mayi KÜB PDF ve RCH kılavuz bağlantıları ile erişim tarihini çizer", () => {
    renderWorkspace();
    selectTool(/İdame Mayi/);
    fireEvent.click(screen.getByRole("tab", { name: "Referans" }));

    const refPanel = screen.getByRole("tabpanel", { name: "Referans" });
    const kubLinks = within(refPanel).getAllByRole("link", { name: /TİTCK KÜB \(PDF\)/ });
    expect(kubLinks.length).toBeGreaterThanOrEqual(10);
    expect(kubLinks[0].getAttribute("target")).toBe("_blank");
    expect(kubLinks[0].getAttribute("rel")).toBe("noopener noreferrer");
    expect(kubLinks[0].textContent).toContain("(yeni sekmede açılır)");

    const rchLink = within(refPanel).getByRole("link", { name: /RCH Kılavuzu/ });
    expect(rchLink.getAttribute("href")).toBe("https://www.rch.org.au/clinicalguide/guideline_index/Hypokalaemia/");
    expect(within(refPanel).getAllByText(/\(Erişim: 19\.12\.2026\)/).length).toBeGreaterThanOrEqual(11);
  });

  it("birleştirme sonrası katalog 15 araç ve 5 kategori gösterir; eski ?tool= URL'si kanonik araca veya başlangıç yöntemine yönlenir", () => {
    window.history.replaceState(null, "", "/calculators?tool=corrected_age");
    renderWorkspace({
      favoriteIds: ["corrected_age" as unknown as "pediatric_bsa"],
    });

    // Masaüstünde arşivlenmiş ?tool= parametresi ilk aktif araca yönlenir ve URL temizlenir
    expect(screen.getByRole("heading", { level: 2, name: /Vücut Yüzey Alanı \(VYA\)/ })).toBeTruthy();
    expect(window.location.search).toBe("?tool=pediatric_bsa");

    // Katalog sayısı ve kategori çipleri 15 aktif araçla güncellenir
    expect(screen.getByText("15 aktif araç")).toBeTruthy();
    const categoryGroup = screen.getByRole("group", { name: "Kategori süzgeci" });
    expect(
      within(categoryGroup)
        .getAllByRole("button")
        .map((b) => b.textContent)
    ).toEqual(["Tümü", "Genel", "Sıvı ve Elektrolit", "Nefroloji", "İmmünoloji", "Acil ve Skorlar"]);
    expect(within(categoryGroup).queryByRole("button", { name: "Neonatoloji" })).toBeNull();

    fireEvent.click(screen.getByRole("button", { name: /^Tüm araçlar \(15\)/ }));
    const panel = document.querySelector(".calc-catalog-panel") as HTMLElement;
    expect(panel.querySelectorAll(".calc-catalog-group")).toHaveLength(5);
    expect(panel.querySelectorAll(".calc-tool-btn")).toHaveLength(15);
  });

  it("eski ?tool=bsa_haycock ve ?tool=ckid_u25_egfr bağlantıları ilgili birleşik aracı doğru yöntemle açar", () => {
    window.history.replaceState(null, "", "/calculators?tool=bsa_haycock");
    const first = renderWorkspace();
    expect(screen.getByRole("heading", { level: 2, name: /Vücut Yüzey Alanı \(VYA\)/ })).toBeTruthy();
    expect(window.location.search).toBe("?tool=pediatric_bsa");
    expect(
      (
        within(screen.getByRole("group", { name: /Formül yöntemi/ })).getByRole("radio", {
          name: "Haycock",
        }) as HTMLInputElement
      ).checked
    ).toBe(true);
    expect(screen.getByRole("textbox", { name: /Boy/ })).toBeTruthy();
    first.unmount();

    window.history.replaceState(null, "", "/calculators?tool=ckid_u25_egfr");
    renderWorkspace();
    expect(screen.getByRole("heading", { level: 2, name: /Pediatrik eGFR/ })).toBeTruthy();
    expect(window.location.search).toBe("?tool=pediatric_egfr");
    expect(
      (
        within(screen.getByRole("group", { name: /eGFR denklemi/ })).getByRole("radio", {
          name: "CKiD U25 (2021)",
        }) as HTMLInputElement
      ).checked
    ).toBe(true);
    expect(screen.getByRole("group", { name: /Cinsiyet/ })).toBeTruthy();
  });

  it("mobilde (< 960px) arşivlenmiş ?tool= URL'si kataloğu açar ve eski parametreyi kaldırır", () => {
    Object.defineProperty(window, "matchMedia", {
      writable: true,
      value: vi.fn().mockImplementation(() => ({
        matches: false,
        media: "",
        addEventListener: vi.fn(),
        removeEventListener: vi.fn(),
      })),
    });
    window.history.replaceState(null, "", "/calculators?tool=apgar_score");

    renderWorkspace();
    expect(document.querySelector(".calc-catalog-panel")).toBeTruthy();
    expect(window.location.search).toBe("");
  });

  it("Kan Basıncı (AAP 2017): eşik modundan sınıflama moduna ve Evre 2 uyarısına canlı geçiş", () => {
    renderWorkspace();
    selectTool(/Kan Basıncı \(AAP 2017\)/);

    fireEvent.click(within(screen.getByRole("group", { name: /Cinsiyet/ })).getByRole("radio", { name: "Erkek" }));
    fireEvent.change(screen.getByRole("textbox", { name: /Yaş/ }), { target: { value: "8" } });

    // Boy boş bırakıldığında P50 varsayılır ve şeffaf bilgilendirme gösterilir
    expect(screen.getByText("114/74")).toBeTruthy();
    expect(screen.getByText("Boy girilmedi — 50. persentil varsayıldı")).toBeTruthy();

    fireEvent.change(screen.getByRole("textbox", { name: /Boy/ }), { target: { value: "131" } });
    expect(screen.queryByText("Boy girilmedi — 50. persentil varsayıldı")).toBeNull();
    expect(screen.getByText("114/74")).toBeTruthy();
    expect(screen.getByText("126/86")).toBeTruthy();

    fireEvent.change(screen.getByRole("textbox", { name: /Sistolik KB/ }), { target: { value: "128" } });
    fireEvent.change(screen.getByRole("textbox", { name: /Diyastolik KB/ }), { target: { value: "82" } });

    expect(screen.getAllByText("Evre 2 HT").length).toBeGreaterThanOrEqual(1);
    expect(screen.getAllByText(/Evre 2 HT — Ekstremite Ölçümü, İzlem ve Acil Sevk/).length).toBeGreaterThanOrEqual(1);
    expect(document.querySelectorAll("th.ui-col-highlight").length).toBeGreaterThanOrEqual(1);
    expect(document.querySelectorAll("td.ui-col-highlight").length).toBeGreaterThanOrEqual(1);
    expect(document.querySelectorAll('tr.ui-row-highlight[data-highlighted="true"]').length).toBeGreaterThanOrEqual(1);
  });

  it("Vital Sınırlar (GEN-04): Yaş gir ve Yaş hesapla (Tarih) modları arasında canlı geçiş", () => {
    renderWorkspace();
    selectTool(/Vital Sınırlar/);

    fireEvent.click(within(screen.getByRole("group", { name: /Cinsiyet/ })).getByRole("radio", { name: "Erkek" }));
    fireEvent.change(screen.getByRole("textbox", { name: /Yaş/ }), { target: { value: "8" } });

    expect(screen.getByText("Okul Çağı")).toBeTruthy();
    expect(screen.getByText("SKB < 86")).toBeTruthy();
    expect(screen.getByText("114/74")).toBeTruthy();
    expect(document.querySelectorAll('tr.ui-row-highlight[data-highlighted="true"]').length).toBe(1);

    fireEvent.change(screen.getByRole("combobox", { name: /Yaş girişi/ }), { target: { value: "dates" } });
    fireEvent.change(screen.getByLabelText(/Doğum tarihi/), { target: { value: "2026-12-06" } });
    fireEvent.change(screen.getByLabelText(/Muayene tarihi/), { target: { value: "2026-12-20" } });

    expect(screen.getByText("Yenidoğan")).toBeTruthy();
    expect(screen.getByText("1 yaş altı KB 95. persentil kapsam dışı")).toBeTruthy();
  });

  it("İmmünoloji araçları (İMM-01 ve İMM-02): seçilen makaleye göre değerlendirme, ★ işaretli tablo ve kaynak geçişi", () => {
    renderWorkspace();
    selectTool(/İmmünoglobulinler/);

    // Varsayılanlı dropdown'larda "Seçiniz…" yok ve varsayılan seçenek etiketli
    const sourceSelect = screen.getByRole("combobox", { name: /Değerlendirme kaynağı/ }) as HTMLSelectElement;
    expect(within(sourceSelect).queryByRole("option", { name: "Seçiniz…" })).toBeNull();
    expect(within(sourceSelect).getByRole("option", { name: "Bayram 2019 (TR) (önerilen)" })).toBeTruthy();
    const ageModeSelect = screen.getByRole("combobox", { name: /Yaş girişi/ }) as HTMLSelectElement;
    expect(within(ageModeSelect).getByRole("option", { name: "Yaş gir (varsayılan)" })).toBeTruthy();

    // Panel "basic" seçilse bile tüm 7 Ig laboratuvar hücresi daima açık kalır
    fireEvent.change(screen.getByRole("combobox", { name: /Değerlendirilecek panel/ }), { target: { value: "basic" } });
    for (const marker of ["IgG", "IgA", "IgM", "IgG1", "IgG2", "IgG3", "IgG4"]) {
      expect(screen.getByRole("textbox", { name: new RegExp(`Hasta ${marker}$`) })).toBeTruthy();
    }
    fireEvent.change(screen.getByRole("combobox", { name: /Değerlendirilecek panel/ }), { target: { value: "all" } });

    // Yalnızca yaş girilince sessiz incomplete gösterilir
    fireEvent.change(screen.getByRole("textbox", { name: /Yaş/ }), { target: { value: "4" } });
    expect(screen.getByText(/en az bir hasta immünoglobulin/i)).toBeTruthy();

    // Hasta IgG değeri girilince Bayram 2019 (3–5 yaş) üzerinden değerlendirilir; hem temel Ig hem IgG1–4 tam tablosu ★ ile işaretlidir ve vurgulanır
    fireEvent.change(screen.getByRole("textbox", { name: /Hasta IgG$/ }), { target: { value: "850" } });
    expect(screen.getByText("IgG — Normal")).toBeTruthy();
    expect(screen.getAllByText("3–5 yaş ★")).toHaveLength(2);
    expect(document.querySelectorAll('tr.ui-row-highlight[data-highlighted="true"]').length).toBe(3);
    expect(document.querySelectorAll("th.ui-col-highlight").length).toBe(1);
    expect(document.querySelectorAll("td.ui-col-highlight").length).toBeGreaterThanOrEqual(1);

    // Çıktı sırası: Değerlendirme özeti ve metrikler -> Referans tablolar -> HBYS özeti
    const igCopyBox = document.querySelector(".calc-copy-box") as HTMLElement;
    const igInterp = document.querySelector(".calc-interpretation") as HTMLElement;
    const igFirstTable = document.querySelector(".calc-output-stack table") as HTMLElement;
    expect(igInterp.compareDocumentPosition(igFirstTable) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(igFirstTable.compareDocumentPosition(igCopyBox) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();

    // Kaynak Tezcan 1996'ya çevrilince aynı 4 yaş (48 ay) hasta 37–48 ay grubunda değerlendirilir
    fireEvent.change(sourceSelect, { target: { value: "tezcan_1996" } });
    expect(screen.getAllByText("37–48 ay ★")).toHaveLength(2);

    // İMM-02 Lenfosit Alt Grupları: Besci 2021 → Shearer 2003 geçişi
    selectTool(/Lenfosit Alt Grupları/);
    fireEvent.change(screen.getByRole("textbox", { name: /Yaş/ }), { target: { value: "3" } });
    fireEvent.change(screen.getByRole("textbox", { name: /T hücresi \(CD3\+\)/ }), { target: { value: "70" } });
    expect(screen.getByText("CD3+ (%) — Normal")).toBeTruthy();
    expect(screen.getByText("2–≤5 yaş ★")).toBeTruthy();
    expect(document.querySelectorAll('tr.ui-row-highlight[data-highlighted="true"]').length).toBe(2);

    fireEvent.change(screen.getByRole("combobox", { name: /Değerlendirme kaynağı/ }), {
      target: { value: "shearer_2003" },
    });
    fireEvent.change(screen.getByRole("textbox", { name: /T hücresi \(CD3\+\)/ }), { target: { value: "40" } });
    expect(screen.getByText("CD3+ (%) — Düşük")).toBeTruthy();
    expect(screen.getByText("2–6 yaş ★")).toBeTruthy();
  });

  it("Mayi Hesaplama (SIVI-03): canlı reçete, 500 mL şişe ölçeği ve %3 NaCl uyarısı", () => {
    renderWorkspace();
    selectTool(/Mayi Hesaplama/);

    fireEvent.change(screen.getByRole("textbox", { name: /Vücut ağırlığı/ }), { target: { value: "10" } });
    fireEvent.change(screen.getByRole("textbox", { name: /Hedef Glukoz İnfüzyon Hızı \(GİH\)/ }), {
      target: { value: "3,5" },
    });

    expect(screen.getByText("Hazırlama reçetesi (Toplam mayi ve 500 mL şişe)")).toBeTruthy();
    expect(screen.getAllByText(/%3 NaCl \(hipertonik tuz\) kullanıldı/).length).toBeGreaterThanOrEqual(1);
    const copyBox = document.querySelector(".calc-copy-box") as HTMLElement;
    expect(within(copyBox).getByText(/Mayi Hesaplama \(10 kg, 1\.000 mL \/ 24 sa/)).toBeTruthy();
    expect(within(copyBox).getByText(/Hazırlama \(500 mL şişe\):/)).toBeTruthy();

    fireEvent.change(screen.getByRole("combobox", { name: /Na kaynağı stratejisi/ }), {
      target: { value: "na09_only" },
    });
    expect(screen.getByText(/%3 NaCl kapalı olduğu için hedef Na'ya ulaşılamadı/)).toBeTruthy();
  });

  it("Tam Kan Sayımı (GEN-05): referans modu, hasta değeri değerlendirmesi, birim değişimi ve uyarılar", () => {
    renderWorkspace();
    selectTool(/Tam Kan Sayımı \(CBC\)/);

    fireEvent.click(within(screen.getByRole("group", { name: /Cinsiyet/ })).getByRole("radio", { name: "Erkek" }));
    fireEvent.change(screen.getByRole("textbox", { name: /Yaş/ }), { target: { value: "16" } });
    expect(screen.getAllByText("12,9–16,5").length).toBeGreaterThanOrEqual(1);
    expect(screen.getAllByText("14–<21 yaş (E)").length).toBeGreaterThanOrEqual(1);

    // Hasta Hb (g/L) ve PLT (/µL) girişi → değerlendirme modu ve anemi + trombositopeni uyarısı
    fireEvent.click(
      within(screen.getByRole("group", { name: "Hemoglobin (Hb) birimi" })).getByRole("button", { name: "g/L" })
    );
    fireEvent.change(screen.getByRole("textbox", { name: /Hemoglobin \(Hb\)/ }), { target: { value: "90" } });
    fireEvent.change(screen.getByRole("textbox", { name: /Trombosit \(PLT\)/ }), { target: { value: "100" } });
    expect(screen.getAllByText(/Anemi \+ trombositopeni/).length).toBeGreaterThanOrEqual(1);
    expect(screen.getByText("9,0 g/dL")).toBeTruthy();
  });

  it("Tam Kan Sayımı (GEN-05) Hızlı Aktar sekmesi: yalnızca GEN-05'te görünür, onay tablosundan doğrulayıp Hesapla'ya aktarır ve yaş/cinsiyeti değiştirmez", () => {
    renderWorkspace();
    // Diğer araçlarda Hızlı Aktar sekmesi yoktur
    expect(screen.queryByRole("tab", { name: "Hızlı Aktar" })).toBeNull();

    selectTool(/Tam Kan Sayımı \(CBC\)/);
    const quickTab = screen.getByRole("tab", { name: "Hızlı Aktar" });
    expect(quickTab).toBeTruthy();

    fireEvent.click(quickTab);
    const textarea = screen.getByLabelText("Tam kan sayımı metin çıktısı");
    fireEvent.change(textarea, {
      target: {
        value: [
          "Yaş: 10 yıl  Cinsiyet: Kız",
          "Hemoglobin (HGB)\t92\tg/L\t115-155",
          "Trombosit (PLT)\t110000\t/µL\t170000-380000",
          "WBC\t3000\t/µL",
          "Nötrofil %\t50\t%",
          "Nötrofil #\t100\t/µL",
        ].join("\n"),
      },
    });
    fireEvent.click(screen.getByRole("button", { name: "Metni ayrıştır" }));

    // Onay tablosunda canlı #/% tutarsızlık ön uyarısı görünür
    expect(screen.getByText("Onay ve Birim Doğrulama Tablosu")).toBeTruthy();
    expect(screen.getByText("Mutlak (#) ve yüzde (%) değerleri arasında tutarsızlık")).toBeTruthy();

    // Kullanıcı onay tablosunda Nötrofil # değerini düzeltir (1500 /µL) ve Hb satırını kontrol eder
    fireEvent.change(screen.getByRole("textbox", { name: "Nötrofil (#) değeri" }), { target: { value: "1500" } });
    expect(screen.queryByText("Mutlak (#) ve yüzde (%) değerleri arasında tutarsızlık")).toBeNull();

    // Kullanıcı Nötrofil % satırının işaretini kaldırır → 4 parametre aktarılır
    fireEvent.click(screen.getByRole("checkbox", { name: "Nötrofil (%) parametresini aktar" }));
    fireEvent.click(screen.getByRole("button", { name: "Onayla ve Hesapla'ya Aktar (4 parametre)" }));

    // Otomatik Hesapla sekmesine geçilir; yaş ve cinsiyet hâlâ boştur (otomatik doldurulmaz)
    expect(screen.getByRole("tab", { name: "Hesapla" }).getAttribute("aria-selected")).toBe("true");
    expect((screen.getByRole("textbox", { name: /^Yaş/ }) as HTMLInputElement).value).toBe("");
    expect((screen.getByRole("textbox", { name: /Hemoglobin \(Hb\)/ }) as HTMLInputElement).value).toBe("92");
    expect((screen.getByRole("textbox", { name: /Trombosit \(PLT\)/ }) as HTMLInputElement).value).toBe("110000");

    // Kullanıcı yaş ve cinsiyeti manuel girdiğinde aktarılan verilerle canlı değerlendirme çalışır
    fireEvent.click(within(screen.getByRole("group", { name: /Cinsiyet/ })).getByRole("radio", { name: "Erkek" }));
    fireEvent.change(screen.getByRole("textbox", { name: /^Yaş/ }), { target: { value: "16" } });
    expect(screen.getByText("9,2 g/dL")).toBeTruthy();
    expect(screen.getAllByText(/Pansitopeni paterni/).length).toBeGreaterThanOrEqual(1);
  });

  it("Tam Kan Sayımı (GEN-05) Seçenek C bulut görsel okuma: bayrak kapalıyken bilgi verir; açıkken zorunlu kırpma + kimliksizleştirme teyidi ister", async () => {
    // 1) Varsayılan kapalı durum: bulut okuma kapalı uyarısı görünür
    const { unmount } = renderWorkspace({ cloudCbcImportEnabled: false });
    selectTool(/Tam Kan Sayımı \(CBC\)/);
    fireEvent.click(screen.getByRole("tab", { name: "Hızlı Aktar" }));
    expect(screen.getByText("Bulut görsel okuma şu an kapalı")).toBeTruthy();
    unmount();

    // 2) Bayrak açık durum: görsel seçilince zorunlu kırpma ekranı açılır ve teyit olmadan gönderilmez
    const createObjUrl = vi.spyOn(URL, "createObjectURL").mockReturnValue("blob:cbc-test");
    const revokeObjUrl = vi.spyOn(URL, "revokeObjectURL").mockImplementation(() => undefined);
    const getContextSpy = vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue({
      fillStyle: "",
      fillRect: vi.fn(),
      drawImage: vi.fn(),
    } as unknown as CanvasRenderingContext2D);
    const toBlobSpy = vi
      .spyOn(HTMLCanvasElement.prototype, "toBlob")
      .mockImplementation((cb) =>
        cb(new Blob([new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 1, 2, 3, 4])], { type: "image/jpeg" }))
      );

    h.extractCbcFromImage.mockResolvedValue({
      items: [
        { paramId: "hb", value: 11.4, unitId: "g_dl", unitInferred: false, confidence: "high" },
        { paramId: "mcv", value: 78.2, unitId: null, unitInferred: false, confidence: "high" },
      ],
      model: "gemini-2.5-flash",
      region: "europe-west1",
    });

    renderWorkspace({ cloudCbcImportEnabled: true });
    selectTool(/Tam Kan Sayımı \(CBC\)/);
    fireEvent.click(screen.getByRole("tab", { name: "Hızlı Aktar" }));
    expect(screen.queryByText("Bulut görsel okuma şu an kapalı")).toBeNull();

    const fileInput = document.querySelector('input[type="file"]') as HTMLInputElement;
    const pngFile = new File([new Uint8Array([0x89, 0x50, 0x4e, 0x47])], "cbc.png", { type: "image/png" });
    fireEvent.change(fileInput, { target: { files: [pngFile] } });

    expect(screen.getByText("Kırpma ve Kimlik Gizleme Adımı")).toBeTruthy();
    const img = screen.getByAltText("Kırpılacak tam kan sayımı görseli") as HTMLImageElement;
    Object.defineProperty(img, "naturalWidth", { value: 800, configurable: true });
    Object.defineProperty(img, "naturalHeight", { value: 600, configurable: true });
    fireEvent.load(img);

    const readBtn = screen.getByRole("button", { name: "Kırpılmış tabloyu oku (Bulut)" }) as HTMLButtonElement;
    expect(readBtn.disabled).toBe(true);

    // Hekim kimliksizleştirme teyidini işaretler
    fireEvent.click(screen.getByRole("checkbox", { name: /hasta adı, TCKN, protokol no/ }));
    expect(readBtn.disabled).toBe(false);

    fireEvent.click(readBtn);

    await waitFor(() => {
      expect(h.extractCbcFromImage).toHaveBeenCalledTimes(1);
    });
    expect(h.extractCbcFromImage.mock.calls[0][0]).toMatchObject({
      mimeType: "image/jpeg",
      deidentificationConfirmed: true,
    });

    expect(screen.getByText("Onay ve Birim Doğrulama Tablosu")).toBeTruthy();
    expect(screen.getByText("Bulut görsel okuma (europe-west1)")).toBeTruthy();
    expect((screen.getByRole("textbox", { name: "Hemoglobin (Hb) değeri" }) as HTMLInputElement).value).toBe("11,4");

    fireEvent.click(screen.getByRole("button", { name: "Onayla ve Hesapla'ya Aktar (2 parametre)" }));
    expect((screen.getByRole("textbox", { name: /Hemoglobin \(Hb\)/ }) as HTMLInputElement).value).toBe("11,4");
    expect((screen.getByRole("textbox", { name: /^MCV/ }) as HTMLInputElement).value).toBe("78,2");

    createObjUrl.mockRestore();
    revokeObjUrl.mockRestore();
    getContextSpy.mockRestore();
    toBlobSpy.mockRestore();
  });

  it("Retikülosit (GEN-06): referans modu ve CRC/RPI değerlendirmesi", () => {
    renderWorkspace();
    selectTool(/Retikülosit \(CALIPER\)/);

    fireEvent.click(within(screen.getByRole("group", { name: /Cinsiyet/ })).getByRole("radio", { name: "Erkek" }));
    fireEvent.change(screen.getByRole("textbox", { name: /Yaş/ }), { target: { value: "8" } });
    expect(screen.getAllByText("0,56–1,85").length).toBeGreaterThanOrEqual(1);

    // Ret % ve Ret # tam satır (span-full); MRV ve IRF aynı satırda 2 sütun
    const retPctGroup = screen.getByRole("textbox", { name: /Retikülosit \(%\)/ }).closest(".form-group");
    const retAbsGroup = screen.getByRole("textbox", { name: /Retikülosit \(#\)/ }).closest(".form-group");
    const mrvGroup = screen.getByRole("textbox", { name: /^MRV$/ }).closest(".form-group");
    const irfGroup = screen.getByRole("textbox", { name: /^IRF$/ }).closest(".form-group");
    expect(retPctGroup?.classList.contains("calc-field-span-full")).toBe(true);
    expect(retAbsGroup?.classList.contains("calc-field-span-full")).toBe(true);
    expect(mrvGroup?.classList.contains("calc-field-span-full")).toBe(false);
    expect(irfGroup?.classList.contains("calc-field-span-full")).toBe(false);

    fireEvent.change(screen.getByRole("textbox", { name: /Retikülosit \(%\)/ }), { target: { value: "1,0" } });
    fireEvent.change(screen.getByRole("textbox", { name: /Hematokrit \(Hct\)/ }), { target: { value: "24" } });
    expect(screen.getByText("Düzeltilmiş Retikülosit (CRC) ve RPI")).toBeTruthy();
    expect(screen.getAllByText(/hipoproliferatif yanıt/i).length).toBeGreaterThanOrEqual(1);
  });

  it("WBC Sayacı (GEN-07): dokunmatik/Numpad sayım, Geri Al, Doğrudan Giriş, 100 eşik diyaloğu, nRBC modu ve araç değişiminde sıfırlama", () => {
    renderWorkspace();
    selectTool(/WBC Sayacı \(Yayma\)/);

    expect(screen.getByText(/Hücre sayımına başlamak için/)).toBeTruthy();
    expect(screen.getByTestId("wbc-active-total").textContent).toBe("0");
    const milestonesGroup = screen.getByRole("group", { name: "Hedef sayım ilerleme göstergeleri" });
    expect(within(milestonesGroup).getByText("50")).toBeTruthy();
    expect(within(milestonesGroup).getByText("100")).toBeTruthy();
    expect(within(milestonesGroup).getByText("200")).toBeTruthy();
    expect(within(milestonesGroup).queryByText("500")).toBeNull();
    expect(within(milestonesGroup).queryByText("1000")).toBeNull();

    // Parçalı (Seg) tıklama + Numpad3 (Lenfosit) kısayolu
    fireEvent.click(screen.getByRole("button", { name: /Parçalı \(Seg\): 0/ }));
    fireEvent.keyDown(window, { key: "3", code: "Numpad3" });
    expect(screen.getByTestId("wbc-active-total").textContent).toBe("2");
    expect(document.querySelector(".calc-donut-svg")).toBeTruthy();

    // Geri Al son işlemi geri alır
    fireEvent.click(screen.getByRole("button", { name: /Geri Al/ }));
    expect(screen.getByTestId("wbc-active-total").textContent).toBe("1");

    // Doğrudan sayı girişi: Parçalı = 60, Lenfosit = 40 → 100 hedef diyaloğu açılır
    fireEvent.click(screen.getByRole("button", { name: "Parçalı için doğrudan sayı gir" }));
    const directDialog = screen.getByRole("dialog", { name: /Doğrudan sayı girişi — Parçalı/ });
    fireEvent.change(within(directDialog).getByRole("textbox", { name: /Hücre sayısı/ }), { target: { value: "60" } });
    fireEvent.click(within(directDialog).getByRole("button", { name: "Uygula" }));

    fireEvent.click(screen.getByRole("button", { name: "Lenf için doğrudan sayı gir" }));
    const lymDialog = screen.getByRole("dialog", { name: /Doğrudan sayı girişi — Lenf/ });
    fireEvent.change(within(lymDialog).getByRole("textbox", { name: /Hücre sayısı/ }), { target: { value: "40" } });
    fireEvent.click(within(lymDialog).getByRole("button", { name: "Uygula" }));

    const milestoneDialog = screen.getByRole("alertdialog", { name: "Toplam sayım 100 oldu" });
    fireEvent.click(within(milestoneDialog).getByRole("button", { name: "Tamam, devam et" }));

    // nRBC = 25 ve WBC = 20000 → varsayılan pediatrik (nRBC Hariç) modda Düzeltilmiş WBC = 16.000
    fireEvent.click(screen.getByRole("button", { name: "nRBC için doğrudan sayı gir" }));
    const nrbcDialog = screen.getByRole("dialog", { name: /Doğrudan sayı girişi — nRBC/ });
    fireEvent.change(within(nrbcDialog).getByRole("textbox", { name: /Hücre sayısı/ }), { target: { value: "25" } });
    fireEvent.click(within(nrbcDialog).getByRole("button", { name: "Uygula" }));

    fireEvent.change(screen.getByRole("textbox", { name: /Toplam Lökosit \(WBC\)/ }), { target: { value: "20000" } });
    expect(screen.getByTestId("wbc-active-total").textContent).toBe("100");
    expect(screen.getByText("16.000")).toBeTruthy();

    // Tek tıkla nRBC Toplama Dahil moduna geçiş → toplam 125
    fireEvent.click(screen.getByRole("button", { name: "nRBC Toplama Dahil" }));
    expect(screen.getByTestId("wbc-active-total").textContent).toBe("125");

    // Başka araca geçip dönünce RAM sıfırlanır
    selectTool(/VYA \(Costeff/);
    selectTool(/WBC Sayacı \(Yayma\)/);
    expect(screen.getByTestId("wbc-active-total").textContent).toBe("0");
  });

  it("varsayılan ilk aracı çift saymaz; araç seçimi ve Referans sekmesini PII sızdırmadan izler", () => {
    renderWorkspace();
    expect(h.trackPageView).not.toHaveBeenCalled();

    selectTool(/İdame Mayi/);
    expect(h.trackPageView).toHaveBeenCalledTimes(1);
    expect(h.trackPageView).toHaveBeenLastCalledWith("/calculators/iv_maintenance_fluid");

    // Aynı araca tekrar tıklamak çift sayım üretmez.
    selectTool(/İdame Mayi/);
    expect(h.trackPageView).toHaveBeenCalledTimes(1);

    // Hasta girdisi hiçbir analitik çağrısına sızmaz.
    const weightInput = screen.getByRole("textbox", { name: /Vücut ağırlığı/ });
    fireEvent.change(weightInput, { target: { value: "12,5" } });
    fireEvent.click(screen.getByRole("tab", { name: "Referans" }));

    expect(h.trackPageView).toHaveBeenCalledTimes(2);
    expect(h.trackPageView).toHaveBeenLastCalledWith("/calculators/iv_maintenance_fluid/tab/reference");
    expect(JSON.stringify(h.trackPageView.mock.calls)).not.toContain("12,5");
    expect(JSON.stringify(h.trackPageView.mock.calls)).not.toContain("12.5");
  });

  it("GEN-08 Kan Gazı Analizi: Hızlı Aktar yerel metin ayrıştırır, örnek türünü korur ve vektörize Yonca Yaprağı SVG çizer", () => {
    renderWorkspace({ cloudBloodGasImportEnabled: false });
    selectTool(/Kan Gazı Analizi/);

    // Örnek türünü Venöz seç → Hızlı Aktar bunu asla değiştirmemeli
    fireEvent.click(screen.getByRole("radio", { name: "Venöz (VBG)" }));

    // Hızlı Aktar sekmesine geç ve cihaz çıktısı yapıştır
    fireEvent.click(screen.getByRole("tab", { name: "Hızlı Aktar" }));
    expect(screen.getByText(/Kan gazı bulut görsel okuma şu an kapalı/)).toBeTruthy();

    const textarea = screen.getByLabelText("Kan gazı metin çıktısı");
    fireEvent.change(textarea, {
      target: {
        value: "pH\t7,26\npCO2\t26,0\tmmHg\ncHCO3-(P)\t11,5\tmmol/L\ntCO2\t13,2\nSBC\t15,0\ncNa+\t136\ncCl-\t100",
      },
    });
    fireEvent.click(screen.getByRole("button", { name: "Metni ayrıştır" }));

    expect(screen.getByText(/Onay ve Birim Doğrulama Tablosu/)).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: /Onayla ve Hesapla'ya Aktar/ }));

    // Hesapla sekmesine döndü, Venöz (VBG) seçimi korundu ve vektörize Yonca Yaprağı SVG çizildi
    expect((screen.getByRole("radio", { name: "Venöz (VBG)" }) as HTMLInputElement).checked).toBe(true);
    const nomogramSvg = document.querySelector(".calc-nomogram-svg");
    expect(nomogramSvg).toBeTruthy();
    expect(nomogramSvg?.getAttribute("aria-label")).toContain("Metabolik Asidoz Bandı");
    expect(screen.getByText(/Venöz \(VBG\) — ABG bantları referans alınmıştır/)).toBeTruthy();
  });

  it("CBC ve Kan Gazı Hızlı Aktar: Kamera ile çek düğmesi yalnızca ilgili bulut görsel okuma bayrağı açıkken görünür ve capture=environment ile kırpma ekranını açar", () => {
    const createObjUrl = vi.spyOn(URL, "createObjectURL").mockReturnValue("blob:camera-test");
    const revokeObjUrl = vi.spyOn(URL, "revokeObjectURL").mockImplementation(() => undefined);

    // 1) Bayraklar kapalıyken kamera düğmesi ve capture girdisi yoktur
    const { unmount } = renderWorkspace({ cloudCbcImportEnabled: false, cloudBloodGasImportEnabled: false });
    selectTool(/Tam Kan Sayımı \(CBC\)/);
    fireEvent.click(screen.getByRole("tab", { name: "Hızlı Aktar" }));
    expect(screen.queryByRole("button", { name: /Kamera ile çek/ })).toBeNull();
    expect(document.querySelector('input[capture="environment"]')).toBeNull();

    selectTool(/Kan Gazı Analizi/);
    fireEvent.click(screen.getByRole("tab", { name: "Hızlı Aktar" }));
    expect(screen.queryByRole("button", { name: /Kamera ile çek/ })).toBeNull();
    expect(document.querySelector('input[capture="environment"]')).toBeNull();
    unmount();

    // 2) Bayraklar açıkken her iki panelde kamera düğmesi + capture="environment" çalışır ve 90° döndürmeli kırpma ekranını açar
    renderWorkspace({ cloudCbcImportEnabled: true, cloudBloodGasImportEnabled: true });

    selectTool(/Tam Kan Sayımı \(CBC\)/);
    fireEvent.click(screen.getByRole("tab", { name: "Hızlı Aktar" }));
    expect(screen.getByRole("button", { name: /Kamera ile çek/ })).toBeTruthy();
    const cbcCameraInput = screen.getByLabelText("Kamera ile hemogram fotoğrafı çek") as HTMLInputElement;
    expect(cbcCameraInput.getAttribute("capture")).toBe("environment");
    expect(cbcCameraInput.getAttribute("accept")).toBe("image/*");
    fireEvent.change(cbcCameraInput, {
      target: {
        files: [new File([new Uint8Array([0xff, 0xd8, 0xff, 0xe0])], "cbc-camera.jpg", { type: "image/jpeg" })],
      },
    });
    expect(screen.getByText("Kırpma ve Kimlik Gizleme Adımı")).toBeTruthy();
    expect(screen.getByRole("button", { name: /90° Sola/ })).toBeTruthy();
    expect(screen.getByRole("button", { name: /90° Sağa/ })).toBeTruthy();

    selectTool(/Kan Gazı Analizi/);
    fireEvent.click(screen.getByRole("tab", { name: "Hızlı Aktar" }));
    expect(screen.getByRole("button", { name: /Kamera ile çek/ })).toBeTruthy();
    const bgCameraInput = screen.getByLabelText("Kamera ile kan gazı fişi çek") as HTMLInputElement;
    expect(bgCameraInput.getAttribute("capture")).toBe("environment");
    expect(bgCameraInput.getAttribute("accept")).toBe("image/*");
    fireEvent.change(bgCameraInput, {
      target: {
        files: [new File([new Uint8Array([0xff, 0xd8, 0xff, 0xe0])], "bg-camera.jpg", { type: "image/jpeg" })],
      },
    });
    expect(screen.getByText("Kırpma ve Kimlik Gizleme Adımı")).toBeTruthy();
    expect(screen.getByRole("button", { name: /90° Sola/ })).toBeTruthy();

    createObjUrl.mockRestore();
    revokeObjUrl.mockRestore();
  });
});
