import { Suspense } from "react";
import type { Metadata } from "next";
import { QualityDocument } from "@/components/manufacturing/quality-print";
import { LoadingRows } from "@/components/shared/states";

export const metadata: Metadata = { title: "Quality Document" };

export default function Page() {
  return (
    <Suspense fallback={<LoadingRows rows={8} />}>
      <QualityDocument />
    </Suspense>
  );
}
