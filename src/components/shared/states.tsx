import { AlertTriangle, Inbox, RotateCw } from "lucide-react";
import { Button } from "@/components/ui/button";
import type { ApiState } from "@/hooks/use-api";
import { cn } from "@/lib/utils";

export function Skeleton({ className }: { className?: string }) {
  return <div className={cn("animate-pulse rounded bg-line/70", className)} />;
}

export function LoadingRows({ rows = 6 }: { rows?: number }) {
  return (
    <div role="status" aria-label="Loading" className="space-y-3">
      {Array.from({ length: rows }, (_, index) => (
        <Skeleton key={index} className="h-7 w-full" />
      ))}
    </div>
  );
}

export function ErrorState({ message, onRetry }: { message: string; onRetry: () => void }) {
  return (
    <div role="alert" className="flex flex-col items-center gap-2 py-8 text-center">
      <AlertTriangle className="size-5 text-critical" />
      <p className="text-sm font-medium">Could not load this section</p>
      <p className="max-w-sm text-[13px] text-steel">{message}</p>
      <Button variant="outline" size="sm" onClick={onRetry}>
        <RotateCw /> Try again
      </Button>
    </div>
  );
}

export function EmptyState({ message }: { message: string }) {
  return (
    <div className="flex flex-col items-center gap-2 py-8 text-center text-steel">
      <Inbox className="size-5" />
      <p className="text-[13px]">{message}</p>
    </div>
  );
}

/** Chooses between loading, error and content for one API request. */
export function ApiContent<T>({
  state,
  loading = <LoadingRows />,
  children,
}: {
  state: ApiState<T>;
  loading?: React.ReactNode;
  children: (data: T) => React.ReactNode;
}) {
  if (state.error) return <ErrorState message={state.error} onRetry={state.retry} />;
  if (state.data === undefined) return loading;
  return (
    <div aria-busy={state.isLoading} className={cn("h-full transition-opacity", state.isLoading && "opacity-60")}>
      {children(state.data)}
    </div>
  );
}
