import { Suspense } from "react";
import type { Metadata } from "next";
import { InvoiceForm } from "@/components/billing/invoice-form";
import { LoadingRows } from "@/components/shared/states";

export const metadata: Metadata = { title: "Sales Invoice" };

export default function Page() {
  return (
    <Suspense fallback={<LoadingRows rows={8} />}>
      <InvoiceForm />
    </Suspense>
  );
}
