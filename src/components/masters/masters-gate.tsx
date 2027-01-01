"use client";

import { TriangleAlert } from "lucide-react";
import { ErrorState, Skeleton } from "@/components/shared/states";
import { Card } from "@/components/ui/card";
import { loadMasters, useMasters } from "@/masters/store";
import type { MasterData } from "@/types/masters";

/** Renders its children once master data has been read from the browser. */
export function MastersGate({ children }: { children: (data: MasterData) => React.ReactNode }) {
  const state = useMasters();

  if (state.status === "loading") {
    return (
      <div role="status" aria-label="Loading master data" className="space-y-4">
        <Skeleton className="h-16 w-full max-w-md" />
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
          {[0, 1, 2, 3].map((key) => (
            <Skeleton key={key} className="h-20" />
          ))}
        </div>
        <Skeleton className="h-96" />
      </div>
    );
  }
  if (state.status === "error") {
    return (
      <Card className="p-6">
        <ErrorState message={state.message} onRetry={() => void loadMasters()} />
      </Card>
    );
  }
  return (
    <>
      {state.notice && (
        <p role="alert" className="mb-4 flex items-start gap-2 rounded-xl border border-amber/45 bg-amber/10 px-4 py-2.5 text-[13px]">
          <TriangleAlert className="mt-0.5 size-4 shrink-0 text-amber" />
          {state.notice}
        </p>
      )}
      {children(state.data)}
    </>
  );
}
