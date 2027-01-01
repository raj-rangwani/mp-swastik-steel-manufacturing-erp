import { ManufacturingOverview } from "@/components/manufacturing/overview";
import type { Metadata } from "next";

export const metadata: Metadata = { title: "Manufacturing" };

export default function Page() {
  return <ManufacturingOverview />;
}
