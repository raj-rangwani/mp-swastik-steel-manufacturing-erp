import type { Metadata } from "next";
import { MastersOverview } from "@/components/masters/masters-overview";

export const metadata: Metadata = { title: "Masters" };

export default function Page() {
  return <MastersOverview />;
}
