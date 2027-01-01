"use client";

import { useState, useSyncExternalStore } from "react";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { TooltipProvider } from "@/components/ui/tooltip";
import { cn } from "@/lib/utils";
import { Sidebar } from "./sidebar";
import { Topbar } from "./topbar";

const STORAGE_KEY = "erp.sidebar-collapsed";
const listeners = new Set<() => void>();

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

// Falls back to memory when storage is blocked.
let memoryValue = false;
function readCollapsed() {
  try {
    return localStorage.getItem(STORAGE_KEY) === "1";
  } catch {
    return memoryValue;
  }
}

function writeCollapsed(value: boolean) {
  memoryValue = value;
  try {
    localStorage.setItem(STORAGE_KEY, value ? "1" : "0");
  } catch {}
  listeners.forEach((listener) => listener());
}

export function AppShell({ children }: { children: React.ReactNode }) {
  const collapsed = useSyncExternalStore(subscribe, readCollapsed, () => false);
  const [menuOpen, setMenuOpen] = useState(false);

  return (
    <TooltipProvider delayDuration={100}>
      <div className="flex min-h-screen">
        <aside className={cn("sticky top-0 hidden h-screen shrink-0 lg:block print:hidden!", collapsed ? "w-16" : "w-60")}>
          <Sidebar collapsed={collapsed} onToggle={() => writeCollapsed(!collapsed)} />
        </aside>

        <Dialog open={menuOpen} onOpenChange={setMenuOpen}>
          <DialogContent side="left">
            <DialogTitle className="sr-only">Navigation</DialogTitle>
            <DialogDescription className="sr-only">ERP modules</DialogDescription>
            <Sidebar onNavigate={() => setMenuOpen(false)} />
          </DialogContent>
        </Dialog>

        <div className="flex min-w-0 flex-1 flex-col">
          <Topbar onOpenMenu={() => setMenuOpen(true)} />
          <main className="mx-auto w-full max-w-[1600px] flex-1 p-4 lg:p-6 print:p-0">{children}</main>
        </div>
      </div>
    </TooltipProvider>
  );
}
