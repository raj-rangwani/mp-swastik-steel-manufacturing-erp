"use client";

/* A person's own details and password. What they may do is set by the owner, in Settings. */
import { useState } from "react";
import { KeyRound, Save, UserRound } from "lucide-react";
import { changeMyPassword, saveMyDetails } from "@/auth/access-provider";
import type { UserProfile } from "@/auth/types";
import { usePermissions } from "@/auth/use-permissions";
import { PageHeader } from "@/components/masters/page-header";
import { SectionCard } from "@/components/shared/section-card";
import { Button } from "@/components/ui/button";
import { Input, Textarea } from "@/components/ui/input";
import { toast } from "@/lib/toast";
import { formatDateTime } from "@/lib/format";

export const Labelled = ({ label, children, className }: { label: string; children: React.ReactNode; className?: string }) => (
  <label className={`block ${className ?? ""}`}>
    <span className="mb-1 block text-[13px] font-medium">{label}</span>
    {children}
  </label>
);

function Details({ user }: { user: UserProfile }) {
  const [form, setForm] = useState({ displayName: user.displayName, email: user.email, phone: user.phone, address: user.address });
  const set = (key: keyof typeof form) => (event: { target: { value: string } }) => setForm((f) => ({ ...f, [key]: event.target.value }));
  return (
    <SectionCard title="Your details" icon={UserRound}>
      <form
        className="grid gap-3 sm:grid-cols-2"
        onSubmit={(event) => {
          event.preventDefault();
          saveMyDetails(form);
        }}
      >
        <Labelled label="Full name">
          <Input value={form.displayName} onChange={set("displayName")} autoComplete="name" />
        </Labelled>
        <Labelled label="Job title">
          <Input value={user.jobTitle} disabled />
        </Labelled>
        <Labelled label="Email">
          <Input type="email" value={form.email} onChange={set("email")} autoComplete="email" />
        </Labelled>
        <Labelled label="Mobile number">
          <Input type="tel" value={form.phone} onChange={set("phone")} autoComplete="tel" />
        </Labelled>
        <Labelled label="Address" className="sm:col-span-2">
          <Textarea value={form.address} onChange={set("address")} autoComplete="street-address" />
        </Labelled>
        <div className="sm:col-span-2">
          <Button type="submit">
            <Save /> Save details
          </Button>
        </div>
      </form>
    </SectionCard>
  );
}

const BLANK = { current: "", next: "", again: "" };

function Password({ user }: { user: UserProfile }) {
  const [form, setForm] = useState(BLANK);
  const set = (key: keyof typeof form) => (event: { target: { value: string } }) => setForm((f) => ({ ...f, [key]: event.target.value }));
  return (
    <SectionCard title="Sign in" icon={KeyRound} description={user.lastLoginAt ? `Last signed in ${formatDateTime(user.lastLoginAt)}` : undefined}>
      <form
        className="space-y-3"
        onSubmit={(event) => {
          event.preventDefault();
          if (form.next !== form.again) return toast.error("Not changed", "The two new passwords do not match.");
          if (changeMyPassword(form.current, form.next)) setForm(BLANK);
        }}
      >
        <Labelled label="Login ID">
          <Input value={user.loginId} disabled />
        </Labelled>
        <Labelled label="Current password">
          <Input type="password" required value={form.current} onChange={set("current")} autoComplete="current-password" />
        </Labelled>
        <Labelled label="New password">
          <Input type="password" required value={form.next} onChange={set("next")} autoComplete="new-password" />
        </Labelled>
        <Labelled label="New password again">
          <Input type="password" required value={form.again} onChange={set("again")} autoComplete="new-password" />
        </Labelled>
        <Button type="submit" variant="outline">
          Change password
        </Button>
      </form>
    </SectionCard>
  );
}

export function MyProfile() {
  const { user } = usePermissions();
  if (!user) return null;
  return (
    <div className="space-y-4">
      <PageHeader icon={UserRound} eyebrow={user.jobTitle} title="My Profile" description="Your contact details and password." />
      <div className="grid items-start gap-4 xl:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
        <Details user={user} />
        <Password user={user} />
      </div>
    </div>
  );
}
