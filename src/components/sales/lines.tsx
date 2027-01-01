"use client";

/* The product rows of enquiries, quotations and orders. */
import { useState } from "react";
import { ChevronDown, Plus, Trash2 } from "lucide-react";
import { Field, Grid, num, rupees, SelectField, TextField, toNumber } from "@/components/ops/kit";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { newId } from "@/operations/core";
import { lineAmounts } from "@/operations/purchase";
import type { LineInput, PricedInput } from "@/operations/sales";
import type { MasterData, ProductMaster } from "@/types/masters";
import type { OperationsData } from "@/types/operations";
import type { PricedLine, SalesLine, SalesSpecs } from "@/types/sales";
import { Combobox, specText } from "./common";

type SpecDraft = Record<keyof SalesSpecs, string>;

export type LineDraft = {
  key: string;
  categoryId: string;
  productId: string;
  quantity: string;
  specs: SpecDraft;
  unitPrice: string;
  discount: string;
  gstRate: string;
  /** Where the suggested rate came from. */
  priceNote: string;
};

const BLANK_SPECS: SpecDraft = { width: "", height: "", thickness: "", material: "", fireRating: "", finish: "", hardware: "", other: "" };

export const blankLine = (): LineDraft => ({ key: newId(), categoryId: "", productId: "", quantity: "", specs: BLANK_SPECS, unitPrice: "", discount: "", gstRate: "", priceNote: "" });

const profileOf = (masters: MasterData, product?: ProductMaster) =>
  masters.categories.find((c) => c.id === product?.categoryId)?.specProfile ?? "";

/** Starting specifications from the Product Master. */
function specsOf(masters: MasterData, product: ProductMaster): SpecDraft {
  const shutter = profileOf(masters, product).includes("shutter");
  return {
    width: String(product.width ?? ""),
    height: String(product.height ?? ""),
    thickness: shutter ? "" : String(product.thickness ?? ""),
    material: product.materialType ?? "",
    fireRating: product.fireRating ?? "",
    finish: product.finish ?? "",
    hardware: "",
    other: shutter ? (product.operation ?? "") : "",
  };
}

/** The rate last quoted or ordered for a product, preferring the same customer. */
export function lastPrice(data: OperationsData, productId: string, customerId: string) {
  const docs = [...data.quotations, ...data.salesOrders].toSorted((a, b) => b.createdAt.localeCompare(a.createdAt));
  const from = (list: typeof docs) => {
    for (const doc of list) {
      const line = doc.lines.find((l) => l.productId === productId);
      if (line) return { unitPrice: line.unitPrice, gstRate: line.gstRate, number: doc.number };
    }
  };
  return from(docs.filter((d) => d.customerId === customerId)) ?? from(docs);
}

export const draftFrom = (masters: MasterData, line: SalesLine | PricedLine): LineDraft => ({
  key: newId(),
  categoryId: masters.products.find((p) => p.id === line.productId)?.categoryId ?? "",
  productId: line.productId,
  quantity: String(line.quantity),
  specs: {
    ...line.specs,
    width: String(line.specs.width ?? ""),
    height: String(line.specs.height ?? ""),
    thickness: String(line.specs.thickness ?? ""),
  },
  unitPrice: "unitPrice" in line ? String(line.unitPrice) : "",
  discount: "discountPercent" in line && line.discountPercent ? String(line.discountPercent) : "",
  gstRate: "gstRate" in line ? String(line.gstRate) : "",
  priceNote: "",
});

const measure = (text: string) => (text.trim() ? toNumber(text) : null);
const count = (text: string) => (text.trim() ? toNumber(text) : 0);

export const lineInput = (d: LineDraft): LineInput => ({
  productId: d.productId,
  quantity: toNumber(d.quantity),
  specs: { ...d.specs, width: measure(d.specs.width), height: measure(d.specs.height), thickness: measure(d.specs.thickness) },
});

export const pricedInput = (d: LineDraft): PricedInput => ({
  ...lineInput(d),
  unitPrice: toNumber(d.unitPrice),
  discountPercent: count(d.discount),
  gstRate: toNumber(d.gstRate),
});

const safe = (value: number) => (Number.isFinite(value) ? value : 0);

/** Figures for the totals while typing; unfinished entries count as zero. */
export const previewLine = (d: LineDraft) => ({
  quantity: safe(toNumber(d.quantity)),
  unitPrice: safe(toNumber(d.unitPrice)),
  discountPercent: safe(count(d.discount)),
  gstRate: safe(toNumber(d.gstRate)),
});

function Line({
  line,
  index,
  only,
  priced,
  data,
  masters,
  customerId,
  onChange,
  onRemove,
}: {
  line: LineDraft;
  index: number;
  only: boolean;
  priced: boolean;
  data: OperationsData;
  masters: MasterData;
  customerId: string;
  onChange: (patch: Partial<LineDraft>) => void;
  onRemove: () => void;
}) {
  const [open, setOpen] = useState(false);
  const product = masters.products.find((p) => p.id === line.productId);
  const profile = profileOf(masters, product);
  const shutter = profile.includes("shutter");
  const fire = profile.startsWith("fire") || Boolean(product?.fireRating);
  const n = index + 1;
  const categories = masters.categories.filter((c) => c.categoryType === "product" && masters.products.some((p) => p.categoryId === c.id && p.status === "active"));
  const products = masters.products.filter((p) => (p.status === "active" || p.id === line.productId) && (!line.categoryId || p.categoryId === line.categoryId));
  const unit = masters.units.find((u) => u.id === product?.defaultUnitId)?.symbol ?? "";
  const spec = (key: keyof SpecDraft) => (value: string) => onChange({ specs: { ...line.specs, [key]: value } });
  const preview = previewLine(line);
  const calc = lineAmounts(preview);
  const summary = product ? specText(lineInput(line).specs) : "";

  const choose = (productId: string) => {
    const next = masters.products.find((p) => p.id === productId);
    if (!next) return;
    const last = priced ? lastPrice(data, productId, customerId) : undefined;
    onChange({
      productId,
      categoryId: next.categoryId,
      specs: specsOf(masters, next),
      unitPrice: last ? String(last.unitPrice) : "",
      gstRate: last ? String(last.gstRate) : line.gstRate,
      priceNote: last ? `Last rate on ${last.number}` : "",
    });
  };

  return (
    <li className="group animate-rise overflow-hidden rounded-xl border border-line/90 bg-white shadow-[0_2px_10px_-6px_rgb(19_29_38_/_0.12)] transition-all duration-200 hover:border-copper-light/60 hover:shadow-[0_10px_24px_-16px_rgb(196_116_63_/_0.35)]">
      {/* Compact Line Header */}
      <div className="flex items-center justify-between gap-2 border-b border-line/65 bg-canvas/45 px-3.5 py-2">
        <div className="flex min-w-0 items-center gap-2">
          <span className="inline-flex size-6 shrink-0 items-center justify-center rounded-md bg-charcoal font-mono text-[11px] font-bold text-copper-light">
            {String(n).padStart(2, "0")}
          </span>
          <p className="truncate text-xs font-bold tracking-tight text-charcoal">
            {product ? product.name : `Product Item ${n}`}
          </p>
          {product && (
            <span className="hidden rounded bg-white px-1.5 py-0.5 font-mono text-[10px] font-semibold text-steel ring-1 ring-line/80 sm:inline">
              {product.code}
            </span>
          )}
        </div>
        <div className="flex items-center gap-2">
          {priced && calc.total > 0 && (
            <span className="rounded-md bg-copper/10 px-2 py-0.5 text-xs font-bold tabular-nums text-copper-dark">
              {rupees(calc.total)}
            </span>
          )}
          {!only && (
            <Button
              type="button"
              variant="ghost"
              size="icon"
              className="size-7 text-muted hover:bg-critical/10 hover:text-critical-dark"
              aria-label={`Remove product ${n}`}
              onClick={onRemove}
            >
              <Trash2 className="size-3.5" />
            </Button>
          )}
        </div>
      </div>

      {/* Item Inputs */}
      <div className="space-y-3 p-3.5">
        <div className="grid gap-3 sm:grid-cols-6">
          <div className="sm:col-span-2">
            <SelectField
              label={`Category ${n}`}
              value={line.categoryId || "__all"}
              onChange={(value) => {
                const categoryId = value === "__all" ? "" : value;
                onChange({ categoryId, ...(product && categoryId && product.categoryId !== categoryId ? { productId: "" } : {}) });
              }}
              options={[{ value: "__all", label: "All categories" }, ...categories.map((c) => ({ value: c.id, label: c.name }))]}
            />
          </div>
          <div className="sm:col-span-3">
            <Field label={`Product ${n}`} required>
              {(id) => (
                <Combobox
                  id={id}
                  label={`Product ${n}`}
                  value={line.productId}
                  onChange={choose}
                  options={products.map((p) => ({ value: p.id, label: p.name, hint: p.code }))}
                />
              )}
            </Field>
          </div>
          <TextField label={`Quantity ${n}`} required value={line.quantity} onChange={(quantity) => onChange({ quantity })} hint={unit} />
        </div>

        {/* Pricing Strip */}
        {priced && (
          <div className="grid grid-cols-2 items-start gap-3 rounded-xl border border-line/70 bg-canvas/55 px-3 py-2.5 sm:grid-cols-4">
            <TextField
              label={`Rate ${n} (₹)`}
              required
              value={line.unitPrice}
              onChange={(unitPrice) => onChange({ unitPrice, priceNote: "" })}
              hint={line.priceNote || `per ${unit || "unit"}`}
            />
            <TextField label={`Discount ${n} %`} value={line.discount} onChange={(discount) => onChange({ discount })} placeholder="0" />
            <SelectField
              label={`GST ${n}`}
              required
              value={line.gstRate}
              onChange={(gstRate) => onChange({ gstRate })}
              options={data.settings.gstRates.map((r) => ({ value: String(r), label: `${r}%` }))}
            />
            <div className="self-center rounded-lg bg-white px-3 py-2 text-right ring-1 ring-line/80">
              <p className="text-[10px] font-semibold uppercase tracking-wider text-muted">Line Total</p>
              <p className="mt-0.5 text-[15px] font-bold tabular-nums text-charcoal">{rupees(calc.total)}</p>
              {calc.gst > 0 && <p className="text-[10px] tabular-nums text-muted">Incl. {rupees(calc.gst)} GST</p>}
            </div>
          </div>
        )}

        {/* Collapsible Specifications */}
        {product && (
          <div className="overflow-hidden rounded-lg border border-line/70 bg-canvas/40">
            <button
              type="button"
              aria-expanded={open}
              onClick={() => setOpen(!open)}
              className="flex w-full items-center gap-2 px-3 py-2 text-left text-[12px] transition-colors hover:bg-canvas/80"
            >
              <span className="shrink-0 rounded bg-white px-1.5 py-0.5 text-[10.5px] font-bold uppercase tracking-wider text-steel ring-1 ring-line/80">
                Specs
              </span>
              <span className="min-w-0 flex-1 truncate text-muted">{summary || "Click to customize specifications"}</span>
              <ChevronDown className={cn("size-4 shrink-0 text-muted transition-transform duration-200", open && "rotate-180")} />
            </button>
            {open && (
              <div className="animate-rise grid gap-3 border-t border-line/70 bg-white p-3 sm:grid-cols-3">
                <TextField label={`Width ${n} (mm)`} value={line.specs.width} onChange={spec("width")} />
                <TextField label={`Height ${n} (mm)`} value={line.specs.height} onChange={spec("height")} />
                {!shutter && <TextField label={`Thickness ${n} (mm)`} value={line.specs.thickness} onChange={spec("thickness")} />}
                <TextField label={`Material ${n}`} value={line.specs.material} onChange={spec("material")} />
                {fire && <TextField label={`Fire rating ${n}`} value={line.specs.fireRating} onChange={spec("fireRating")} />}
                <TextField label={`Finish ${n}`} value={line.specs.finish} onChange={spec("finish")} />
                <TextField label={`Hardware ${n}`} value={line.specs.hardware} onChange={spec("hardware")} placeholder={product.hardware || "Optional"} />
                <TextField label={`Other specifications ${n}`} wide value={line.specs.other} onChange={spec("other")} placeholder={shutter ? "Operation, slat profile…" : "Vision panel, louvre, frame…"} />
              </div>
            )}
          </div>
        )}
      </div>
    </li>
  );
}

export function LineEditor({
  lines,
  onChange,
  priced = false,
  data,
  masters,
  customerId,
}: {
  lines: LineDraft[];
  onChange: (update: (lines: LineDraft[]) => LineDraft[]) => void;
  priced?: boolean;
  data: OperationsData;
  masters: MasterData;
  customerId: string;
}) {
  return (
    <div className="space-y-3">
      <ol className="space-y-3.5">
        {lines.map((line, i) => (
          <Line
            key={line.key}
            line={line}
            index={i}
            only={lines.length === 1}
            priced={priced}
            data={data}
            masters={masters}
            customerId={customerId}
            onChange={(patch) => onChange((all) => all.map((l) => (l.key === line.key ? { ...l, ...patch } : l)))}
            onRemove={() => onChange((all) => all.filter((l) => l.key !== line.key))}
          />
        ))}
      </ol>
      <Button
        type="button"
        variant="outline"
        className="w-full border-dashed border-copper/45 bg-copper/[0.03] py-2.5 text-xs font-semibold text-copper-dark transition-all hover:border-copper hover:bg-copper/[0.08]"
        onClick={() => onChange((all) => [...all, blankLine()])}
      >
        <Plus className="size-4" /> Add another product
      </Button>
    </div>
  );
}

/** Read-only lines of a saved quotation or order. */
export function PricedLines({ lines }: { lines: PricedLine[] }) {
  return (
    <Grid
      head={["Product and specifications", "Quantity", "Rate", "Discount", "GST", "Line total"]}
      numeric={[1, 2, 3, 4, 5]}
      rows={lines.map((line) => [
        <span key="p" className="block min-w-56">
          <span className="font-medium">{line.productName}</span>
          <span className="ml-2 font-mono text-[11px] text-steel">{line.productCode}</span>
          <span className="block text-xs text-muted">{specText(line.specs)}</span>
        </span>,
        `${num(line.quantity)} ${line.unit}`,
        rupees(line.unitPrice),
        line.discountPercent ? `${num(line.discountPercent)}%` : "—",
        `${line.gstRate}%`,
        rupees(lineAmounts(line).total),
      ])}
    />
  );
}
