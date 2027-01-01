"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useState } from "react";
import { usePermissions } from "@/auth/use-permissions";
import { ArrowLeft, FileText, History, Link2, Pencil } from "lucide-react";
import { SectionCard } from "@/components/shared/section-card";
import { EmptyState } from "@/components/shared/states";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { masterPath, moduleByKey, moduleBySlug, recordPath } from "@/masters/config";
import { nameOf, unitSymbol } from "@/masters/config/shared";
import { conversionText } from "@/masters/config/materials";
import type { FieldDef, ModuleDef } from "@/masters/config/types";
import { findReferences, recordsOf } from "@/masters/relations";
import { fieldLabel, isVisible } from "@/masters/validation";
import { formatDate, formatDateTime, formatRupees } from "@/lib/format";
import type {
  AnyRecord,
  CustomerMaster,
  MasterData,
  SpecEntry,
  SupplierMaster,
  WarehouseMaster,
} from "@/types/masters";
import { MastersGate } from "./masters-gate";
import { PageHeader } from "./page-header";
import { RecordActions } from "./record-actions";
import { RecordForm, type FormMode } from "./record-form";
import { StatusBadge } from "./status-badge";

/** Fields shown by a dedicated panel, or already in the page header. */
const SKIPPED = ["name", "code", "status", "addresses", "locations", "materialIds", "specs"];

function display(field: FieldDef, record: AnyRecord, data: MasterData): React.ReactNode {
  const value = record[field.key];
  if (value === undefined || value === null || value === "") return <span className="text-muted">—</span>;

  if (field.ref) {
    const target = moduleByKey[field.ref.master];
    const id = String(value);
    return (
      <Link href={recordPath(target, id)} className="font-medium text-copper-dark hover:underline">
        {nameOf(data, field.ref.master, id)}
      </Link>
    );
  }
  if (field.type === "date") return formatDate(String(value));
  if (field.options) {
    const match = field.options.find((option) => typeof option !== "string" && option.value === value);
    return match && typeof match !== "string" ? match.label : String(value);
  }
  if (["purchaseRate", "openingBalance"].includes(field.key)) return formatRupees(Number(value));
  return String(value);
}

function Details({ items }: { items: { label: string; value: React.ReactNode; wide?: boolean }[] }) {
  return (
    <dl className="grid gap-x-6 gap-y-3.5 sm:grid-cols-2 lg:grid-cols-3">
      {items.map((item) => (
        <div key={item.label} className={item.wide ? "sm:col-span-2 lg:col-span-3" : undefined}>
          <dt className="text-[11px] font-semibold uppercase tracking-wide text-muted">{item.label}</dt>
          <dd className="mt-0.5 whitespace-pre-line text-[13.5px]">{item.value}</dd>
        </div>
      ))}
    </dl>
  );
}

function ModulePanels({ module, data, record }: { module: ModuleDef; data: MasterData; record: AnyRecord }) {
  if (module.key === "products") {
    const specs = (record.specs as SpecEntry[] | undefined) ?? [];
    return (
      <>
        {specs.length > 0 && (
          <SectionCard title="Additional specifications">
            <Details items={specs.map((spec) => ({ label: spec.name, value: spec.value }))} />
          </SectionCard>
        )}
        <SectionCard title="Related documents" icon={FileText}>
          <EmptyState message="Drawings and certificates can be attached once the Documents module is built." />
        </SectionCard>
      </>
    );
  }

  if (module.key === "materials") {
    return (
      <SectionCard title="Unit conversion" description="Specific to this material">
        <Details
          items={[
            { label: "Tracked in", value: unitSymbol(data, record.stockUnitId) },
            {
              label: "Purchase",
              value: record.purchaseUnitId === record.stockUnitId ? "Same as stock unit" : conversionText(record, data, "purchaseUnitId", "purchaseFactor"),
            },
            {
              label: "Consumption",
              value: record.consumptionUnitId === record.stockUnitId ? "Same as stock unit" : conversionText(record, data, "consumptionUnitId", "consumptionFactor"),
            },
          ]}
        />
      </SectionCard>
    );
  }

  if (module.key === "suppliers") {
    const supplied = ((record as unknown as SupplierMaster).materialIds ?? [])
      .map((id) => data.materials.find((item) => item.id === id))
      .filter((item) => item !== undefined);
    const groups = Map.groupBy(supplied, (item) => nameOf(data, "categories", item.categoryId));
    return (
      <SectionCard title="Supplied materials" description={`${supplied.length} materials in ${groups.size} categories`}>
        {supplied.length === 0 ? (
          <EmptyState message="No materials linked to this supplier yet." />
        ) : (
          <div className="space-y-3">
            {[...groups].map(([categoryName, items]) => (
              <div key={categoryName}>
                <h3 className="eyebrow mb-1.5 text-muted">{categoryName}</h3>
                <ul className="flex flex-wrap gap-1.5">
                  {items.map((item) => (
                    <li key={item.id}>
                      <Link href={recordPath(moduleByKey.materials, item.id)} className="inline-block rounded-md border border-line px-2 py-1 text-xs font-medium hover:border-copper-light hover:text-copper-dark">
                        {item.name}
                      </Link>
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </div>
        )}
      </SectionCard>
    );
  }

  if (module.key === "customers") {
    const { addresses } = record as unknown as CustomerMaster;
    return (
      <>
        {(["Billing", "Delivery", "Project Site"] as const).map((kind) => {
          const items = addresses.filter((address) => address.kind === kind);
          const title = kind === "Billing" ? "Billing addresses" : kind === "Delivery" ? "Delivery locations" : "Project locations";
          return (
            <SectionCard key={kind} title={title} description={`${items.length} recorded`}>
              {items.length === 0 ? (
                <EmptyState message={`No ${title.toLowerCase()} recorded.`} />
              ) : (
                <ul className="grid gap-3 md:grid-cols-2">
                  {items.map((address) => (
                    <li key={address.id} className="rounded-xl border border-line p-3 text-[13px]">
                      <p className="flex flex-wrap items-center gap-1.5 font-semibold">
                        {address.label}
                        {address.isDefaultBilling && <span className="rounded bg-graphite px-1.5 py-0.5 text-[10px] text-white">Default billing</span>}
                        {address.isDefaultShipping && <span className="rounded bg-copper-dark px-1.5 py-0.5 text-[10px] text-white">Default shipping</span>}
                      </p>
                      <p className="mt-1 text-muted">
                        {[address.address, address.city, address.state, address.pin].filter(Boolean).join(", ")}
                      </p>
                      {(address.siteContact || address.siteContactNumber) && (
                        <p className="mt-1">Site contact: {[address.siteContact, address.siteContactNumber].filter(Boolean).join(" · ")}</p>
                      )}
                      {address.siteLocation && <p className="text-muted">{address.siteLocation}</p>}
                    </li>
                  ))}
                </ul>
              )}
            </SectionCard>
          );
        })}
      </>
    );
  }

  if (module.key === "warehouses") {
    const locations = (record as unknown as WarehouseMaster).locations ?? [];
    return (
      <SectionCard title="Storage locations" description={`${locations.length} within this warehouse`}>
        {locations.length === 0 ? (
          <EmptyState message="No storage locations added." />
        ) : (
          <table className="w-full text-[13px]">
            <thead className="bg-canvas text-left text-[10.5px] uppercase tracking-wide text-muted">
              <tr>
                <th className="px-3 py-2">Code</th>
                <th className="px-3 py-2">Name</th>
                <th className="px-3 py-2">Kind</th>
                <th className="px-3 py-2">Status</th>
              </tr>
            </thead>
            <tbody>
              {locations.map((location) => (
                <tr key={location.id} className="border-t border-line">
                  <td className="px-3 py-2 font-mono text-xs text-muted">{location.code}</td>
                  <td className="px-3 py-2 font-medium">{location.name}</td>
                  <td className="px-3 py-2">{location.kind}</td>
                  <td className="px-3 py-2">
                    <StatusBadge status={location.active ? "active" : "inactive"} />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </SectionCard>
    );
  }

  return null;
}

function Detail({ module, data, record }: { module: ModuleDef; data: MasterData; record: AnyRecord }) {
  const router = useRouter();
  const [form, setForm] = useState<FormMode | null>(null);
  const { can } = usePermissions();
  const references = findReferences(data, module.key, record.id);

  return (
    <div className="space-y-4">
      <Link href={masterPath(module)} className="inline-flex items-center gap-1.5 text-[13px] text-muted hover:text-ink">
        <ArrowLeft className="size-3.5" /> Back to {module.title}
      </Link>
      <PageHeader
        icon={module.icon}
        eyebrow={`${module.singular} · ${record.code}`}
        title={record.name}
        badge={<StatusBadge status={record.status} />}
        description={`Created ${formatDateTime(record.createdAt)} · Updated ${formatDateTime(record.updatedAt)}`}
        actions={
          <>
            {can(`master.${module.key}`, "edit") && (
              <Button onClick={() => setForm({ type: "edit", record })}>
                <Pencil /> Edit
              </Button>
            )}
            <RecordActions
              module={module}
              data={data}
              record={record}
              showView={false}
              onEdit={() => setForm({ type: "edit", record })}
              onDuplicate={() => setForm({ type: "duplicate", record })}
              onDeleted={() => router.push(masterPath(module))}
            />
          </>
        }
      />

      <div className="grid gap-4 xl:grid-cols-12">
        <div className="min-w-0 space-y-4 xl:col-span-8">
          {module.sections.map((section) => {
            const fields = section.fields.filter((field) => !SKIPPED.includes(field.key) && isVisible(field, record, data));
            if (fields.length === 0) return null;
            return (
              <SectionCard key={section.title} title={section.title} description={section.description}>
                <Details items={fields.map((field) => ({ label: fieldLabel(field, record, data), value: display(field, record, data), wide: field.wide }))} />
              </SectionCard>
            );
          })}
          <ModulePanels module={module} data={data} record={record} />
        </div>

        <div className="space-y-4 xl:col-span-4">
          <SectionCard title="Referenced by" icon={Link2} description={`${references.length} master ${references.length === 1 ? "record" : "records"}`}>
            {references.length === 0 ? (
              <EmptyState message="No other record refers to this one." />
            ) : (
              <ul className="max-h-96 divide-y divide-line overflow-y-auto">
                {references.map((reference) => (
                  <li key={`${reference.record.id}-${reference.field}`} className="py-2 first:pt-0">
                    <Link href={recordPath(moduleByKey[reference.master], reference.record.id)} className="text-[13px] font-medium hover:text-copper-dark">
                      {reference.record.name}
                    </Link>
                    <p className="text-xs text-muted">
                      {moduleByKey[reference.master].singular} · {reference.field}
                    </p>
                  </li>
                ))}
              </ul>
            )}
          </SectionCard>
          <SectionCard title="Activity history" icon={History}>
            <EmptyState message="A change log will be available once records are stored in a database." />
          </SectionCard>
        </div>
      </div>

      <RecordForm
        module={module}
        data={data}
        mode={form}
        onClose={() => setForm(null)}
        onSaved={(saved) => saved.id !== record.id && router.push(recordPath(module, saved.id))}
      />
    </div>
  );
}

export function RecordDetail({ slug }: { slug: string }) {
  const id = useSearchParams().get("id");
  const moduleDef = moduleBySlug(slug)!;

  return (
    <MastersGate>
      {(data) => {
        const record = recordsOf(data, moduleDef.key).find((item) => item.id === id);
        if (!record) {
          return (
            <Card className="mx-auto mt-8 max-w-lg p-8 text-center">
              <h1 className="text-lg font-semibold">Record not found</h1>
              <p className="mt-1 text-sm text-muted">
                It may have been deleted, reset, or saved in a different browser.
              </p>
              <Button asChild variant="outline" className="mt-5">
                <Link href={masterPath(moduleDef)}>
                  <ArrowLeft /> Back to {moduleDef.title}
                </Link>
              </Button>
            </Card>
          );
        }
        return <Detail key={record.id} module={moduleDef} data={data} record={record} />;
      }}
    </MastersGate>
  );
}
