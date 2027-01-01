import { Suspense } from "react";
import type { Metadata } from "next";
import { SettingsView } from "@/components/settings/settings-view";
import { LoadingRows } from "@/components/shared/states";

export const metadata: Metadata = { title: "Settings" };

export default function Page() {
  return (
    <Suspense fallback={<LoadingRows rows={8} />}>
      <SettingsView />
    </Suspense>
  );
}
