import { Suspense } from "react";
import type { Metadata } from "next";
import { StatementPrint } from "@/components/billing/documents";
import { LoadingRows } from "@/components/shared/states";

export const metadata: Metadata = { title: "Outstanding Statement" };

export default function Page() {
  return (
    <Suspense fallback={<LoadingRows rows={8} />}>
      <StatementPrint />
    </Suspense>
  );
}
