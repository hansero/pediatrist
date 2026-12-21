"use client";

import { AdminAttendance } from "@/components/attendance/admin/AdminAttendance";
import { AttendanceHistory } from "@/components/attendance/AttendanceHistory";
import { DoctorCheckIn } from "@/components/attendance/DoctorCheckIn";
import { PanelDeniedCard } from "@/components/nav/PanelDeniedCard";
import { PageHeader } from "@/components/ui/PageHeader";
import {
  ATTENDANCE_INELIGIBLE_MESSAGE,
  defaultPanelAccess,
  isAttendanceEligible,
  PANEL_DENIED_MESSAGES,
} from "@shared/constants";
import { useClinicSession } from "@/lib/auth/ClinicSessionContext";

/** Ders yoklaması (F4.3; D31 dinamik panel erişimi): eğitim sorumlusu dersi yönetir, yetkili hekim kodla katılır. */
export default function AttendancePage() {
  const { session } = useClinicSession();
  if (!session) return null;
  const isAdmin = session.role === "admin";
  if (!isAdmin && !isAttendanceEligible(session)) {
    // D24 + D31: varsayılan olarak yalnızca 1.–4. yıl asistanlar yoklama verir; yönetici üye bazında değiştirebilir.
    const defaultOpen = defaultPanelAccess(session).attendance;
    return (
      <PanelDeniedCard
        pageTitle="Ders yoklaması"
        heading={defaultOpen ? PANEL_DENIED_MESSAGES.attendance : ATTENDANCE_INELIGIBLE_MESSAGE}
        description={
          defaultOpen
            ? "Yoklama paneline erişiminiz Eğitim Sorumlusu tarafından kapatılmıştır."
            : "Uzman ve öğretim üyesi hesaplarında varsayılan olarak yoklama verilmez; gerekirse Eğitim Sorumlusu bu yetkiyi açabilir."
        }
      />
    );
  }
  return (
    <>
      <PageHeader
        title="Ders yoklaması"
        description={
          isAdmin
            ? "Dersi başlatın, projektör ekranını yansıtın ve katılımı canlı izleyin."
            : "Açık derse projektördeki kodu girerek katılın."
        }
      />
      {isAdmin ? (
        <AdminAttendance session={session} />
      ) : (
        <div className="attendance-admin">
          <DoctorCheckIn session={session} />
          <AttendanceHistory uid={session.uid} />
        </div>
      )}
    </>
  );
}
