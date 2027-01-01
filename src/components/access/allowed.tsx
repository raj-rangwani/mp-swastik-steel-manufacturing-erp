"use client";

/* Shows a link or button only to someone who may follow or use it. */
import type { Resource } from "@/auth/permissions";
import type { Action } from "@/auth/types";
import { usePermissions } from "@/auth/use-permissions";

type Props = { children: React.ReactNode; otherwise?: React.ReactNode };

/** For links: whether the address may be opened. */
export function Allowed({ to, children, otherwise = null }: Props & { to: string }) {
  const { canAccessPath } = usePermissions();
  return canAccessPath(to.split(/[?#]/)[0]) ? children : otherwise;
}

/** For buttons that save something. */
export function May({ resource, action, children, otherwise = null }: Props & { resource: Resource; action: Action }) {
  const { can } = usePermissions();
  return can(resource, action) ? children : otherwise;
}
