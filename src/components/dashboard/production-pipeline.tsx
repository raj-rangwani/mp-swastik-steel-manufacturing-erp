import { ChevronRight } from "lucide-react";
import { EmptyState } from "@/components/shared/states";
import { formatNumber } from "@/lib/format";
import { cn } from "@/lib/utils";
import type { ProductionOverview, ProductionStageSummary } from "@/types/dashboard";

/** Units that have cleared the previous stage and are waiting at this one. */
function queueAt(stages: ProductionStageSummary[], index: number) {
  const arrived = index === 0 ? stages[0].total : stages[index - 1].completed;
  return Math.max(arrived - stages[index].completed, 0);
}

export function ProductionPipeline({ overview }: { overview: ProductionOverview }) {
  if (overview.activeOrders === 0) return <EmptyState message="No active production orders." />;

  const { stages } = overview;
  const queues = stages.map((_, index) => queueAt(stages, index));
  const largestQueue = Math.max(...queues);

  return (
    <div>
      <ol className="grid gap-2.5 sm:grid-cols-2 md:grid-cols-4 xl:grid-cols-8">
        {stages.map((stage, index) => {
          const bottleneck = largestQueue > 0 && queues[index] === largestQueue;
          return (
            <li
              key={stage.id}
              className={cn(
                "relative rounded-xl border p-2.5 transition-all duration-200 hover:-translate-y-0.5 hover:shadow-lift",
                bottleneck ? "border-amber/60 bg-amber/5" : "border-line bg-white",
              )}
            >
              {index < stages.length - 1 && (
                <ChevronRight
                  aria-hidden
                  className="absolute -right-3 top-3.5 z-10 hidden size-3.5 text-steel-light xl:block"
                />
              )}
              <div className="flex flex-col items-start gap-1.5">
                <span className="grid size-6 shrink-0 place-items-center rounded-md bg-graphite text-[11px] font-semibold text-white">
                  {index + 1}
                </span>
                <h3 className="whitespace-nowrap text-[12.5px] font-semibold">{stage.name}</h3>
              </div>

              <p className="mt-3 text-2xl font-semibold leading-none tracking-tight tabular-nums text-charcoal">
                {stage.progressPercent}
                <span className="ml-0.5 text-sm font-medium text-muted">%</span>
              </p>
              <div
                role="progressbar"
                aria-label={`${stage.name} progress`}
                aria-valuenow={stage.progressPercent}
                aria-valuemin={0}
                aria-valuemax={100}
                className="mt-2 h-1.5 overflow-hidden rounded-full bg-line"
              >
                <div
                  className="h-full origin-left animate-grow rounded-full bg-linear-to-r from-copper to-copper-light transition-[width] duration-500"
                  style={{ width: `${stage.progressPercent}%`, animationDelay: `${index * 50}ms` }}
                />
              </div>

              <dl className="mt-3 space-y-1 text-xs tabular-nums">
                <div className="flex justify-between">
                  <dt className="text-muted">Completed</dt>
                  <dd className="font-semibold text-success">{formatNumber(stage.completed)}</dd>
                </div>
                <div className="flex justify-between">
                  <dt className="text-muted">Pending</dt>
                  <dd className="font-semibold text-copper-dark">{formatNumber(stage.pending)}</dd>
                </div>
                <div className="flex justify-between border-t border-line pt-1">
                  <dt className="text-muted">Total</dt>
                  <dd className="font-semibold">{formatNumber(stage.total)}</dd>
                </div>
              </dl>

              <p
                className={cn(
                  "mt-2 rounded-md px-1.5 py-1 text-center text-[11px] font-medium tabular-nums",
                  bottleneck ? "bg-amber/15 text-[#945200]" : "bg-canvas text-muted",
                )}
              >
                {formatNumber(queues[index])} waiting
              </p>
            </li>
          );
        })}
      </ol>
      <p className="mt-3 text-xs text-muted">
        &ldquo;Waiting&rdquo; counts units that have cleared the previous stage but not this one. The highlighted stage
        has the largest queue.
      </p>
    </div>
  );
}
