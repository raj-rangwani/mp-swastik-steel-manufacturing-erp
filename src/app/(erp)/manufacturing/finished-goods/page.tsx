import { FinishedGoods } from "@/components/manufacturing/finished-goods";
import type { Metadata } from "next";

export const metadata: Metadata = { title: "Finished Goods" };

export default function Page() {
  return <FinishedGoods />;
}
