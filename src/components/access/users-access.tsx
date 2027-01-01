"use client";

/* Settings → Users & Access: clean, minimal team directory (permissions live inside Edit modal). */
import { useState } from "react";
import { ChevronDown, Clock, Crown, KeyRound, Pencil, ShieldCheck, Trash2, UserPlus, Users } from "lucide-react";
import { deleteUser, saveUser, setQuickSignIn, useAudit } from "@/auth/access-provider";
import { AREA_IDS, AREAS, NO_ACCESS } from "@/auth/permissions";
import { TEMPLATES } from "@/auth/roles";
import type { Level, UserProfile } from "@/auth/types";
import type { ProfileInput } from "@/auth/user-profiles";
import { usePermissions } from "@/auth/use-permissions";
import { ConfirmDialog, type Confirmation } from "@/components/masters/confirm-dialog";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { formatDateTime } from "@/lib/format";
import { cn } from "@/lib/utils";
import { Labelled } from "./my-profile";

const RECENT = 12;
const CUSTOM = "custom";

const starting = (user?: UserProfile): ProfileInput =>
  user
    ? { displayName: user.displayName, jobTitle: user.jobTitle, loginId: user.loginId, password: "", canLogin: user.canLogin, access: user.access }
    : { displayName: "", jobTitle: "", loginId: "", password: "", canLogin: true, access: NO_ACCESS };

const initialsOf = (name: string) =>
  name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0]?.toUpperCase() ?? "")
    .join("") || "?";

const avatarTone = (user: UserProfile) => {
  if (user.isOwner) return "from-charcoal via-graphite to-[#2b3c4b] text-copper-light ring-copper/30";
  const role = user.jobTitle.toLowerCase();
  if (role.includes("purchase")) return "from-[#355061] to-[#4e6878] text-white ring-steel/25";
  if (role.includes("production")) return "from-[#9e5b30] to-[#c4743f] text-white ring-copper/25";
  if (role.includes("sales")) return "from-[#2f684d] to-[#3e8766] text-white ring-success/25";
  return "from-steel to-graphite text-white ring-line";
};

function ProfileForm({ user, onClose }: { user?: UserProfile; onClose: () => void }) {
  const [form, setForm] = useState(() => starting(user));
  const [template, setTemplate] = useState(CUSTOM);
  const owner = Boolean(user?.isOwner);
  const set = <K extends keyof ProfileInput>(key: K, value: ProfileInput[K]) => setForm((f) => ({ ...f, [key]: value }));

  const choose = (id: string) => {
    const chosen = TEMPLATES.find((t) => t.id === id)!;
    setTemplate(id);
    setForm((f) => ({ ...f, access: chosen.access, jobTitle: chosen.jobTitle }));
  };

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="max-h-[92dvh] max-w-2xl overflow-y-auto p-4 sm:p-6">
        <DialogTitle className="pr-8 text-base font-semibold">{user ? `Edit ${user.displayName}` : "Add user"}</DialogTitle>
        <DialogDescription className="text-[13px] text-muted">
          {owner ? "The owner always has full access." : "Update login credentials and module permissions."}
        </DialogDescription>
        <form
          className="mt-4 space-y-4"
          onSubmit={(event) => {
            event.preventDefault();
            if (saveUser(form, user?.id ?? null)) onClose();
          }}
        >
          {!user && (
            <Labelled label="Start from role template">
              <Select
                label="Start from"
                className="w-full"
                value={template}
                options={TEMPLATES.map((t) => ({ value: t.id, label: t.jobTitle || "Choose each permission myself" }))}
                onValueChange={choose}
              />
            </Labelled>
          )}
          <div className="grid gap-3 sm:grid-cols-2">
            <Labelled label="Name">
              <Input value={form.displayName} onChange={(e) => set("displayName", e.target.value)} autoComplete="off" />
            </Labelled>
            <Labelled label="Job title">
              <Input value={form.jobTitle} onChange={(e) => set("jobTitle", e.target.value)} autoComplete="off" />
            </Labelled>
            <Labelled label="Login ID">
              <Input value={form.loginId} onChange={(e) => set("loginId", e.target.value)} autoComplete="off" autoCapitalize="none" />
            </Labelled>
            <Labelled label={user ? "New password (blank keeps it)" : "Password"}>
              <Input type="password" value={form.password} onChange={(e) => set("password", e.target.value)} autoComplete="new-password" />
            </Labelled>
          </div>

          {!owner && (
            <>
              <label className="flex items-center gap-2.5 rounded-xl border border-line px-3 py-2.5 text-[13px] font-medium">
                <input type="checkbox" checked={form.canLogin} onChange={(e) => set("canLogin", e.target.checked)} className="size-4 accent-[#a85a2a]" />
                Allow sign in
              </label>
              <fieldset>
                <legend className="eyebrow mb-2 text-muted">Module Permissions</legend>
                <div className="divide-y divide-line/70 rounded-xl border border-line">
                  {AREA_IDS.map((area) => (
                    <div key={area} className="grid grid-cols-[minmax(0,1fr)] gap-1.5 px-3 py-2.5 sm:grid-cols-[11rem_minmax(0,1fr)] sm:items-center sm:gap-3">
                      <span className={cn("text-[13px]", form.access[area] !== "none" && "font-semibold")}>{AREAS[area].label}</span>
                      <Select
                        label={`${AREAS[area].label} permission`}
                        className="w-full min-w-0"
                        value={form.access[area]}
                        options={AREAS[area].levels.map((l) => ({ value: l.level, label: l.label }))}
                        onValueChange={(value) => {
                          setTemplate(CUSTOM);
                          set("access", { ...form.access, [area]: value as Level });
                        }}
                      />
                    </div>
                  ))}
                </div>
                <p className="mt-1.5 text-xs text-muted">Settings, users and deleting master records always stay with the owner.</p>
              </fieldset>
            </>
          )}

          <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
            <Button variant="outline" onClick={onClose}>
              Cancel
            </Button>
            <Button type="submit">{user ? "Save changes" : "Add user"}</Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}

export function UsersAccessCard() {
  const { directory, can } = usePermissions();
  const audit = useAudit();
  const [editing, setEditing] = useState<{ user?: UserProfile } | null>(null);
  const [confirmation, setConfirmation] = useState<Confirmation | null>(null);
  if (!directory || !can("users", "manage")) return null;

  const activeCount = directory.users.filter((u) => u.canLogin).length;
  const blockedCount = directory.users.length - activeCount;

  return (
    <div className="space-y-4">
      {/* Clean Action & Status Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-line/85 bg-white px-5 py-3.5 shadow-card">
        <div className="flex flex-wrap items-center gap-x-6 gap-y-2 text-xs">
          <span className="inline-flex items-center gap-2 text-steel">
            <Users className="size-4 text-copper-dark" />
            <strong className="text-sm tabular-nums text-charcoal">{directory.users.length}</strong> Total users
          </span>
          <span className="inline-flex items-center gap-2 text-steel">
            <span className="size-2 rounded-full bg-success" />
            <strong className="text-sm tabular-nums text-charcoal">{activeCount}</strong> Active
          </span>
          {blockedCount > 0 && (
            <span className="inline-flex items-center gap-2 text-steel">
              <span className="size-2 rounded-full bg-steel-light" />
              <strong className="text-sm tabular-nums text-charcoal">{blockedCount}</strong> Blocked
            </span>
          )}
        </div>

        <Button size="sm" className="gap-1.5 shadow-copper" onClick={() => setEditing({})}>
          <UserPlus className="size-4" /> Add User
        </Button>
      </div>

      {/* Minimal, Executive 2-Column User Cards Grid (Zero Cluttered Permission Chips!) */}
      <div className="grid gap-3 md:grid-cols-2" aria-label="Users">
        {directory.users.map((user) => (
          <article
            key={user.id}
            className={cn(
              "group relative flex flex-col justify-between overflow-hidden rounded-2xl border bg-white p-5 shadow-card transition-all duration-200 hover:-translate-y-0.5 hover:shadow-lift",
              user.isOwner ? "border-copper/35" : "border-line/85 hover:border-copper/35",
            )}
          >
            {user.isOwner && (
              <span
                aria-hidden="true"
                className="pointer-events-none absolute inset-x-0 top-0 h-[3px] bg-linear-to-r from-charcoal via-copper to-copper-light"
              />
            )}

            {/* Top Row: Avatar + Name/Role + Status Pill */}
            <div className="flex items-start justify-between gap-3">
              <div className="flex min-w-0 items-center gap-3.5">
                <span
                  className={cn(
                    "grid size-12 shrink-0 place-items-center rounded-2xl bg-linear-to-br text-sm font-bold shadow-xs ring-1",
                    avatarTone(user),
                  )}
                >
                  {initialsOf(user.displayName)}
                </span>
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <h3 className="truncate text-[15px] font-bold tracking-tight text-charcoal">
                      {user.displayName}
                    </h3>
                    {user.isOwner && (
                      <span className="inline-flex items-center gap-1 rounded-full bg-copper/12 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-copper-dark">
                        <Crown className="size-2.5" /> Owner
                      </span>
                    )}
                  </div>
                  <p className="mt-0.5 truncate text-[12.5px] font-medium text-muted">
                    {user.jobTitle || "Team member"}
                  </p>
                </div>
              </div>

              <span
                className={cn(
                  "inline-flex shrink-0 items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[11px] font-semibold",
                  user.canLogin
                    ? "border-success/30 bg-success/10 text-[#2b684d]"
                    : "border-line bg-canvas text-muted",
                )}
              >
                <span className={cn("size-1.5 rounded-full", user.canLogin ? "bg-success" : "bg-steel-light")} />
                {user.canLogin ? "Active" : "Blocked"}
              </span>
            </div>

            {/* Bottom Row: Login ID + Last Sign-In + Clean Actions */}
            <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-line/70 pt-3.5">
              <div className="flex min-w-0 flex-wrap items-center gap-x-4 gap-y-1.5 text-xs text-muted">
                <span className="inline-flex items-center gap-1.5">
                  <KeyRound className="size-3.5 text-steel/70" />
                  <span className="rounded-md bg-canvas px-1.5 py-0.5 font-mono text-[11px] font-semibold text-charcoal">
                    {user.loginId}
                  </span>
                </span>
                <span className="inline-flex items-center gap-1.5 tabular-nums">
                  <Clock className="size-3.5 text-steel/70" />
                  {user.lastLoginAt ? formatDateTime(user.lastLoginAt) : "Not signed in yet"}
                </span>
              </div>

              <div className="flex items-center gap-1">
                <Button
                  variant="outline"
                  size="sm"
                  className="h-8 gap-1.5 rounded-lg border-line/90 px-3 text-xs font-semibold text-charcoal hover:border-copper/45 hover:bg-copper/[0.06] hover:text-copper-dark"
                  onClick={() => setEditing({ user })}
                  aria-label={`Edit ${user.displayName}`}
                >
                  <Pencil className="size-3.5" /> Edit
                </Button>
                {!user.isOwner && (
                  <Button
                    variant="ghost"
                    size="icon"
                    className="size-8 rounded-lg text-muted hover:bg-critical/10 hover:text-critical-dark"
                    aria-label={`Remove ${user.displayName}`}
                    onClick={() =>
                      setConfirmation({
                        title: `Remove ${user.displayName}?`,
                        message: "They can no longer sign in. Records they saved keep their name.",
                        confirmLabel: "Remove",
                        onConfirm: () => void deleteUser(user.id),
                      })
                    }
                  >
                    <Trash2 className="size-3.5" />
                  </Button>
                )}
              </div>
            </div>
          </article>
        ))}
      </div>

      {/* Sleek One-Click Sign-In Toggle Strip */}
      <label className="flex cursor-pointer items-center justify-between gap-4 rounded-2xl border border-line/85 bg-white px-5 py-3.5 shadow-card transition-colors hover:border-copper/35">
        <div className="flex min-w-0 items-center gap-3">
          <span className="grid size-9 shrink-0 place-items-center rounded-xl bg-copper/10 text-copper-dark">
            <ShieldCheck className="size-4" />
          </span>
          <div className="min-w-0">
            <p className="text-[13px] font-bold text-charcoal">One-click sign in</p>
            <p className="text-xs text-muted">
              Show quick-access profile cards on the login page. Turn off before live deployment.
            </p>
          </div>
        </div>
        <div className="relative shrink-0">
          <input
            type="checkbox"
            checked={directory.quickSignIn}
            onChange={(e) => setQuickSignIn(e.target.checked)}
            className="peer sr-only"
          />
          <span className="block h-6 w-11 rounded-full bg-line transition-colors peer-checked:bg-copper" />
          <span className="absolute left-0.5 top-0.5 size-5 rounded-full bg-white shadow-xs transition-transform peer-checked:translate-x-5" />
        </div>
      </label>

      {/* Subtle Collapsible User Activity */}
      <details className="group rounded-2xl border border-line/85 bg-white shadow-card">
        <summary className="flex cursor-pointer list-none items-center justify-between gap-2 px-5 py-3.5 text-[13px] font-semibold text-charcoal [&::-webkit-details-marker]:hidden">
          <span className="inline-flex items-center gap-2">
            Recent user activity
            {audit.length > 0 && (
              <span className="rounded-full bg-canvas px-2 py-0.5 text-[10.5px] font-bold tabular-nums text-muted">
                {Math.min(audit.length, RECENT)}
              </span>
            )}
          </span>
          <ChevronDown className="size-4 shrink-0 text-muted transition-transform group-open:rotate-180" />
        </summary>
        <div className="border-t border-line/70 px-5">
          {audit.length === 0 ? (
            <p className="py-4 text-xs text-muted">No recent activity recorded yet.</p>
          ) : (
            <ul className="divide-y divide-line/60">
              {audit.slice(0, RECENT).map((entry) => (
                <li key={entry.id} className="flex flex-wrap items-baseline gap-x-3 py-2 text-xs">
                  <span className="tabular-nums text-muted sm:w-36 sm:shrink-0">{formatDateTime(entry.at)}</span>
                  <span className="font-semibold text-charcoal">{entry.actor.name}</span>
                  <span className="min-w-0 flex-1 basis-40 text-steel">{entry.summary}</span>
                  <span className="break-all font-mono text-[11px] font-semibold text-steel">{entry.reference}</span>
                </li>
              ))}
            </ul>
          )}
        </div>
      </details>

      {editing && <ProfileForm key={editing.user?.id ?? "new"} user={editing.user} onClose={() => setEditing(null)} />}
      <ConfirmDialog confirmation={confirmation} onClose={() => setConfirmation(null)} />
    </div>
  );
}
