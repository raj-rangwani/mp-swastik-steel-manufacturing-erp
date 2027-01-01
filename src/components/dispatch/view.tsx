"use client";

/* One dispatch: what went, from where, how, and what billing will need. */
import { Allowed } from "@/components/access/allowed";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useState } from "react";
import { ClipboardList, Pencil, Printer, ReceiptText, Truck, Undo2, XCircle } from "lucide-react";
import { Drawer, workOrderPath } from "@/components/manufacturing/common";
import { ConfirmDialog, type Confirmation } from "@/components/masters/confirm-dialog";
import { PageHeader } from "@/components/masters/page-header";
import { ErpGate, Facts, Grid, History, NotFound, num, placeName, rupees, SampleTag, StatusPill, TextField, type Erp } from "@/components/ops/kit";
import { specText } from "@/components/sales/common";
import { SectionCard } from "@/components/shared/section-card";
import { Button } from "@/components/ui/button";
import { formatDate } from "@/lib/format";
import { dispatchBilling } from "@/operations/billing";
import { cancelDispatch, confirmDispatch, dispatchQuantity, dispatchTotals, reverseDispatch } from "@/operations/dispatch";
import { orderPosition } from "@/operations/fulfilment";
import { run } from "@/operations/store";
import type { Dispatch } from "@/types/dispatch";
import { MODE_LABELS, paths } from "./common";

function Record({ erp: { data, masters }, dispatch }: { erp: Erp; dispatch: Dispatch }) {
  const [confirmation, setConfirmation] = useState<Confirmation | null>(null);
  const [reason, setReason] = useState<string | null>(null);
  const order = data.salesOrders.find((o) => o.id === dispatch.salesOrderId);
  const position = order && orderPosition(data, order);
  const total = dispatchQuantity(dispatch);
  const totals = dispatchTotals(dispatch);
  const draft = dispatch.status === "draft";
  const { transport } = dispatch;
  const billing = dispatchBilling(data, dispatch);
  const toInvoice = dispatch.status === "dispatched" && billing.open > 0;

  const confirm = () =>
    setConfirmation({
      title: `Confirm dispatch of ${num(total)} unit${total === 1 ? "" : "s"}?`,
      message: "Finished goods stock is reduced and the delivery challan is issued. A mistake can only be undone by reversing it.",
      confirmLabel: "Confirm Dispatch",
      onConfirm: () => void run((d, ctx) => confirmDispatch(d, dispatch.id, ctx), "Dispatched. Delivery challan created."),
    });
  const cancel = () =>
    setConfirmation({
      title: `Cancel draft ${dispatch.number}?`,
      message: "No stock has moved for it. The draft stays in the records as cancelled.",
      confirmLabel: "Cancel draft",
      onConfirm: () => void run((d, ctx) => cancelDispatch(d, dispatch.id, ctx), "Draft cancelled"),
    });

  return (
    <div className="space-y-4">
      <PageHeader
        icon={Truck}
        eyebrow={`Dispatch · ${formatDate(dispatch.date)}`}
        title={dispatch.number}
        badge={<StatusPill status={dispatch.status} />}
        description={
          <>
            {dispatch.customerName} · {num(total)} units · {dispatch.challanNumber ? `Challan ${dispatch.challanNumber}` : "challan issued on confirmation"} <SampleTag record={dispatch} />
          </>
        }
        actions={
          <div className="flex flex-wrap justify-end gap-2">
            <Button asChild variant="outline">
              <Link href={paths.challan(dispatch.id)}>
                <Printer /> {dispatch.challanNumber ? "Print Challan" : "Preview Challan"}
              </Link>
            </Button>
            <Button asChild variant="outline">
              <Link href={`/sales/orders/view?id=${dispatch.salesOrderId}`}>
                <ClipboardList /> View Sales Order
              </Link>
            </Button>
            {draft && (
              <>
                <Button asChild variant="outline">
                  <Link href={paths.edit(dispatch.id)}>
                    <Pencil /> Edit
                  </Link>
                </Button>
                <Button variant="ghost" onClick={cancel}>
                  <XCircle /> Cancel draft
                </Button>
                <Button variant="success" onClick={confirm}>
                  <Truck /> Confirm Dispatch
                </Button>
              </>
            )}
            {toInvoice && (
              <Allowed to="/billing/invoices/new"><Button asChild>
                <Link href={`/billing/invoices/new?dispatch=${dispatch.id}`}>
                  <ReceiptText /> Create Sales Invoice
                </Link>
              </Button></Allowed>
            )}
            {dispatch.status === "dispatched" && (
              <Allowed to="/billing/eway"><Button asChild variant="outline">
                <Link href={billing.invoices[0]?.status === "confirmed" ? `/billing/invoices/view?id=${billing.invoices[0].id}#eway` : `/billing/eway?dispatch=${dispatch.id}`}>
                  <Truck /> E-Way Bill
                </Link>
              </Button></Allowed>
            )}
            {dispatch.status === "dispatched" && billing.invoices.length === 0 && (
              <Button variant="danger" onClick={() => setReason("")}>
                <Undo2 /> Reverse
              </Button>
            )}
            {!draft && order?.status === "confirmed" && position!.available > 0 && (
              <Button asChild variant="outline">
                <Link href={paths.create(order.id)}>
                  <Truck /> Dispatch remaining
                </Link>
              </Button>
            )}
          </div>
        }
      />

      {dispatch.status === "reversed" && (
        <p className="rounded-xl border border-critical/40 bg-critical/10 px-4 py-2.5 text-[13px] text-critical-dark">
          Reversed: {dispatch.reversalReason}. The goods are back in finished stock and no longer count against the order.
        </p>
      )}

      <SectionCard title="Delivery">
        <Facts
          items={[
            ["Delivery challan", dispatch.challanNumber],
            ["Sales order", dispatch.salesOrderNumber],
            ["Customer", dispatch.customerName],
            ["Contact", `${dispatch.contactPerson} · ${dispatch.mobile}`],
            ["Billing address", dispatch.billingAddress],
            ["Delivery site", dispatch.siteName && `${dispatch.siteName}: ${dispatch.siteAddress}`],
            ["Project", dispatch.projectName],
            ["Customer PO", dispatch.customerPo],
            ["Remarks", dispatch.remarks],
          ]}
        />
      </SectionCard>

      <SectionCard title="Products">
        <Grid
          head={["Product and specifications", "Quantity", draft ? "Stock" : "Taken from"]}
          numeric={[1]}
          rows={dispatch.lines.map((line) => [
            <span key="p" className="block min-w-52">
              <span className="font-medium">{line.productName}</span> <span className="font-mono text-[11px] text-steel">{line.productCode}</span>
              <span className="block text-xs text-muted">{specText(line.specs)}</span>
            </span>,
            `${num(line.quantity)} ${line.unit}`,
            line.lots.length === 0 ? (
              <span key="s" className="text-xs text-muted">
                Chosen on confirmation
              </span>
            ) : (
              <ul key="s" className="text-xs">
                {line.lots.map((lot) => (
                  <li key={lot.stockKey}>
                    {num(lot.quantity)} from{" "}
                    <Link href={workOrderPath(lot.workOrderId)} className="font-semibold text-copper-dark hover:underline">
                      {lot.workOrderNumber}
                    </Link>
                    , {placeName(masters, lot.warehouseId, lot.locationId)}
                  </li>
                ))}
              </ul>
            ),
          ])}
        />
      </SectionCard>

      <div className="grid gap-4 lg:grid-cols-2">
        <SectionCard title="Transport">
          <Facts
            items={[
              ["Travels by", MODE_LABELS[transport.mode]],
              ["Vehicle number", transport.vehicleNumber],
              ["Transporter", transport.transporter],
              [transport.mode === "pickup" ? "Collected by" : "Driver", transport.driverName],
              ["Contact", transport.driverPhone],
              ["LR / consignment", transport.lrNumber],
              ["Remarks", transport.remarks],
            ]}
          />
        </SectionCard>
        <SectionCard title="Billing" description={billing.invoices.length ? "Invoices raised from this dispatch" : "Not invoiced yet"}>
          <Facts
            items={[
              ["Billing status", <StatusPill key="b" status={dispatch.status === "dispatched" ? billing.state : "not_ready"} />],
              [
                "Invoices",
                billing.invoices.length > 0 && (
                  <span key="i" className="flex flex-wrap gap-x-2">
                    {billing.invoices.map((i) => (
                      <Allowed key={i.id} to="/billing/invoices/view" otherwise={<span>{i.invoiceNumber || `${i.number} (draft)`}</span>}>
                        <Link href={`/billing/invoices/view?id=${i.id}`} className="font-semibold text-copper-dark hover:underline">
                          {i.invoiceNumber || `${i.number} (draft)`}
                        </Link>
                      </Allowed>
                    ))}
                  </span>
                ),
              ],
              ["Value before GST", rupees(totals.taxable)],
              ["GST", `${rupees(totals.gst)} (${dispatch.interState ? "IGST" : "CGST + SGST"})`],
              ["Goods value", rupees(totals.grandTotal)],
            ]}
          />
          <p className="mt-2 text-xs text-muted">At the rates on the sales order. Its delivery and additional charges are not included.</p>
        </SectionCard>
      </div>

      <SectionCard title="History">
        <History record={dispatch} />
      </SectionCard>

      <ConfirmDialog confirmation={confirmation} onClose={() => setConfirmation(null)} />
      {reason !== null && (
        <Drawer
          title={`Reverse ${dispatch.number}`}
          description={`${dispatch.challanNumber} · ${num(total)} units go back into finished stock`}
          onClose={() => setReason(null)}
          footer={
            <>
              <Button variant="outline" onClick={() => setReason(null)}>
                Cancel
              </Button>
              <Button
                onClick={async () => {
                  const id = await run((d, ctx) => reverseDispatch(d, dispatch.id, reason, ctx), "Dispatch reversed. Stock restored.");
                  if (id) setReason(null);
                }}
              >
                Reverse dispatch
              </Button>
            </>
          }
        >
          <p className="rounded-xl bg-canvas px-3 py-2.5 text-[13px]">
            Use this for a wrong entry or goods that did not leave. The challan number stays with this record and is not used again.
          </p>
          <TextField label="Reason" required value={reason} onChange={setReason} placeholder="e.g. Wrong quantity entered" />
        </Drawer>
      )}
    </div>
  );
}

function View(erp: Erp) {
  const id = useSearchParams().get("id");
  const dispatch = erp.data.dispatches.find((d) => d.id === id);
  if (!dispatch) return <NotFound back={paths.records} label="Back to dispatch records" />;
  return <Record key={dispatch.id} erp={erp} dispatch={dispatch} />;
}

export const DispatchView = () => <ErpGate>{(erp) => <View {...erp} />}</ErpGate>;
