/**
 * Lectura de un .md guardado para mostrarlo con formato en «Audios y
 * documentos». Solo cambia cómo se ve: el fichero no se toca. Se omite lo que
 * la tarjeta ya cuenta (título «# Audio» / «# Reunión», línea «*Duración …*» y
 * el encabezado «## Transcripción»); el texto transcrito sale íntegro.
 */

export type DocBlock =
  | { kind: "heading"; text: string }
  | { kind: "paragraph"; text: string }
  | { kind: "list"; items: string[] }

export type Inline = { text: string; mark?: "strong" | "em" }

const TITLE = /^#\s+/
const META = /^\*Duración \d+:\d{2}(?::\d{2})? · .*\*$/
const REDUNDANT = /^##\s+Transcripción$/
const HEADING = /^#{1,6}\s+(.+)$/
const ITEM = /^[-*]\s+(.+)$/

export function parseDoc(md: string): DocBlock[] {
  const out: DocBlock[] = []
  let lines: string[] = []
  // Las listas solo se interpretan en «Temas»: en el texto dictado, un guion
  // inicial es parte de lo que se dijo y se respeta tal cual.
  let inTopics = false
  let first = true

  const flush = () => {
    if (!lines.length) return
    const items = inTopics ? lines.map((l) => ITEM.exec(l)?.[1]) : []
    if (items.length && items.every((i) => i !== undefined)) {
      out.push({ kind: "list", items: items as string[] })
    } else {
      out.push({ kind: "paragraph", text: lines.join("\n") })
    }
    lines = []
  }
  // Un encabezado sin nada debajo («## Temas» vacío) no se muestra.
  const dropEmptyHeading = () => {
    if (out[out.length - 1]?.kind === "heading") out.pop()
  }

  for (const raw of md.replace(/^\uFEFF/, "").split(/\r?\n/)) {
    const line = raw.trim()
    if (!line) {
      flush()
      continue
    }
    const isTitle = first && TITLE.test(line)
    first = false
    if (isTitle || META.test(line)) {
      flush()
      continue
    }
    const heading = HEADING.exec(line)
    if (!heading) {
      lines.push(line)
      continue
    }
    flush()
    dropEmptyHeading()
    inTopics = heading[1] === "Temas"
    if (!REDUNDANT.test(line)) out.push({ kind: "heading", text: heading[1] })
  }
  flush()
  dropEmptyHeading()
  return out
}

// «**fuerte**» o «*énfasis*» pegados a su texto; un asterisco suelto (p. ej.
// «5 * 3» o una palabra censurada) se queda como está.
const EMPHASIS =
  /\*\*(?!\s)([^*\n]+?)(?<!\s)\*\*|(?<![*\p{L}\p{N}])\*(?![\s*])([^*\n]+?)(?<![\s*])\*(?![*\p{L}\p{N}])/gu

export function parseInline(text: string): Inline[] {
  const out: Inline[] = []
  let at = 0
  for (const m of text.matchAll(EMPHASIS)) {
    if (m.index > at) out.push({ text: text.slice(at, m.index) })
    out.push(m[1] ? { text: m[1], mark: "strong" } : { text: m[2], mark: "em" })
    at = m.index + m[0].length
  }
  if (at < text.length) out.push({ text: text.slice(at) })
  return out
}
