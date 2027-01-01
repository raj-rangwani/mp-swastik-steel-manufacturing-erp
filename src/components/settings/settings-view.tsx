"use client";

import { useSearchParams } from "next/navigation";
import { Settings } from "lucide-react";
import { Tabs } from "radix-ui";
import { UsersAccessCard } from "@/components/access/users-access";
import { PageHeader } from "@/components/masters/page-header";
import { ErpGate, type Erp } from "@/components/ops/kit";
import { AdvancedSettings } from "./advanced-settings";
import { CompanySettings } from "./company-settings";
import { RulesSettings } from "./rules-settings";

const stored = (Panel: (erp: Erp) => React.ReactNode) => <ErpGate>{(erp) => <Panel {...erp} />}</ErpGate>;

const TABS = [
  { id: "company", label: "Company & Bank", content: stored(CompanySettings) },
  { id: "users", label: "Users & Access", content: <UsersAccessCard /> },
  { id: "rules", label: "Rules & Billing", content: stored(RulesSettings) },
  { id: "advanced", label: "Advanced", content: stored(AdvancedSettings) },
];

export function SettingsView() {
  const asked = useSearchParams().get("tab");
  const tab = TABS.some((t) => t.id === asked) ? asked! : "company";

  return (
    <div className="space-y-4">
      <PageHeader icon={Settings} eyebrow="MP Swastik Doors" title="Settings" description="Company details, users and business rules." />

      {/* The open tab is kept in the address, so a refresh or a link from another page lands on it. */}
      <Tabs.Root value={tab} onValueChange={(next) => window.history.replaceState(null, "", `/settings?tab=${next}`)}>
        <Tabs.List aria-label="Settings sections" className="mb-4 grid grid-cols-2 gap-1 rounded-xl border border-line/90 bg-white/80 p-1 sm:inline-flex">
          {TABS.map((t) => (
            <Tabs.Trigger
              key={t.id}
              value={t.id}
              className="h-9 whitespace-nowrap rounded-lg px-3 text-xs font-semibold text-muted transition-all duration-200 hover:bg-canvas hover:text-charcoal data-[state=active]:bg-linear-to-b data-[state=active]:from-graphite data-[state=active]:to-charcoal data-[state=active]:text-white data-[state=active]:shadow-[0_4px_12px_-4px_rgb(19_29_38_/_0.45)] sm:px-4"
            >
              {t.label}
            </Tabs.Trigger>
          ))}
        </Tabs.List>
        {TABS.map((t) => (
          // Kept mounted, so something half typed survives a look at another tab.
          <Tabs.Content key={t.id} value={t.id} forceMount className="data-[state=inactive]:hidden">
            {t.content}
          </Tabs.Content>
        ))}
      </Tabs.Root>
    </div>
  );
}
