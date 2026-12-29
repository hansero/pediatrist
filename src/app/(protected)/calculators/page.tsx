"use client";

import { hasPanelAccess, PANEL_DENIED_MESSAGES } from "@shared/constants";
import { CalculatorsWorkspace } from "@/components/calculators/CalculatorsWorkspace";
import { PanelDeniedCard } from "@/components/nav/PanelDeniedCard";
import { PageHeader } from "@/components/ui/PageHeader";
import { useClinicSession } from "@/lib/auth/ClinicSessionContext";

/** Pediatri hesaplayıcıları (F16.3, D30; D31 panel kapısı): 18 doğrulanmış atomik klinik araç. */
export default function CalculatorsPage() {
  const { session } = useClinicSession();
  if (!session) return null;
  const isAdmin = session.role === "admin";
  if (!isAdmin && !hasPanelAccess(session, "calculators")) {
    return (
      <PanelDeniedCard
        pageTitle="Pediatri hesaplayıcıları"
        heading={PANEL_DENIED_MESSAGES.calculators}
        description="Erişim ihtiyacınız varsa Eğitim Sorumlusu ile iletişime geçebilirsiniz."
      />
    );
  }
  return (
    <>
      <PageHeader
        title="Pediatri hesaplayıcıları"
        description="Doğrulanmış pediatrik klinik hesaplayıcılar, referanslar ve kurum protokol notları."
      />
      <CalculatorsWorkspace
        isAdmin={isAdmin}
        favoriteIds={session.favoriteCalculators}
        cloudCbcImportEnabled={session.cloudCbcImportEnabled}
        cloudBloodGasImportEnabled={session.cloudBloodGasImportEnabled}
      />
    </>
  );
}
