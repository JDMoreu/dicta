/**
 * Escala de los medidores de nivel en dBFS, compartida por «Entrada y umbral»
 * (Dictado) y los medidores de la grabación de reunión: de −80 a 0 dB, lineal
 * en dB, así una misma cifra cae en el mismo punto en las dos barras.
 */
export const DB_FLOOR = -80
export const DB_CEIL = 0

/** Marcas de la escala bajo la barra, en dB. */
export const DB_SCALE = [-80, -60, -40, -20, 0]

/** Amplitud lineal (RMS) → dBFS. */
export const dbOf = (v: number) => (v > 0 ? 20 * Math.log10(v) : -Infinity)

/** dBFS → amplitud lineal. */
export const linOfDb = (db: number) => Math.pow(10, db / 20)

/** Posición 0..100 de una cifra en dB dentro del recorrido de la barra. */
export const meterPct = (db: number) =>
  Math.max(
    0,
    Math.min(
      100,
      ((Math.max(DB_FLOOR, Math.min(DB_CEIL, db)) - DB_FLOOR) / (DB_CEIL - DB_FLOOR)) * 100,
    ),
  )

/** «−57 dB» con el signo menos tipográfico. */
export const fmtDb = (db: number) => {
  const v = Math.round(db)
  return `${v < 0 ? "−" : ""}${Math.abs(v)} dB`
}
