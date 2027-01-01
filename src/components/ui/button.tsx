import { cva, type VariantProps } from "class-variance-authority";
import { Slot } from "radix-ui";
import { cn } from "@/lib/utils";

const buttonVariants = cva(
  "inline-flex items-center justify-center gap-2 whitespace-nowrap rounded-lg text-sm font-medium transition-all duration-200 active:translate-y-px disabled:pointer-events-none disabled:opacity-50 [&_svg]:size-4 [&_svg]:shrink-0",
  {
    variants: {
      variant: {
        default:
          "bg-linear-to-b from-copper to-copper-dark text-white shadow-copper hover:-translate-y-px hover:from-[#cf7e48] hover:to-[#8b481f] hover:shadow-[0_8px_20px_-4px_rgb(196_116_63_/_0.48)]",
        outline:
          "border border-line bg-white/95 text-ink shadow-card hover:-translate-y-px hover:border-copper-light/70 hover:bg-white hover:shadow-lift",
        ghost: "text-steel hover:bg-steel/8 hover:text-charcoal",
        // Money in, approvals and other steps that complete something.
        success:
          "bg-linear-to-b from-emerald-600 to-emerald-700 text-white shadow-success hover:-translate-y-px hover:from-emerald-600 hover:to-emerald-800",
        // Cancelling, rejecting, reversing and deleting.
        danger:
          "border border-red-300 bg-red-50 text-red-700 hover:-translate-y-px hover:border-red-400 hover:bg-red-100",
      },
      size: {
        default: "h-9 px-4",
        sm: "h-8 px-3 text-[13px]",
        icon: "size-9",
      },
    },
    defaultVariants: { variant: "default", size: "default" },
  },
);

export function Button({
  className,
  variant,
  size,
  asChild = false,
  type = "button",
  ...props
}: React.ComponentProps<"button"> & VariantProps<typeof buttonVariants> & { asChild?: boolean }) {
  const Component = asChild ? Slot.Root : "button";
  return (
    <Component
      className={cn(buttonVariants({ variant, size }), className)}
      data-variant={variant ?? "default"}
      {...(!asChild && { type })}
      {...props}
    />
  );
}
