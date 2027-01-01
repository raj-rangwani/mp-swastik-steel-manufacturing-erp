import { Suspense } from "react";
import { notFound } from "next/navigation";
import { INVENTORY } from "@/components/ops/routes";
import { LoadingRows } from "@/components/shared/states";

export function generateStaticParams() {
  return Object.entries(INVENTORY)
    .filter(([, screens]) => screens.form)
    .map(([section]) => ({ section }));
}

// Ids are query parameters: records are created in the browser, so they are unknown at build time.
export default async function Page({ params }: PageProps<"/inventory/[section]/new">) {
  const { section } = await params;
  const Screen = INVENTORY[section]?.form;
  if (!Screen) notFound();
  return (
    <Suspense fallback={<LoadingRows rows={8} />}>
      <Screen />
    </Suspense>
  );
}
