import { Icon } from "@/components/Icon"
import { cn } from "@/lib/utils"

/**
 * Suelo del medidor: -80 dBFS, el rango completo que muestra un vúmetro de voz.
 * Con este suelo el ruido de fondo de una sala enciende varias rayas (se ve que
 * la entrada está viva) y al hablar sube el resto del recorrido.
 */
const DB_FLOOR = -80
const DB_CEIL = 0
const SEGMENTS = 48

/** «−18 dB» con el signo menos tipográfico, como el resto de cifras en dB. */
const dbLabel = (db: number) => {
  const v = Math.round(Math.min(DB_CEIL, db))
  return `${v < 0 ? "−" : ""}${Math.abs(v)} dB`
}

/**
 * Nivel de una fuente de audio en una línea: etiqueta, rayas de un solo tono
 * (el acento de la app) y la cifra en dB. Las tres piezas son hijas directas
 * de la rejilla del padre (`display: contents`), así varias filas comparten
 * columnas y las barras y las cifras quedan alineadas.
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
  const pct = !hasDb
    ? Math.max(0, Math.min(1, Number.isFinite(rawLvl) ? rawLvl : 0)) * 100
    : Math.pow(
        Math.max(
          0,
          Math.min(1, (dbNum - DB_FLOOR) / (DB_CEIL - DB_FLOOR)),
        ),
        // Curva suave: el ruido de fondo (-60..-75 dB) se queda en la parte
        // baja pero visible, y la voz sube el resto del recorrido.
        0.65,
      ) * 100
  const live = active && !paused
  const shown = live ? pct : 0
  // Señal mínima visible: si hay algo de audio se encienden unas rayas aunque
  // el nivel caiga por debajo del suelo, para que se vea que la entrada está viva.
  const audible = live && hasDb && dbNum > -88
  const lit = Math.max(Math.round((shown / 100) * SEGMENTS), audible ? 3 : 0)
  const dbText = hasDb && live ? dbLabel(dbNum) : "—"

  return (
    <div data-meter-row className="contents">
      <span className="flex min-w-0 items-center gap-1.5 text-fs-secondary leading-4 font-medium text-text-2">
        <Icon name={icon} size={13} className="shrink-0 text-text-3" />
        <span className="truncate">{label}</span>
      </span>
      <span
        className="flex h-2.5 min-w-0 items-center gap-[2px]"
        role="meter"
        aria-label={label}
        aria-valuemin={DB_FLOOR}
        aria-valuemax={DB_CEIL}
        aria-valuenow={hasDb ? Math.round(Math.max(DB_FLOOR, Math.min(DB_CEIL, dbNum))) : DB_FLOOR}
        aria-valuetext={dbText}
      >
        {Array.from({ length: SEGMENTS }, (_, i) => (
          <span
            key={i}
            className={cn(
              "h-full min-w-0 flex-1 rounded-[2px] transition-colors duration-(--t-micro)",
              i < lit ? "bg-primary" : "bg-surface-3",
            )}
          />
        ))}
      </span>
      <span className="text-right text-fs-secondary leading-4 text-text-2 tabular-nums">
        {dbText}
      </span>
    </div>
  )
}
