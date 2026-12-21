"use client";

import { useEffect, useState } from "react";
import { audienceLabel, distinctLabels, materialAudienceOf } from "@shared/materials";
import { Alert } from "@/components/ui/Alert";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { EmptyState } from "@/components/ui/EmptyState";
import { Field } from "@/components/ui/Field";
import { StatusChip } from "@/components/ui/StatusChip";
import type { ClinicMemberSession } from "@/lib/auth/types";
import { trackPageView } from "@/lib/firebase/analytics";
import { FILE_TYPE_LABEL, type MaterialView } from "@/lib/materials/admin";
import {
  AUDIENCE_OPTIONS,
  filterMaterials,
  parseYearFilter,
  MATERIAL_PARAM,
  useMyProgress,
  usePublishedMaterials,
  type YearFilter,
} from "@/lib/materials/doctor";
import { MaterialViewer } from "./MaterialViewer";

/**
 * Hekim materyal listesi (F6.3). Varsayılan süzgeç hekimin kendi kıdemi; Uzm. Dr. için "Uzman" (D26); Doç./Prof.
 * için tümü. Etiket süzgeci yayındaki materyallerin etiketlerinden (D25). Arama (F15.1) admin aramasıyla aynı
 * mantık: başlık, açıklama ve etikette, Türkçe harf duyarsız, diğer süzgeçlerle birlikte. Her kartta kendi okuma
 * durumu. Görüntüleyici aynı sayfada açılır.
 */
export function DoctorMaterials({ session }: { session: ClinicMemberSession }) {
  const materials = usePublishedMaterials();
  const mine = materialAudienceOf(session);
  const [year, setYear] = useState<YearFilter>(mine ?? "all");
  const [label, setLabel] = useState("all");
  const [search, setSearch] = useState("");
  const [openId, setOpenId] = useState<string | null>(null);
  const labels = distinctLabels(materials.data ?? []);
  const all = materials.data ?? [];
  const list = filterMaterials(all, { year, label, search });
  const defaultYear: YearFilter = mine ?? "all";
  const searching = search.trim() !== "";
  const changed = searching || label !== "all" || year !== defaultYear;
  function clearFilter() {
    setSearch("");
    setLabel("all");
    setYear(defaultYear);
  }
  const open = (materials.data ?? []).find((m) => m.id === openId) ?? null;

  // Ana sayfadan gelen bağlantı (`?materyal=<id>`): materyal yüklenince açılır; kapatınca parametre silinir.
  useEffect(() => {
    const id = new URLSearchParams(window.location.search).get(MATERIAL_PARAM);
    if (id) setOpenId(id);
  }, []);

  function close() {
    setOpenId(null);
    const url = new URL(window.location.href);
    if (url.searchParams.has(MATERIAL_PARAM)) {
      url.searchParams.delete(MATERIAL_PARAM);
      window.history.replaceState(window.history.state, "", url);
    }
  }

  if (open) return <OpenMaterial material={open} session={session} onClose={close} />;
  if (openId && materials.status === "ready" && !open) {
    return (
      <div className="attendance-admin">
        <Alert tone="warning">Bu materyal artık yayında değil.</Alert>
        <div className="ui-actions">
          <Button variant="secondary" onClick={close}>
            Materyallere dön
          </Button>
        </div>
      </div>
    );
  }

  return (
    <div className="attendance-admin">
      <Card title="Süzgeç">
        <div className="report-filter" role="search" aria-label="Materyal süzgeci">
          <Field label="Ara" hint="Başlık, açıklama veya etiket.">
            {(p) => (
              <input
                {...p}
                type="search"
                className="form-input"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
              />
            )}
          </Field>
          <Field label="Kıdem">
            {(p) => (
              <select
                {...p}
                className="form-select"
                value={String(year)}
                onChange={(e) => setYear(parseYearFilter(e.target.value))}
              >
                <option value="all">Bütün kıdemler</option>
                {AUDIENCE_OPTIONS.map((o) => (
                  <option key={o.value} value={o.value}>
                    {o.label}
                    {o.value === mine ? " (benim)" : ""}
                  </option>
                ))}
              </select>
            )}
          </Field>
          <Field label="Etiket">
            {(p) => (
              <select {...p} className="form-select" value={label} onChange={(e) => setLabel(e.target.value)}>
                <option value="all">Bütün etiketler</option>
                {labels.map((l) => (
                  <option key={l.key} value={l.key}>
                    {l.label}
                  </option>
                ))}
              </select>
            )}
          </Field>
        </div>
        {materials.status === "ready" && all.length > 0 && (
          <div className="ui-actions">
            <p className="page-header-subtitle" aria-live="polite" data-testid="material-filter-count">
              {list.length === all.length
                ? `${all.length} materyal`
                : `${list.length} / ${all.length} materyal gösteriliyor`}
            </p>
            {changed && (
              <Button variant="secondary" size="sm" onClick={clearFilter}>
                Süzgeci temizle
              </Button>
            )}
          </div>
        )}
      </Card>

      {materials.error && <Alert tone="critical">{materials.error}</Alert>}
      {materials.status === "loading" && <p className="page-header-subtitle">Materyaller yükleniyor…</p>}
      {materials.status === "ready" && list.length === 0 && (
        <Card title="Materyal">
          <EmptyState
            title={searching ? `"${search.trim()}" için materyal yok` : "Bu süzgeçle materyal yok"}
            description={
              all.length === 0
                ? "Henüz yayında materyal yok."
                : searching
                  ? "Farklı bir kelime deneyin ya da süzgeci temizleyin."
                  : year === "all"
                    ? "Etiket süzgecini 'Bütün etiketler' yapın."
                    : "Kıdem süzgecini 'Bütün kıdemler' yapın."
            }
          />
        </Card>
      )}
      <ul className="material-grid" aria-label="Materyaller">
        {list.map((m) => (
          <li key={m.id}>
            <MaterialCard material={m} uid={session.uid} onOpen={() => setOpenId(m.id)} />
          </li>
        ))}
      </ul>
    </div>
  );
}

function MaterialCard({ material, uid, onOpen }: { material: MaterialView; uid: string; onOpen: () => void }) {
  const progress = useMyProgress(material.id, uid);
  const p = progress.data;
  return (
    <article className="material-card" aria-labelledby={`material-${material.id}`}>
      <div className="ui-actions">
        {material.labels.map((l) => (
          <StatusChip key={l}>{l}</StatusChip>
        ))}
        {material.isMandatory && <StatusChip tone="info">Zorunlu</StatusChip>}
      </div>
      <h2 id={`material-${material.id}`} className="material-title">
        {material.title}
      </h2>
      {material.description && <p className="page-header-subtitle">{material.description}</p>}
      <p className="page-header-subtitle">
        {FILE_TYPE_LABEL[material.fileType]} · Hedef: {audienceLabel(material)}
      </p>
      <div className="material-card-footer">
        <StatusChip tone={p?.completed ? "success" : p && p.secondsSpent > 0 ? "warning" : undefined}>
          {p?.completed ? "Tamamlandı" : p && p.secondsSpent > 0 ? "Okumaya başladınız" : "Okunmadı"}
        </StatusChip>
        <Button size="sm" onClick={onOpen} aria-label={`${material.title}: aç`}>
          Aç
        </Button>
      </div>
    </article>
  );
}

function OpenMaterial({
  material,
  session,
  onClose,
}: {
  material: MaterialView;
  session: ClinicMemberSession;
  onClose: () => void;
}) {
  const progress = useMyProgress(material.id, session.uid);
  useEffect(() => {
    trackPageView("/materials/viewer", { content_type: material.fileType });
  }, [material.id, material.fileType]);
  if (progress.status === "loading") return <p className="page-header-subtitle">Materyal açılıyor…</p>;
  if (progress.status === "error") return <Alert tone="critical">{progress.error}</Alert>;
  // Kaydedilmiş ilerleme yalnızca açılışta okunur (kendi yazdıklarımız görüntüleyiciyi yeniden başlatmasın).
  return <MaterialViewer material={material} session={session} saved={progress.data} onClose={onClose} />;
}
