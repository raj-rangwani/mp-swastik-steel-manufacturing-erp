"use client";

import Image from "next/image";
import { useRouter, useSearchParams } from "next/navigation";
import { useEffect, useState } from "react";
import { ChevronRight, Eye, EyeOff, LogIn } from "lucide-react";
import { signIn, signInAs } from "@/auth/access-provider";
import { canAccessPath } from "@/auth/permission-check";
import { usePermissions } from "@/auth/use-permissions";
import { BrandMark } from "@/components/layout/brand";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { accessLine, workIcon } from "./role-summary";
import styles from "./login.module.css";

/** Only addresses inside this app are followed after signing in. */
const inside = (path: string | null) => (path && /^\/(?![/\\])/.test(path) && !path.startsWith("/login") ? path : "/");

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
      <div className={styles.picture}>
        <Image src="/login-factory.webp" alt="MP Swastik Doors steel door manufacturing floor" fill preload sizes="(min-width: 1024px) 75vw, 100vw" className="object-cover object-left" />
      </div>

      <main className={styles.panel}>
        <div className="flex items-center gap-3">
          <BrandMark />
          <div className="leading-tight">
            <p className="text-sm font-bold tracking-[0.06em] text-charcoal">MP SWASTIK DOORS</p>
            <p className="text-[11px] font-medium tracking-[0.08em] text-copper-dark">Manufacturing ERP</p>
          </div>
        </div>

        <h1 className="mt-6 text-2xl font-semibold tracking-tight text-charcoal">Sign in</h1>
        <p className="mt-1 text-sm text-muted">Enter your Login ID and password to continue.</p>

        <form
          className="mt-4 space-y-3"
          onSubmit={(event) => {
            event.preventDefault();
            done(signIn(loginId, password));
          }}
        >
          <label className="block">
            <span className="mb-1 block text-[13px] font-medium">Login ID</span>
            <Input name="username" autoComplete="username" autoCapitalize="none" required value={loginId} onChange={(e) => setLoginId(e.target.value)} className="h-10" />
          </label>
          <label className="block">
            <span className="mb-1 block text-[13px] font-medium">Password</span>
            <span className="relative block">
              <Input name="password" type={shown ? "text" : "password"} autoComplete="current-password" required value={password} onChange={(e) => setPassword(e.target.value)} className="h-10 pr-10" />
              <button type="button" onClick={() => setShown((s) => !s)} aria-label={shown ? "Hide password" : "Show password"} className="absolute inset-y-0 right-0 grid w-10 place-items-center text-steel hover:text-charcoal">
                {shown ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
              </button>
            </span>
          </label>
          {error && (
            <p role="alert" className="text-[13px] font-medium text-critical-dark">
              {error}
            </p>
          )}
          <Button type="submit" disabled={!directory} className="h-10 w-full">
            <LogIn /> Sign in
          </Button>
        </form>

        {cards.length > 0 && (
          <section aria-label="Quick sign in" className="mt-6">
            <div className="flex items-center gap-3 text-[11px] font-semibold uppercase tracking-[0.14em] text-muted">
              <span className="h-px flex-1 bg-line" /> Quick sign in <span className="h-px flex-1 bg-line" />
            </div>
            <ul className="mt-3 space-y-2">
              {cards.map((card) => {
                const Icon = workIcon(card);
                return (
                  <li key={card.id}>
                    <button
                      type="button"
                      onClick={() => done(signInAs(card.id))}
                      className="group flex w-full items-center gap-3 rounded-xl border border-line bg-white px-3 py-2 text-left shadow-card transition-all hover:-translate-y-px hover:border-copper-light hover:shadow-lift"
                    >
                      <span className="grid size-9 shrink-0 place-items-center rounded-lg bg-linear-to-br from-graphite to-charcoal text-copper-light">
                        <Icon className="size-4" />
                      </span>
                      <span className="min-w-0 flex-1 leading-tight">
                        <span className="block text-[13.5px] font-semibold text-charcoal">{card.displayName}</span>
                        <span className="block truncate text-[11.5px] text-steel">{accessLine(card)}</span>
                      </span>
                      <ChevronRight className="size-4 shrink-0 text-muted transition-transform group-hover:translate-x-0.5 group-hover:text-copper-dark" />
                    </button>
                  </li>
                );
              })}
            </ul>
          </section>
        )}
      </main>
    </div>
  );
}
