import { Suspense } from "react";
import type { Metadata } from "next";
import { EwayView } from "@/components/billing/compliance";
import { LoadingRows } from "@/components/shared/states";

export const metadata: Metadata = { title: "E-Way Bill" };

export default function Page() {
  return (
    <Suspense fallback={<LoadingRows rows={8} />}>
      <EwayView />
    </Suspense>
  );
}
