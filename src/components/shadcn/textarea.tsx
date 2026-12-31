import * as React from "react"
import { cn } from "cn"

function Textarea({ className, ...props }: React.ComponentProps<"textarea">) {
  return (
    <textarea
      data-slot="textarea"
      className={cn(
        "flex field-sizing-content min-h-16 w-full resize-none rounded-[var(--wf-radius-control)] border border-[var(--wf-rule-control)]! bg-[var(--wf-board)]! px-3 py-3 text-base text-[var(--wf-ink)] transition-[color,box-shadow,background-color] outline-none placeholder:text-[var(--wf-ink-muted)] focus-visible:border-[var(--wf-accent)] focus-visible:ring-3 focus-visible:ring-[var(--wf-accent-soft)] disabled:cursor-not-allowed disabled:opacity-50 aria-invalid:border-destructive aria-invalid:ring-3 aria-invalid:ring-destructive/20 md:text-sm dark:aria-invalid:border-destructive/50 dark:aria-invalid:ring-destructive/40",
        className
      )}
      {...props}
    />
  )
}

export { Textarea }
