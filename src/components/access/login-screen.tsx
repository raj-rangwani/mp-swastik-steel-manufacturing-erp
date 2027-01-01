"use client";

import Image from "next/image";
import { useRouter, useSearchParams } from "next/navigation";
import { useEffect, useState } from "react";
import {
  ChevronRight,
  Eye,
  EyeOff,
  Factory,
  Lock,
  LogIn,
  ShieldCheck,
  Truck,
  UserRound,
} from "lucide-react";
import { signIn, signInAs } from "@/auth/access-provider";
import { canAccessPath } from "@/auth/permission-check";
import { usePermissions } from "@/auth/use-permissions";
import { BrandMark } from "@/components/layout/brand";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";
import { accessLine, workIcon } from "./role-summary";
import styles from "./login.module.css";

/** Only addresses inside this app are followed after signing in. */
const inside = (path: string | null) =>
  path && /^\/(?![/\\])/.test(path) && !path.startsWith("/login") ? path : "/";

const HIGHLIGHTS = [
  { icon: Factory, label: "Shop-Floor Tracking" },
  { icon: Truck, label: "Dispatch & Billing" },
  { icon: ShieldCheck, label: "Role-Based Access" },
] as const;

export function LoginScreen() {
  const router = useRouter();
  const next = inside(useSearchParams().get("next"));
  const { directory, user } = usePermissions();
  const [loginId, setLoginId] = useState("");
  const [password, setPassword] = useState("");
  const [shown, setShown] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    if (user) router.replace(canAccessPath(user, next) ? next : "/");
  }, [user, next, router]);

  const done = (refusal: string | null) => {
    setError(refusal ?? "");
    if (!refusal) {
      setPassword("");
      setLoginId("");
    }
  };

  const cards = directory?.quickSignIn ? directory.users.filter((u) => u.canLogin) : [];

  return (
    <div className={styles.page}>
      {/* Left Industrial Showcase Hero */}
      <div className={styles.picture}>
        <Image
          src="/login-factory.webp"
          alt="MP Swastik Doors steel door manufacturing floor"
          fill
          preload
          sizes="(min-width: 1024px) 58vw, 100vw"
          className="object-cover object-left"
        />

        {/* Subtle bottom capability ribbon (desktop only — keeps factory photo branding clean) */}
        <div className="pointer-events-none absolute inset-x-0 bottom-0 z-10 hidden items-end justify-between gap-4 p-7 lg:flex">
          <div className="flex flex-wrap items-center gap-2">
            {HIGHLIGHTS.map(({ icon: Icon, label }) => (
              <span
                key={label}
                className="inline-flex items-center gap-1.5 rounded-full border border-white/20 bg-charcoal/55 px-3 py-1.5 text-[11.5px] font-medium text-white/90 backdrop-blur-md"
              >
                <Icon className="size-3.5 text-copper-light" />
                {label}
              </span>
            ))}
          </div>
          <span className="text-[11px] font-medium tracking-wide text-white/65">
            Unified Operations Suite
          </span>
        </div>
      </div>

      {/* Right Elevated Sign-In Panel */}
      <main className={styles.panel}>
        <div className={cn(styles.cardWrap, "animate-rise")}>
          <div className="relative overflow-hidden rounded-3xl border border-line/85 bg-white/95 p-6 shadow-[0_26px_64px_-28px_rgb(19_29_38_/_0.26)] ring-1 ring-white backdrop-blur-xs sm:p-9">
            {/* Top corporate accent bar */}
            <span
              aria-hidden="true"
              className="pointer-events-none absolute inset-x-0 top-0 h-[3.5px] bg-linear-to-r from-charcoal via-copper to-copper-light"
            />
            <span
              aria-hidden="true"
              className="pointer-events-none absolute -right-14 -top-14 size-44 rounded-full bg-radial from-copper/12 to-transparent"
            />

            {/* Brand Lockup */}
            <div className="relative flex items-center gap-3.5">
              <div className="rounded-xl shadow-[0_6px_16px_-8px_rgb(19_29_38_/_0.5)]">
                <BrandMark />
              </div>
              <div className="leading-tight">
                <p className="text-[15px] font-bold tracking-[0.06em] text-charcoal">
                  MP SWASTIK DOORS
                </p>
                <p className="text-[11.5px] font-semibold uppercase tracking-[0.12em] text-copper-dark">
                  Manufacturing ERP
                </p>
              </div>
            </div>

            {/* Heading */}
            <div className="relative mt-7">
              <h1 className="text-[1.75rem] font-bold leading-tight tracking-tight text-charcoal sm:text-[1.95rem]">
                Welcome back
              </h1>
              <p className="mt-1.5 text-[13.5px] text-muted">
                Sign in with your Login ID and password to open your workspace.
              </p>
            </div>

            {/* Form */}
            <form
              className="relative mt-6 space-y-4"
              onSubmit={(event) => {
                event.preventDefault();
                done(signIn(loginId, password));
              }}
            >
              <label className="block">
                <span className="mb-1.5 block text-[12.5px] font-semibold text-charcoal">
                  Login ID
                </span>
                <span className="relative block">
                  <UserRound className="pointer-events-none absolute left-3.5 top-1/2 size-4 -translate-y-1/2 text-steel/70" />
                  <Input
                    name="username"
                    autoComplete="username"
                    autoCapitalize="none"
                    placeholder="Enter your login ID"
                    required
                    value={loginId}
                    onChange={(e) => setLoginId(e.target.value)}
                    className="h-11 rounded-xl border-line/90 bg-canvas/35 pl-10 text-sm transition-all focus-visible:bg-white"
                  />
                </span>
              </label>

              <label className="block">
                <span className="mb-1.5 block text-[12.5px] font-semibold text-charcoal">
                  Password
                </span>
                <span className="relative block">
                  <Lock className="pointer-events-none absolute left-3.5 top-1/2 size-4 -translate-y-1/2 text-steel/70" />
                  <Input
                    name="password"
                    type={shown ? "text" : "password"}
                    autoComplete="current-password"
                    placeholder="Enter your password"
                    required
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    className="h-11 rounded-xl border-line/90 bg-canvas/35 pl-10 pr-11 text-sm transition-all focus-visible:bg-white"
                  />
                  <button
                    type="button"
                    onClick={() => setShown((s) => !s)}
                    aria-label={shown ? "Hide password" : "Show password"}
                    className="absolute inset-y-0 right-0 grid w-11 place-items-center rounded-r-xl text-steel transition-colors hover:text-charcoal"
                  >
                    {shown ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
                  </button>
                </span>
              </label>

              {error && (
                <p
                  role="alert"
                  className="rounded-xl border border-critical/35 bg-critical/[0.06] px-3.5 py-2 text-[13px] font-medium text-critical-dark"
                >
                  {error}
                </p>
              )}

              <Button
                type="submit"
                disabled={!directory}
                className="mt-1 h-11 w-full gap-2 rounded-xl bg-linear-to-r from-graphite via-charcoal to-charcoal text-[14px] font-semibold text-white shadow-[0_12px_24px_-10px_rgb(19_29_38_/_0.55)] transition-all hover:from-copper hover:via-copper-dark hover:to-copper-dark hover:shadow-[0_12px_26px_-10px_rgb(196_116_63_/_0.55)] active:scale-[0.99]"
              >
                <LogIn className="size-4" /> Sign in to Workspace
              </Button>
            </form>

            {/* Quick Sign-In Grid */}
            {cards.length > 0 && (
              <section aria-label="Quick sign in" className="relative mt-7">
                <div className="flex items-center gap-3 text-[10.5px] font-bold uppercase tracking-[0.16em] text-muted">
                  <span className="h-px flex-1 bg-line" />
                  Quick Access
                  <span className="h-px flex-1 bg-line" />
                </div>
                <ul className={cn("mt-3.5 grid gap-2.5", cards.length > 1 ? "sm:grid-cols-2" : "grid-cols-1")}>
                  {cards.map((card) => {
                    const Icon = workIcon(card);
                    return (
                      <li key={card.id}>
                        <button
                          type="button"
                          onClick={() => done(signInAs(card.id))}
                          className="group flex h-full w-full items-center gap-3 rounded-2xl border border-line/85 bg-canvas/35 px-3 py-2.5 text-left transition-all duration-200 hover:-translate-y-0.5 hover:border-copper/55 hover:bg-white hover:shadow-[0_10px_22px_-12px_rgb(196_116_63_/_0.38)] active:scale-[0.98]"
                        >
                          <span className="grid size-9 shrink-0 place-items-center rounded-xl bg-linear-to-br from-graphite to-charcoal text-copper-light shadow-xs transition-transform duration-200 group-hover:scale-105">
                            <Icon className="size-4" />
                          </span>
                          <span className="min-w-0 flex-1 leading-tight">
                            <span className="block truncate text-[13px] font-bold text-charcoal group-hover:text-copper-dark">
                              {card.displayName}
                            </span>
                            <span className="mt-0.5 block truncate text-[11px] text-muted">
                              {accessLine(card)}
                            </span>
                          </span>
                          <ChevronRight className="size-3.5 shrink-0 text-muted/80 transition-transform duration-200 group-hover:translate-x-0.5 group-hover:text-copper-dark" />
                        </button>
                      </li>
                    );
                  })}
                </ul>
              </section>
            )}
          </div>

          <p className="mt-4 text-center text-[11.5px] text-muted">
            MP Swastik Doors · Secure internal operations portal
          </p>
        </div>
      </main>
    </div>
  );
}
