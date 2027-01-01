import { Suspense } from "react";
import type { Metadata } from "next";
import { InvoicePrint } from "@/components/billing/documents";
import { LoadingRows } from "@/components/shared/states";

export const metadata: Metadata = { title: "Tax Invoice" };

export default function Page() {
  return (
    <Suspense fallback={<LoadingRows rows={8} />}>
      <InvoicePrint />
    </Suspense>
  );
}
