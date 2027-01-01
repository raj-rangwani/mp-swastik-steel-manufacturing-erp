"use client";

import { X } from "lucide-react";
import { Dialog as DialogPrimitive } from "radix-ui";
import { cn } from "@/lib/utils";

export const Dialog = DialogPrimitive.Root;
export const DialogTrigger = DialogPrimitive.Trigger;
export const DialogClose = DialogPrimitive.Close;
export const DialogTitle = DialogPrimitive.Title;
export const DialogDescription = DialogPrimitive.Description;

export function DialogContent({
  className,
  children,
  side,
  ...props
}: React.ComponentProps<typeof DialogPrimitive.Content> & { side?: "left" | "right" }) {
  return (
    <DialogPrimitive.Portal>
      <DialogPrimitive.Overlay className="fixed inset-0 z-40 animate-fade bg-charcoal/55" />
      <DialogPrimitive.Content
        className={cn(
          "fixed z-50 bg-white shadow-xl",
          !side && "data-[state=open]:animate-pop",
          side === "left"
            ? "inset-y-0 left-0 w-64"
            : side === "right"
            ? "inset-y-0 right-0 flex w-full max-w-3xl flex-col data-[state=open]:animate-slide"
            : "left-1/2 top-1/2 w-[calc(100%-2rem)] max-w-md -translate-x-1/2 -translate-y-1/2 rounded-xl border border-line p-6",
          className,
        )}
        {...props}
      >
        {children}
        {side !== "left" && (
          <DialogPrimitive.Close
            className="absolute right-3 top-3 rounded p-1 text-steel hover:bg-canvas hover:text-ink"
            aria-label="Close"
          >
            <X className="size-4" />
          </DialogPrimitive.Close>
        )}
      </DialogPrimitive.Content>
    </DialogPrimitive.Portal>
  );
}
