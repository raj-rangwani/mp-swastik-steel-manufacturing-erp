import { Suspense } from "react";
import type { Metadata } from "next";
import { QuotationView } from "@/components/sales/quotations";
import { LoadingRows } from "@/components/shared/states";

export const metadata: Metadata = { title: "Quotation" };

export default function Page() {
  return (
    <Suspense fallback={<LoadingRows rows={8} />}>
      <QuotationView />
    </Suspense>
  );
}
