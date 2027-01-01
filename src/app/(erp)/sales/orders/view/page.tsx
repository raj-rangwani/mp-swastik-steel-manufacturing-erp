import { Suspense } from "react";
import type { Metadata } from "next";
import { SalesOrderView } from "@/components/sales/orders";
import { LoadingRows } from "@/components/shared/states";

export const metadata: Metadata = { title: "Sales Order" };

export default function Page() {
  return (
    <Suspense fallback={<LoadingRows rows={8} />}>
      <SalesOrderView />
    </Suspense>
  );
}
