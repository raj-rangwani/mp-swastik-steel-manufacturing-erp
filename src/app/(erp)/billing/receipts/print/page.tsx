import { Suspense } from "react";
import type { Metadata } from "next";
import { ReceiptPrint } from "@/components/billing/documents";
import { LoadingRows } from "@/components/shared/states";

export const metadata: Metadata = { title: "Payment Receipt" };

export default function Page() {
  return (
    <Suspense fallback={<LoadingRows rows={8} />}>
      <ReceiptPrint />
    </Suspense>
  );
}
