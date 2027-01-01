import { Suspense } from "react";
import type { Metadata } from "next";
import { DispatchView } from "@/components/dispatch/view";
import { LoadingRows } from "@/components/shared/states";

export const metadata: Metadata = { title: "Dispatch" };

export default function Page() {
  return (
    <Suspense fallback={<LoadingRows rows={8} />}>
      <DispatchView />
    </Suspense>
  );
}
