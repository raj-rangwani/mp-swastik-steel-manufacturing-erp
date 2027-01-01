"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useState } from "react";
import { usePermissions } from "@/auth/use-permissions";
import {
  AlertTriangle,
  ArrowLeftRight,
  Boxes,
  ClipboardList,
  Columns3,
  Layers,
  SlidersHorizontal,
  Warehouse,
} from "lucide-react";
import { PageHeader } from "@/components/masters/page-header";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { finishedSummary } from "@/operations/finished-goods";
import { toBusinessDate } from "@/lib/date";
import type { MovementType, OperationsData } from "@/types/operations";
import type { Erp } from "@/components/ops/kit";
import { StockModeSwitch, type StockMode } from "./shared";
import { RawMaterialsView } from "./raw-materials-view";
import { FinishedProductsView } from "./finished-products-view";

export type RawSubTab = "all" | "low-stock" | "warehouses" | "batches";
const RAW_SUB_TABS: readonly RawSubTab[] = ["all", "low-stock", "warehouses", "batches"];

export function UnifiedStockPage({
  erp,
  defaultTab,
  alertsCount,
  typeLabels,
  renderSourceLink,
  renderLowStock,
  renderWarehouses,
  renderBatches,
}: {
  erp: Erp;
  defaultTab: RawSubTab;
  alertsCount: number;
  typeLabels: Record<MovementType, string>;
  renderSourceLink: (movement: OperationsData["movements"][number]) => React.ReactNode;
  renderLowStock: () => React.ReactNode;
  renderWarehouses: () => React.ReactNode;
  renderBatches: () => React.ReactNode;
}) {
  const searchParams = useSearchParams();
  const tabParam = searchParams.get("tab") as RawSubTab | null;
  const viewParam = searchParams.get("view");

  const initialMode: StockMode = viewParam === "finished" ? "finished" : "raw";
  const initialRawTab: RawSubTab = tabParam && RAW_SUB_TABS.includes(tabParam) ? tabParam : defaultTab;

  const [modeState, setModeState] = useState<{ on: StockMode; mode: StockMode }>({
    on: initialMode,
    mode: initialMode,
  });
  // Finished products belong to production; a role without them sees raw material only.
  const { can } = usePermissions();
  const finishedAllowed = can("finishedGoods", "view");
  const chosenMode = modeState.on === initialMode ? modeState.mode : initialMode;
  const mode: StockMode = finishedAllowed ? chosenMode : "raw";

  const [rawTabState, setRawTabState] = useState<{ on: RawSubTab; tab: RawSubTab }>({
    on: initialRawTab,
    tab: initialRawTab,
  });
  const rawTab = rawTabState.on === initialRawTab ? rawTabState.tab : initialRawTab;

  const setMode = (next: StockMode) => {
    setModeState({ on: initialMode, mode: next });
    if (typeof window !== "undefined") {
      const url = new URL(window.location.href);
      if (next === "finished") {
        url.searchParams.set("view", "finished");
      } else {
        url.searchParams.delete("view");
      }
      window.history.replaceState(null, "", url.pathname + url.search);
    }
  };

  const setRawTab = (next: RawSubTab) => setRawTabState({ on: initialRawTab, tab: next });

  const finishedCount = finishedSummary(erp.data, toBusinessDate(new Date())).productTypes;

  const rawSubTabs: { id: RawSubTab; label: string; icon: React.ReactNode }[] = [
    { id: "all", label: "All Materials", icon: <Boxes className="size-3.5" /> },
    {
      id: "low-stock",
      label: alertsCount > 0 ? `Low Stock Alerts (${alertsCount})` : "Low Stock Alerts",
      icon: <AlertTriangle className="size-3.5" />,
    },
    { id: "warehouses", label: "By Warehouse", icon: <Warehouse className="size-3.5" /> },
    { id: "batches", label: "Batches & Lots", icon: <Layers className="size-3.5" /> },
  ];

  return (
    <div className="space-y-4">
      <PageHeader
        icon={Boxes}
        eyebrow="Inventory Management"
        title="Stock Management"
        description={finishedAllowed ? "Manage raw materials and finished products from one place." : "Raw material stock."}
        actions={
          mode === "raw" ? (
            <div className="flex flex-wrap gap-2">
              <Button asChild variant="outline">
                <Link href="/inventory/adjustments/new">
                  <SlidersHorizontal /> Adjust
                </Link>
              </Button>
              <Button asChild>
                <Link href="/inventory/transfers/new">
                  <ArrowLeftRight /> Transfer
                </Link>
              </Button>
            </div>
          ) : (
            <div className="flex flex-wrap gap-2">
              <Button asChild variant="outline">
                <Link href="/manufacturing/board">
                  <Columns3 /> Production Board
                </Link>
              </Button>
              <Button asChild>
                <Link href="/manufacturing/work-orders">
                  <ClipboardList /> Work Orders
                </Link>
              </Button>
            </div>
          )
        }
      />

      {/* Prominent unified inventory switch */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        {finishedAllowed && (
          <StockModeSwitch
            value={mode}
            onChange={setMode}
            rawCount={erp.masters.materials.length}
            finishedCount={finishedCount}
          />
        )}

        {mode === "raw" && (
          <nav
            aria-label="Raw material views"
            className="flex flex-wrap items-center gap-1 rounded-xl border border-line/80 bg-white/70 p-1"
          >
            {rawSubTabs.map((item) => {
              const active = rawTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setRawTab(item.id)}
                  className={cn(
                    "inline-flex items-center gap-1.5 whitespace-nowrap rounded-lg px-2.5 py-1.5 text-xs font-semibold transition-colors",
                    active
                      ? "bg-canvas text-charcoal ring-1 ring-line/90"
                      : "text-muted hover:bg-canvas/60 hover:text-charcoal",
                  )}
                >
                  {item.icon}
                  {item.label}
                </button>
              );
            })}
          </nav>
        )}
      </div>

      {/* Instantly switchable content */}
      <div key={mode} className="animate-fade">
        {mode === "raw" ? (
          rawTab === "all" ? (
            <RawMaterialsView
              erp={erp}
              typeLabels={typeLabels}
              renderSourceLink={renderSourceLink}
            />
          ) : rawTab === "low-stock" ? (
            renderLowStock()
          ) : rawTab === "warehouses" ? (
            renderWarehouses()
          ) : (
            renderBatches()
          )
        ) : (
          <FinishedProductsView erp={erp} />
        )}
      </div>
    </div>
  );
}
