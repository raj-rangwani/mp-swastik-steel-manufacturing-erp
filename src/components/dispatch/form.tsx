"use client";

/* The dispatch entry: the order fills everything, the user enters what is going and how. */
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useId, useState } from "react";
import { MapPin, Save, Truck } from "lucide-react";
import { ConfirmDialog, type Confirmation } from "@/components/masters/confirm-dialog";
import { ErpGate, Facts, Field, FormGrid, NotFound, num, TextField, toNumber, useFormRound, type Erp } from "@/components/ops/kit";
import { Combobox, specText } from "@/components/sales/common";
import { More } from "@/components/sales/enquiries";
import { SectionCard } from "@/components/shared/section-card";
import { Button } from "@/components/ui/button";
import { Input, Textarea } from "@/components/ui/input";
import { SegmentedControl } from "@/components/ui/segmented-control";
import { formatDate } from "@/lib/format";
import { cn } from "@/lib/utils";
import { requiredTransport, saveDispatch, transportHistory, type DispatchInput } from "@/operations/dispatch";
import { orderPosition, orderPositions } from "@/operations/fulfilment";
import { addressesFor, addressText } from "@/operations/sales";
import { run } from "@/operations/store";
import type { Dispatch, Transport, TransportMode } from "@/types/dispatch";
import type { SalesOrder } from "@/types/sales";
import { BASE, DispatchHeader, MODE_LABELS, paths, todayDate } from "./common";

const BLANK: Transport = { mode: "company", vehicleNumber: "", transporter: "", driverName: "", driverPhone: "", lrNumber: "", remarks: "" };

/** A text box that offers what was typed on earlier dispatches. */
function Remembered({ label, value, onChange, suggestions, required, placeholder }: { label: string; value: string; onChange: (value: string) => void; suggestions: string[]; required?: boolean; placeholder?: string }) {
  const listId = useId();
  return (
    <Field label={label} required={required}>
      {(id) => (
        <>
          <Input id={id} list={listId} value={value} placeholder={placeholder} aria-required={required} autoComplete="off" onChange={(e) => onChange(e.target.value)} />
          <datalist id={listId}>
            {suggestions.map((s) => (
              <option key={s} value={s} />
            ))}
          </datalist>
        </>
      )}
    </Field>
  );
}

const Figure = ({ label, value, strong }: { label: string; value: number; strong?: boolean }) => (
  <div>
    <dt className="text-[10.5px] font-semibold uppercase tracking-wide text-muted">{label}</dt>
    <dd className={cn("text-lg tabular-nums", strong ? "font-bold text-charcoal" : "font-semibold text-ink")}>{num(value)}</dd>
  </div>
);

function Editor({ erp: { data, masters }, order, existing, onSaved }: { erp: Erp; order: SalesOrder; existing?: Dispatch; onSaved: (href: string) => void }) {
  const position = orderPosition(data, order);
  const history = transportHistory(data);
  const open = position.lines.filter((l) => l.remaining > 0);
  const [head, setHead] = useState(() => ({ date: existing?.date ?? todayDate(), addressId: existing?.addressId ?? order.addressId, remarks: existing?.remarks ?? "" }));
  // Everything that can go is filled in; only a part delivery needs typing.
  const [quantities, setQuantities] = useState<Record<string, string>>(() =>
    Object.fromEntries(open.map((l) => [l.line.id, existing ? String(existing.lines.find((x) => x.salesLineId === l.line.id)?.quantity ?? "") : l.available > 0 ? String(l.available) : ""])),
  );
  const [transport, setTransport] = useState<Transport>(() => existing?.transport ?? { ...BLANK, mode: history.past[0]?.mode ?? "company" });
  const [confirmation, setConfirmation] = useState<Confirmation | null>(null);
  const set = (key: keyof typeof head) => (value: string) => setHead((h) => ({ ...h, [key]: value }));
  const setT = (key: keyof Transport) => (value: string) => setTransport((t) => ({ ...t, [key]: value }));

  /** A vehicle used before brings its driver with it. */
  const setVehicle = (value: string) =>
    setTransport((t) => {
      const known = history.past.find((p) => p.vehicleNumber && p.vehicleNumber === value.trim().toUpperCase());
      return {
        ...t,
        vehicleNumber: value,
        ...(known && { driverName: t.driverName || known.driverName, driverPhone: t.driverPhone || known.driverPhone, transporter: t.transporter || known.transporter }),
      };
    });

  const { list } = addressesFor(masters, order.customerId);
  const site = list.find((a) => a.id === head.addressId);
  const siteChanged = head.addressId !== order.addressId;
  const required = new Set<string>(requiredTransport(data, transport.mode).map((f) => f.key));
  const total = open.reduce((sum, l) => sum + (toNumber(quantities[l.line.id] ?? "") || 0), 0);

  const input = (): DispatchInput => ({
    ...head,
    salesOrderId: order.id,
    lines: open.map((l) => ({ salesLineId: l.line.id, quantity: (quantities[l.line.id] ?? "").trim() ? toNumber(quantities[l.line.id]) : 0 })),
    transport,
  });

  const save = async (confirm: boolean) => {
    const id = await run(
      (d, ctx) => saveDispatch(d, masters, input(), ctx, existing?.id, confirm),
      (d, newId) => {
        const saved = d.dispatches.find((x) => x.id === newId)!;
        return confirm ? `${saved.number} dispatched. Challan ${saved.challanNumber} created.` : `${saved.number} saved as draft. Stock is unchanged.`;
      },
    );
    if (id) onSaved(confirm ? paths.challan(id) : paths.view(id));
  };

  const ask = () =>
    setConfirmation({
      title: `Confirm dispatch of ${num(total)} unit${total === 1 ? "" : "s"}?`,
      message: `${order.customerName}, ${order.number}. Finished goods stock is reduced and the delivery challan is issued. A mistake can only be undone by reversing it.`,
      confirmLabel: "Confirm Dispatch",
      onConfirm: () => void save(true),
    });

  return (
    <div className="space-y-4">
      <DispatchHeader tab="records" description={existing ? `Editing draft ${existing.number}. Stock is unchanged until it is confirmed.` : "The dispatch and challan numbers are given automatically."} />

      <SectionCard title="Order" description="Taken from the sales order.">
        <Facts
          items={[
            ["Dispatch number", existing?.number ?? "Given on saving"],
            ["Sales order", <Link key="o" href={`/sales/orders/view?id=${order.id}`} className="font-semibold text-copper-dark hover:underline">{order.number}</Link>],
            ["Customer", order.customerName],
            ["Contact", `${order.contactPerson} · ${order.mobile}`],
            ["Delivery by", formatDate(order.requiredDate)],
            ["Project", order.projectName],
          ]}
        />
        <div className="mt-4 grid gap-4 border-t border-line pt-4 sm:grid-cols-3">
          <TextField label="Dispatch date" required type="date" value={head.date} onChange={set("date")} />
          <Field label="Delivery site">
            {(id) => (
              <Combobox
                id={id}
                label="Delivery site"
                value={site?.id ?? ""}
                placeholder={order.siteName || "Select a site"}
                onChange={set("addressId")}
                options={list.map((a) => ({ value: a.id, label: `${a.label} (${a.city})`, hint: addressText(a) }))}
              />
            )}
          </Field>
          <div className="text-[12.5px]">
            <p className="flex items-center gap-1 text-[10.5px] font-semibold uppercase tracking-wide text-muted">
              <MapPin className="size-3" /> Delivery address
            </p>
            <p className="mt-0.5">{(siteChanged && site ? addressText(site) : order.siteAddress) || "—"}</p>
            {siteChanged && <p className="mt-0.5 font-semibold text-[#945200]">Differs from the sales order</p>}
          </div>
        </div>
      </SectionCard>

      <SectionCard title="Products" description="Only the dispatch quantity needs entering. It cannot exceed what is available or what remains on the order.">
        <ol className="space-y-3">
          {open.map((l, i) => {
            const text = quantities[l.line.id] ?? "";
            const value = toNumber(text) || 0;
            const over = value > l.available;
            return (
              <li key={l.line.id} className="rounded-xl border border-line bg-white p-3">
                <div className="grid items-center gap-3 lg:grid-cols-[minmax(0,1fr)_auto_13rem]">
                  <div className="min-w-0">
                    <p className="text-sm font-semibold">
                      {l.line.productName} <span className="font-mono text-[11px] font-normal text-steel">{l.line.productCode}</span>
                    </p>
                    <p className="text-xs text-muted">{specText(l.line.specs)}</p>
                  </div>
                  <dl className="grid grid-cols-4 gap-x-5 text-right">
                    <Figure label="Ordered" value={l.line.quantity} />
                    <Figure label="Sent" value={l.dispatched} />
                    <Figure label="Remaining" value={l.remaining} />
                    <Figure label="Available" value={l.available} strong />
                  </dl>
                  <Field label={`Dispatch quantity ${i + 1}`} hint={l.available === 0 ? "Nothing in stock for this line yet" : over ? `Only ${num(l.available)} available` : `${l.line.unit}, up to ${num(l.available)}`}>
                    {(id) => (
                      <Input
                        id={id}
                        inputMode="decimal"
                        aria-label={`Dispatch quantity ${i + 1}`}
                        aria-invalid={over}
                        disabled={l.available === 0 && !text}
                        className={cn("text-right text-base font-semibold", over && "border-critical")}
                        value={text}
                        onChange={(e) => setQuantities((q) => ({ ...q, [l.line.id]: e.target.value }))}
                      />
                    )}
                  </Field>
                </div>
              </li>
            );
          })}
        </ol>
        <p className="mt-3 text-right text-sm">
          Total going now: <strong className="text-lg tabular-nums">{num(total)}</strong> units
        </p>
      </SectionCard>

      <SectionCard
        title="Transport"
        description="Fill what applies; marked fields are required by company settings."
        action={
          <SegmentedControl<TransportMode>
            label="How it travels"
            value={transport.mode}
            onChange={(mode) => setTransport((t) => ({ ...t, mode }))}
            options={(Object.keys(MODE_LABELS) as TransportMode[]).map((mode) => ({ value: mode, label: MODE_LABELS[mode] }))}
          />
        }
      >
        <div className="space-y-3">
          <FormGrid>
            {transport.mode === "transporter" && (
              <Remembered label="Transporter name" value={transport.transporter} onChange={setT("transporter")} suggestions={history.transporters} required={required.has("transporter")} />
            )}
            <Remembered label="Vehicle number" value={transport.vehicleNumber} onChange={setVehicle} suggestions={history.vehicles} required={required.has("vehicleNumber")} placeholder="e.g. MH04 AB 1234" />
            <Remembered label={transport.mode === "pickup" ? "Collected by" : "Driver name"} value={transport.driverName} onChange={setT("driverName")} suggestions={history.drivers} required={required.has("driverName")} />
            <Field label={transport.mode === "pickup" ? "Contact number" : "Driver contact"} required={required.has("driverPhone")}>
              {(id) => <Input id={id} type="tel" value={transport.driverPhone} onChange={(e) => setT("driverPhone")(e.target.value)} />}
            </Field>
            {transport.mode === "transporter" && (
              <TextField label="LR / consignment number" required={required.has("lrNumber")} value={transport.lrNumber} onChange={setT("lrNumber")} />
            )}
          </FormGrid>
          <More label="Remarks (optional)" open={Boolean(head.remarks || transport.remarks)}>
            <FormGrid>
              <TextField label="Transport remarks" wide value={transport.remarks} onChange={setT("remarks")} />
            </FormGrid>
            <Field label="Challan remarks">{(id) => <Textarea id={id} rows={2} value={head.remarks} onChange={(e) => set("remarks")(e.target.value)} />}</Field>
          </More>
        </div>
      </SectionCard>

      <div className="sticky bottom-0 z-10 flex flex-wrap justify-end gap-2 rounded-xl border border-line bg-white/95 px-4 py-3 shadow-lift">
        <Button asChild variant="ghost" className="mr-auto">
          <Link href={existing ? paths.view(existing.id) : BASE}>Cancel</Link>
        </Button>
        <Button variant="outline" onClick={() => void save(false)}>
          <Save /> Save draft
        </Button>
        <Button onClick={ask} disabled={open.some((l) => toNumber(quantities[l.line.id] ?? "") > l.available)}>
          <Truck /> Confirm Dispatch
        </Button>
      </div>
      <ConfirmDialog confirmation={confirmation} onClose={() => setConfirmation(null)} />
    </div>
  );
}

/** Shown when the form was not opened from an order. */
function ChooseOrder({ erp: { data }, onChoose }: { erp: Erp; onChoose: (id: string) => void }) {
  const ready = orderPositions(data).filter((p) => p.order.status === "confirmed" && p.available > 0);
  return (
    <div className="space-y-4">
      <DispatchHeader tab="records" description="Choose the order you are sending goods for." />
      <SectionCard title="Sales order" description="Only confirmed orders with goods ready are listed.">
        {ready.length === 0 ? (
          <p className="py-4 text-center text-[13px] text-muted">
            No order has finished goods ready.{" "}
            <Link href="/sales/orders" className="font-semibold text-copper-dark hover:underline">
              Open sales orders
            </Link>
          </p>
        ) : (
          <div className="max-w-xl">
            <Field label="Sales order" required>
              {(id) => (
                <Combobox
                  id={id}
                  label="Sales order"
                  value=""
                  onChange={onChoose}
                  options={ready.map((p) => ({ value: p.order.id, label: `${p.order.number} · ${p.order.customerName}`, hint: `${num(p.available)} available of ${num(p.remaining)} remaining · due ${formatDate(p.order.requiredDate)}` }))}
                />
              )}
            </Field>
          </div>
        )}
      </SectionCard>
    </div>
  );
}

function Screen({ erp }: { erp: Erp }) {
  const router = useRouter();
  const params = useSearchParams();
  // Pages stay mounted, so a saved form is cleared before it is shown again.
  const { round, next } = useFormRound();
  const id = params.get("id") ?? "";
  const existing = id ? erp.data.dispatches.find((d) => d.id === id) : undefined;
  const orderId = existing?.salesOrderId ?? params.get("order") ?? "";
  const order = erp.data.salesOrders.find((o) => o.id === orderId);

  if (id && !existing) return <NotFound back={paths.records} label="Back to dispatch records" />;
  if (existing && existing.status !== "draft") {
    return <NotFound back={paths.view(existing.id)} label={`Open ${existing.number}`} title="This dispatch can no longer be edited" note="A confirmed dispatch can only be reversed." />;
  }
  if (!orderId) return <ChooseOrder erp={erp} onChoose={(value) => router.replace(paths.create(value))} />;
  if (!order) return <NotFound back={paths.ready} label="Back to ready orders" />;

  const position = orderPosition(erp.data, order);
  if (order.status !== "confirmed" || position.remaining === 0) {
    return (
      <NotFound
        back={`/sales/orders/view?id=${order.id}`}
        label={`Open ${order.number}`}
        title="Nothing to dispatch"
        note={position.remaining === 0 ? "Everything on this order has been dispatched." : "Only a confirmed order can be dispatched."}
      />
    );
  }
  return (
    <Editor
      key={`${id}|${order.id}|${round}`}
      erp={erp}
      order={order}
      existing={existing}
      onSaved={(href) => {
        router.push(href);
        next();
      }}
    />
  );
}

export const DispatchForm = () => <ErpGate>{(erp) => <Screen erp={erp} />}</ErpGate>;
