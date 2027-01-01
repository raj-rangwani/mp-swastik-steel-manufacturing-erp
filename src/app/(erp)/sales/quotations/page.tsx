import type { Metadata } from "next";
import { QuotationList } from "@/components/sales/quotations";

export const metadata: Metadata = { title: "Quotations" };

export default function Page() {
  return <QuotationList />;
}
