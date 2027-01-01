import { Suspense } from "react";
import type { Metadata } from "next";
import { DispatchForm } from "@/components/dispatch/form";
import { LoadingRows } from "@/components/shared/states";

export const metadata: Metadata = { title: "Create Dispatch" };

export default function Page() {
  return (
    <Suspense fallback={<LoadingRows rows={8} />}>
      <DispatchForm />
    </Suspense>
  );
}
