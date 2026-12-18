"use client";

import { hasPanelAccess, PANEL_DENIED_MESSAGES } from "@shared/constants";
import { MaterialsAdmin } from "@/components/materials/admin/MaterialsAdmin";
import { DoctorMaterials } from "@/components/materials/viewer/DoctorMaterials";
import { PanelDeniedCard } from "@/components/nav/PanelDeniedCard";
import { PageHeader } from "@/components/ui/PageHeader";
import { useClinicSession } from "@/lib/auth/ClinicSessionContext";

/**
 * Materyaller (/materials). Eğitim sorumlusu: materyal yönetimi (F6.2). Hekim: yayındaki materyaller ve
 * filigranlı görüntüleme, okuma ilerlemesi (F6.3). Bütün veri Firestore/Storage'dan; yazmalar callable'larda
 * (hekimin kendi ilerlemesi hariç: kurallar şemasını denetler). Panel erişimi kapalıysa dinleyici açılmaz (D31).
 */
export default function MaterialsPage() {
  const { session } = useClinicSession();
  if (!session) return null;
  const isAdmin = session.role === "admin";
  if (!isAdmin && !hasPanelAccess(session, "materials")) {
    return (
      <PanelDeniedCard
        pageTitle="Eğitim materyalleri"
        heading={PANEL_DENIED_MESSAGES.materials}
        description="Erişim ihtiyacınız varsa Eğitim Sorumlusu ile iletişime geçebilirsiniz."
      />
    );
  }
  return (
    <>
      <PageHeader
        title={isAdmin ? "Materyal yönetimi" : "Eğitim materyalleri"}
        description={
          isAdmin
            ? "PDF, video veya görsel yükleyin; hedef kıdemi seçin, okunma durumunu izleyin."
            : "Kıdeminize yönelik materyaller. Görüntüleme filigranlıdır; okuma ilerlemeniz kaydedilir."
        }
      />
      {isAdmin ? <MaterialsAdmin /> : <DoctorMaterials session={session} />}
    </>
  );
}
