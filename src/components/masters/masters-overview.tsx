"use client";

import Link from "next/link";
import { ArrowRight, CheckCircle2, Database, Layers, PauseCircle } from "lucide-react";
import { usePermissions } from "@/auth/use-permissions";
import { Card } from "@/components/ui/card";
import { cn } from "@/lib/utils";
import { masterModules, masterPath } from "@/masters/config";
import { recordsOf } from "@/masters/relations";
import { MastersGate } from "./masters-gate";
import { PageHeader } from "./page-header";

const MODULE_ACCENTS = [
  { bar: "from-copper to-copper-light", wash: "from-copper/[0.06]", icon: "bg-copper/14 text-copper-dark ring-1 ring-copper/20", fill: "from-copper to-copper-light" },
  { bar: "from-blue-700 to-sky-400", wash: "from-blue-600/[0.07]", icon: "bg-blue-600/12 text-blue-700 ring-1 ring-blue-600/25", fill: "from-steel to-steel-light" },
  { bar: "from-success to-[#34d399]", wash: "from-success/[0.06]", icon: "bg-success/14 text-[#047857] ring-1 ring-success/25", fill: "from-success to-[#34d399]" },
  { bar: "from-amber to-[#fbbf24]", wash: "from-amber/[0.07]", icon: "bg-amber/16 text-[#a35a00] ring-1 ring-amber/25", fill: "from-amber to-[#fbbf24]" },
];

export function MastersOverview() {
  const { can } = usePermissions();
  return (
    <MastersGate>
      {(data) => {
        const visible = masterModules.filter((module) => can(`master.${module.key}`, "view"));
        const allRecords = visible.flatMap((m) => recordsOf(data, m.key));
        const activeTotal = allRecords.filter((r) => r.status === "active").length;
        const inactiveTotal = allRecords.length - activeTotal;

        const kpis = [
          { label: "Master Modules", value: visible.length, hint: "Available to your role", icon: Layers, bar: "from-blue-800 to-sky-500", wash: "from-blue-600/[0.07]", iconClass: "bg-blue-600/12 text-blue-700 ring-1 ring-blue-600/25" },
          { label: "Total Records", value: allRecords.length, hint: "Shared across ERP", icon: Database, bar: "from-copper to-copper-light", wash: "from-copper/[0.06]", iconClass: "bg-copper/14 text-copper-dark ring-1 ring-copper/20" },
          { label: "Active Records", value: activeTotal, hint: allRecords.length ? `${Math.round((activeTotal / allRecords.length) * 100)}% active` : "Ready to configure", icon: CheckCircle2, bar: "from-success to-[#34d399]", wash: "from-success/[0.06]", iconClass: "bg-success/14 text-[#047857] ring-1 ring-success/25" },
          { label: "Inactive Records", value: inactiveTotal, hint: "Archived / paused entries", icon: PauseCircle, bar: "from-amber to-[#fbbf24]", wash: "from-amber/[0.07]", iconClass: "bg-amber/16 text-[#a35a00] ring-1 ring-amber/25" },
        ];

        return (
          <div className="space-y-4">
            <PageHeader
              icon={Database}
              eyebrow="MP Swastik Doors"
              title="Master Management"
              description="Core reference data powering Sales, Purchase, Inventory, Production and Dispatch."
            />

            {/* 4 Tone-Graded KPI Cards */}
            <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
              {kpis.map((k, idx) => {
                const Icon = k.icon;
                return (
                  <Card key={k.label} style={{ animationDelay: `${idx * 45}ms` }} className={cn("relative animate-rise overflow-hidden bg-linear-to-br to-white px-4 py-3.5", k.wash)}>
                    <span className={cn("absolute inset-x-0 top-0 h-[3px] bg-linear-to-r", k.bar)} />
                    <div className="flex items-start justify-between gap-2.5">
                      <div>
                        <p className="text-xs font-medium text-muted">{k.label}</p>
                        <p className="mt-1 text-2xl font-bold tabular-nums tracking-tight text-charcoal">{k.value}</p>
                      </div>
                      <span className={cn("grid size-9 shrink-0 place-items-center rounded-xl", k.iconClass)}>
                        <Icon className="size-4" />
                      </span>
                    </div>
                    <p className="mt-1.5 text-[11.5px] text-muted">{k.hint}</p>
                  </Card>
                );
              })}
            </div>

            <ul className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
              {visible.map((module, idx) => {
                const records = recordsOf(data, module.key);
                const active = records.filter((record) => record.status === "active").length;
                const pct = records.length > 0 ? Math.round((active / records.length) * 100) : 0;
                const accent = MODULE_ACCENTS[idx % MODULE_ACCENTS.length];
                return (
                  <li key={module.key} style={{ animationDelay: `${Math.min(idx, 8) * 35}ms` }} className="animate-rise">
                    <Link href={masterPath(module)} className="group block h-full">
                      <Card className={cn("relative flex h-full flex-col overflow-hidden bg-linear-to-br to-white p-4 transition-all duration-200 group-hover:-translate-y-0.5 group-hover:border-copper-light/75 group-hover:shadow-lift", accent.wash)}>
                        <span className={cn("absolute inset-x-0 top-0 h-[3px] bg-linear-to-r opacity-85", accent.bar)} />
                        <div className="flex items-start gap-3.5">
                          <span className={cn("grid size-10 shrink-0 place-items-center rounded-xl transition-transform duration-200 group-hover:scale-105", accent.icon)}>
                            <module.icon className="size-4.5" />
                          </span>
                          <div className="min-w-0 flex-1">
                            <div className="flex items-center justify-between gap-2">
                              <span className="font-bold text-charcoal group-hover:text-copper-dark">{module.title}</span>
                              <ArrowRight className="size-4 shrink-0 text-copper opacity-40 transition-all group-hover:translate-x-0.5 group-hover:opacity-100" />
                            </div>
                            <p className="mt-0.5 line-clamp-2 text-xs leading-relaxed text-muted">{module.description}</p>
                          </div>
                        </div>

                        <div className="mt-auto pt-3.5">
                          <div className="mb-1.5 flex items-center justify-between text-xs tabular-nums">
                            <span>
                              <strong className="text-[15px] font-bold text-charcoal">{records.length}</strong>{" "}
                              <span className="text-muted">records</span>
                            </span>
                            <span className="font-semibold text-[#047857]">{active} active</span>
                          </div>
                          <div className="h-1.5 overflow-hidden rounded-full bg-line/80">
                            <div className={cn("h-full rounded-full bg-linear-to-r transition-all duration-500", accent.fill)} style={{ width: `${pct}%` }} />
                          </div>
                        </div>
                      </Card>
                    </Link>
                  </li>
                );
              })}
            </ul>
          </div>
        );
      }}
    </MastersGate>
  );
}
