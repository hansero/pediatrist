"use client";

import { useEffect, useRef, useState } from "react";
import { resolveCalculatorTarget, type CalculatorId } from "@shared/constants";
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
import { WbcCounterInputPanel } from "./WbcCounterInputPanel";
import { CbcQuickImportPanel, type CbcQuickImportApplyPayload } from "./CbcQuickImportPanel";
import { BloodGasQuickImportPanel, type BloodGasQuickImportApplyPayload } from "./BloodGasQuickImportPanel";

const TOOL_PARAM = "tool";

export interface CalculatorsWorkspaceProps {
  isAdmin: boolean;
  favoriteIds: readonly CalculatorId[];
  /** `config/security.enableCloudCbcImport` — GEN-03 bulut görsel okuma bayrağı (varsayılan `false`). */
  cloudCbcImportEnabled?: boolean;
  /** `config/security.enableCloudBloodGasImport` — GEN-06 bulut görsel okuma bayrağı (varsayılan `false`). */
  cloudBloodGasImportEnabled?: boolean;
}

/**
 * Pediatri hesaplayıcıları üst katalog çubuğu + tam genişlik çalışma alanı (F16.3, D30; Seçenek A):
 * - Üst çubuktan arama, kategori süzgeci ve tek tık favori erişimi sağlanır; tam katalog isteğe bağlı açılır.
 * - Seçili araç `?tool=<id>` URL sorgu parametresinde tutulur; hasta girdileri yalnızca RAM'de kalır
 *   ve araç değişiminde tamamen sıfırlanır.
 */
export function CalculatorsWorkspace({
  isAdmin,
  favoriteIds,
  cloudCbcImportEnabled = false,
  cloudBloodGasImportEnabled = false,
}: CalculatorsWorkspaceProps) {
  const notes = useCalculatorNotes();
  const toast = useToast();
  const favAction = useAsyncAction(updateCalculatorFavorites);

  const [search, setSearch] = useState("");
  const [category, setCategory] = useState<CalculatorCategory | "all">("all");
  const [selectedId, setSelectedId] = useState<CalculatorId | null>(null);
  const [initialMethod, setInitialMethod] = useState<string | undefined>(undefined);
  const [shouldFocusHeading, setShouldFocusHeading] = useState(false);
  const [catalogOpen, setCatalogOpen] = useState(false);
  const [editing, setEditing] = useState<CalculatorDefinition | null>(null);

  useEffect(() => {
    function syncFromUrl() {
      const param = new URLSearchParams(window.location.search).get(TOOL_PARAM);
      const target = param ? resolveCalculatorTarget(param) : undefined;
      const matched = target ? getCalculatorById(target.id) : undefined;
      if (matched && target) {
        setSelectedId(matched.id);
        setInitialMethod(target.initialMethod);
        setCatalogOpen(false);
        if (param !== matched.id) updateUrlTool(matched.id);
        trackPageView(`/calculators/${matched.id}`);
        return;
      }
      // O-04: Masaüstünde (≥ 960px) ilk favoriyi veya ilk aracı aç (katalog kapalı); mobilde liste-önce aç.
      const isDesktop = typeof window.matchMedia === "function" && window.matchMedia("(min-width: 960px)").matches;
      if (isDesktop) {
        const firstFav = favoriteIds.find((id) => getCalculatorById(id));
        const fallbackId = firstFav ?? PEDIATRIC_CALCULATORS[0].id;
        setSelectedId(fallbackId);
        setInitialMethod(undefined);
        setCatalogOpen(false);
        if (param !== null) updateUrlTool(fallbackId);
      } else {
        setSelectedId(null);
        setInitialMethod(undefined);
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
    setInitialMethod(undefined);
    setShouldFocusHeading(true);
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
              key={`${selectedTool.id}:${initialMethod ?? ""}`}
              tool={selectedTool}
              initialMethod={initialMethod}
              focusHeadingOnMount={shouldFocusHeading}
              isFavorite={favoriteIds.includes(selectedTool.id)}
              favoritePending={favAction.pending}
              onToggleFavorite={() => toggleFavorite(selectedTool.id)}
              note={notes.data?.get(selectedTool.id) ?? null}
              notesLoading={notes.status === "loading"}
              isAdmin={isAdmin}
              cloudCbcImportEnabled={cloudCbcImportEnabled}
              cloudBloodGasImportEnabled={cloudBloodGasImportEnabled}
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
  initialMethod,
  focusHeadingOnMount,
  isFavorite,
  favoritePending,
  onToggleFavorite,
  note,
  notesLoading,
  isAdmin,
  cloudCbcImportEnabled,
  cloudBloodGasImportEnabled,
  onEditNote,
}: {
  tool: CalculatorDefinition;
  initialMethod?: string;
  focusHeadingOnMount?: boolean;
  isFavorite: boolean;
  favoritePending: boolean;
  onToggleFavorite: () => void;
  note: CalculatorNote | null;
  notesLoading: boolean;
  isAdmin: boolean;
  cloudCbcImportEnabled: boolean;
  cloudBloodGasImportEnabled: boolean;
  onEditNote?: () => void;
}) {
  const [rawValues, setRawValues] = useState<RawInputValues>(() =>
    createInitialRawInputs(tool, undefined, initialMethod ? { method: initialMethod } : undefined)
  );
  const [touched, setTouched] = useState<Record<string, boolean>>({});
  const [activeTab, setActiveTab] = useState("compute");
  const [importResetKey, setImportResetKey] = useState(0);
  const headingRef = useRef<HTMLHeadingElement>(null);
  const toast = useToast();

  useEffect(() => {
    if (focusHeadingOnMount) {
      headingRef.current?.focus({ preventScroll: true });
    }
  }, [focusHeadingOnMount]);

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
    setImportResetKey((k) => k + 1);
    if (tool.inputs.length > 6) {
      toast.show("Girdiler temizlendi.", { tone: "info" });
    }
  }

  function handleApplyCbcImport(payload: CbcQuickImportApplyPayload) {
    const protectedFields = new Set(["sex", "ageMode", "age", "birthDate", "examDate"]);
    const allowedEntries = payload.entries.filter((e) => !protectedFields.has(e.paramId));
    if (allowedEntries.length === 0) return;

    setRawValues((prev) => {
      const next: RawInputValues = { ...prev };
      for (const entry of allowedEntries) {
        next[entry.paramId] = {
          raw: entry.raw,
          ...(entry.unitId
            ? { unitId: entry.unitId }
            : prev[entry.paramId]?.unitId
              ? { unitId: prev[entry.paramId].unitId }
              : {}),
        };
      }
      return next;
    });

    setTouched((prev) => {
      const next = { ...prev };
      for (const entry of allowedEntries) {
        next[entry.paramId] = true;
      }
      return next;
    });

    const missingDemographics =
      !rawValues.sex?.raw ||
      ((rawValues.ageMode?.raw || "direct") === "direct"
        ? !rawValues.age?.raw
        : !rawValues.birthDate?.raw || !rawValues.examDate?.raw);

    setActiveTab("compute");
    toast.show(
      missingDemographics
        ? `${allowedEntries.length} CBC parametresi aktarıldı. Değerlendirme için yaş ve cinsiyeti girin.`
        : `${allowedEntries.length} CBC parametresi Hesapla sekmesine aktarıldı.`,
      { tone: "success" }
    );
  }

  function handleApplyBloodGasImport(payload: BloodGasQuickImportApplyPayload) {
    const protectedFields = new Set(["sampleType", "respDuration", "ageGroup"]);
    const allowedEntries = payload.entries.filter((e) => !protectedFields.has(e.paramId));
    if (allowedEntries.length === 0) return;

    setRawValues((prev) => {
      const next: RawInputValues = { ...prev };
      for (const entry of allowedEntries) {
        next[entry.paramId] = {
          raw: entry.raw,
          ...(entry.unitId
            ? { unitId: entry.unitId }
            : prev[entry.paramId]?.unitId
              ? { unitId: prev[entry.paramId].unitId }
              : {}),
        };
      }
      return next;
    });

    setTouched((prev) => {
      const next = { ...prev };
      for (const entry of allowedEntries) {
        next[entry.paramId] = true;
      }
      return next;
    });

    setActiveTab("compute");
    toast.show(`${allowedEntries.length} kan gazı parametresi aktarıldı. Örnek türünü (ABG/VBG/CBG) doğrulayın.`, {
      tone: "success",
    });
  }

  return (
    <div className="calc-active-shell">
      <header className="calc-tool-header surface-card">
        <div className="calc-tool-header-top">
          <div>
            <div className="calc-tool-badges">
              <StatusChip>{tool.categoryLabel}</StatusChip>
              <span className="calc-tool-code">{tool.code}</span>
            </div>
            <h2 ref={headingRef} tabIndex={-1}>
              {tool.title}
            </h2>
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
                <div className="calc-compute-grid">
                  {tool.inputMode === "wbc_counter" ? (
                    <WbcCounterInputPanel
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
                  ) : (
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
                  )}
                  <CalculatorOutputPanel result={result} emptyDescription={incompleteMessage} />
                </div>
              </div>
            ),
          },
          ...(tool.id === "pediatric_cbc"
            ? [
                {
                  id: "quick_import",
                  label: "Hızlı Aktar",
                  content: (
                    <CbcQuickImportPanel
                      key={importResetKey}
                      cloudCbcImportEnabled={cloudCbcImportEnabled}
                      onApply={handleApplyCbcImport}
                    />
                  ),
                },
              ]
            : tool.id === "blood_gas_analysis"
              ? [
                  {
                    id: "quick_import",
                    label: "Hızlı Aktar",
                    content: (
                      <BloodGasQuickImportPanel
                        key={importResetKey}
                        cloudBloodGasImportEnabled={cloudBloodGasImportEnabled}
                        onApply={handleApplyBloodGasImport}
                      />
                    ),
                  },
                ]
              : []),
          {
            id: "reference",
            label: note ? (
              <span className="calc-tab-label-badge">
                Referans <span className="calc-tab-pill">Kurum notu</span>
              </span>
            ) : (
              "Referans"
            ),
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
