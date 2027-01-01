import type { Metadata } from "next";
import { InvoiceList } from "@/components/billing/workspace";

export const metadata: Metadata = { title: "Sales Invoices" };

export default function Page() {
  return <InvoiceList />;
}
