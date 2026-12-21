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
  trackPageView: vi.fn(),
}));

vi.mock("@/lib/pediatrics/config", () => ({
  useCalculatorNotes: () => ({ status: "ready", data: h.notes, error: null }),
}));

vi.mock("@/lib/firebase/callables", () => ({
  updateCalculatorFavorites: (...args: unknown[]) => h.updateCalculatorFavorites(...args),
  updateCalculatorConfig: (...args: unknown[]) => h.updateCalculatorConfig(...args),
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
    selectTool(/VYA — Costeff/);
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
    expect(copyBox.compareDocumentPosition(evalSection) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();

    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: "Klinik özeti kopyala" }));
    });
    expect(h.writeText).toHaveBeenCalledTimes(1);
    expect(h.writeText.mock.calls[0][0]).toContain("Westley Krup Skoru: 4/17");
    expect(h.writeText.mock.calls[0][0]).toContain("[UYARI: Siyanoz veya bilinç değişikliği mevcut!");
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

    // Birleşik çıktı düzeni: HBYS özeti -> Değerlendirme özeti ve kaynak notu -> Referans tablolar
    expect(document.querySelector(".calc-metrics-grid")).toBeNull();
    const copyBox = document.querySelector(".calc-copy-box") as HTMLElement;
    const interpretation = document.querySelector(".calc-interpretation") as HTMLElement;
    const tables = Array.from(document.querySelectorAll(".calc-output-stack table"));
    expect(tables).toHaveLength(4);
    expect(copyBox.compareDocumentPosition(interpretation) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(interpretation.compareDocumentPosition(tables[0]) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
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

  it("VYA — Haycock (GEN-03) ve CKiD U25 eGFR (NEF-02): canlı hesaplama ve sistatin C birleşik güncelleme", () => {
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

    fireEvent.change(screen.getByRole("combobox", { name: /Eklenen potasyum/ }), { target: { value: "meq_l" } });
    fireEvent.change(screen.getByRole("textbox", { name: /Eklenen KCl konsantrasyonu/ }), { target: { value: "20" } });
    expect(screen.getByText("İdrar çıkışı doğrulaması zorunludur (potasyumlu mayi)")).toBeTruthy();
    expect(
      within(document.querySelector(".calc-copy-box") as HTMLElement).getByText(/\+ %7,5 KCl 25,0 mL/)
    ).toBeTruthy();

    fireEvent.change(screen.getByRole("combobox", { name: /Eklenen potasyum/ }), { target: { value: "cc_kg" } });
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
    expect(panelAfterCategory.querySelectorAll(".calc-tool-btn")).toHaveLength(3);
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

  it("yenidoğan araçları arşivlendikten sonra katalog 13 araç ve 5 kategori gösterir; eski ?tool= URL'si temizlenir", () => {
    window.history.replaceState(null, "", "/calculators?tool=corrected_age");
    renderWorkspace({
      favoriteIds: ["corrected_age" as unknown as "bsa_costeff"],
    });

    // Masaüstünde arşivlenmiş ?tool= parametresi ilk aktif araca yönlenir ve URL temizlenir
    expect(screen.getByRole("heading", { level: 2, name: /Vücut Yüzey Alanı \(VYA\) — Costeff/ })).toBeTruthy();
    expect(window.location.search).toBe("?tool=bsa_costeff");

    // Katalog sayısı ve kategori çipleri yenidoğan araçları/kategorisi olmadan güncellenir
    expect(screen.getByText("13 aktif araç")).toBeTruthy();
    const categoryGroup = screen.getByRole("group", { name: "Kategori süzgeci" });
    expect(
      within(categoryGroup)
        .getAllByRole("button")
        .map((b) => b.textContent)
    ).toEqual(["Tümü", "Genel", "Sıvı ve Elektrolit", "Nefroloji", "İmmünoloji", "Acil ve Skorlar"]);
    expect(within(categoryGroup).queryByRole("button", { name: "Neonatoloji" })).toBeNull();

    fireEvent.click(screen.getByRole("button", { name: /^Tüm araçlar \(13\)/ }));
    const panel = document.querySelector(".calc-catalog-panel") as HTMLElement;
    expect(panel.querySelectorAll(".calc-catalog-group")).toHaveLength(5);
    expect(panel.querySelectorAll(".calc-tool-btn")).toHaveLength(13);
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

    // Çıktı sırası: HBYS özeti -> Değerlendirme özeti ve kaynak notu -> Referans tablolar
    const igCopyBox = document.querySelector(".calc-copy-box") as HTMLElement;
    const igInterp = document.querySelector(".calc-interpretation") as HTMLElement;
    const igFirstTable = document.querySelector(".calc-output-stack table") as HTMLElement;
    expect(igCopyBox.compareDocumentPosition(igInterp) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(igInterp.compareDocumentPosition(igFirstTable) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();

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
});
