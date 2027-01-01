"use client";

/* Settings → Users & Access, for the owner: who may sign in and what each may do. */
import { useState } from "react";
import { ChevronDown, Pencil, Trash2, UserPlus, Users } from "lucide-react";
import { deleteUser, saveUser, setQuickSignIn, useAudit } from "@/auth/access-provider";
import { AREA_IDS, AREAS, NO_ACCESS } from "@/auth/permissions";
import { TEMPLATES } from "@/auth/roles";
import type { Level, UserProfile } from "@/auth/types";
import type { ProfileInput } from "@/auth/user-profiles";
import { usePermissions } from "@/auth/use-permissions";
import { ConfirmDialog, type Confirmation } from "@/components/masters/confirm-dialog";
import { SectionCard } from "@/components/shared/section-card";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { formatDateTime } from "@/lib/format";
import { cn } from "@/lib/utils";
import { Labelled } from "./my-profile";
import { AccessChips, Avatar } from "./role-summary";

const RECENT = 12;

const CUSTOM = "custom";

/** One profile per row on a wide screen; stacked on a phone and tablet. */
const COLUMNS = "grid grid-cols-[minmax(0,1fr)] gap-2 xl:grid-cols-[minmax(10rem,1.2fr)_6.5rem_5rem_minmax(0,2fr)_8rem] xl:gap-3";

const starting = (user?: UserProfile): ProfileInput =>
  user
    ? { displayName: user.displayName, jobTitle: user.jobTitle, loginId: user.loginId, password: "", canLogin: user.canLogin, access: user.access }
    : { displayName: "", jobTitle: "", loginId: "", password: "", canLogin: true, access: NO_ACCESS };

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
        <DialogTitle className="pr-8 text-base font-semibold">{user ? `Edit ${user.displayName}` : "Add profile"}</DialogTitle>
        <DialogDescription className="text-[13px] text-muted">{owner ? "The owner always has full access." : "Set the sign in details, then choose what this person may do."}</DialogDescription>
        <form
          className="mt-4 space-y-4"
          onSubmit={(event) => {
            event.preventDefault();
            if (saveUser(form, user?.id ?? null)) onClose();
          }}
        >
          {!user && (
            <Labelled label="Start from">
              <Select label="Start from" className="w-full" value={template} options={TEMPLATES.map((t) => ({ value: t.id, label: t.jobTitle || "Choose each permission myself" }))} onValueChange={choose} />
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
                Can sign in
              </label>
              <fieldset>
                <legend className="eyebrow mb-2 text-muted">Permissions</legend>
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
            <Button type="submit">{user ? "Save changes" : "Add profile"}</Button>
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

  return (
    <SectionCard
      title="Users & Access"
      icon={Users}
      description="Who can sign in, their password and what they may do."
      action={
        <Button size="sm" onClick={() => setEditing({})}>
          <UserPlus /> Add profile
        </Button>
      }
    >
      <div aria-hidden className={cn(COLUMNS, "hidden border-b border-line pb-2 text-[10.5px] font-semibold uppercase tracking-wide text-muted xl:grid")}>
        <span>Profile</span>
        <span>Login ID</span>
        <span>Sign in</span>
        <span>Permissions</span>
      </div>
      <ul className="divide-y divide-line/60 text-[13px]" aria-label="Profiles">
        {directory.users.map((user) => (
          <li key={user.id} className={cn(COLUMNS, "py-3")}>
            <div className="flex min-w-0 items-center gap-2.5 self-start">
              <Avatar name={user.displayName} />
              <span className="min-w-0 leading-tight">
                <span className="block font-semibold">{user.displayName}</span>
                <span className="block text-[11.5px] text-steel">{user.jobTitle}</span>
                {user.lastLoginAt && <span className="block text-[11px] text-muted">Last in {formatDateTime(user.lastLoginAt)}</span>}
              </span>
            </div>
            <p className="break-all font-mono text-xs">
              <span className="font-sans text-muted xl:sr-only">Login ID: </span>
              {user.loginId}
            </p>
            <p>
              <span className="text-xs text-muted xl:sr-only">Sign in: </span>
              <span className={cn("inline-flex whitespace-nowrap rounded-full border px-2.5 py-0.5 text-[11px] font-semibold", user.canLogin ? "border-success/35 bg-success/10 text-[#3c624e]" : "border-line bg-canvas text-steel")}>
                {user.canLogin ? "Allowed" : "Blocked"}
              </span>
            </p>
            <div className="min-w-0">
              <AccessChips who={user} />
            </div>
            <div className="flex items-start gap-1.5 xl:justify-end">
              <Button variant="outline" size="sm" onClick={() => setEditing({ user })} aria-label={`Edit ${user.displayName}`}>
                <Pencil /> Edit
              </Button>
              {!user.isOwner && (
                <Button
                  variant="ghost"
                  size="icon"
                  className="size-8 text-critical-dark"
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
                  <Trash2 />
                </Button>
              )}
            </div>
          </li>
        ))}
      </ul>

      <label className="mt-3 flex items-start gap-2.5 rounded-xl border border-line bg-canvas px-3 py-2.5 text-[13px]">
        <input type="checkbox" checked={directory.quickSignIn} onChange={(e) => setQuickSignIn(e.target.checked)} className="mt-0.5 size-4 accent-[#a85a2a]" />
        <span>
          <span className="block font-semibold">One-click sign in</span>
          <span className="text-muted">Show profile cards on the sign-in page that open without a password. Switch off before real use. Profiles are saved on this computer only.</span>
        </span>
      </label>

      <details className="group mt-3 rounded-xl border border-line">
        <summary className="flex cursor-pointer list-none items-center justify-between gap-2 px-3 py-2.5 text-[13px] font-semibold [&::-webkit-details-marker]:hidden">
          Recent activity by user
          <ChevronDown className="size-4 shrink-0 text-muted transition-transform group-open:rotate-180" />
        </summary>
        <div className="border-t border-line px-3">
          {audit.length === 0 ? (
            <p className="py-3 text-[13px] text-muted">Nothing has been saved yet.</p>
          ) : (
            <ul className="divide-y divide-line/70">
              {audit.slice(0, RECENT).map((entry) => (
                <li key={entry.id} className="flex flex-wrap items-baseline gap-x-3 py-1.5 text-[13px]">
                  <span className="text-xs text-muted sm:w-36 sm:shrink-0">{formatDateTime(entry.at)}</span>
                  <span className="font-medium">{entry.actor.name}</span>
                  <span className="min-w-0 flex-1 basis-40">{entry.summary}</span>
                  <span className="break-all font-mono text-xs text-steel">{entry.reference}</span>
                </li>
              ))}
            </ul>
          )}
        </div>
      </details>

      {editing && <ProfileForm key={editing.user?.id ?? "new"} user={editing.user} onClose={() => setEditing(null)} />}
      <ConfirmDialog confirmation={confirmation} onClose={() => setConfirmation(null)} />
    </SectionCard>
  );
}
