import type { Metadata } from "next";
import { DispatchRecords } from "@/components/dispatch/workspace";

export const metadata: Metadata = { title: "Dispatch Records" };

export default function Page() {
  return <DispatchRecords />;
}
