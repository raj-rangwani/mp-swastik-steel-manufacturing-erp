import { Suspense } from "react";
import type { Metadata } from "next";
import { WorkOrderDetail } from "@/components/manufacturing/work-order-view";
import { LoadingRows } from "@/components/shared/states";

export const metadata: Metadata = { title: "Work Order" };

export default function Page() {
  return (
    <Suspense fallback={<LoadingRows rows={8} />}>
      <WorkOrderDetail />
    </Suspense>
  );
}
