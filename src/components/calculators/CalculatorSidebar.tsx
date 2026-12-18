"use client";

import { useId } from "react";
import type { CalculatorId } from "@shared/constants";
import { Button } from "@/components/ui/Button";
import { EmptyState } from "@/components/ui/EmptyState";
import { cx } from "@/components/ui/cx";
import { CALCULATOR_CATEGORIES, type CalculatorCategory, type CalculatorDefinition } from "@/lib/pediatrics";

export interface CalculatorSidebarProps {
  totalCount: number;
  tools: CalculatorDefinition[];
  favoriteIds: readonly CalculatorId[];
  selectedId: CalculatorId | null;
  search: string;
  onSearchChange: (value: string) => void;
  category: CalculatorCategory | "all";
  onCategoryChange: (value: CalculatorCategory | "all") => void;
  onSelect: (id: CalculatorId) => void;
  onClearFilter: () => void;
}

/**
 * Sol katalog paneli (F16.3): Türkçe-duyarsız arama, kategori çipleri, sabitlenen Favoriler grubu
 * ve aktif araç seçimi.
 */
export function CalculatorSidebar({
  totalCount,
  tools,
  favoriteIds,
  selectedId,
  search,
  onSearchChange,
  category,
  onCategoryChange,
  onSelect,
  onClearFilter,
}: CalculatorSidebarProps) {
  const searchId = useId();
  const favSet = new Set<CalculatorId>(favoriteIds);
  const favoriteTools = tools.filter((t) => favSet.has(t.id));
  const grouped = CALCULATOR_CATEGORIES.map((cat) => ({
    ...cat,
    items: tools.filter((t) => t.category === cat.id),
  })).filter((g) => g.items.length > 0);

  const countText =
    tools.length === totalCount ? `${totalCount} aktif araç` : `${tools.length} / ${totalCount} araç gösteriliyor`;

  return (
    <aside className="calc-sidebar surface-card" aria-label="Hesaplayıcı kataloğu">
      <div className="calc-sidebar-controls" role="search" aria-label="Hesaplayıcı ara">
        <label htmlFor={searchId} className="form-label">
          Ara
        </label>
        <input
          id={searchId}
          type="search"
          className="form-input"
          placeholder="VYA, eGFR, sıvı, krup…"
          value={search}
          onChange={(e) => onSearchChange(e.target.value)}
          autoComplete="off"
          autoCorrect="off"
          spellCheck={false}
        />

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

        <p className="ui-field-hint" aria-live="polite">
          {countText}
        </p>
      </div>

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
        <div className="calc-sidebar-lists">
          {favoriteTools.length > 0 && (
            <section className="calc-sidebar-group" aria-label="Favori hesaplayıcılar">
              <h2 className="calc-sidebar-heading">Favoriler</h2>
              <ul className="calc-tool-list">
                {favoriteTools.map((tool) => (
                  <ToolListItem
                    key={`fav-${tool.id}`}
                    tool={tool}
                    selected={selectedId === tool.id}
                    isFavorite
                    onSelect={onSelect}
                  />
                ))}
              </ul>
            </section>
          )}

          {grouped.map((group) => (
            <section key={group.id} className="calc-sidebar-group" aria-label={group.label}>
              <h2 className="calc-sidebar-heading">{group.label}</h2>
              <ul className="calc-tool-list">
                {group.items.map((tool) => (
                  <ToolListItem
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
    </aside>
  );
}

function ToolListItem({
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
