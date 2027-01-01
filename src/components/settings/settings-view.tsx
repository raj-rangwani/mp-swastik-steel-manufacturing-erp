"use client";

import { useSearchParams } from "next/navigation";
import { Building2, SlidersHorizontal, Users, Wrench } from "lucide-react";
import { UsersAccessCard } from "@/components/access/users-access";
import { PageHeader } from "@/components/masters/page-header";
import { ErpGate, type Erp } from "@/components/ops/kit";
import { AdvancedSettings } from "./advanced-settings";
import { CompanySettings } from "./company-settings";
import { RulesSettings } from "./rules-settings";

const stored = (Panel: (erp: Erp) => React.ReactNode) => <ErpGate>{(erp) => <Panel {...erp} />}</ErpGate>;

const TABS = [
  {
    id: "company",
    label: "Company & Bank",
    description: "Legal entity details, GSTIN, address and bank information shown on bills.",
    icon: Building2,
    content: stored(CompanySettings),
  },
  {
    id: "users",
    label: "Users & Access",
    description: "Manage staff login accounts, assigned roles and permissions.",
    icon: Users,
    content: <UsersAccessCard />,
  },
  {
    id: "rules",
    label: "Rules & Billing",
    description: "Tax rates, numbering prefixes, stock alert thresholds and invoicing rules.",
    icon: SlidersHorizontal,
    content: stored(RulesSettings),
  },
  {
    id: "advanced",
    label: "Advanced",
    description: "Data backup, export, reset and compliance configuration.",
    icon: Wrench,
    content: stored(AdvancedSettings),
  },
];

export function SettingsView() {
  const asked = useSearchParams().get("tab");
  const current = TABS.find((t) => t.id === asked) ?? TABS[0];

  return (
    <div className="space-y-4">
      <PageHeader
        icon={current.icon}
        eyebrow="Settings"
        title={current.label}
        description={current.description}
      />

      {/* Navigation lives inside the Settings dropdown in the sidebar; keep panels mounted so drafts survive switching. */}
      {TABS.map((t) => (
        <div key={t.id} className={t.id === current.id ? undefined : "hidden"}>
          {t.content}
        </div>
      ))}
    </div>
  );
}
