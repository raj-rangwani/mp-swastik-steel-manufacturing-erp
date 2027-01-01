"use client";

import { May } from "@/components/access/allowed";
import Link from "next/link";
import { useEffect, useState } from "react";
import {
  Activity as ActivityIcon,
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  ClipboardCheck,
  ClipboardList,
  Columns3,
  Factory,
  Hammer,
  Layers,
  ListChecks,
  Package,
  Plus,
  RefreshCcw,
  Route,
  Sparkles,
  XCircle,
  type LucideIcon,
} from "lucide-react";
import { ConfirmDialog, type Confirmation } from "@/components/masters/confirm-dialog";
import { RecentActivity } from "@/components/dashboard/recent-activity";
import { ErpGate, Grid, num, type Erp } from "@/components/ops/kit";
import { SectionCard } from "@/components/shared/section-card";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { useReducedMotion } from "@/hooks/use-reduced-motion";
import { cn } from "@/lib/utils";
import { finishedSummary } from "@/operations/finished-goods";
import { qcPosition } from "@/operations/manufacturing";
import {
  manufacturingActivity,
  manufacturingSummary,
  orderViews,
  shortages,
  stages,
} from "@/operations/manufacturing-selectors";
import { addExampleRecords } from "@/operations/manufacturing-templates";
import { MyMaterialRequestsSection } from "@/components/ops/my-requests-section";
import { RequestMaterialModal } from "@/components/ops/request-material-modal";
import { openRework, reworkLeft } from "@/operations/quality";
import { run } from "@/operations/store";
import { BASE, ManufacturingHeader, SectionEmpty, todayDate } from "./common";
import { ChecklistDrawer, InspectButton, qualityPath, ReworkActions } from "./quality";
import { StagePipeline } from "./stage-pipeline";
import { RequisitionButton } from "./work-order-view";
import { WorkOrderDrawer } from "./work-orders";

/** Smooth React animated counter (respects prefers-reduced-motion). */
function AnimatedCounter({ value }: { value: number }) {
  const reduced = useReducedMotion();
  const [displayed, setDisplayed] = useState(reduced ? value : 0);

  useEffect(() => {
    if (reduced) {
      return;
    }
    let frame = 0;
    const duration = 520;
    const start = performance.now();
    const tick = (now: number) => {
      const progress = Math.min((now - start) / duration, 1);
      const eased = 1 - Math.pow(1 - progress, 3);
      setDisplayed(Math.round(value * eased));
      if (progress < 1) frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [value, reduced]);

  return <>{num(reduced ? value : displayed)}</>;
}

type MetricTone = "copper" | "steel" | "success" | "amber" | "critical";

const TONE_STYLES: Record<
  MetricTone,
  { bar: string; wash: string; icon: string; hover: string; valueText: string; dot: string }
> = {
  copper: {
    bar: "from-copper to-copper-light",
    wash: "from-copper/[0.07]",
    icon: "bg-linear-to-br from-copper/18 to-copper/6 text-copper-dark ring-1 ring-copper/20",
    hover: "hover:border-copper-light/70 hover:shadow-[0_14px_28px_-14px_rgb(196_116_63_/_0.45)]",
    valueText: "text-charcoal",
    dot: "bg-copper",
  },
  steel: {
    bar: "from-blue-700 to-sky-400",
    wash: "from-blue-600/[0.08]",
    icon: "bg-linear-to-br from-blue-600/18 to-blue-600/6 text-blue-700 ring-1 ring-blue-600/25",
    hover: "hover:border-blue-400/70 hover:shadow-[0_14px_26px_-14px_rgb(37_99_235_/_0.45)]",
    valueText: "text-charcoal",
    dot: "bg-blue-600",
  },
  success: {
    bar: "from-success to-[#34d399]",
    wash: "from-success/[0.07]",
    icon: "bg-linear-to-br from-success/18 to-success/6 text-[#047857] ring-1 ring-success/25",
    hover: "hover:border-success/55 hover:shadow-success",
    valueText: "text-[#047857]",
    dot: "bg-success",
  },
  amber: {
    bar: "from-amber to-[#fbbf24]",
    wash: "from-amber/[0.08]",
    icon: "bg-linear-to-br from-amber/20 to-amber/6 text-[#a35a00] ring-1 ring-amber/25",
    hover: "hover:border-amber/60 hover:shadow-amber",
    valueText: "text-[#a35a00]",
    dot: "bg-amber",
  },
  critical: {
    bar: "from-critical to-[#f87171]",
    wash: "from-critical/[0.08]",
    icon: "bg-linear-to-br from-critical/20 to-critical/6 text-critical-dark ring-1 ring-critical/25",
    hover: "hover:border-critical/60 hover:shadow-critical",
    valueText: "text-critical-dark",
    dot: "bg-critical",
  },
};

interface MetricSpec {
  label: string;
  value: number;
  hint: string;
  icon: LucideIcon;
  tone: MetricTone;
  href?: string;
  pulse?: boolean;
}

function MetricGrid({ items, cols }: { items: MetricSpec[]; cols: 4 | 5 }) {
  return (
    <dl className={cn("grid gap-3 sm:grid-cols-2", cols === 4 ? "xl:grid-cols-4" : "lg:grid-cols-3 xl:grid-cols-5")}>
      {items.map((item, index) => {
        const style = TONE_STYLES[item.tone];
        const Icon = item.icon;
        const card = (
          <Card
            style={{ animationDelay: `${index * 55}ms` }}
            className={cn(
              "group relative h-full animate-rise overflow-hidden bg-linear-to-br to-white px-4 py-4 transition-all duration-200 hover:-translate-y-1 active:translate-y-0",
              style.wash,
              style.hover,
              item.href && "cursor-pointer",
            )}
          >
            <span
              className={cn(
                "absolute inset-x-0 top-0 h-[3px] bg-linear-to-r opacity-85 transition-opacity group-hover:opacity-100",
                style.bar,
              )}
            />
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0">
                <dt className="flex items-center gap-1.5 text-xs font-medium text-muted">
                  <span className="truncate">{item.label}</span>
                  {item.pulse && (
                    <span className={cn("size-1.5 shrink-0 animate-pulse-soft rounded-full", style.dot)} />
                  )}
                </dt>
                <dd className={cn("mt-1.5 text-[1.75rem] font-bold leading-none tabular-nums tracking-tight", style.valueText)}>
                  <AnimatedCounter value={item.value} />
                </dd>
              </div>
              <span
                className={cn(
                  "grid size-9 shrink-0 place-items-center rounded-xl transition-transform duration-200 group-hover:scale-110 group-hover:-rotate-3",
                  style.icon,
                )}
              >
                <Icon className="size-4" />
              </span>
            </div>
            <dd className="mt-2.5 flex items-center justify-between gap-2 text-[11.5px] text-muted">
              <span className="truncate">{item.hint}</span>
              {item.href && (
                <ArrowRight className="size-3.5 shrink-0 -translate-x-1 text-copper opacity-0 transition-all duration-200 group-hover:translate-x-0 group-hover:opacity-100" />
              )}
            </dd>
          </Card>
        );

        return (
          <div key={item.label}>
            {item.href ? (
              <Link href={item.href} className="block h-full focus-visible:outline-none">
                {card}
              </Link>
            ) : (
              card
            )}
          </div>
        );
      })}
    </dl>
  );
}

function Overview(erp: Erp) {
  const { data, masters } = erp;
  const today = todayDate();
  const summary = manufacturingSummary(data, today);
  const pipeline = stages(data, today);
  const short = shortages(data);
  const finished = finishedSummary(data, today);
  const waiting = orderViews(data, today).filter((v) => v.status === "ready_for_qc");
  const rework = openRework(data);
  const [creating, setCreating] = useState(false);
  const [requestOpen, setRequestOpen] = useState(false);
  const [checklists, setChecklists] = useState(false);
  const [confirmation, setConfirmation] = useState<Confirmation | null>(null);
  const started = data.workOrders.length > 0 || data.boms.length > 0 || data.routings.length > 0;

  const productionMetrics: MetricSpec[] = [
    {
      label: "Active Work Orders",
      value: summary.active,
      hint: summary.delayed ? `${summary.delayed} past their date` : "None past their date",
      icon: ClipboardList,
      tone: summary.delayed > 0 ? "amber" : "copper",
      href: `${BASE}/work-orders`,
      pulse: summary.delayed > 0,
    },
    {
      label: "Units in Production",
      value: summary.unitsInProduction,
      hint: "Started, not yet finished",
      icon: Hammer,
      tone: "steel",
      href: `${BASE}/board`,
    },
    {
      label: "Material Shortages",
      value: summary.shortOrders,
      hint: summary.shortOrders > 0 ? "Orders short of material" : "All materials available",
      icon: AlertTriangle,
      tone: summary.shortOrders > 0 ? "critical" : "success",
      pulse: summary.shortOrders > 0,
    },
    {
      label: "Pending Operations",
      value: summary.pendingOperations,
      hint: "Across active orders",
      icon: Columns3,
      tone: "amber",
      href: `${BASE}/board`,
    },
    {
      label: "Completed Production",
      value: summary.completedUnits,
      hint: "Units manufactured",
      icon: CheckCircle2,
      tone: "success",
      href: `${BASE}/finished-goods`,
    },
  ];

  const qualityMetrics: MetricSpec[] = [
    {
      label: "Pending QC Inspection",
      value: summary.awaitingUnits,
      hint: `Units on ${summary.readyForQc} work order${summary.readyForQc === 1 ? "" : "s"}`,
      icon: ClipboardCheck,
      tone: summary.awaitingUnits > 0 ? "copper" : "steel",
      pulse: summary.awaitingUnits > 0,
    },
    {
      label: "Finished Goods Ready",
      value: finished.available,
      hint: "Accepted and in stock",
      icon: Package,
      tone: "success",
      href: `${BASE}/finished-goods`,
    },
    {
      label: "Rework Pending",
      value: summary.reworkUnits,
      hint: "Units being corrected",
      icon: RefreshCcw,
      tone: summary.reworkUnits > 0 ? "amber" : "steel",
      pulse: summary.reworkUnits > 0,
    },
    {
      label: "Rejected at QC",
      value: summary.rejectedAtQc,
      hint: "Kept out of stock",
      icon: XCircle,
      tone: summary.rejectedAtQc > 0 ? "critical" : "steel",
    },
  ];

  const setupSteps = [
    {
      step: "1",
      title: "Bill of materials",
      text: "Define which raw materials each door needs and how much.",
      href: `${BASE}/bom?new=`,
      action: "Create a BOM",
      icon: Layers,
      accent: "from-copper to-copper-light",
    },
    {
      step: "2",
      title: "Routing",
      text: "List the production stages a door passes through on the floor.",
      href: `${BASE}/bom?view=routing`,
      action: "Set up a routing",
      icon: Route,
      accent: "from-steel to-steel-light",
    },
    {
      step: "3",
      title: "Work order",
      text: "Pick product and quantity — materials and operations fill in automatically.",
      href: `${BASE}/work-orders?new=`,
      action: "Create a work order",
      icon: ClipboardList,
      accent: "from-success to-[#34d399]",
    },
  ];

  return (
    <div className="space-y-4">
      <ManufacturingHeader
        tab="overview"
        description="From bill of materials to inspected finished goods."
        actions={
          <div className="flex flex-wrap justify-end gap-2">
            <Button
              asChild
              variant="outline"
              className="group transition-all duration-200 hover:-translate-y-0.5 hover:border-copper-light/80 hover:shadow-card"
            >
              <Link href={`${BASE}/bom?new=`}>
                <Layers className="transition-transform duration-200 group-hover:scale-110 group-hover:text-copper-dark" /> Create BOM
              </Link>
            </Button>
            <Button
              asChild
              variant="outline"
              className="group transition-all duration-200 hover:-translate-y-0.5 hover:border-steel-light/80 hover:shadow-card"
            >
              <Link href={`${BASE}/bom?view=routing`}>
                <Route className="transition-transform duration-200 group-hover:scale-110 group-hover:text-steel" /> Manage routing
              </Link>
            </Button>
            <Button
              asChild
              variant="outline"
              className="group transition-all duration-200 hover:-translate-y-0.5 hover:border-copper-light/80 hover:shadow-card"
            >
              <Link href={`${BASE}/board`}>
                <Columns3 className="transition-transform duration-200 group-hover:scale-110 group-hover:text-copper-dark" /> Production board
              </Link>
            </Button>
            <Button
              variant="outline"
              onClick={() => setRequestOpen(true)}
              className="group transition-all duration-200 hover:-translate-y-0.5 hover:border-copper-light/80 hover:shadow-card"
            >
              <ClipboardList className="transition-transform duration-200 group-hover:scale-110 group-hover:text-copper-dark" /> Request Material
            </Button>
            <Button
              onClick={() => setCreating(true)}
              className="group transition-all duration-200 hover:-translate-y-0.5 hover:shadow-[0_10px_24px_-6px_rgb(196_116_63_/_0.55)] active:scale-[0.98]"
            >
              <Plus className="transition-transform duration-200 group-hover:rotate-90" /> Create work order
            </Button>
          </div>
        }
      />

      {!started && (
        <SectionCard
          title="Getting started"
          description="Set up your first door recipe in three quick steps."
          icon={Factory}
          action={
            <button
              type="button"
              className="group inline-flex items-center gap-1.5 rounded-full border border-copper/35 bg-copper/10 px-3 py-1.5 text-xs font-semibold text-copper-dark transition-all duration-200 hover:-translate-y-0.5 hover:bg-copper hover:text-white hover:shadow-copper active:scale-95"
              onClick={() =>
                setConfirmation({
                  title: "Load standard production setup?",
                  message: "Adds two standard BOMs, two routings and two planned work orders. Stock is not changed.",
                  confirmLabel: "Load setup",
                  onConfirm: () => void run((d, ctx) => addExampleRecords(d, masters, ctx), "Standard production setup loaded"),
                })
              }
            >
              <Sparkles className="size-3.5 transition-transform duration-200 group-hover:rotate-12" />
              Load standard setup
            </button>
          }
        >
          <ol className="grid gap-3 md:grid-cols-3">
            {setupSteps.map((item, index) => {
              const Icon = item.icon;
              return (
                <li
                  key={item.step}
                  style={{ animationDelay: `${index * 70}ms` }}
                  className="group relative animate-rise overflow-hidden rounded-2xl border border-line/90 bg-linear-to-br from-canvas/55 via-white to-white p-4 shadow-card transition-all duration-200 hover:-translate-y-1 hover:border-copper-light/70 hover:shadow-lift"
                >
                  <span className={cn("absolute inset-x-0 top-0 h-[3px] bg-linear-to-r", item.accent)} />
                  <div className="flex items-center justify-between gap-2">
                    <span className="grid size-8 place-items-center rounded-xl bg-linear-to-br from-graphite to-charcoal text-xs font-bold text-white shadow-[0_6px_14px_-6px_rgb(19_29_38_/_0.5)] transition-transform duration-200 group-hover:scale-105">
                      {item.step}
                    </span>
                    <Icon className="size-4.5 text-steel-light transition-colors duration-200 group-hover:text-copper" />
                  </div>
                  <p className="mt-3 text-[15px] font-bold tracking-tight text-charcoal">{item.title}</p>
                  <p className="mt-1 text-[13px] leading-relaxed text-muted">{item.text}</p>
                  <Link
                    href={item.href}
                    className="mt-3 inline-flex items-center gap-1 rounded-lg bg-copper/10 px-2.5 py-1.5 text-xs font-semibold text-copper-dark transition-all duration-200 group-hover:bg-copper group-hover:text-white group-hover:shadow-copper"
                  >
                    {item.action}
                    <ArrowRight className="size-3.5 transition-transform duration-200 group-hover:translate-x-0.5" />
                  </Link>
                </li>
              );
            })}
          </ol>
        </SectionCard>
      )}

      <div className="space-y-3">
        <MetricGrid items={productionMetrics} cols={5} />
        <MetricGrid items={qualityMetrics} cols={4} />
      </div>

      {(waiting.length > 0 || rework.length > 0) && (
        <SectionCard
          title="Pending quality inspection"
          description="Inspect finished units, and close off rework."
          icon={ClipboardCheck}
          action={
            <May resource="quality.checklist" action="edit"><Button variant="ghost" size="sm" onClick={() => setChecklists(true)}>
              <ListChecks /> Edit checklists
            </Button></May>
          }
        >
          <ul className="divide-y divide-line/70">
            {waiting.map((view) => (
              <li key={view.order.id} className="flex flex-wrap items-center justify-between gap-3 py-2.5">
                <p className="text-[13px]">
                  <Link href={qualityPath(view.order.id)} className="font-semibold hover:text-copper-dark">
                    {view.order.number}
                  </Link>{" "}
                  · {view.order.productName}
                  <span className="block text-xs text-muted">
                    {qcPosition(data, view.order).awaiting} units waiting for inspection
                  </span>
                </p>
                <InspectButton erp={erp} order={view.order} size="sm" />
              </li>
            ))}
            {rework.map((i) => (
              <li key={i.id} className="flex flex-wrap items-center justify-between gap-3 py-2.5">
                <p className="text-[13px]">
                  <Link href={qualityPath(i.workOrderId)} className="font-semibold hover:text-copper-dark">
                    {i.workOrderNumber}
                  </Link>{" "}
                  · {i.productName}
                  <span className="block text-xs text-[#945200]">
                    Rework: {reworkLeft(i)} units at {i.reworkOperationName} · {i.reworkReason}
                  </span>
                </p>
                <ReworkActions erp={erp} inspection={i} />
              </li>
            ))}
          </ul>
        </SectionCard>
      )}

      <SectionCard
        title="Production progress"
        description="Stages come from your routings and open work orders."
        icon={Columns3}
      >
        {pipeline.length <= 1 ? (
          <SectionEmpty>Stages appear once a routing is set up.</SectionEmpty>
        ) : (
          <StagePipeline stages={pipeline} />
        )}
      </SectionCard>

      <div className="grid gap-4 xl:grid-cols-12">
        <SectionCard
          className="xl:col-span-8"
          title="Material shortages"
          description="Work orders that cannot be fully issued from stock."
          icon={AlertTriangle}
        >
          <Grid
            head={["Work order", "Product", "Material", "Still needed", "In stock", "Short by", ""]}
            numeric={[3, 4, 5]}
            empty="No open work order is short of material."
            rows={short.slice(0, 10).map(({ order, material }) => [
              <Link
                key="w"
                href={`${BASE}/work-orders/view?id=${order.id}&tab=materials`}
                className="whitespace-nowrap font-semibold hover:text-copper-dark"
              >
                {order.number}
              </Link>,
              order.productName,
              material.materialName,
              `${num(material.remaining)} ${material.unit}`,
              num(material.available),
              <span key="s" className="font-semibold text-critical-dark">
                {num(material.shortage)}
              </span>,
              <RequisitionButton key="r" erp={erp} order={order} materialId={material.materialId} size="sm" />,
            ])}
          />
        </SectionCard>
        <SectionCard
          className="xl:col-span-4"
          title="Recent manufacturing activity"
          icon={ActivityIcon}
        >
          {data.workOrders.length === 0 ? (
            <SectionEmpty>Nothing has happened yet.</SectionEmpty>
          ) : (
            <RecentActivity activities={manufacturingActivity(data)} asOf={new Date()} />
          )}
        </SectionCard>
      </div>

      <MyMaterialRequestsSection erp={erp} onRequestNew={() => setRequestOpen(true)} />

      {data.workOrders.length > 0 && (
        <p className="text-right text-[13px]">
          <Link
            href={`${BASE}/work-orders`}
            className="inline-flex items-center gap-1 font-semibold text-copper-dark hover:underline"
          >
            <ClipboardList className="size-3.5" /> All work orders
          </Link>
        </p>
      )}
      {creating && <WorkOrderDrawer erp={erp} onClose={() => setCreating(false)} />}
      {checklists && <ChecklistDrawer erp={erp} onClose={() => setChecklists(false)} />}
      <RequestMaterialModal
        erp={erp}
        open={requestOpen}
        onClose={() => setRequestOpen(false)}
        prefill={{ departmentName: "Production" }}
      />
      <ConfirmDialog confirmation={confirmation} onClose={() => setConfirmation(null)} />
    </div>
  );
}

export const ManufacturingOverview = () => <ErpGate>{(erp) => <Overview {...erp} />}</ErpGate>;
