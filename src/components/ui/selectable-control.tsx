import * as React from "react";
import { cva, type VariantProps } from "class-variance-authority";

import { cn } from "@/lib/utils";

const selectableControlVariants = cva(
  "inline-flex items-center justify-center transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 disabled:pointer-events-none disabled:opacity-50",
  {
    variants: {
      appearance: {
        card: "rounded-lg border text-center",
        pill: "rounded-full border",
      },
      size: {
        card: "gap-2 p-2",
        pill: "gap-1.5 px-3 py-1.5",
      },
      selected: {
        true: "border-primary bg-primary/5 font-bold text-primary",
        false: "border-border bg-background text-muted-foreground hover:border-foreground/30 hover:text-foreground",
      },
    },
    defaultVariants: {
      appearance: "pill",
      size: "pill",
      selected: false,
    },
  }
);

export interface SelectableControlProps
  extends React.ButtonHTMLAttributes<HTMLButtonElement>,
    VariantProps<typeof selectableControlVariants> {}

const SelectableControl = React.forwardRef<HTMLButtonElement, SelectableControlProps>(
  ({ className, appearance, size, selected, type = "button", ...props }, ref) => (
    <button
      ref={ref}
      type={type}
      data-state={selected ? "on" : "off"}
      aria-pressed={selected ?? undefined}
      className={cn(selectableControlVariants({ appearance, size, selected }), className)}
      {...props}
    />
  )
);
SelectableControl.displayName = "SelectableControl";

export { SelectableControl };
