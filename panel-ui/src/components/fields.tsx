import type { ReactNode } from "react"
import { Icon } from "@/components/Icon"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group"
import { cn } from "@/lib/utils"

export interface FieldOption {
  value: string
  label: string
  disabled?: boolean
  note?: string
  badge?: string
  icon?: string
}

export function SelectField({
  value,
  options,
  onChange,
  ariaLabel,
  className,
  disabled,
  placeholder,
}: {
  value: string
  options: FieldOption[]
  onChange: (value: string) => void
  ariaLabel: string
  className?: string
  disabled?: boolean
  placeholder?: string
}) {
  return (
    <Select value={value} onValueChange={onChange} disabled={disabled}>
      <SelectTrigger
        aria-label={ariaLabel}
        className={cn(
          "h-8 w-[228px] max-w-full rounded-lg border-border/80 bg-secondary px-2.5 text-fs-body font-medium shadow-none transition-colors hover:border-border hover:bg-secondary focus-visible:ring-2 focus-visible:ring-ring data-[size=default]:h-8 data-[state=open]:rounded-b-none data-[state=open]:border-b-transparent dark:bg-secondary dark:hover:bg-secondary",
          className,
        )}
      >
        <SelectValue placeholder={placeholder} />
      </SelectTrigger>
      <SelectContent
        position="popper"
        align="end"
        side="bottom"
        sideOffset={0}
        avoidCollisions={false}
        collisionPadding={8}
        className="w-[var(--radix-select-trigger-width)] min-w-[var(--radix-select-trigger-width)] rounded-lg rounded-t-none border-border/80 border-t-foreground/15 bg-secondary shadow-[0_16px_32px_-18px_rgba(0,0,0,0.55)] [&_[data-slot=select-viewport]]:min-w-0"
      >
        {options.map((o) => (
          <SelectItem
            key={o.value}
            value={o.value}
            disabled={o.disabled}
            title={o.note || o.label}
            className="h-8 rounded-none pr-7 pl-2 text-fs-body"
          >
            {o.icon ? <Icon name={o.icon} size={14} /> : null}
            <span className="min-w-0 flex-1 truncate">{o.label}</span>
            {o.badge ? (
              <span className="shrink-0 rounded-full bg-primary/10 px-1.5 text-fs-micro font-semibold text-primary">
                {o.badge}
              </span>
            ) : null}
            {o.note ? (
              <span className="min-w-0 max-w-[45%] truncate text-fs-micro text-muted-foreground">
                {o.note}
              </span>
            ) : null}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  )
}

export function Segmented({
  value,
  options,
  onChange,
  ariaLabel,
  className,
}: {
  value: string
  options: { value: string; label: ReactNode }[]
  onChange: (value: string) => void
  ariaLabel: string
  className?: string
}) {
  const index = options.findIndex((o) => o.value === value)
  return (
    <ToggleGroup
      type="single"
      value={value}
      aria-label={ariaLabel}
      onValueChange={(v) => {
        if (v) onChange(v)
      }}
      className={cn(
        // Rejilla de columnas iguales: todas miden lo que la opción más ancha,
        // así un único pulgar se desliza con `transform` de una a otra.
        "relative grid h-8 auto-cols-fr grid-flow-col gap-0 rounded-lg bg-secondary p-0.5 ring-1 ring-border/70",
        className,
      )}
    >
      {index >= 0 ? (
        <span
          aria-hidden
          className="pointer-events-none absolute top-0.5 bottom-0.5 left-0.5 rounded-md bg-card shadow-lift transition-transform duration-(--t-fast) ease-(--ease-spring) motion-reduce:transition-none"
          style={{
            width: `calc((100% - 4px) / ${options.length})`,
            transform: `translateX(${index * 100}%)`,
          }}
        />
      ) : null}
      {options.map((o) => (
        <ToggleGroupItem
          key={o.value}
          value={o.value}
          className="relative h-7 min-w-[64px] rounded-md data-[spacing=0]:rounded-md data-[spacing=0]:first:rounded-l-md data-[spacing=0]:last:rounded-r-md px-3 text-fs-secondary font-medium text-muted-foreground transition-[color,scale] duration-(--t-micro) hover:bg-transparent hover:text-foreground active:scale-[0.97] data-[state=on]:bg-transparent data-[state=on]:text-foreground"
        >
          {o.label}
        </ToggleGroupItem>
      ))}
    </ToggleGroup>
  )
}
