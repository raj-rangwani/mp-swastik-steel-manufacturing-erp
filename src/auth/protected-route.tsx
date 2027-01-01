"use client";

/*
 * Stands between the address and the page. A page the active profile may not
 * open is never rendered; where a role gets a narrower view of an address, that
 * view is rendered instead, so the fuller one never reaches the screen.
 */
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Suspense } from "react";
import { ShieldAlert } from "lucide-react";
import { DispatchReadiness } from "@/components/access/dispatch-readiness";
import { MaterialAvailability } from "@/components/access/material-availability";
import { OrderRequirements } from "@/components/access/order-requirements";
import { StaffDashboard } from "@/components/access/role-dashboard";
import { ManufacturingReports } from "@/components/manufacturing/reports";
import { LoadingRows } from "@/components/shared/states";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { NO_PERMISSION } from "./permission-check";
import { usePermissions } from "./use-permissions";

function AccessDenied() {
  return (
    <Card className="mx-auto mt-10 max-w-lg p-8 text-center">
      <span className="mx-auto grid size-11 place-items-center rounded-full bg-amber/15 text-[#7d5620]">
        <ShieldAlert className="size-5" />
      </span>
      <h1 className="mt-3 text-lg font-semibold">Access restricted</h1>
      <p className="mt-1 text-sm text-muted">{NO_PERMISSION}</p>
      <p className="mt-1 text-[13px] text-muted">Please ask the owner if you need this page.</p>
      <Button asChild variant="outline" className="mt-5">
        <Link href="/">Go to dashboard</Link>
      </Button>
    </Card>
  );
}

type Permissions = ReturnType<typeof usePermissions>;

/** The narrower view of an address, if this person gets one. */
function substitute(path: string, p: Permissions): React.ReactNode | null {
  if (path === "/" && !p.isOwner) return <StaffDashboard />;
  if (/^\/sales\/orders(\/view)?$/.test(path) && !p.canViewField("sales", "prices")) return <OrderRequirements />;
  if (path === "/dispatch/ready" && !p.can("dispatch", "create")) return <DispatchReadiness />;
  if (/^\/inventory\/(stock|stock\/view|low-stock|warehouses|batches|batches\/view)$/.test(path) && !p.canViewField("purchase", "rates")) return <MaterialAvailability />;
  if (path === "/reports" && !p.can("reports.purchase", "view")) return <ManufacturingReports />;
  return null;
}

export function ProtectedRoute({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const permissions = usePermissions();
  const { user } = permissions;
  if (!user) return <LoadingRows rows={8} />;

  const content = !permissions.canAccessPath(pathname) ? (
    <AccessDenied />
  ) : (
    substitute(pathname, permissions) ?? children
  );

  // A new key drops pages kept hidden from another person or from older permissions.
  return (
    <div key={`${user.id}:${Object.values(user.access).join()}`} className="contents">
      <Suspense fallback={<LoadingRows rows={8} />}>{content}</Suspense>
    </div>
  );
}
