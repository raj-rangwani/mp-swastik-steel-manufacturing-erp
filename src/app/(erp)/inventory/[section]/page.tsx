import { notFound } from "next/navigation";
import { INVENTORY } from "@/components/ops/routes";

export function generateStaticParams() {
  return Object.keys(INVENTORY).map((section) => ({ section }));
}

export default async function Page({ params }: PageProps<"/inventory/[section]">) {
  const { section } = await params;
  const Screen = INVENTORY[section]?.list;
  if (!Screen) notFound();
  return <Screen />;
}
