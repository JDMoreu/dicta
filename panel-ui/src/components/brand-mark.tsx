/**
 * Marca de Dicta para el panel: **onda y cursor**, el mismo dibujo que
 * `dicta_icon.mark_wave_caret` (bandeja, ventana, favicon y `.exe`), sin el
 * azulejo.
 *
 * Es un port literal de la geometría de Python (rejilla de 180 unidades), no
 * un icono nuevo: tres cápsulas en el azul de acción que terminan en un cursor
 * de texto con sus dos remates. Como en Python, el trazo depende de los
 * píxeles físicos: grueso hasta 47 px y fino desde 48 px (con
 * `devicePixelRatio`, a 200 % la marca de 26 px usa el trazo fino). La rejilla
 * entera que Python usa por debajo de 28 px no hace falta aquí: es un SVG y el
 * navegador lo suaviza; con ella el cursor de 26 px se leía como «[».
 */

interface Piece {
  x: number
  y: number
  w: number
  h: number
  r: number
  caret?: boolean
}

/**
 * Piezas de la marca en la rejilla de 180 unidades de `mark_wave_caret`.
 * `thin` es el trazo de 48 px en adelante; si no, el de 28 a 47 px.
 */
function pieces(thin: boolean): Piece[] {
  const xs = thin ? [30, 60, 90] : [29, 63, 97]
  const bw = thin ? 18 : 22
  const hs = thin ? [48, 92, 64] : [52, 96, 68]
  const sx = thin ? 134 : 139
  const sw = thin ? 8 : 12
  const parts: Piece[] = xs.map((x, i) => ({
    x,
    y: 90 - hs[i] / 2,
    w: bw,
    h: hs[i],
    r: bw / 2,
  }))
  // Cursor: asta y sus dos remates de I-beam, centrados en el asta.
  parts.push({ x: sx, y: 34, w: sw, h: 112, r: sw / 2, caret: true })
  const capx = sx + sw / 2 - 12
  for (const y of [34, 140]) parts.push({ x: capx, y, w: 24, h: 6, r: 3, caret: true })
  return parts
}

export function BrandMark({ size = 26, className }: { size?: number; className?: string }) {
  const dpr = typeof window === "undefined" ? 1 : window.devicePixelRatio || 1
  const parts = pieces(size * dpr >= 48)
  return (
    <svg
      aria-hidden
      data-brand
      viewBox="0 0 180 180"
      width={size}
      height={size}
      className={className}
    >
      {parts.map((p, i) => (
        <rect
          key={i}
          x={p.x}
          y={p.y}
          width={p.w}
          height={p.h}
          rx={Math.min(p.r, p.w / 2, p.h / 2)}
          fill={p.caret ? "var(--mark-caret)" : "var(--primary)"}
        />
      ))}
    </svg>
  )
}
