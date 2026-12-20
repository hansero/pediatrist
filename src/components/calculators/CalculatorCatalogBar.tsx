"use client";

import { useEffect, useId, useRef, type KeyboardEvent } from "react";
import type { CalculatorId } from "@shared/constants";
import { Button } from "@/components/ui/Button";
import { EmptyState } from "@/components/ui/EmptyState";
import { cx } from "@/components/ui/cx";
import { CALCULATOR_CATEGORIES, type CalculatorCategory, type CalculatorDefinition } from "@/lib/pediatrics";

export interface CalculatorCatalogBarProps {
  totalCount: number;
  tools: CalculatorDefinition[];
  favoriteTools: CalculatorDefinition[];
  favoriteIds: readonly CalculatorId[];
  selectedId: CalculatorId | null;
  catalogOpen: boolean;
  search: string;
  onSearchChange: (value: string) => void;
  category: CalculatorCategory | "all";
  onCategoryChange: (value: CalculatorCategory | "all") => void;
  onSelect: (id: CalculatorId) => void;
  onOpenCatalog: () => void;
  onCloseCatalog: () => void;
  onToggleCatalog: () => void;
  onClearFilter: () => void;
}

/**
 * Üst yatay hesaplayıcı katalog çubuğu ve isteğe bağlı açılır araç ızgarası (Seçenek A):
 * - Aktif araç seçiliyken tam genişlik `Girdi | Çıktı` alanını açmak için katalog daraltılabilir kalır.
 * - Arama yazıldığında, kategori seçildiğinde veya "Tüm araçlar" düğmesine basıldığında ızgara açılır.
 * - Favoriler, katalog kapalıyken bile tek tık erişim için çubuk içinde görünür kalır.
 */
export function CalculatorCatalogBar({
  totalCount,
  tools,
  favoriteTools,
  favoriteIds,
  selectedId,
  catalogOpen,
  search,
  onSearchChange,
  category,
  onCategoryChange,
  onSelect,
  onOpenCatalog,
  onCloseCatalog,
  onToggleCatalog,
  onClearFilter,
}: CalculatorCatalogBarProps) {
  const searchId = useId();
  const panelId = useId();
  const navRef = useRef<HTMLElement>(null);
  const toggleBtnRef = useRef<HTMLButtonElement>(null);
  const searchInputRef = useRef<HTMLInputElement>(null);

  const isPanelOpen = catalogOpen || selectedId === null;
  const favSet = new Set<CalculatorId>(favoriteIds);
  const grouped = CALCULATOR_CATEGORIES.map((cat) => ({
    ...cat,
    items: tools.filter((t) => t.category === cat.id),
  })).filter((g) => g.items.length > 0);

  const countText = tools.length === totalCount ? `${totalCount} aktif araç` : `${tools.length} / ${totalCount} araç`;

  useEffect(() => {
    if (!catalogOpen || selectedId === null) return;
    function handleKeyDown(e: globalThis.KeyboardEvent) {
      if (e.key !== "Escape") return;
      const active = document.activeElement;
      if (!active || !navRef.current?.contains(active)) return;
      if (active === searchInputRef.current && search.length > 0) {
        e.preventDefault();
        onSearchChange("");
        return;
      }
      e.preventDefault();
      onCloseCatalog();
      toggleBtnRef.current?.focus();
    }
    document.addEventListener("keydown", handleKeyDown);
    return () => document.removeEventListener("keydown", handleKeyDown);
  }, [catalogOpen, selectedId, search, onSearchChange, onCloseCatalog]);

  function handleSearchKeyDown(e: KeyboardEvent<HTMLInputElement>) {
    if (e.key === "Enter") {
      if (tools.length === 1) {
        e.preventDefault();
        onSelect(tools[0].id);
      } else if (!isPanelOpen) {
        e.preventDefault();
        onOpenCatalog();
      }
    } else if (e.key === "ArrowDown" && !isPanelOpen) {
      e.preventDefault();
      onOpenCatalog();
    }
  }

  return (
    <nav ref={navRef} className="calc-catalog surface-card" aria-label="Hesaplayıcı kataloğu">
      <div className="calc-topbar-main">
        <div className="calc-search-wrap" role="search" aria-label="Hesaplayıcı ara">
          <label htmlFor={searchId} className="calc-search-label">
            Ara
          </label>
          <input
            ref={searchInputRef}
            id={searchId}
            type="search"
            className="form-input calc-search-input"
            placeholder="VYA, eGFR, sıvı, krup…"
            value={search}
            onChange={(e) => onSearchChange(e.target.value)}
            onKeyDown={handleSearchKeyDown}
            autoComplete="off"
            autoCorrect="off"
            spellCheck={false}
          />
        </div>

        <div className="calc-topbar-actions">
          <span className="calc-catalog-count ui-field-hint" aria-live="polite">
            {countText}
          </span>
          {selectedId !== null && (
            <Button
              ref={toggleBtnRef}
              size="sm"
              variant={catalogOpen ? "primary" : "secondary"}
              aria-expanded={isPanelOpen}
              aria-controls={panelId}
              onClick={onToggleCatalog}
            >
              <span>{catalogOpen ? "Kataloğu gizle" : `Tüm araçlar (${totalCount})`}</span>
              <span className={cx("calc-chevron", catalogOpen && "open")} aria-hidden="true">
                ▾
              </span>
            </Button>
          )}
        </div>
      </div>

      <div className="calc-category-chips" role="group" aria-label="Kategori süzgeci">
        <button
          type="button"
          className={cx("calc-chip", category === "all" && "active")}
          aria-pressed={category === "all"}
          onClick={() => onCategoryChange("all")}
        >
          Tümü
        </button>
        {CALCULATOR_CATEGORIES.map((cat) => (
          <button
            key={cat.id}
            type="button"
            className={cx("calc-chip", category === cat.id && "active")}
            aria-pressed={category === cat.id}
            onClick={() => onCategoryChange(cat.id)}
          >
            {cat.label}
          </button>
        ))}
      </div>

      {favoriteTools.length > 0 && (
        <section className="calc-favorites-strip" aria-label="Favori hesaplayıcılar">
          <span className="calc-favorites-label" aria-hidden="true">
            Favoriler
          </span>
          <ul className="calc-favorites-list">
            {favoriteTools.map((tool) => (
              <li key={`fav-${tool.id}`}>
                <button
                  type="button"
                  className={cx("calc-fav-pill", selectedId === tool.id && "active")}
                  aria-current={selectedId === tool.id ? "true" : undefined}
                  onClick={() => onSelect(tool.id)}
                >
                  <span className="calc-tool-star" aria-hidden="true">
                    ★
                  </span>
                  <span>{tool.shortTitle}</span>
                </button>
              </li>
            ))}
          </ul>
        </section>
      )}

      {isPanelOpen && (
        <div id={panelId} className="calc-catalog-panel">
          {tools.length === 0 ? (
            <EmptyState
              title="Eşleşen araç bulunamadı"
              description="Arama terimini veya kategori süzgecini değiştirin."
              action={
                <Button size="sm" variant="secondary" onClick={onClearFilter}>
                  Süzgeci temizle
                </Button>
              }
            />
          ) : (
            <div className="calc-catalog-groups">
              {grouped.map((group) => (
                <section key={group.id} className="calc-catalog-group" aria-label={group.label}>
                  <h2 className="calc-catalog-heading">{group.label}</h2>
                  <ul className="calc-tool-grid">
                    {group.items.map((tool) => (
                      <ToolGridItem
                        key={tool.id}
                        tool={tool}
                        selected={selectedId === tool.id}
                        isFavorite={favSet.has(tool.id)}
                        onSelect={onSelect}
                      />
                    ))}
                  </ul>
                </section>
              ))}
            </div>
          )}
        </div>
      )}
    </nav>
  );
}

function ToolGridItem({
  tool,
  selected,
  isFavorite,
  onSelect,
}: {
  tool: CalculatorDefinition;
  selected: boolean;
  isFavorite: boolean;
  onSelect: (id: CalculatorId) => void;
}) {
  return (
    <li>
      <button
        type="button"
        className={cx("calc-tool-btn", selected && "active")}
        aria-current={selected ? "true" : undefined}
        onClick={() => onSelect(tool.id)}
      >
        <span className="calc-tool-btn-main">
          <span className="calc-tool-code">{tool.code}</span>
          <span className="calc-tool-name">{tool.shortTitle}</span>
        </span>
        {isFavorite && (
          <span className="calc-tool-star" aria-hidden="true" title="Favori">
            ★
          </span>
        )}
      </button>
    </li>
  );
}
