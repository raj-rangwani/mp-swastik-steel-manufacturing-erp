import { Suspense } from "react";
import type { Metadata } from "next";
import { InvoiceView } from "@/components/billing/invoice-view";
import { LoadingRows } from "@/components/shared/states";

export const metadata: Metadata = { title: "Invoice" };

export default function Page() {
  return (
    <Suspense fallback={<LoadingRows rows={8} />}>
      <InvoiceView />
    </Suspense>
  );
}
