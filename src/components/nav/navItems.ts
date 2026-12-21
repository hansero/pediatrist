import { hasPanelAccess, type PanelAccessOverride, type PanelKey, type Role } from "@shared/constants";

export interface NavItem {
  key: string;
  href: string;
  label: string;
  /** Rol bazlı etiket (ör. admin için "Sınav Yönetimi"). */
  labelFor?: Partial<Record<Role, string>>;
  adminOnly?: boolean;
  /** Klinik modül panel erişim anahtarı (D31, F17). */
  panel?: PanelKey;
}

/** Menü kuralları için gereken oturum alanları. */
export interface NavMember {
  role: Role;
  title: string;
  residencyYear: number | null;
  panelAccess?: PanelAccessOverride | null;
}

/** Korumalı alan menüsü (F3.2; D31 panel erişimleriyle uyumlu). Sıra ve etiketler tek yerde. */
export const NAV_ITEMS: NavItem[] = [
  { key: "dashboard", href: "/dashboard", label: "Genel Bakış" },
  { key: "materials", href: "/materials", label: "Eğitim Materyalleri", panel: "materials" },
  { key: "calculators", href: "/calculators", label: "Pediatri Hesaplamaları", panel: "calculators" },
  { key: "attendance", href: "/attendance", label: "Ders Yoklaması", panel: "attendance" },
  { key: "quizzes", href: "/quizzes", label: "Sınavlar", labelFor: { admin: "Sınav Yönetimi" }, panel: "quizzes" },
  { key: "admin", href: "/admin", label: "Üyeler ve Güvenlik", adminOnly: true },
];

/** Hesap güvenliği (MFA kurulumu) sayfası; MFA zorunluyken kaydı olmayan üye buraya yönlendirilir. */
export const SECURITY_PAGE = "/account/security";

export function visibleNavItems(member: NavMember): NavItem[] {
  return NAV_ITEMS.filter(
    (item) => (!item.adminOnly || member.role === "admin") && (!item.panel || hasPanelAccess(member, item.panel))
  );
}

/** Bu menü öğesi şu anki sayfa mı? (alt yollar dahil: /quizzes/abc → Sınavlar) */
export function isActivePath(pathname: string | null, href: string): boolean {
  if (!pathname) return false;
  return pathname === href || pathname.startsWith(`${href}/`);
}
