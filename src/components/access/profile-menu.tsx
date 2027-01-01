"use client";

/* The signed-in person in the top bar. */
import Link from "next/link";
import { useState } from "react";
import { LogOut, Settings, UserRound } from "lucide-react";
import { signOut } from "@/auth/access-provider";
import { usePermissions } from "@/auth/use-permissions";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Avatar } from "./role-summary";

export function ProfileMenu() {
  const { user, canAccessPath } = usePermissions();
  const [open, setOpen] = useState(false);
  if (!user) return <span aria-hidden className="h-9 w-24" />;

  const item = "flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-left text-[13px] font-medium hover:bg-canvas";
  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger aria-label={`Profile: ${user.displayName}, ${user.jobTitle}`} className="flex items-center gap-2.5 border-l border-line pl-3 text-left transition-opacity hover:opacity-85 lg:pl-5">
        <Avatar name={user.displayName} />
        <span className="hidden whitespace-nowrap leading-tight sm:block">
          <span className="block text-[13px] font-medium">{user.displayName}</span>
          <span className="block text-[11px] text-steel">{user.jobTitle}</span>
        </span>
      </PopoverTrigger>
      <PopoverContent className="w-60 p-2">
        <div className="flex items-center gap-2.5 border-b border-line px-2 pb-2.5 pt-1">
          <Avatar name={user.displayName} />
          <span className="min-w-0 leading-tight">
            <span className="block truncate text-sm font-semibold">{user.displayName}</span>
            <span className="block truncate text-[12px] text-steel">{user.jobTitle}</span>
          </span>
        </div>
        <div className="pt-1.5">
          <Link href="/profile" className={item} onClick={() => setOpen(false)}>
            <UserRound className="size-4 text-steel" /> My profile
          </Link>
          {canAccessPath("/settings") && (
            <Link href="/settings" className={item} onClick={() => setOpen(false)}>
              <Settings className="size-4 text-steel" /> Settings
            </Link>
          )}
          <button
            type="button"
            className={`${item} text-critical-dark`}
            onClick={() => {
              signOut();
              // A full load on purpose, so nothing of this person's screens stays behind.
              // eslint-disable-next-line @next/next/no-location-assign-relative-destination
              window.location.assign("/login");
            }}
          >
            <LogOut className="size-4" /> Sign out
          </button>
        </div>
      </PopoverContent>
    </Popover>
  );
}
