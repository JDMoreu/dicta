/**
 * Lectura del .md de una reunión para pintarlo con un tinte por hablante
 * (propuesta C). El formato lo escribe dicta.py: «**Nombre** [hh:mm:ss]: texto»
 * por turno; antes, la cabecera («# Reunión») y, al final, el pie
 * («*Duración …*»).
 */

export type TranscriptLine =
  | { kind: "turn"; who: string; ts: string; text: string }
  | { kind: "note"; text: string }

const TURN = /^\*\*(.+?)\*\*\s*\[(\d{1,2}:\d{2}(?::\d{2})?)\]:\s?(.*)$/

export function parseTranscript(md: string): TranscriptLine[] {
  const out: TranscriptLine[] = []
  for (const raw of md.split(/\r?\n/)) {
    const line = raw.trim()
    if (!line || line.startsWith("#")) continue
    const m = TURN.exec(line)
    if (m) {
      out.push({ kind: "turn", who: m[1], ts: m[2], text: m[3] })
    } else {
      out.push({ kind: "note", text: line.replace(/^\*(.*)\*$/, "$1") })
    }
  }
  return out
}

/**
 * Turno de la transcripción EN VIVO (`meeting.transcript` de /state): dicta.py
 * la manda en texto plano, párrafos separados por una línea en blanco y cada
 * uno «Nombre [hh:mm:ss]: texto» (sin negrita). El párrafo en curso puede
 * llegar sin nombre («[hh:mm:ss]: texto») o sin cabecera.
 */
const LIVE_TURN = /^(?:(.+?)\s+)?\[(\d{1,2}:\d{2}(?::\d{2})?)\]:\s?([\s\S]*)$/

export function parseLiveTranscript(txt: string): TranscriptLine[] {
  const out: TranscriptLine[] = []
  for (const raw of txt.split(/\n\s*\n/)) {
    const para = raw.trim()
    if (!para) continue
    const m = LIVE_TURN.exec(para)
    if (m) out.push({ kind: "turn", who: (m[1] || "").trim(), ts: m[2], text: m[3] })
    else out.push({ kind: "note", text: para })
  }
  return out
}

/** Etiqueta fija del micro en dicta.py (ME_LABEL). */
export const ME_LABEL = "Yo"

/** Tintes disponibles (`--spk-N-bg` / `--spk-N-tx` en index.css). */
export const SPEAKER_TINTS = 5

/**
 * Un tinte por hablante, estable dentro del documento: «Yo» siempre el
 * primero (azul) y el resto por orden de primera intervención.
 */
export function speakerOrder(lines: TranscriptLine[]): string[] {
  const seen: string[] = []
  for (const l of lines) {
    if (l.kind === "turn" && l.who && !seen.includes(l.who)) seen.push(l.who)
  }
  const me = seen.indexOf(ME_LABEL)
  if (me > 0) {
    seen.splice(me, 1)
    seen.unshift(ME_LABEL)
  }
  return seen
}

export function tintStyle(index: number) {
  if (index < 0) {
    return { backgroundColor: "var(--secondary)", color: "var(--text-2)" }
  }
  const n = (index % SPEAKER_TINTS) + 1
  return {
    backgroundColor: `var(--spk-${n}-bg)`,
    color: `var(--spk-${n}-tx)`,
  }
}

/** Iniciales del avatar: «Yo» → «Yo», «User 2» → «U2», «Marta Gil» → «MG». */
export function speakerInitials(label: string) {
  const v = label.trim()
  if (!v) return "?"
  if (v === ME_LABEL) return v
  const user = /^user\s*(\d+)$/i.exec(v)
  if (user) return `U${user[1]}`
  const words = v.split(/\s+/).filter(Boolean)
  const first = Array.from(words[0] || "")[0] || ""
  const second = words.length > 1 ? Array.from(words[1])[0] || "" : ""
  return (first + second).toUpperCase() || "?"
}
