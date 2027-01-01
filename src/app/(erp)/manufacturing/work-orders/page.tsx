import { Suspense } from "react";
import type { Metadata } from "next";
import { WorkOrderList } from "@/components/manufacturing/work-orders";
import { LoadingRows } from "@/components/shared/states";

export const metadata: Metadata = { title: "Work Orders" };

export default function Page() {
  return (
    <Suspense fallback={<LoadingRows rows={8} />}>
      <WorkOrderList />
    </Suspense>
  );
}
