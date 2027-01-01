import type { Metadata } from "next";
import { ReadyForDispatch } from "@/components/dispatch/workspace";

export const metadata: Metadata = { title: "Ready for Dispatch" };

export default function Page() {
  return <ReadyForDispatch />;
}
