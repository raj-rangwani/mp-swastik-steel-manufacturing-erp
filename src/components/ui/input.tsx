import { cn } from "@/lib/utils";

const fieldClass =
  "w-full rounded-lg border border-line bg-white/95 px-3 text-sm shadow-[0_1px_2px_rgb(19_29_38_/_0.04)] transition-all duration-150 placeholder:text-muted/70 hover:border-steel/45 focus:border-copper focus:bg-white focus:outline-none focus:ring-3 focus:ring-copper/15 disabled:cursor-not-allowed disabled:bg-canvas disabled:text-muted aria-invalid:border-critical-dark aria-invalid:focus:ring-critical/15";

export function Input({ className, ...props }: React.ComponentProps<"input">) {
  return <input className={cn(fieldClass, "h-9", className)} {...props} />;
}

export function Textarea({ className, ...props }: React.ComponentProps<"textarea">) {
  return <textarea className={cn(fieldClass, "min-h-20 py-2", className)} {...props} />;
}
