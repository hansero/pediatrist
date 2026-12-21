"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { Button } from "@/components/ui/Button";
import { Drawer } from "@/components/ui/Drawer";
import { useAsyncAction } from "@/hooks/useAsyncAction";
import type { ClinicMemberSession } from "@/lib/auth/types";
import { trackPageView } from "@/lib/firebase/analytics";
import { isActivePath, SECURITY_PAGE, visibleNavItems } from "./navItems";

interface AppShellProps {
  session: ClinicMemberSession;
  onSignOut: () => Promise<void>;
  children: ReactNode;
}

/** Kenar çubuğundaki rol satırı: eğitim sorumlusu, asistan (kıdem yılıyla) veya uzman hekim. */
export function memberRoleLabel(session: Pick<ClinicMemberSession, "role" | "residencyYear">): string {
  if (session.role === "admin") return "Eğitim Sorumlusu";
  return session.residencyYear ? `Asistan • ${session.residencyYear}. yıl` : "Uzman hekim";
}

function Brand() {
  return (
    <div className="brand-header">
      <div className="brand-mark" aria-hidden="true">
        P
      </div>
      <div>
        <span className="brand-title">Pediatrist</span>
        <span className="brand-subtitle">Eğitim Kliniği Platformu</span>
      </div>
    </div>
  );
}

function NavLinks({
  session,
  idPrefix,
  onNavigate,
}: {
  session: ClinicMemberSession;
  idPrefix: string;
  onNavigate?: () => void;
}) {
  const pathname = usePathname();
  return (
    <nav aria-label="Ana menü">
      <ul className="nav-list">
        {visibleNavItems(session).map((item) => {
          const active = isActivePath(pathname, item.href);
          return (
            <li key={item.key}>
              <Link
                id={`${idPrefix}-${item.key}`}
                href={item.href}
                className={active ? "nav-link active" : "nav-link"}
                aria-current={active ? "page" : undefined}
                onClick={onNavigate}
              >
                <span className="nav-link-inner">{item.labelFor?.[session.role] ?? item.label}</span>
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}

function UserFooter({ session, onSignOut }: Pick<AppShellProps, "session" | "onSignOut">) {
  const signOut = useAsyncAction(onSignOut);
  return (
    <div className="sidebar-footer">
      <div className="user-pill">
        <div className="user-pill-name">
          {session.title} {session.fullName}
        </div>
        <div className="user-pill-meta">{memberRoleLabel(session)}</div>
        <div className="user-pill-links">
          <Link href={SECURITY_PAGE} className="user-pill-link">
            Hesap güvenliği
          </Link>
        </div>
      </div>
      {signOut.error && (
        <p role="alert" className="ui-field-error">
          {signOut.error}
        </p>
      )}
      <Button
        variant="secondary"
        size="sm"
        loading={signOut.pending}
        loadingText="Çıkış yapılıyor…"
        onClick={() => signOut.run()}
      >
        Güvenli Çıkış
      </Button>
    </div>
  );
}

const SIDEBAR_STORAGE_KEY = "pediatrist.sidebarCollapsed";

/**
 * Korumalı alan iskeleti (F3.2; D31 masaüstü kontrol paneli toggle):
 * - `next/link` ile istemci tarafı gezinme (sayfa yeniden yüklenmez, oturum yeniden doğrulanmaz).
 * - Aktif menü öğesi `aria-current="page"` + `.active`.
 * - >960 px: masaüstü kenar çubuğu daraltılıp açılabilir (tercih tarayıcıda saklanır).
 * - ≤960 px: üst çubuk + "Menü" düğmesi → kipli çekmece (odak tuzağı, Esc); sayfa değişince kapanır.
 * - "İçeriğe geç" bağlantısı (WCAG 2.4.1).
 */
export function AppShell({ session, onSignOut, children }: AppShellProps) {
  const [menuOpen, setMenuOpen] = useState(false);
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const collapseBtnRef = useRef<HTMLButtonElement>(null);
  const expandBtnRef = useRef<HTMLButtonElement>(null);
  const focusTargetRef = useRef<"collapse" | "expand" | null>(null);
  const pathname = usePathname();

  useEffect(() => {
    setMenuOpen(false);
  }, [pathname]);

  useEffect(() => {
    if (pathname) trackPageView(pathname);
  }, [pathname]);

  useEffect(() => {
    try {
      if (window.localStorage.getItem(SIDEBAR_STORAGE_KEY) === "1") {
        setSidebarCollapsed(true);
      }
    } catch {
      // Depolama erişimi kısıtlıysa varsayılan açık durum korunur.
    }
  }, []);

  useEffect(() => {
    const target = focusTargetRef.current;
    if (!target) return;
    focusTargetRef.current = null;
    (target === "expand" ? expandBtnRef : collapseBtnRef).current?.focus();
  }, [sidebarCollapsed]);

  function toggleSidebar() {
    const next = !sidebarCollapsed;
    focusTargetRef.current = next ? "expand" : "collapse";
    setSidebarCollapsed(next);
    try {
      window.localStorage.setItem(SIDEBAR_STORAGE_KEY, next ? "1" : "0");
    } catch {
      // Yoksay
    }
  }

  return (
    <>
      <a href="#main-content" className="skip-link">
        İçeriğe geç
      </a>
      <div className={sidebarCollapsed ? "app-shell app-shell--collapsed" : "app-shell"}>
        <aside
          id="desktop-sidebar"
          className="app-sidebar app-sidebar--desktop"
          aria-label="Kenar çubuğu"
          hidden={sidebarCollapsed}
        >
          <div>
            <div className="sidebar-header-row">
              <Brand />
              <button
                ref={collapseBtnRef}
                type="button"
                className="sidebar-toggle-btn"
                aria-label="Kontrol panelini gizle"
                aria-expanded={!sidebarCollapsed}
                aria-controls="desktop-sidebar"
                title="Kontrol panelini gizle"
                onClick={toggleSidebar}
              >
                <svg
                  width="18"
                  height="18"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2"
                  aria-hidden="true"
                >
                  <rect x="3" y="4" width="18" height="16" rx="2" />
                  <line x1="9" y1="4" x2="9" y2="20" />
                  <polyline points="15 9 12 12 15 15" />
                </svg>
              </button>
            </div>
            <NavLinks session={session} idPrefix="nav-link" />
          </div>
          <UserFooter session={session} onSignOut={onSignOut} />
        </aside>

        <div className="app-main-wrapper">
          <header className="mobile-topbar">
            <Brand />
            <Button
              variant="secondary"
              size="sm"
              aria-expanded={menuOpen}
              aria-haspopup="dialog"
              onClick={() => setMenuOpen(true)}
            >
              Menü
            </Button>
          </header>
          {sidebarCollapsed && (
            <div className="desktop-collapsed-bar">
              <Button
                ref={expandBtnRef}
                variant="secondary"
                size="sm"
                aria-expanded={false}
                aria-controls="desktop-sidebar"
                onClick={toggleSidebar}
              >
                <svg
                  width="16"
                  height="16"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2"
                  aria-hidden="true"
                >
                  <rect x="3" y="4" width="18" height="16" rx="2" />
                  <line x1="9" y1="4" x2="9" y2="20" />
                  <polyline points="13 9 16 12 13 15" />
                </svg>
                <span>Kontrol panelini aç</span>
              </Button>
            </div>
          )}
          <main id="main-content" className="app-content" tabIndex={-1}>
            {children}
          </main>
        </div>
      </div>

      <Drawer open={menuOpen} onClose={() => setMenuOpen(false)} label="Menü" className="app-sidebar">
        <div>
          <div className="ui-drawer-header">
            <Brand />
            <button type="button" className="ui-icon-btn" aria-label="Menüyü kapat" onClick={() => setMenuOpen(false)}>
              <span aria-hidden="true">×</span>
            </button>
          </div>
          <NavLinks session={session} idPrefix="drawer-nav-link" onNavigate={() => setMenuOpen(false)} />
        </div>
        <UserFooter session={session} onSignOut={onSignOut} />
      </Drawer>
    </>
  );
}
