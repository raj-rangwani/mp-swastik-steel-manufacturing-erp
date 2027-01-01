"use client";

import Link from "next/link";
import { ArrowRight, Database } from "lucide-react";
import { Card } from "@/components/ui/card";
import { masterModules, masterPath } from "@/masters/config";
import { recordsOf } from "@/masters/relations";
import { MastersGate } from "./masters-gate";
import { PageHeader } from "./page-header";

export function MastersOverview() {
  return (
    <MastersGate>
      {(data) => (
        <div className="space-y-4">
          <PageHeader
            icon={Database}
            eyebrow="MP Swastik Doors"
            title="Master Management"
            description="The reference records that purchase, inventory, production, sales and dispatch will build on."
          />
          <ul className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
            {masterModules.map((module) => {
              const records = recordsOf(data, module.key);
              const active = records.filter((record) => record.status === "active").length;
              return (
                <li key={module.key}>
                  <Link href={masterPath(module)} className="group block h-full">
                    <Card className="flex h-full items-start gap-3.5 p-4 transition-all duration-200 group-hover:-translate-y-0.5 group-hover:border-copper-light group-hover:shadow-lift">
                      <span className="grid size-10 shrink-0 place-items-center rounded-lg bg-graphite text-copper-light">
                        <module.icon className="size-4.5" />
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="flex items-center justify-between gap-2">
                          <span className="font-semibold">{module.title}</span>
                          <ArrowRight className="size-4 shrink-0 text-copper opacity-0 transition-opacity group-hover:opacity-100" />
                        </span>
                        <span className="mt-0.5 block text-xs text-muted">{module.description}</span>
                        <span className="mt-2 block text-xs tabular-nums">
                          <strong className="text-base font-semibold">{records.length}</strong> records · {active} active
                        </span>
                      </span>
                    </Card>
                  </Link>
                </li>
              );
            })}
          </ul>
        </div>
      )}
    </MastersGate>
  );
}
