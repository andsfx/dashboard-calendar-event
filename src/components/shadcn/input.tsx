import * as React from "react"
import { cn } from "cn"

function Input({ className, type, ...props }: React.ComponentProps<"input">) {
  return (
    <input
      type={type}
      data-slot="input"
      className={cn(
        "h-9 max-sm:min-h-11 w-full min-w-0 rounded-[var(--wf-radius-control)] border border-[var(--wf-rule-control)]! bg-[var(--wf-board)]! px-3 py-1 text-base text-[var(--wf-ink)] transition-[color,box-shadow,background-color] outline-none file:inline-flex file:h-7 file:border-0 file:bg-transparent file:text-sm file:font-medium file:text-foreground placeholder:text-[var(--wf-ink-muted)] focus-visible:border-[var(--wf-accent)] focus-visible:ring-3 focus-visible:ring-[var(--wf-accent-soft)] disabled:pointer-events-none disabled:cursor-not-allowed disabled:opacity-50 aria-invalid:border-destructive aria-invalid:ring-3 aria-invalid:ring-destructive/20 md:text-sm dark:aria-invalid:border-destructive/50 dark:aria-invalid:ring-destructive/40",
        className
      )}
      {...props}
    />
  )
}

export { Input }
