"use client";

/* Pieces shared by the dispatch screens. */
import { Truck } from "lucide-react";
import { PageHeader } from "@/components/masters/page-header";
import { toBusinessDate } from "@/lib/date";
import type { Dispatch, TransportMode } from "@/types/dispatch";

export const BASE = "/dispatch";
export const paths = {
  records: `${BASE}/records`,
  ready: `${BASE}/ready`,
  create: (orderId?: string) => `${BASE}/new${orderId ? `?order=${orderId}` : ""}`,
  edit: (id: string) => `${BASE}/new?id=${id}`,
  view: (id: string) => `${BASE}/view?id=${id}`,
  challan: (id: string) => `${BASE}/print?id=${id}`,
};

export const todayDate = () => toBusinessDate(new Date());

export const MODE_LABELS: Record<TransportMode, string> = { company: "Company vehicle", transporter: "Transporter", pickup: "Customer pickup" };

export const productSummary = (dispatch: Dispatch) => dispatch.lines.map((l) => `${l.productName} × ${l.quantity}`).join(", ");

const TITLES = {
  records: "Dispatch Records",
  ready: "Ready for Dispatch",
} as const;

export type DispatchTab = keyof typeof TITLES;

/** Workspace header (navigation lives inside the Dispatch sidebar dropdown). */
export function DispatchHeader({ tab, description, actions }: { tab: DispatchTab; description: string; actions?: React.ReactNode }) {
  return <PageHeader icon={Truck} eyebrow="Dispatch" title={TITLES[tab]} description={description} actions={actions} />;
}
