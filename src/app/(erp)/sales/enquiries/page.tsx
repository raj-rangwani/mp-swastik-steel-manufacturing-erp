import { Suspense } from "react";
import type { Metadata } from "next";
import { Enquiries } from "@/components/sales/enquiries";
import { LoadingRows } from "@/components/shared/states";

export const metadata: Metadata = { title: "Enquiries" };

export default function Page() {
  return (
    <Suspense fallback={<LoadingRows rows={8} />}>
      <Enquiries />
    </Suspense>
  );
}
