// @vitest-environment jsdom
import React from "react";
import { fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { Tabs } from "@/components/ui/Tabs";

const trackPageView = vi.fn();
vi.mock("@/lib/firebase/analytics", async () => {
  const actual = await vi.importActual<typeof import("@/lib/firebase/analytics")>("@/lib/firebase/analytics");
  return {
    ...actual,
    trackPageView: (...args: unknown[]) => trackPageView(...args),
  };
});

beforeEach(() => {
  trackPageView.mockReset();
  window.history.replaceState(null, "", "/admin");
});

afterEach(() => {
  window.history.replaceState(null, "", "/");
});

const items = [
  { id: "a", label: "Canlı", content: <p>Canlı içerik</p> },
  { id: "b", label: "Geçmiş", content: <p>Geçmiş içerik</p> },
  { id: "c", label: "Kapalı", content: <p>Kapalı içerik</p>, disabled: true },
  { id: "d", label: "Rapor", content: <p>Rapor içerik</p> },
];

describe("Tabs", () => {
  it("ARIA ilişkileri: tablist adı, aria-selected, aria-controls ↔ tabpanel, roving tabindex", () => {
    render(<Tabs label="Yoklama görünümleri" items={items} />);
    expect(screen.getByRole("tablist", { name: "Yoklama görünümleri" })).toBeTruthy();
    const tabs = screen.getAllByRole("tab");
    expect(tabs.map((t) => t.getAttribute("aria-selected"))).toEqual(["true", "false", "false", "false"]);
    expect(tabs.map((t) => t.tabIndex)).toEqual([0, -1, -1, -1]);
    const panel = screen.getByRole("tabpanel");
    expect(panel.id).toBe(tabs[0].getAttribute("aria-controls"));
    expect(panel.getAttribute("aria-labelledby")).toBe(tabs[0].id);
    expect(panel.textContent).toBe("Canlı içerik");
    expect(screen.queryByText("Geçmiş içerik")).toBeNull();
  });

  it("ok tuşları döngüsel gezer ve devre dışı sekmeyi atlar; Home/End; odak taşınır", () => {
    const onChange = vi.fn();
    render(<Tabs label="Görünümler" items={items} onChange={onChange} />);
    const tab = (name: string) => screen.getByRole("tab", { name });

    tab("Canlı").focus();
    fireEvent.keyDown(tab("Canlı"), { key: "ArrowRight" });
    expect(document.activeElement).toBe(tab("Geçmiş"));
    expect(tab("Geçmiş").getAttribute("aria-selected")).toBe("true");

    fireEvent.keyDown(tab("Geçmiş"), { key: "ArrowRight" });
    expect(document.activeElement).toBe(tab("Rapor")); // "Kapalı" atlandı

    fireEvent.keyDown(tab("Rapor"), { key: "ArrowRight" });
    expect(document.activeElement).toBe(tab("Canlı")); // döngü

    fireEvent.keyDown(tab("Canlı"), { key: "ArrowLeft" });
    expect(document.activeElement).toBe(tab("Rapor"));

    fireEvent.keyDown(tab("Rapor"), { key: "Home" });
    expect(document.activeElement).toBe(tab("Canlı"));
    fireEvent.keyDown(tab("Canlı"), { key: "End" });
    expect(document.activeElement).toBe(tab("Rapor"));
    expect(screen.getByRole("tabpanel").textContent).toBe("Rapor içerik");

    expect(onChange.mock.calls.map((c) => c[0])).toEqual(["b", "d", "a", "d", "a", "d"]);
  });

  it("kontrollü kullanım: value dışarıdan gelir; tıklama yalnızca onChange çağırır", () => {
    const onChange = vi.fn();
    render(<Tabs label="Görünümler" items={items} value="b" onChange={onChange} />);
    fireEvent.click(screen.getByRole("tab", { name: "Rapor" }));
    expect(onChange).toHaveBeenCalledWith("d");
    expect(screen.getByRole("tab", { name: "Geçmiş" }).getAttribute("aria-selected")).toBe("true");
  });

  it("öğe bazında keepMounted: yalnızca o panel gizliyken de DOM'da kalır, durumu korunur (F14)", () => {
    function Counter() {
      const [n, setN] = React.useState(0);
      return <button onClick={() => setN(n + 1)}>Sayaç {n}</button>;
    }
    render(
      <Tabs
        label="Stüdyo"
        items={[
          { id: "yeni", label: "Yeni", content: <Counter />, keepMounted: true },
          { id: "liste", label: "Liste", content: <p>Liste içerik</p> },
          { id: "arsiv", label: "Arşiv", content: <p>Arşiv içerik</p> },
        ]}
      />
    );
    fireEvent.click(screen.getByRole("button", { name: "Sayaç 0" }));
    fireEvent.click(screen.getByRole("tab", { name: "Liste" }));
    expect(screen.queryByText("Arşiv içerik")).toBeNull();
    expect(screen.getByText("Sayaç 1", { selector: "button" }).closest("[role=tabpanel]")?.hasAttribute("hidden")).toBe(
      true
    );
    fireEvent.click(screen.getByRole("tab", { name: "Yeni" }));
    expect(screen.getByRole("button", { name: "Sayaç 1" })).toBeTruthy();
  });

  it("ilk mount'ta değil gerçek sekme değişiminde trackPageView çağırır; trackGroup ve controlled davranışı", () => {
    const { rerender } = render(<Tabs label="Yönetim" items={items} />);
    expect(trackPageView).not.toHaveBeenCalled();

    fireEvent.click(screen.getByRole("tab", { name: "Geçmiş" }));
    expect(trackPageView).toHaveBeenCalledTimes(1);
    expect(trackPageView).toHaveBeenLastCalledWith("/admin/tab/b");

    // Kontrollü modda value değişmezse tıklama izlenmez.
    trackPageView.mockClear();
    const onChange = vi.fn();
    rerender(
      <Tabs label="Yönetim" items={items} value="b" onChange={onChange} trackGroup="/calculators/bsa_costeff" />
    );
    fireEvent.click(screen.getByRole("tab", { name: "Rapor" }));
    expect(onChange).toHaveBeenCalledWith("d");
    expect(trackPageView).not.toHaveBeenCalled();

    // value gerçekten değiştiğinde trackGroup kullanılır.
    rerender(
      <Tabs label="Yönetim" items={items} value="d" onChange={onChange} trackGroup="/calculators/bsa_costeff" />
    );
    expect(trackPageView).toHaveBeenCalledTimes(1);
    expect(trackPageView).toHaveBeenLastCalledWith("/calculators/bsa_costeff/tab/d");
  });

  it("trackTabs={false} iken sekme değişiminde hiç çağrılmaz", () => {
    render(<Tabs label="Modal" items={items} trackTabs={false} />);
    fireEvent.click(screen.getByRole("tab", { name: "Geçmiş" }));
    fireEvent.click(screen.getByRole("tab", { name: "Rapor" }));
    expect(trackPageView).not.toHaveBeenCalled();
  });
});
