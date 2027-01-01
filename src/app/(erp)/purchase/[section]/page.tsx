import { notFound } from "next/navigation";
import { PURCHASE } from "@/components/ops/routes";

export function generateStaticParams() {
  return Object.keys(PURCHASE).map((section) => ({ section }));
}

export default async function Page({ params }: PageProps<"/purchase/[section]">) {
  const { section } = await params;
  const Screen = PURCHASE[section]?.list;
  if (!Screen) notFound();
  return <Screen />;
}
