"use client";

import { useState } from "react";
import { Database, RotateCcw, Settings } from "lucide-react";
import { ConfirmDialog, type Confirmation } from "@/components/masters/confirm-dialog";
import { MastersGate } from "@/components/masters/masters-gate";
import { PageHeader } from "@/components/masters/page-header";
import { SectionCard } from "@/components/shared/section-card";
import { Button } from "@/components/ui/button";
import { masterModules } from "@/masters/config";
import { recordsOf } from "@/masters/relations";
import { resetMasters } from "@/masters/store";
import { resetOperations } from "@/operations/store";
import { OperationsSettingsCard } from "./operations-settings";

export function SettingsView() {
  const [confirmation, setConfirmation] = useState<Confirmation | null>(null);

  return (
    <div className="space-y-4">
      <PageHeader icon={Settings} eyebrow="MP Swastik Doors" title="Settings" description="Company details, purchase rules and data." />

      <MastersGate>
        {(data) => (
          <SectionCard title="Master data" icon={Database} description="Records held on this computer">
            <p className="max-w-2xl text-[13px] text-muted">
              Records are saved on this computer only. They are not shared with other users or devices, and
              clearing the browser&apos;s site data removes them.
            </p>
            <dl className="mt-4 grid gap-2 sm:grid-cols-3">
              {masterModules.map((module) => {
                const records = recordsOf(data, module.key);
                const added = records.filter((record) => !record.isSample).length;
                return (
                  <div key={module.key} className="rounded-lg border border-line px-3 py-2">
                    <dt className="text-xs text-muted">{module.title}</dt>
                    <dd className="text-sm font-semibold tabular-nums">
                      {records.length} records{added > 0 && <span className="font-normal text-muted"> · {added} added by you</span>}
                    </dd>
                  </div>
                );
              })}
            </dl>
            <Button
              variant="outline"
              className="mt-4"
              onClick={() =>
                setConfirmation({
                  title: "Restore starting records?",
                  message:
                    "All master records, purchases, stock transactions and settings you added or changed will be discarded and the starting records restored. This cannot be undone.",
                  confirmLabel: "Restore starting records",
                  onConfirm: () => void resetOperations().then(resetMasters),
                })
              }
            >
              <RotateCcw /> Restore starting records
            </Button>
          </SectionCard>
        )}
      </MastersGate>

      <OperationsSettingsCard />

      <ConfirmDialog confirmation={confirmation} onClose={() => setConfirmation(null)} />
    </div>
  );
}
