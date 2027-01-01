import { cn } from "@/lib/utils";

export function Card({ className, ...props }: React.ComponentProps<"div">) {
  return (
    <div
      className={cn(
        "rounded-2xl border border-line/90 bg-white/95 shadow-card ring-1 ring-inset ring-white/80 transition-[box-shadow,border-color,transform] duration-200",
        className,
      )}
      {...props}
    />
  );
}
