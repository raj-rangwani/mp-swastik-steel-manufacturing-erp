import { Suspense } from "react";
import { notFound } from "next/navigation";
import { PrintDocument, type PrintKind } from "@/components/ops/print";
import { LoadingRows } from "@/components/shared/states";

const KINDS: PrintKind[] = ["requisitions", "orders", "receipts", "returns"];

export function generateStaticParams() {
  return KINDS.map((section) => ({ section }));
}

export default async function Page({ params }: PageProps<"/purchase/[section]/print">) {
  const { section } = await params;
  if (!KINDS.includes(section as PrintKind)) notFound();
  return (
    <Suspense fallback={<LoadingRows rows={8} />}>
      <PrintDocument kind={section as PrintKind} />
    </Suspense>
  );
}
