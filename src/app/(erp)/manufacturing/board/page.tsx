import { ProductionBoard } from "@/components/manufacturing/board";
import type { Metadata } from "next";

export const metadata: Metadata = { title: "Production Board" };

export default function Page() {
  return <ProductionBoard />;
}
