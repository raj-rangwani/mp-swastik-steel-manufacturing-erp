import { Suspense } from "react";
import type { Metadata } from "next";
import { BomAndRouting } from "@/components/manufacturing/bom-routing";
import { LoadingRows } from "@/components/shared/states";

export const metadata: Metadata = { title: "BOM & Routing" };

export default function Page() {
  return (
    <Suspense fallback={<LoadingRows rows={8} />}>
      <BomAndRouting />
    </Suspense>
  );
}
