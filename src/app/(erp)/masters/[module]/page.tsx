import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { MasterPage } from "@/components/masters/master-page";
import { masterModules, moduleBySlug } from "@/masters/config";

export function generateStaticParams() {
  return masterModules.map((module) => ({ module: module.slug }));
}

export async function generateMetadata({ params }: PageProps<"/masters/[module]">): Promise<Metadata> {
  return { title: moduleBySlug((await params).module)?.title ?? "Masters" };
}

export default async function Page({ params }: PageProps<"/masters/[module]">) {
  const { module } = await params;
  if (!moduleBySlug(module)) notFound();
  return <MasterPage slug={module} />;
}
