"use client";

import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import { Suspense, useState } from "react";
import { ChevronDown, PanelLeftClose, PanelLeftOpen } from "lucide-react";
import { filterNavigation } from "@/auth/permission-check";
import { usePermissions } from "@/auth/use-permissions";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Tooltip } from "@/components/ui/tooltip";
import { mainNavigation, utilityNavigation, type NavItem } from "@/lib/navigation";
import { cn } from "@/lib/utils";
import { Brand } from "./brand";

interface SidebarProps {
  collapsed?: boolean;
  onToggle?: () => void;
  onNavigate?: () => void;
}

function NavLink({ item, collapsed, onNavigate }: { item: NavItem } & SidebarProps) {
  const pathname = usePathname();
  const active =
    pathname === item.href ||
    (item.href !== "/" && pathname.startsWith(`${item.href}/`)) ||
    Boolean(item.matchPaths?.some((p) => pathname === p || pathname.startsWith(`${p}/`)));
  const Icon = item.icon;

  const link = (
    <Link
      href={item.href}
      onClick={onNavigate}
      aria-current={active ? "page" : undefined}
      aria-label={collapsed ? item.label : undefined}
      className={cn(
        "group relative flex h-9 items-center gap-3 rounded-xl px-3 text-[13px] transition-all duration-200",
        collapsed && "justify-center px-0",
        active
          ? "bg-linear-to-r from-copper/22 via-copper/10 to-transparent font-semibold text-white shadow-[inset_0_1px_0_rgb(255_255_255_/_0.08),0_6px_16px_-8px_rgb(196_116_63_/_0.5)]"
          : "text-white/70 hover:bg-white/[0.06] hover:text-white",
      )}
    >
      {active && (
        <span className="absolute inset-y-2 left-0 w-[3px] rounded-full bg-linear-to-b from-copper-light to-copper shadow-[0_0_10px_rgb(226_167_124_/_0.8)]" />
      )}
      <Icon
        className={cn(
          "size-4 shrink-0 transition-transform duration-200 group-hover:scale-105",
          active ? "text-copper-light" : "text-white/60 group-hover:text-white/90",
        )}
      />
      {!collapsed && <span className="truncate">{item.label}</span>}
    </Link>
  );

  if (!collapsed) return link;
  return <Tooltip label={item.label}>{link}</Tooltip>;
}

/** Parent section: clicking the row toggles an animated inline dropdown in the sidebar (or a flyout when collapsed). */
function NavSectionInner({ item, collapsed, onNavigate }: { item: NavItem } & SidebarProps) {
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const inside =
    pathname === item.href ||
    pathname.startsWith(`${item.href}/`) ||
    Boolean(item.matchPaths?.some((p) => pathname === p || pathname.startsWith(`${p}/`)));
  const [toggled, setToggled] = useState<{ path: string; open: boolean } | null>(null);
  const [flyout, setFlyout] = useState(false);
  // Manual toggle persists until the next navigation; otherwise automatically opens strictly for the active section.
  const open = toggled?.path === pathname ? toggled.open : inside;
  const Icon = item.icon;

  const isChildActive = (child: NavItem, index: number) => {
    if (child.href.includes("?")) {
      const [base, query] = child.href.split("?");
      if (pathname !== base) return false;
      const wanted = new URLSearchParams(query);
      const currentTab = searchParams.get("tab");
      const wantedTab = wanted.get("tab");
      if (wantedTab) {
        return currentTab === wantedTab || (!currentTab && index === 0);
      }
      return [...wanted.entries()].every(([k, v]) => searchParams.get(k) === v);
    }
    return (
      pathname === child.href ||
      (child.href !== item.href && pathname.startsWith(`${child.href}/`)) ||
      Boolean(child.matchPaths?.some((p) => pathname === p || pathname.startsWith(`${p}/`)))
    );
  };

  const childLinks = (dark: boolean, after?: () => void) =>
    item.children!.map((child, index) => {
      const active = isChildActive(child, index);
      return (
        <li
          key={child.href}
          className={cn(dark && open && "animate-float")}
          style={dark && open ? { animationDelay: `${index * 28}ms` } : undefined}
        >
          <Link
            href={child.href}
            aria-current={active ? "page" : undefined}
            onClick={() => {
              after?.();
              onNavigate?.();
            }}
            className={cn(
              "group relative flex items-center gap-2.5 rounded-lg px-2.5 py-2 text-[12.5px] transition-all duration-150",
              dark
                ? active
                  ? "bg-linear-to-r from-copper/22 to-white/[0.06] font-semibold text-white shadow-[inset_0_1px_0_rgb(255_255_255_/_0.07),0_4px_12px_-6px_rgb(196_116_63_/_0.55)]"
                  : "text-white/65 hover:translate-x-0.5 hover:bg-white/[0.06] hover:text-white"
                : active
                  ? "bg-copper/10 font-semibold text-copper-dark"
                  : "text-ink hover:bg-canvas",
            )}
          >
            {dark && active && (
              <span className="absolute -left-[9px] top-1/2 size-1.5 -translate-y-1/2 rounded-full bg-copper-light shadow-[0_0_8px_rgb(226_167_124_/_0.9)]" />
            )}
            <child.icon
              className={cn(
                "size-3.5 shrink-0 transition-colors",
                active
                  ? dark
                    ? "text-copper-light"
                    : "text-copper-dark"
                  : dark
                    ? "text-white/45 group-hover:text-copper-light/80"
                    : "text-steel group-hover:text-copper-dark",
              )}
            />
            <span className="truncate leading-snug">{child.label}</span>
          </Link>
        </li>
      );
    });

  if (collapsed) {
    return (
      <Popover open={flyout} onOpenChange={setFlyout}>
        <PopoverTrigger
          aria-label={item.label}
          title={item.label}
          className={cn(
            "relative flex h-9 w-full items-center justify-center rounded-xl transition-all duration-200",
            inside
              ? "bg-linear-to-br from-copper/25 to-white/[0.06] text-copper-light shadow-[0_6px_16px_-8px_rgb(196_116_63_/_0.6)]"
              : "text-white/70 hover:bg-white/[0.06] hover:text-white",
          )}
        >
          <Icon className="size-4" />
        </PopoverTrigger>
        <PopoverContent side="right" align="start" sideOffset={10} className="w-60 overflow-hidden border-line/80 p-1.5 shadow-lift">
          <p className="eyebrow border-b border-line px-2.5 py-2 text-copper-dark">{item.label}</p>
          <ul className="mt-1 space-y-0.5">{childLinks(false, () => setFlyout(false))}</ul>
        </PopoverContent>
      </Popover>
    );
  }

  return (
    <div>
      <button
        type="button"
        aria-expanded={open}
        onClick={() => setToggled({ path: pathname, open: !open })}
        className={cn(
          "group relative flex h-9 w-full items-center gap-3 rounded-xl px-3 text-left text-[13px] transition-all duration-200",
          inside
            ? "bg-linear-to-r from-copper/20 via-white/[0.07] to-transparent font-semibold text-white shadow-[inset_0_1px_0_rgb(255_255_255_/_0.08)]"
            : open
              ? "bg-white/[0.07] font-medium text-white"
              : "text-white/75 hover:bg-white/[0.06] hover:text-white",
        )}
      >
        {inside && (
          <span className="absolute inset-y-2 left-0 w-[3px] rounded-full bg-linear-to-b from-copper-light to-copper shadow-[0_0_10px_rgb(226_167_124_/_0.75)]" />
        )}
        <Icon
          className={cn(
            "size-4 shrink-0 transition-transform duration-200 group-hover:scale-105",
            inside || open ? "text-copper-light" : "text-white/60 group-hover:text-white/90",
          )}
        />
        <span className="min-w-0 flex-1 truncate">{item.label}</span>
        <ChevronDown
          className={cn(
            "size-4 shrink-0 text-white/45 transition-transform duration-200 group-hover:text-white/80",
            open && "rotate-180 text-copper-light",
          )}
        />
      </button>

      <div
        aria-hidden={!open}
        className={cn(
          "grid transition-[grid-template-rows,opacity] duration-250 ease-out",
          open ? "grid-rows-[1fr] opacity-100" : "grid-rows-[0fr] opacity-0",
        )}
      >
        <div className="overflow-hidden">
          <ul className="ml-5 mt-1 space-y-0.5 border-l border-copper/25 pb-1 pl-2">
            {childLinks(true)}
          </ul>
        </div>
      </div>
    </div>
  );
}

function NavSection(props: { item: NavItem } & SidebarProps) {
  return (
    <Suspense fallback={null}>
      <NavSectionInner {...props} />
    </Suspense>
  );
}

export function Sidebar({ collapsed = false, onToggle, onNavigate }: SidebarProps) {
  const { user } = usePermissions();
  // Nothing is listed until the role is known, so a restricted page never flashes in the menu.
  const groups = user ? mainNavigation.map((group) => ({ ...group, items: filterNavigation(user, group.items) })).filter((group) => group.items.length > 0) : [];
  const utilities = user ? filterNavigation(user, utilityNavigation) : [];

  const navLink = (item: NavItem) => (
    <li key={item.href}>
      {item.children ? (
        <NavSection item={item} collapsed={collapsed} onNavigate={onNavigate} />
      ) : (
        <NavLink item={item} collapsed={collapsed} onNavigate={onNavigate} />
      )}
    </li>
  );

  return (
    <div
      className="relative flex h-full flex-col overflow-hidden text-white shadow-[6px_0_30px_-14px_rgb(19_29_38_/_0.45)]"
      style={{
        backgroundImage:
          "radial-gradient(ellipse 90% 35% at 0% 0%, rgb(196 116 63 / 0.16), transparent 65%), radial-gradient(ellipse 80% 35% at 100% 100%, rgb(78 104 120 / 0.2), transparent 70%), linear-gradient(180deg, #1f2d39 0%, #17232d 55%, #111b24 100%)",
      }}
    >
      <Brand collapsed={collapsed} />
      <div className="flex flex-1 flex-col overflow-y-auto overflow-x-hidden [scrollbar-color:rgba(255,255,255,0.16)_transparent] [scrollbar-width:thin]">
        <nav aria-label="Main" className="px-2.5 py-3.5">
          {groups.map((group, index) => (
            <div key={group.label} className={cn(index > 0 && "mt-4")}>
              {collapsed ? (
                index > 0 && <div className="mx-2 mb-3 border-t border-white/10" />
              ) : (
                <p className="px-3 pb-1.5 text-[10px] font-semibold uppercase tracking-[0.16em] text-steel-light/70">
                  {group.label}
                </p>
              )}
              <ul className="space-y-1">{group.items.map(navLink)}</ul>
            </div>
          ))}
        </nav>
        <div className="mt-auto border-t border-white/10 px-2.5 py-2.5">
          <ul className="space-y-1">{utilities.map(navLink)}</ul>
        </div>
      </div>
      {onToggle && (
        <div className="shrink-0 border-t border-white/10 bg-black/15 px-2.5 py-2">
          <button
            type="button"
            onClick={onToggle}
            aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"}
            className={cn(
              "flex h-9 w-full items-center gap-3 rounded-xl px-3 text-[13px] text-white/60 transition-colors hover:bg-white/[0.06] hover:text-white",
              collapsed && "justify-center px-0",
            )}
          >
            {collapsed ? <PanelLeftOpen className="size-4" /> : <PanelLeftClose className="size-4" />}
            {!collapsed && "Collapse"}
          </button>
        </div>
      )}
    </div>
  );
}
