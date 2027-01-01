import { Suspense } from "react";
import type { Metadata } from "next";
import { QuotationEditor } from "@/components/sales/editor";
import { LoadingRows } from "@/components/shared/states";

export const metadata: Metadata = { title: "Edit Quotation" };

export default function Page() {
  return (
    <Suspense fallback={<LoadingRows rows={8} />}>
      <QuotationEditor />
    </Suspense>
  );
}
