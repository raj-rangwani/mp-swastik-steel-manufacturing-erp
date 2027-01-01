import { Suspense } from "react";
import type { Metadata } from "next";
import { DeliveryChallan } from "@/components/dispatch/challan";
import { LoadingRows } from "@/components/shared/states";

export const metadata: Metadata = { title: "Delivery Challan" };

export default function Page() {
  return (
    <Suspense fallback={<LoadingRows rows={8} />}>
      <DeliveryChallan />
    </Suspense>
  );
}
