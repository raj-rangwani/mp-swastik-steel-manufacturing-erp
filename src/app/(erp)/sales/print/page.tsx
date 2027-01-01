import { Suspense } from "react";
import type { Metadata } from "next";
import { SalesDocument } from "@/components/sales/sales-print";
import { LoadingRows } from "@/components/shared/states";

export const metadata: Metadata = { title: "Print" };

export default function Page() {
  return (
    <Suspense fallback={<LoadingRows rows={8} />}>
      <SalesDocument />
    </Suspense>
  );
}
