/* How a person is shown: initials, an icon for their work and what they have access to. */
import { Crown, Factory, Handshake, ReceiptText, ShoppingCart, Truck, UserRound, type LucideIcon } from "lucide-react";
import { AREA_IDS, AREAS } from "@/auth/permissions";
import type { AreaId, Subject } from "@/auth/types";
import { cn } from "@/lib/utils";

export const initials = (name: string) =>
  name
    .split(/\s+/)
    .map((word) => word[0])
    .slice(0, 2)
    .join("")
    .toUpperCase();

export const Avatar = ({ name, className }: { name: string; className?: string }) => (
  <span aria-hidden className={cn("grid size-8.5 shrink-0 place-items-center rounded-full bg-linear-to-br from-graphite to-steel text-xs font-semibold text-white ring-2 ring-copper/35", className)}>
    {initials(name)}
  </span>
);

export function workIcon({ isOwner, access }: Subject): LucideIcon {
  if (isOwner) return Crown;
  // What they do, not merely what they may look at.
  const does: [AreaId, LucideIcon][] = [
    ["purchase", ShoppingCart],
    ["manufacturing", Factory],
    ["sales", Handshake],
    ["billing", ReceiptText],
    ["dispatch", Truck],
  ];
  return does.find(([area]) => access[area] === "work" || access[area] === "full")?.[1] ?? UserRound;
}

const openAreas = ({ access }: Subject) => AREA_IDS.filter((area) => access[area] !== "none");

/** One line, e.g. "Purchase · Raw material stock": the person's own work, or else what they may look at. */
export function accessLine(who: Subject) {
  if (who.isOwner) return "Full access";
  const open = openAreas(who);
  const work = open.filter((area) => who.access[area] !== "view");
  return (work.length ? work : open).map((area) => AREAS[area].label).join(" · ") || "No access yet";
}

export function AccessChips({ who }: { who: Subject }) {
  const chips = who.isOwner
    ? [{ key: "all", text: "Everything, including users and settings" }]
    : openAreas(who).map((area) => ({ key: area, text: `${AREAS[area].label}: ${AREAS[area].levels.find((l) => l.level === who.access[area])?.label ?? ""}` }));
  if (chips.length === 0) return <span className="text-xs text-muted">No access yet</span>;
  return (
    <ul className="flex flex-wrap gap-1.5" aria-label="Access">
      {chips.map((chip) => (
        <li key={chip.key} className="rounded-full border border-line bg-canvas px-2 py-0.5 text-[11px] font-medium text-steel">
          {chip.text}
        </li>
      ))}
    </ul>
  );
}
