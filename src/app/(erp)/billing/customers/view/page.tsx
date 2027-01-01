import { Suspense } from "react";
import type { Metadata } from "next";
import { CustomerView } from "@/components/billing/workspace";
import { LoadingRows } from "@/components/shared/states";

export const metadata: Metadata = { title: "Customer Outstanding" };

export default function Page() {
  return (
    <Suspense fallback={<LoadingRows rows={8} />}>
      <CustomerView />
    </Suspense>
  );
}
