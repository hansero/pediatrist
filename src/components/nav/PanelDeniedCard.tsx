"use client";

import Link from "next/link";
import { Card } from "@/components/ui/Card";
import { EmptyState } from "@/components/ui/EmptyState";
import { PageHeader } from "@/components/ui/PageHeader";

/**
 * Üyenin erişim yetkisi olmayan klinik modül sayfalarında gösterilen kapı kartı (D31, F17).
 * Hiçbir Firestore dinleyicisi açılmadan dürüstçe yetki durumunu bildirir ve Genel Bakış'a yönlendirir.
 */
export function PanelDeniedCard({
  pageTitle,
  heading,
  description,
}: {
  pageTitle: string;
  heading: string;
  description: string;
}) {
  return (
    <>
      <PageHeader title={pageTitle} />
      <Card title={pageTitle}>
        <EmptyState
          title={heading}
          description={description}
          action={
            <Link href="/dashboard" className="btn btn-secondary">
              Genel Bakış&apos;a dön
            </Link>
          }
        />
      </Card>
    </>
  );
}
