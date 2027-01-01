import type { Metadata } from "next";
import { SalesOverview } from "@/components/sales/overview";

export const metadata: Metadata = { title: "Sales & Orders" };

export default function Page() {
  return <SalesOverview />;
}
