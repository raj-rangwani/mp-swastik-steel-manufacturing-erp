import { Suspense } from "react";
import { notFound } from "next/navigation";
import { RecordDetail } from "@/components/masters/record-detail";
import { LoadingRows } from "@/components/shared/states";
import { masterModules, moduleBySlug } from "@/masters/config";

export function generateStaticParams() {
  return masterModules.map((module) => ({ module: module.slug }));
}

// The record id is a query parameter: records are created in the browser, so ids are unknown at build time.
export default async function Page({ params }: PageProps<"/masters/[module]/record">) {
  const { module } = await params;
  if (!moduleBySlug(module)) notFound();
  return (
    <Suspense fallback={<LoadingRows rows={8} />}>
      <RecordDetail slug={module} />
    </Suspense>
  );
}
