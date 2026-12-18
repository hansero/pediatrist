"use client";

import { CalculatorsWorkspace } from "@/components/calculators/CalculatorsWorkspace";
import { PageHeader } from "@/components/ui/PageHeader";
import { useClinicSession } from "@/lib/auth/ClinicSessionContext";

/** Pediatri hesaplayıcıları (F16.3, D30): 9 doğrulanmış atomik klinik araç, referanslar ve kurum protokol notları. */
export default function CalculatorsPage() {
  const { session } = useClinicSession();
  if (!session) return null;
  return (
    <>
      <PageHeader
        title="Pediatri hesaplayıcıları"
        description="Doğrulanmış pediatrik klinik hesaplayıcılar, referanslar ve kurum protokol notları."
      />
      <CalculatorsWorkspace isAdmin={session.role === "admin"} favoriteIds={session.favoriteCalculators} />
    </>
  );
}
