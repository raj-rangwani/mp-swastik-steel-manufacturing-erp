"use client";

import { useDirectory, useSessionId } from "./access-provider";
import { can, canAccessModule, canAccessPath, canViewField } from "./permission-check";
import type { Resource } from "./permissions";
import type { Action, ModuleId } from "./types";

/** What the signed-in person may do. Until they are known, the answer is always no. */
export function usePermissions() {
  const directory = useDirectory();
  const sessionId = useSessionId();
  const user = directory?.users.find((u) => u.id === sessionId && u.canLogin) ?? null;
  return {
    /** `false` until the browser's profiles have been read. */
    ready: Boolean(directory) && sessionId !== null,
    directory,
    user,
    isOwner: Boolean(user?.isOwner),
    can: (resource: Resource, action: Action) => Boolean(user && can(user, resource, action)),
    canViewField: (resource: Parameters<typeof canViewField>[1], field: Parameters<typeof canViewField>[2]) => Boolean(user && canViewField(user, resource, field)),
    canAccessModule: (module: ModuleId) => Boolean(user && canAccessModule(user, module)),
    canAccessPath: (path: string) => Boolean(user && canAccessPath(user, path)),
  };
}
