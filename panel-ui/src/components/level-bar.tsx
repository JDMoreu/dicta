import { Icon } from "@/components/Icon"
import { DB_CEIL, DB_FLOOR, DB_SCALE, fmtDb, meterPct } from "@/lib/meter"
import { cn } from "@/lib/utils"

/**
 * Pista de nivel de la app (el estilo de «Entrada y umbral»): una línea fina
 * redondeada con el nivel en el acento, de un solo tono. Con `thrPct` el nivel
 * se atenúa hasta el umbral (lo que se ignora) y va lleno por encima, y se
 * pinta el marcador del umbral (una línea vertical clara con su pulgar).
 * Solo dibuja: quien la usa pone la interacción (el umbral de Dictado).
 */
export function LevelTrack({
  levelPct,
  thrPct,
  className,
}: {
  levelPct: number
  thrPct?: number
  className?: string
}) {
  const fill =
    thrPct === undefined
      ? "var(--primary)"
      : `linear-gradient(to right, color-mix(in srgb, var(--primary) 38%, transparent) 0 ${thrPct}%, var(--primary) ${thrPct}% 100%)`
  return (
    <span aria-hidden className={cn("relative flex h-6 w-full items-center", className)}>
      <span className="relative block h-1.5 w-full overflow-hidden rounded-full bg-surface-3">
        <span
          className="absolute inset-0 transition-[clip-path] duration-(--t-micro) ease-out"
          style={{
            background: fill,
            clipPath: `inset(0 ${100 - Math.max(0, Math.min(100, levelPct))}% 0 0)`,
          }}
        />
      </span>
      {thrPct !== undefined ? (
        <span
          className="pointer-events-none absolute top-1/2 h-5 w-1 -translate-x-1/2 -translate-y-1/2 rounded-full bg-foreground ring-2 ring-card transition-transform duration-(--t-micro) group-active:scale-y-110"
          style={{ left: `${thrPct}%` }}
        />
      ) : null}
    </span>
  )
}

/** Marcas de la escala bajo una pista: −80 … 0 dB (el 0 lleva la unidad). */
export function DbScale({ className }: { className?: string }) {
  return (
    <span
      aria-hidden
      className={cn(
        "flex justify-between text-fs-micro leading-4 text-text-3 tabular-nums",
        className,
      )}
    >
      {DB_SCALE.map((db) => (
        <span key={db}>{db === 0 ? "0 dB" : `−${Math.abs(db)}`}</span>
      ))}
    </span>
  )
}

/**
 * Nivel de una fuente de audio en una línea: etiqueta, la pista de nivel (la
 * misma de «Entrada y umbral») y la cifra en dB. Las tres piezas son hijas
 * directas de la rejilla del padre (`display: contents`), así varias filas
 * comparten columnas y las pistas y las cifras quedan alineadas.
 */
export function LevelBar({
  label,
  icon,
  level,
  db,
  active,
  paused,
}: {
  label: string
  icon: string
  level?: number
  db?: number
  active: boolean
  paused?: boolean
}) {
  const dbNum = Number(db)
  const hasDb = Number.isFinite(dbNum)
  const rawLvl = Number(level)
  const live = active && !paused
  // Misma escala lineal en dB que la barra de Dictado; sin dB (Dicta antiguo),
  // el nivel 0..1 tal cual.
  const pct = hasDb
    ? meterPct(dbNum)
    : Math.max(0, Math.min(1, Number.isFinite(rawLvl) ? rawLvl : 0)) * 100
  const dbText = hasDb && live ? fmtDb(Math.min(DB_CEIL, dbNum)) : "—"

  return (
    <div data-meter-row className="contents">
      <span className="flex min-w-0 items-center gap-1.5 text-fs-secondary leading-4 font-medium text-text-2">
        <Icon name={icon} size={13} className="shrink-0 text-text-3" />
        <span className="truncate">{label}</span>
      </span>
      <span
        role="meter"
        aria-label={label}
        aria-valuemin={DB_FLOOR}
        aria-valuemax={DB_CEIL}
        aria-valuenow={hasDb ? Math.round(Math.max(DB_FLOOR, Math.min(DB_CEIL, dbNum))) : DB_FLOOR}
        aria-valuetext={dbText}
        className={cn("min-w-0", paused && "opacity-50")}
      >
        <LevelTrack levelPct={live ? pct : 0} />
      </span>
      <span className="text-right text-fs-secondary leading-4 text-text-2 tabular-nums">
        {dbText}
      </span>
    </div>
  )
}
