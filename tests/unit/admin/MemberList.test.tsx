// @vitest-environment jsdom
import { fireEvent, render, screen, within } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { ToastProvider } from "@/components/ui/Toast";
import type { MemberRow } from "@/lib/admin/members";

const MEMBERS: MemberRow[] = [
  {
    uid: "admin-1",
    title: "Prof. Dr.",
    fullName: "Nevin Aydoğan",
    email: "admin@pediatrist.test",
    residencyYear: null,
    role: "admin",
    status: "active",
    createdAtMs: 1,
  },
  {
    uid: "asistan-1",
    title: "Asistan Dr.",
    fullName: "Selin Ateş",
    email: "selin@pediatrist.test",
    residencyYear: 2,
    role: "user",
    status: "active",
    createdAtMs: 2,
  },
  {
    uid: "uzman-1",
    title: "Uzm. Dr.",
    fullName: "Mert Kaya",
    email: "mert@pediatrist.test",
    residencyYear: null,
    role: "user",
    status: "active",
    createdAtMs: 3,
  },
];

vi.mock("@/lib/admin/members", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/admin/members")>();
  return {
    ...actual,
    useMembers: () => ({ status: "ready", data: MEMBERS, error: "", truncated: false, cap: 1000 }),
  };
});

vi.mock("@/lib/firebase/callables", () => ({
  updateMemberAccess: vi.fn(),
  resetMemberMfa: vi.fn(),
  deleteMember: vi.fn(),
}));

vi.mock("@/lib/privacy", () => ({
  downloadMemberExport: vi.fn(),
}));

const { MemberList } = await import("@/components/admin/members/MemberList");

describe("MemberList", () => {
  it("kapalı kardeş diyaloglarda duplicate key uyarısı olmadan çizilir ve panel erişimi diyalogunu açar", () => {
    render(
      <ToastProvider>
        <MemberList selfUid="admin-1" />
      </ToastProvider>
    );

    const adminRow = screen.getByRole("rowheader", { name: /Prof\. Dr\. Nevin Aydoğan/ }).closest("tr")!;
    const residentRow = screen.getByRole("rowheader", { name: /Asistan Dr\. Selin Ateş/ }).closest("tr")!;
    const expertRow = screen.getByRole("rowheader", { name: /Uzm\. Dr\. Mert Kaya/ }).closest("tr")!;

    expect(within(adminRow).getByText("Tümü")).toBeTruthy();
    expect(within(residentRow).getByText("4 / 4")).toBeTruthy();
    expect(within(expertRow).getByText("2 / 4")).toBeTruthy();

    fireEvent.click(within(expertRow).getByRole("button", { name: /İşlemler/ }));
    const menu = screen.getByRole("dialog", { name: "Üye işlemleri" });
    fireEvent.click(within(menu).getByRole("button", { name: "Panel erişimlerini düzenle" }));

    const panelDialog = screen.getByRole("dialog", { name: "Panel erişimlerini düzenle" });
    expect(panelDialog).toBeTruthy();
    expect(
      within(panelDialog)
        .getByRole("checkbox", { name: /Sınavlar/ })
        .getAttribute("checked")
    ).toBeNull();
  });
});
