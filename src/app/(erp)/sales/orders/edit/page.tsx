import { Suspense } from "react";
import type { Metadata } from "next";
import { SalesOrderEditor } from "@/components/sales/editor";
import { LoadingRows } from "@/components/shared/states";

export const metadata: Metadata = { title: "Edit Sales Order" };

export default function Page() {
  return (
    <Suspense fallback={<LoadingRows rows={8} />}>
      <SalesOrderEditor />
    </Suspense>
  );
}
