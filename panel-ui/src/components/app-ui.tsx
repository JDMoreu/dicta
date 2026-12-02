import type { ComponentProps, MouseEvent, ReactNode } from "react"
import { Button } from "@/components/ui/button"
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip"
import { Icon } from "@/components/Icon"
import { TopActions } from "@/components/top-actions"
import { cn } from "@/lib/utils"

type DesktopApi = { drag_window?: () => unknown }

/**
 * La barra de ventana va superpuesta (ver `.dtbar` en index.css): su hueco de
 * arrastre es la franja de 20 px de arriba. La fila del título hace de barra
 * de título también: pulsar en su parte vacía (o en el texto) mueve la
 * ventana, como en una ventana nativa. Solo en la ventana de escritorio
 * (`html.dt-desktop`, que pone panel/desktop.js) y nunca sobre un control.
 */
function dragFromHead(e: MouseEvent<HTMLDivElement>) {
  if (e.button !== 0) return
  if (!document.documentElement.classList.contains("dt-desktop")) return
  const target = e.target as HTMLElement
  if (target.closest("button, a, input, select, textarea, [role], [tabindex]")) return
  const api = (window as { pywebview?: { api?: DesktopApi } }).pywebview?.api
  if (typeof api?.drag_window !== "function") return
  e.preventDefault()
  void api.drag_window()
}

export function PaneHead({
  title,
  hint,
  children,
}: {
  title: string
  hint?: string
  children?: ReactNode
}) {
  // Propuesta C: título y ayuda en una línea; a la derecha, el estado de la
  // actualización (antes en el pie de la ventana).
  return (
    <div
      data-pane-head
      onMouseDown={dragFromHead}
      className="mb-[18px] flex min-h-[34px] flex-wrap items-center gap-x-3.5 gap-y-2"
    >
      {/* Título y ayuda centrados en una fila de 34 px, como el mockup. */}
      <div className="flex min-w-0 flex-1 flex-wrap items-center gap-x-3.5 gap-y-0.5">
        <h1 className="font-display text-fs-display leading-7 font-[650] tracking-[-0.015em]">
          {title}
        </h1>
        {hint ? (
          <p className="text-fs-body leading-[17px] text-text-2">{hint}</p>
        ) : null}
        {children}
      </div>
      <TopActions />
    </div>
  )
}

export function SettingsGroup({
  title,
  hint,
  children,
  className,
  action,
  stacked,
  columns,
}: {
  title?: string
  hint?: string
  children: ReactNode
  className?: string
  action?: ReactNode
  /** Propuesta C: la ayuda va bajo el título y las filas empiezan justo debajo. */
  stacked?: boolean
  /**
   * Filas en rejilla: una columna con poco lienzo y dos desde 880 px, con los
   * filetes entre celdas. Lo que lleve `col-span-full` ocupa la fila entera.
   */
  columns?: boolean
}) {
  return (
    <section
      className={cn(
        "overflow-hidden rounded-[14px] bg-card shadow-lift",
        className,
      )}
    >
      {stacked && (title || hint) ? (
        <header className="px-4 pt-3.5 pb-1">
          <h3 className="text-fs-body leading-[18px] font-semibold tracking-[0.005em]">
            {title}
          </h3>
          {hint ? (
            <p className="text-fs-secondary leading-4 text-text-2">{hint}</p>
          ) : null}
        </header>
      ) : title || hint || action ? (
        <header className="flex items-center justify-between gap-3 px-4 pt-3.5 pb-2.5">
          <h3 className="text-fs-body leading-4 font-semibold tracking-[0.005em]">
            {title}
          </h3>
          {action ?? (
            <span className="max-w-[62%] text-right text-fs-micro leading-4 text-muted-foreground">
              {hint}
            </span>
          )}
        </header>
      ) : null}
      {columns ? (
        <div className="filas-rejilla grid grid-flow-row-dense gap-px @min-[880px]:grid-cols-2">
          {children}
        </div>
      ) : (
        <div className="divide-y divide-border/60">{children}</div>
      )}
    </section>
  )
}

export function Tile({
  icon,
  tone = "accent",
  size = 16,
  className,
}: {
  icon: string
  tone?: "accent" | "danger" | "ok" | "neutral"
  size?: number
  className?: string
}) {
  return (
    <span
      className={cn(
        "grid size-8 shrink-0 place-items-center rounded-[10px] ring-1",
        tone === "accent" &&
          "bg-primary/9 text-primary ring-primary/12 dark:bg-primary/12",
        tone === "danger" &&
          "bg-destructive/9 text-destructive ring-destructive/15",
        tone === "ok" && "bg-success/10 text-success ring-success/15",
        tone === "neutral" &&
          "bg-secondary text-muted-foreground ring-border",
        className,
      )}
    >
      <Icon name={icon} size={size} />
    </span>
  )
}

export function SettingsRow({
  icon,
  title,
  sub,
  control,
  children,
  tone,
  className,
  stack,
  narrowStack,
  below,
  compact,
}: {
  icon: string
  title: ReactNode
  sub?: ReactNode
  control?: ReactNode
  children?: ReactNode
  tone?: "accent" | "danger" | "ok" | "neutral"
  className?: string
  stack?: boolean
  /** Con poco ancho (ventana mínima) el control baja bajo el título. */
  narrowStack?: boolean
  /** El control va siempre en su propia línea, a todo el ancho (columnas). */
  below?: boolean
  /** Propuesta C: filas de 54 px (8 px arriba y abajo), como el mockup. */
  compact?: boolean
}) {
  if (stack) {
    return (
      <div className={cn("px-4 py-3.5", className)}>
        <div className="flex items-start gap-3">
          <Tile icon={icon} tone={tone} />
          <div className="min-w-0 flex-1 pt-0.5">
            <div className="text-fs-body leading-[18px] font-semibold">
              {title}
            </div>
            {sub ? (
              <div className="mt-0.5 text-fs-secondary leading-4 text-muted-foreground">
                {sub}
              </div>
            ) : null}
          </div>
          {control ? <div className="flex shrink-0 items-center gap-2">{control}</div> : null}
        </div>
        {children ? <div className="mt-3">{children}</div> : null}
      </div>
    )
  }
  return (
    <div
      className={cn(
        "flex items-center gap-3 px-4",
        compact ? "min-h-[54px] py-2" : "min-h-[56px] py-2.5",
        narrowStack && "@max-[640px]:flex-wrap",
        below && "flex-wrap",
        className,
      )}
    >
      <Tile icon={icon} tone={tone} />
      <div className="min-w-0 flex-1">
        <div className="text-fs-body leading-[18px] font-semibold">{title}</div>
        {sub ? (
          <div className="mt-0.5 text-fs-secondary leading-4 text-muted-foreground">
            {sub}
          </div>
        ) : null}
      </div>
      {control ? (
        <div
          className={cn(
            "flex shrink-0 items-center gap-2",
            narrowStack && "@max-[640px]:basis-full @max-[640px]:pl-11 @max-[640px]:*:w-full",
            below && "basis-full pb-1 pl-11 *:w-full",
          )}
        >
          {control}
        </div>
      ) : null}
      {children}
    </div>
  )
}

export function ValuePill({
  children,
  className,
  tone = "neutral",
}: {
  children: ReactNode
  className?: string
  tone?: "neutral" | "accent" | "danger" | "ok"
}) {
  return (
    <span
      className={cn(
        // `leading-none` + un pelín de padding inferior: la caja de línea de la
        // fuente reserva espacio de descendente y el número quedaba pegado
        // arriba (más aire abajo que arriba). Así el texto queda centrado de
        // verdad dentro de la píldora.
        "inline-flex h-7 min-w-[54px] items-center justify-center rounded-full px-2.5 pt-[2px] pb-[2px] font-mono text-fs-micro leading-none tabular-nums ring-1",
        tone === "neutral" &&
          "bg-secondary text-text-2 ring-border/80",
        tone === "accent" && "bg-primary/10 text-primary ring-primary/15",
        tone === "danger" &&
          "bg-destructive/6 text-destructive ring-destructive/15",
        tone === "ok" && "bg-success/6 text-success ring-success/15",
        className,
      )}
    >
      {children}
    </span>
  )
}

export function Tag({
  children,
  tone = "wait",
}: {
  children: ReactNode
  tone?: "wait" | "run" | "ok" | "err" | "neutral"
}) {
  return (
    <span
      className={cn(
        "inline-flex h-6 items-center gap-1.5 rounded-full px-2.5 text-fs-micro font-semibold ring-1",
        tone === "wait" && "bg-secondary text-text-2 ring-border",
        tone === "run" && "bg-primary/10 text-primary ring-primary/15",
        tone === "ok" && "bg-success/6 text-success ring-success/15",
        tone === "err" &&
          "bg-destructive/6 text-destructive ring-destructive/15",
        tone === "neutral" && "bg-secondary text-muted-foreground ring-border",
      )}
    >
      {children}
    </span>
  )
}

export function Hint({
  children,
  className,
}: {
  children: ReactNode
  className?: string
}) {
  return (
    <p className={cn("text-fs-secondary leading-4 text-muted-foreground", className)}>
      {children}
    </p>
  )
}

export type StatusTone = "ok" | "err" | "wait"

/**
 * Aviso de resultado de una acción, igual en toda la app: 11 px, color por tono
 * y anunciado al lector de pantalla (`alert` si es un error, `status` si no).
 * `live={false}` cuando ya lo anuncia otra región (p. ej. dentro de un botón).
 */
export function Status({
  tone = "wait",
  live = true,
  children,
  className,
  title,
}: {
  tone?: StatusTone
  live?: boolean
  children: ReactNode
  className?: string
  title?: string
}) {
  return (
    <span
      role={live ? (tone === "err" ? "alert" : "status") : undefined}
      title={title}
      className={cn(
        "text-fs-micro",
        tone === "ok" && "text-success",
        tone === "err" && "text-destructive",
        tone === "wait" && "text-text-2",
        className,
      )}
    >
      {children}
    </span>
  )
}

export function TipButton({
  label,
  children,
  side = "top",
  ...props
}: ComponentProps<typeof Button> & {
  label: string
  side?: "top" | "bottom" | "left" | "right"
}) {
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <Button aria-label={label} {...props}>
          {children}
        </Button>
      </TooltipTrigger>
      <TooltipContent side={side}>{label}</TooltipContent>
    </Tooltip>
  )
}

export function EmptyState({
  icon,
  title,
  hint,
  action,
}: {
  icon: string
  title: string
  hint?: string
  action?: ReactNode
}) {
  return (
    <div className="flex flex-col items-center justify-center px-6 py-10 text-center">
      <div className="relative mb-3 grid size-12 place-items-center rounded-full bg-primary/8 text-primary ring-1 ring-primary/10">
        <span
          aria-hidden
          className="absolute inset-0 rounded-full opacity-40 blur-md"
          style={{ background: "var(--brand-gradient)" }}
        />
        <Icon name={icon} size={21} className="relative" />
      </div>
      <p className="max-w-[380px] text-fs-body leading-5 font-medium">
        {title}
      </p>
      {hint ? (
        <p className="mt-1 max-w-[380px] text-fs-secondary leading-4 text-muted-foreground">
          {hint}
        </p>
      ) : null}
      {action ? <div className="mt-4">{action}</div> : null}
    </div>
  )
}

export function Spinner({ className }: { className?: string }) {
  return (
    <span
      aria-hidden
      className={cn(
        "inline-block size-3.5 animate-spin rounded-full border-[1.5px] border-current border-t-transparent",
        className,
      )}
    />
  )
}

export function Divider() {
  return <div className="h-px bg-border/60" />
}
