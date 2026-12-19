"use client";

import { useEffect, useState } from "react";
import type { CalculatorId } from "@shared/constants";
import { Alert } from "@/components/ui/Alert";
import { Button } from "@/components/ui/Button";
import { EmptyState } from "@/components/ui/EmptyState";
import { StatusChip } from "@/components/ui/StatusChip";
import { Tabs } from "@/components/ui/Tabs";
import { useToast } from "@/components/ui/Toast";
import { cx } from "@/components/ui/cx";
import { useAsyncAction } from "@/hooks/useAsyncAction";
import { updateCalculatorFavorites } from "@/lib/firebase/callables";
import {
  PEDIATRIC_CALCULATORS,
  createInitialRawInputs,
  filterCalculators,
  getCalculatorById,
  type CalculatorCategory,
  type CalculatorDefinition,
  type RawInputValues,
} from "@/lib/pediatrics";
import { useCalculatorNotes, type CalculatorNote } from "@/lib/pediatrics/config";
import { CalculatorInputForm } from "./CalculatorInputForm";
import { CalculatorOutputPanel } from "./CalculatorOutputPanel";
import { CalculatorReferencePanel, NoteDialog } from "./CalculatorReferencePanel";
import { CalculatorSidebar } from "./CalculatorSidebar";

const TOOL_PARAM = "tool";

export interface CalculatorsWorkspaceProps {
  isAdmin: boolean;
  favoriteIds: readonly CalculatorId[];
}

/**
 * Pediatri hesaplayıcıları Master-Detail çalışma alanı (F16.3, D30):
 * - Masaüstünde (`≥ 960px`) solda katalog + sağda aktif araç; mobilde (`< 960px`) liste-önce akışı.
 * - Seçili araç `?tool=<id>` URL sorgu parametresinde tutulur; hasta girdileri yalnızca RAM'de kalır
 *   ve araç değişiminde tamamen sıfırlanır.
 */
export function CalculatorsWorkspace({ isAdmin, favoriteIds }: CalculatorsWorkspaceProps) {
  const notes = useCalculatorNotes();
  const toast = useToast();
  const favAction = useAsyncAction(updateCalculatorFavorites);

  const [search, setSearch] = useState("");
  const [category, setCategory] = useState<CalculatorCategory | "all">("all");
  const [selectedId, setSelectedId] = useState<CalculatorId | null>(null);
  const [editing, setEditing] = useState<CalculatorDefinition | null>(null);

  useEffect(() => {
    function syncFromUrl() {
      const param = new URLSearchParams(window.location.search).get(TOOL_PARAM);
      const matched = param ? getCalculatorById(param) : undefined;
      if (matched) {
        setSelectedId(matched.id);
        return;
      }
      // O-04: Masaüstünde (≥ 960px) ilk favoriyi veya ilk aracı aç; mobilde liste-önce davranışını koru.
      const isDesktop = typeof window.matchMedia === "function" && window.matchMedia("(min-width: 960px)").matches;
      if (isDesktop) {
        const firstFav = favoriteIds.find((id) => getCalculatorById(id));
        setSelectedId(firstFav ?? PEDIATRIC_CALCULATORS[0].id);
      } else {
        setSelectedId(null);
      }
    }

    syncFromUrl();
    window.addEventListener("popstate", syncFromUrl);
    return () => window.removeEventListener("popstate", syncFromUrl);
    // İlk yüklemede URL veya varsayılan seçim için yalnızca ilk favoriteIds'e bakılır.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  function updateUrlTool(id: CalculatorId | null) {
    const url = new URL(window.location.href);
    if (id) url.searchParams.set(TOOL_PARAM, id);
    else url.searchParams.delete(TOOL_PARAM);
    window.history.replaceState(window.history.state, "", url);
  }

  function selectTool(id: CalculatorId) {
    setSelectedId(id);
    updateUrlTool(id);
  }

  function clearSelectionMobile() {
    setSelectedId(null);
    updateUrlTool(null);
  }

  function clearFilter() {
    setSearch("");
    setCategory("all");
  }

  const filteredTools = filterCalculators(search, category);
  const selectedTool = selectedId ? (getCalculatorById(selectedId) ?? null) : null;

  async function toggleFavorite(toolId: CalculatorId) {
    const isFav = favoriteIds.includes(toolId);
    const nextIds = isFav ? favoriteIds.filter((id) => id !== toolId) : [...favoriteIds, toolId];
    const res = await favAction.run({ favoriteIds: nextIds });
    if (res) {
      toast.show(isFav ? "Favorilerden çıkarıldı." : "Favorilere eklendi.", { tone: "info" });
    }
  }

  return (
    <div className="calc-module">
      {notes.error && <Alert tone="critical">{notes.error}</Alert>}
      {favAction.error && <Alert tone="critical">{favAction.error}</Alert>}

      <div className={cx("calc-workspace", selectedTool && "has-tool")}>
        <CalculatorSidebar
          totalCount={PEDIATRIC_CALCULATORS.length}
          tools={filteredTools}
          favoriteIds={favoriteIds}
          selectedId={selectedTool?.id ?? null}
          search={search}
          onSearchChange={setSearch}
          category={category}
          onCategoryChange={setCategory}
          onSelect={selectTool}
          onClearFilter={clearFilter}
        />

        <div className="calc-detail">
          {selectedTool ? (
            <ActiveToolWorkspace
              key={selectedTool.id}
              tool={selectedTool}
              isFavorite={favoriteIds.includes(selectedTool.id)}
              favoritePending={favAction.pending}
              onToggleFavorite={() => toggleFavorite(selectedTool.id)}
              onBackMobile={clearSelectionMobile}
              note={notes.data?.get(selectedTool.id) ?? null}
              notesLoading={notes.status === "loading"}
              isAdmin={isAdmin}
              onEditNote={isAdmin ? () => setEditing(selectedTool) : undefined}
            />
          ) : (
            <div className="surface-card">
              <EmptyState
                title="Bir hesaplayıcı seçin"
                description="Sol listeden bir klinik hesaplayıcı seçerek parametreleri girin."
              />
            </div>
          )}
        </div>
      </div>

      {isAdmin && (
        <NoteDialog
          key={editing?.id ?? "kapali"}
          tool={editing}
          current={editing ? (notes.data?.get(editing.id)?.protocolNote ?? "") : ""}
          onClose={() => setEditing(null)}
        />
      )}
    </div>
  );
}

function ActiveToolWorkspace({
  tool,
  isFavorite,
  favoritePending,
  onToggleFavorite,
  onBackMobile,
  note,
  notesLoading,
  isAdmin,
  onEditNote,
}: {
  tool: CalculatorDefinition;
  isFavorite: boolean;
  favoritePending: boolean;
  onToggleFavorite: () => void;
  onBackMobile: () => void;
  note: CalculatorNote | null;
  notesLoading: boolean;
  isAdmin: boolean;
  onEditNote?: () => void;
}) {
  const [rawValues, setRawValues] = useState<RawInputValues>(() => createInitialRawInputs(tool));
  const [touched, setTouched] = useState<Record<string, boolean>>({});
  const [activeTab, setActiveTab] = useState("compute");

  const validation = tool.validate(rawValues);
  const result = validation.ok ? tool.compute(validation.canonical) : null;
  const fieldErrors = validation.ok ? {} : validation.fieldErrors;
  const formError = validation.ok ? undefined : validation.formError;
  const incompleteMessage = validation.ok ? undefined : validation.incomplete;

  function handleValueChange(fieldId: string, raw: string) {
    setRawValues((prev) => ({
      ...prev,
      [fieldId]: { ...prev[fieldId], raw },
    }));
  }

  function handleUnitChange(fieldId: string, unitId: string) {
    setRawValues((prev) => ({
      ...prev,
      [fieldId]: { raw: prev[fieldId]?.raw ?? "", unitId },
    }));
  }

  function handleBlur(fieldId: string) {
    setTouched((prev) => (prev[fieldId] ? prev : { ...prev, [fieldId]: true }));
  }

  function handleReset() {
    setRawValues(createInitialRawInputs(tool));
    setTouched({});
  }

  return (
    <div className="calc-active-shell">
      <div className="calc-mobile-back">
        <Button size="sm" variant="secondary" onClick={onBackMobile}>
          ← Tüm hesaplayıcılar
        </Button>
      </div>

      <header className="calc-tool-header surface-card">
        <div className="calc-tool-header-top">
          <div>
            <div className="calc-tool-badges">
              <StatusChip tone="info">{tool.categoryLabel}</StatusChip>
              <span className="calc-tool-code">{tool.code}</span>
            </div>
            <h2>{tool.title}</h2>
            <p className="page-header-subtitle">{tool.summary}</p>
          </div>

          <Button
            size="sm"
            variant={isFavorite ? "primary" : "secondary"}
            loading={favoritePending}
            aria-pressed={isFavorite}
            onClick={onToggleFavorite}
          >
            {isFavorite ? "★ Favori" : "☆ Favoriye ekle"}
          </Button>
        </div>
      </header>

      <Tabs
        label="Hesaplayıcı ekranları"
        value={activeTab}
        onChange={setActiveTab}
        keepMounted
        items={[
          {
            id: "compute",
            label: "Hesapla",
            content: (
              <div className="calc-compute-stack">
                {note && (
                  <Alert tone="info" title="Kurum protokol notu mevcut">
                    <div className="calc-note-banner">
                      <span>Ayrıntılar Referans sekmesinde yer almaktadır.</span>
                      <Button size="sm" variant="secondary" onClick={() => setActiveTab("reference")}>
                        Notu gör
                      </Button>
                    </div>
                  </Alert>
                )}

                <div className="calc-compute-grid">
                  <CalculatorInputForm
                    tool={tool}
                    rawValues={rawValues}
                    touched={touched}
                    fieldErrors={fieldErrors}
                    formError={formError}
                    onChangeValue={handleValueChange}
                    onChangeUnit={handleUnitChange}
                    onBlurField={handleBlur}
                    onReset={handleReset}
                  />
                  <CalculatorOutputPanel result={result} emptyDescription={incompleteMessage} />
                </div>
              </div>
            ),
          },
          {
            id: "reference",
            label: "Referans",
            content: (
              <CalculatorReferencePanel
                tool={tool}
                result={result}
                note={note}
                notesLoading={notesLoading}
                isAdmin={isAdmin}
                onEditNote={onEditNote}
              />
            ),
          },
        ]}
      />
    </div>
  );
}
