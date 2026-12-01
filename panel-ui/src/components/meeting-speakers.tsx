import { useCallback, useEffect, useId, useRef, useState } from "react"
import { Spinner } from "@/components/app-ui"
import { SelectField, type FieldOption } from "@/components/fields"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { rpcRaw } from "@/lib/api"

const MAX_LABEL = 40

type Speakers = Record<string, { label?: string }>

/** Una reunión es "reunion-*.md". */
export const isMeetingDoc = (doc: string) => /^reunion-.+\.md$/i.test(doc)

/** Hay algún salto de línea o separador de línea/párrafo (sin escapes en el código). */
export function hasBreak(v: string): boolean {
  for (const ch of v) {
    const c = ch.charCodeAt(0)
    if (c === 10 || c === 13 || c === 0x2028 || c === 0x2029) return true
  }
  return false
}

/** Sustituye saltos de línea y asteriscos por espacios. */
export function clean(v: string): string {
  let out = ""
  for (const ch of v) out += hasBreak(ch) || ch === "*" ? " " : ch
  return out
}

/** Devuelve el mensaje de error en español, o "" si la etiqueta es válida. */
export function validateLabel(raw: string): string {
  const v = raw.trim()
  if (!v) return "Escribe un nombre."
  if (hasBreak(v)) return "El nombre no puede tener saltos de línea."
  if (v.includes("*")) return "El nombre no puede llevar asteriscos."
  if (v.length > MAX_LABEL) return `Máximo ${MAX_LABEL} caracteres.`
  return ""
}

type Loaded =
  | { kind: "loading" }
  | { kind: "error"; message?: string }
  | { kind: "none" }
  | { kind: "ok"; speakers: Speakers }

const netMsg = (res: { error?: unknown; message?: unknown }, fallback: string) =>
  res.error === "connection"
    ? "Sin conexión con Dicta."
    : res.error === "encoding" && typeof res.message === "string" && res.message
      ? res.message.slice(0, 240)
      : fallback

export function SpeakersBlock({
  doc,
  diarizing = false,
  onChanged,
}: {
  doc: string
  /** La reunión aún se está procesando: se avisa y se recarga al terminar. */
  diarizing?: boolean
  /** Se llama tras renombrar/fusionar para recargar el texto del documento. */
  onChanged: () => void
}) {
  const uid = useId()
  const alive = useRef(true)
  const [data, setData] = useState<Loaded>({ kind: "loading" })
  const [drafts, setDrafts] = useState<Record<string, string>>({})
  const [errs, setErrs] = useState<Record<string, string>>({})
  const [busy, setBusy] = useState(false)
  const [from, setFrom] = useState("")
  const [into, setInto] = useState("")
  const [mergeErr, setMergeErr] = useState("")
  // 409 "edited": el .md se editó a mano; se pide confirmar antes de regenerar.
  const [conflict, setConflict] = useState<
    | { kind: "rename"; id: string; label: string }
    | { kind: "merge"; from: string; into: string }
    | { kind: "regen" }
    | null
  >(null)

  const load = useCallback(async () => {
    const res = await rpcRaw({ action: "doc.speakers.get", doc })
    if (!alive.current) return
    const sp = res.speakers as Speakers | null | undefined
    if (res.ok === false || res.error) {
      setData({
        kind: "error",
        // 400 "encoding": el backend explica en español qué hacer.
        message:
          res.error === "encoding" && typeof res.message === "string" && res.message
            ? res.message.slice(0, 240)
            : undefined,
      })
    } else if (!sp || typeof sp !== "object" || !Object.keys(sp).length) {
      setData({ kind: "none" })
    } else {
      setData({ kind: "ok", speakers: sp })
      if (res.edited === true) {
        setConflict((c) => c ?? { kind: "regen" })
      }
      setDrafts(
        Object.fromEntries(
          Object.entries(sp).map(([id, s]) => [id, String(s?.label ?? id)]),
        ),
      )
    }
  }, [doc])

  useEffect(() => {
    alive.current = true
    void load()
    return () => {
      alive.current = false
    }
  }, [load])

  // Al terminar la identificación, se vuelve a pedir la lista y el texto.
  const wasDiarizing = useRef(false)
  useEffect(() => {
    if (diarizing) {
      wasDiarizing.current = true
    } else if (wasDiarizing.current) {
      wasDiarizing.current = false
      void load()
      onChanged()
    }
  }, [diarizing, load, onChanged])

  const rename = async (id: string, forceIt = false, forced?: string) => {
    if (busy) return
    const label = (forced ?? drafts[id] ?? "").trim()
    const bad = validateLabel(label)
    if (bad) {
      setErrs((e) => ({ ...e, [id]: bad }))
      return
    }
    setErrs((e) => ({ ...e, [id]: "" }))
    setConflict(null)
    setBusy(true)
    const res = await rpcRaw({
      action: "doc.speakers.rename",
      doc,
      id,
      label,
      ...(forceIt ? { force: true } : {}),
    })
    if (res.ok) {
      await load()
      onChanged()
    } else if (res.error === "edited") {
      // El nombre ya quedó guardado; solo falta regenerar el .md.
      await load()
      if (alive.current) setConflict({ kind: "rename", id, label })
    } else if (alive.current) {
      setErrs((e) => ({
        ...e,
        [id]: netMsg(res, "No se pudo renombrar al hablante."),
      }))
    }
    if (alive.current) setBusy(false)
  }

  // El backend ya guardó el JSON (la fusión o el nombre) antes del 409: para
  // regenerar el .md basta con un renombrado forzado que deje el nombre igual.
  const regenerate = async (c: NonNullable<typeof conflict>) => {
    if (c.kind === "rename") return rename(c.id, true, c.label)
    if (data.kind !== "ok") return
    const id = c.kind === "merge" ? c.into : Object.keys(data.speakers)[0]
    if (!id || !data.speakers[id]) {
      setConflict(null)
      return
    }
    return rename(id, true, String(data.speakers[id]?.label ?? id))
  }

  const merge = async (forceIt = false, f = from, i = into) => {
    if (busy || !f || !i || f === i) return
    setMergeErr("")
    setConflict(null)
    setBusy(true)
    const res = await rpcRaw({
      action: "doc.speakers.merge",
      doc,
      from: f,
      into: i,
      ...(forceIt ? { force: true } : {}),
    })
    if (res.ok) {
      setFrom("")
      setInto("")
      await load()
      onChanged()
    } else if (res.error === "edited") {
      setFrom("")
      setInto("")
      await load()
      if (alive.current) setConflict({ kind: "merge", from: f, into: i })
    } else if (alive.current) {
      setMergeErr(netMsg(res, "No se pudo fusionar a los hablantes."))
    }
    if (alive.current) setBusy(false)
  }

  const head = (
    <div className="mb-1.5 text-[10.5px] font-medium tracking-[0.04em] text-text-3 uppercase">
      Hablantes
    </div>
  )

  if (diarizing) {
    return (
      <div className="mt-3" aria-busy="true">
        {head}
        <div role="status" className="flex items-center gap-2 py-1 text-[11.5px] text-text-2">
          <Spinner className="size-3" />
          Identificando hablantes… Esto puede tardar un poco; el texto se actualizará solo.
        </div>
      </div>
    )
  }
  if (data.kind === "loading") {
    return (
      <div className="mt-3" aria-busy="true">
        {head}
        <div className="flex items-center gap-2 py-1 text-[11.5px] text-text-2">
          <Spinner className="size-3" />
          Cargando hablantes…
        </div>
      </div>
    )
  }
  // Fuera de una reunión (por nombre), sin hablantes o con error no se pinta nada.
  if (
    ((data.kind === "error" && !data.message) || data.kind === "none") &&
    !isMeetingDoc(doc)
  ) {
    return null
  }
  if (data.kind === "error") {
    return (
      <div className="mt-3">
        {head}
        <div
          role="alert"
          className="flex flex-wrap items-center gap-2 text-[11.5px] text-destructive"
        >
          {data.message || "No se pudo cargar la lista de hablantes."}
          <button
            type="button"
            className="font-medium underline underline-offset-2"
            onClick={() => {
              setData({ kind: "loading" })
              void load()
            }}
          >
            Reintentar
          </button>
        </div>
      </div>
    )
  }
  if (data.kind === "none") {
    return (
      <div className="mt-3">
        {head}
        <p className="text-[11.5px] text-text-2">
          Sin identificación de hablantes para esta reunión.
        </p>
      </div>
    )
  }

  const ids = Object.keys(data.speakers)
  const labelOf = (id: string) => String(data.speakers[id]?.label ?? id)
  const options: FieldOption[] = ids.map((id) => ({ value: id, label: labelOf(id) }))
  const same = !from || !into || from === into

  return (
    <section className="mt-3" aria-label="Hablantes">
      {head}
      {conflict ? (
        <div
          role="alert"
          className="mb-2 flex flex-wrap items-center gap-2 rounded-lg bg-warning/10 px-3 py-2 text-[11.5px] text-text ring-1 ring-warning/30"
        >
          <span className="min-w-0 flex-1 basis-48">
            El documento se ha editado a mano. Regenerar perderá esas ediciones.
          </span>
          <Button
            type="button"
            variant="secondary"
            size="sm"
            disabled={busy}
            className="h-8 rounded-lg px-3 text-[11.5px]"
            onClick={() =>
              void regenerate(conflict)
            }
          >
            Regenerar igualmente
          </Button>
          <Button
            type="button"
            variant="ghost"
            size="sm"
            className="h-8 rounded-lg px-3 text-[11.5px]"
            onClick={() => setConflict(null)}
          >
            Dejar como está
          </Button>
        </div>
      ) : null}
      <ul className="space-y-2">
        {ids.map((id) => {
          const inputId = `${uid}-${id}`
          const err = errs[id]
          return (
            <li key={id}>
              <form
                className="flex flex-wrap items-center gap-2"
                onSubmit={(e) => {
                  e.preventDefault()
                  void rename(id)
                }}
              >
                <label
                  htmlFor={inputId}
                  className="w-full truncate text-[11.5px] font-medium text-text-2 sm:w-[34%] sm:max-w-[190px]"
                  title={labelOf(id)}
                >
                  {labelOf(id)}
                </label>
                <Input
                  id={inputId}
                  value={drafts[id] ?? ""}
                  maxLength={MAX_LABEL}
                  spellCheck={false}
                  autoComplete="off"
                  aria-invalid={err ? true : undefined}
                  aria-describedby={err ? `${inputId}-err` : undefined}
                  onChange={(e) => {
                    const v = e.target.value
                    setDrafts((d) => ({ ...d, [id]: v }))
                    if (errs[id]) setErrs((x) => ({ ...x, [id]: "" }))
                  }}
                  className="h-8 min-w-0 flex-1 basis-32 rounded-lg px-2.5 text-[12.5px]"
                />
                <Button
                  type="submit"
                  variant="secondary"
                  size="sm"
                  disabled={busy || (drafts[id] ?? "").trim() === labelOf(id)}
                  className="h-8 rounded-lg px-3 text-[11.5px]"
                  aria-label={`Renombrar a ${labelOf(id)}`}
                >
                  Renombrar
                </Button>
              </form>
              {err ? (
                <p
                  id={`${inputId}-err`}
                  role="alert"
                  className="mt-1 text-[10.5px] text-destructive"
                >
                  {err}
                </p>
              ) : null}
            </li>
          )
        })}
      </ul>

      {ids.length > 1 ? (
        <div className="mt-3 border-t border-border/60 pt-3">
          <div className="mb-1.5 text-[11.5px] font-medium text-text-2">
            Fusionar dos hablantes
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <SelectField
              value={from}
              options={options}
              onChange={(v) => {
                setFrom(v)
                setMergeErr("")
              }}
              ariaLabel="Fusionar (origen)"
              placeholder="Origen"
              className="w-[170px]"
              disabled={busy}
            />
            <span aria-hidden className="text-[11.5px] text-text-3">
              en
            </span>
            <SelectField
              value={into}
              options={options}
              onChange={(v) => {
                setInto(v)
                setMergeErr("")
              }}
              ariaLabel="Fusionar en (destino)"
              placeholder="Destino"
              className="w-[170px]"
              disabled={busy}
            />
            <Button
              type="button"
              variant="secondary"
              size="sm"
              disabled={busy || same}
              onClick={() => void merge()}
              className="h-8 rounded-lg px-3 text-[11.5px]"
              aria-label={
                !same ? `Fusionar ${labelOf(from)} en ${labelOf(into)}` : "Fusionar"
              }
            >
              {busy ? <Spinner className="size-3" /> : null}
              Fusionar
            </Button>
          </div>
          {from && into && from === into ? (
            <p className="mt-1 text-[10.5px] text-text-3">
              Elige dos hablantes distintos.
            </p>
          ) : null}
          {mergeErr ? (
            <p role="alert" className="mt-1 text-[10.5px] text-destructive">
              {mergeErr}
            </p>
          ) : null}
        </div>
      ) : null}
    </section>
  )
}
