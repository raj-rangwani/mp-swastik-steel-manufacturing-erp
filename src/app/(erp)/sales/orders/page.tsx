import type { Metadata } from "next";
import { SalesOrderList } from "@/components/sales/orders";

export const metadata: Metadata = { title: "Sales Orders" };

export default function Page() {
  return <SalesOrderList />;
}
