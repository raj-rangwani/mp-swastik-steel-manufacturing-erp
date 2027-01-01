import { ManufacturingReports } from "@/components/manufacturing/reports";
import type { Metadata } from "next";

export const metadata: Metadata = { title: "Manufacturing Reports" };

export default function Page() {
  return <ManufacturingReports />;
}
