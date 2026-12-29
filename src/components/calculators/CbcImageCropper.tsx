"use client";

import type { PreparedCloudImage } from "@/lib/pediatrics/parsers/labLocalExtractor";
import { LabImageCropper } from "./LabImageCropper";

export interface CbcImageCropperProps {
  imageUrl: string;
  fileName: string;
  submitting: boolean;
  onConfirmRead: (prepared: PreparedCloudImage) => Promise<void>;
  onCancel: () => void;
}

/** GEN-03 Tam Kan Sayımı (CBC) kırpma/karartma ekranı — ortak `LabImageCropper` sarmalayıcısı. */
export function CbcImageCropper(props: CbcImageCropperProps) {
  return (
    <LabImageCropper
      {...props}
      enableRotate
      description="Yatay çekildiyse önce 90° döndürün; yalnızca hemogram değer tablosunu çerçeve içine alın, hasta adı, TCKN, protokol no, barkod ve tarihi dışarıda bırakın veya siyah kutuyla karartın."
      imageAlt="Kırpılacak tam kan sayımı görseli"
    />
  );
}
