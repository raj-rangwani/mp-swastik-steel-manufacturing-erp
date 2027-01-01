"use client";

import { useSyncExternalStore } from "react";
import { CircleAlert, CircleCheck, X } from "lucide-react";
import { Toast } from "radix-ui";
import { toast, type ToastMessage } from "@/lib/toast";

const EMPTY: ToastMessage[] = [];

export function Toaster() {
  const messages = useSyncExternalStore(toast.subscribe, toast.snapshot, () => EMPTY);

  return (
    <Toast.Provider swipeDirection="right" duration={4500}>
      {messages.map((message) => (
        <Toast.Root
          key={message.id}
          onOpenChange={(open) => !open && toast.dismiss(message.id)}
          className="flex animate-pop items-start gap-3 rounded-xl border border-line bg-white p-3.5 shadow-lift"
        >
          {message.tone === "success" ? (
            <CircleCheck className="mt-0.5 size-4.5 shrink-0 text-success" />
          ) : (
            <CircleAlert className="mt-0.5 size-4.5 shrink-0 text-critical-dark" />
          )}
          <div className="min-w-0 flex-1">
            <Toast.Title className="text-[13px] font-semibold">{message.title}</Toast.Title>
            {message.description && (
              <Toast.Description className="mt-0.5 text-xs text-muted">{message.description}</Toast.Description>
            )}
          </div>
          <Toast.Close aria-label="Dismiss" className="rounded p-0.5 text-muted hover:text-ink">
            <X className="size-3.5" />
          </Toast.Close>
        </Toast.Root>
      ))}
      <Toast.Viewport className="fixed left-1/2 top-3 z-70 flex w-[min(360px,calc(100vw-2rem))] -translate-x-1/2 flex-col lg:bottom-4 lg:left-4 lg:top-auto lg:translate-x-0 gap-2 outline-none" />
    </Toast.Provider>
  );
}
