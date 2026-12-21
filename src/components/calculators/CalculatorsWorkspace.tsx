"use client";

import { useEffect, useState } from "react";
import type { CalculatorId } from "@shared/constants";
import { Alert } from "@/components/ui/Alert";
import { Button } from "@/components/ui/Button";
import { StatusChip } from "@/components/ui/StatusChip";
import { Tabs } from "@/components/ui/Tabs";
import { useToast } from "@/components/ui/Toast";
import { useAsyncAction } from "@/hooks/useAsyncAction";
import { trackPageView } from "@/lib/firebase/analytics";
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
import { CalculatorCatalogBar } from "./CalculatorCatalogBar";
import { CalculatorInputForm } from "./CalculatorInputForm";
import { CalculatorOutputPanel } from "./CalculatorOutputPanel";
import { CalculatorReferencePanel, NoteDialog } from "./CalculatorReferencePanel";

const TOOL_PARAM = "tool";

export interface CalculatorsWorkspaceProps {
  isAdmin: boolean;
  favoriteIds: readonly CalculatorId[];
}

/**
 * Pediatri hesaplayıcıları üst katalog çubuğu + tam genişlik çalışma alanı (F16.3, D30; Seçenek A):
 * - Üst çubuktan arama, kategori süzgeci ve tek tık favori erişimi sağlanır; tam katalog isteğe bağlı açılır.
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
  const [catalogOpen, setCatalogOpen] = useState(false);
  const [editing, setEditing] = useState<CalculatorDefinition | null>(null);

  useEffect(() => {
    function syncFromUrl() {
      const param = new URLSearchParams(window.location.search).get(TOOL_PARAM);
      const matched = param ? getCalculatorById(param) : undefined;
      if (matched) {
        setSelectedId(matched.id);
        setCatalogOpen(false);
        trackPageView(`/calculators/${matched.id}`);
        return;
      }
      // O-04: Masaüstünde (≥ 960px) ilk favoriyi veya ilk aracı aç (katalog kapalı); mobilde liste-önce aç.
      const isDesktop = typeof window.matchMedia === "function" && window.matchMedia("(min-width: 960px)").matches;
      if (isDesktop) {
        const firstFav = favoriteIds.find((id) => getCalculatorById(id));
        const fallbackId = firstFav ?? PEDIATRIC_CALCULATORS[0].id;
        setSelectedId(fallbackId);
        setCatalogOpen(false);
        if (param !== null) updateUrlTool(fallbackId);
      } else {
        setSelectedId(null);
        setCatalogOpen(true);
        if (param !== null) updateUrlTool(null);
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
    if (id !== selectedId) trackPageView(`/calculators/${id}`);
    setSelectedId(id);
    updateUrlTool(id);
    setCatalogOpen(false);
    setSearch("");
    setCategory("all");
  }

  function handleSearchChange(value: string) {
    setSearch(value);
    if (value.trim().length > 0) {
      setCatalogOpen(true);
    }
  }

  function handleCategoryChange(next: CalculatorCategory | "all") {
    setCategory(next);
    setCatalogOpen(true);
  }

  function clearFilter() {
    setSearch("");
    setCategory("all");
  }

  const filteredTools = filterCalculators(search, category);
  const favoriteTools = PEDIATRIC_CALCULATORS.filter((t) => favoriteIds.includes(t.id));
  const selectedTool = selectedId ? (getCalculatorById(selectedId) ?? null) : null;

  async function toggleFavorite(toolId: CalculatorId) {
    const activeFavs = favoriteIds.filter((id) => Boolean(getCalculatorById(id)));
    const isFav = activeFavs.includes(toolId);
    const nextIds = isFav ? activeFavs.filter((id) => id !== toolId) : [...activeFavs, toolId];
    const res = await favAction.run({ favoriteIds: nextIds });
    if (res) {
      toast.show(isFav ? "Favorilerden çıkarıldı." : "Favorilere eklendi.", { tone: "info" });
    }
  }

  return (
    <div className="calc-module">
      {notes.error && <Alert tone="critical">{notes.error}</Alert>}
      {favAction.error && <Alert tone="critical">{favAction.error}</Alert>}

      <div className="calc-workspace">
        <CalculatorCatalogBar
          totalCount={PEDIATRIC_CALCULATORS.length}
          tools={filteredTools}
          favoriteTools={favoriteTools}
          favoriteIds={favoriteIds}
          selectedId={selectedTool?.id ?? null}
          catalogOpen={catalogOpen}
          search={search}
          onSearchChange={handleSearchChange}
          category={category}
          onCategoryChange={handleCategoryChange}
          onSelect={selectTool}
          onOpenCatalog={() => setCatalogOpen(true)}
          onCloseCatalog={() => setCatalogOpen(false)}
          onToggleCatalog={() => setCatalogOpen((prev) => !prev)}
          onClearFilter={clearFilter}
        />

        {selectedTool && (
          <div className="calc-detail">
            <ActiveToolWorkspace
              key={selectedTool.id}
              tool={selectedTool}
              isFavorite={favoriteIds.includes(selectedTool.id)}
              favoritePending={favAction.pending}
              onToggleFavorite={() => toggleFavorite(selectedTool.id)}
              note={notes.data?.get(selectedTool.id) ?? null}
              notesLoading={notes.status === "loading"}
              isAdmin={isAdmin}
              onEditNote={isAdmin ? () => setEditing(selectedTool) : undefined}
            />
          </div>
        )}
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
  note,
  notesLoading,
  isAdmin,
  onEditNote,
}: {
  tool: CalculatorDefinition;
  isFavorite: boolean;
  favoritePending: boolean;
  onToggleFavorite: () => void;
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
        trackGroup={`/calculators/${tool.id}`}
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
