import { useCallback, useEffect, useId, useRef, useState } from "react"
import { Spinner } from "@/components/app-ui"
import { SelectField, type FieldOption } from "@/components/fields"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { rpcRaw } from "@/lib/api"
import { useApp } from "@/lib/store"
import { speakerInitials, tintStyle } from "@/lib/transcript"
import { cn } from "@/lib/utils"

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

type T = (key: string, vars?: Record<string, string | number>) => string

/** Devuelve el mensaje de error (en el idioma de la interfaz), o "" si la etiqueta es válida. */
export function validateLabel(raw: string, t: T): string {
  const v = raw.trim()
  if (!v) return t("spk.errEmpty")
  if (hasBreak(v)) return t("spk.errBreak")
  if (v.includes("*")) return t("spk.errStar")
  if (v.length > MAX_LABEL) return t("spk.errMax", { n: MAX_LABEL })
  return ""
}

type Loaded =
  | { kind: "loading" }
  | { kind: "error"; message?: string }
  | { kind: "none" }
  | { kind: "ok"; speakers: Speakers }

const netMsg = (
  res: { error?: unknown; message?: unknown },
  fallback: string,
  t: T,
) =>
  res.error === "connection"
    ? `${t("ui.offline")}.`
    : res.error === "encoding" && typeof res.message === "string" && res.message
      ? res.message.slice(0, 240)
      : fallback

export function SpeakersBlock({
  doc,
  diarizing = false,
  onChanged,
  tintOf,
}: {
  doc: string
  /** La reunión aún se está procesando: se avisa y se recarga al terminar. */
  diarizing?: boolean
  /** Se llama tras renombrar/fusionar para recargar el texto del documento. */
  onChanged: () => void
  /**
   * Propuesta C (Reunión): el bloque va dentro de su propio panel «Hablantes»
   * (sin cabecera propia) y cada hablante lleva un avatar con su tinte (el
   * mismo índice que en la transcripción).
   */
  tintOf?: (label: string) => number
}) {
  const panel = !!tintOf
  const { t } = useApp()
  const uid = useId()
  const alive = useRef(true)
  const [data, setData] = useState<Loaded>({ kind: "loading" })
  const [drafts, setDrafts] = useState<Record<string, string>>({})
  const [errs, setErrs] = useState<Record<string, string>>({})
  const [busy, setBusy] = useState(false)
  const [from, setFrom] = useState("")
  const [into, setInto] = useState("")
  const [mergeErr, setMergeErr] = useState("")
  // «Fusionar» se confirma en dos pasos, como «¿Eliminar?» o «¿Quitar?».
  const [mergeArmed, setMergeArmed] = useState(false)
  const armTimer = useRef(0)
  useEffect(() => () => window.clearTimeout(armTimer.current), [])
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
    const bad = validateLabel(label, t)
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
        [id]: netMsg(res, t("spk.renameFail"), t),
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

  const armMerge = () => {
    if (!mergeArmed) {
      setMergeArmed(true)
      window.clearTimeout(armTimer.current)
      armTimer.current = window.setTimeout(() => setMergeArmed(false), 2600)
      return
    }
    window.clearTimeout(armTimer.current)
    setMergeArmed(false)
    void merge()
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
      setMergeErr(netMsg(res, t("spk.mergeFail"), t))
    }
    if (alive.current) setBusy(false)
  }

  const head = panel ? null : (
    <div className="mb-1.5 text-fs-micro font-medium tracking-[0.04em] text-text-3 uppercase">
      {t("spk.title")}
    </div>
  )
  const wrap = panel ? undefined : "mt-3"

  if (diarizing) {
    return (
      <div className={wrap} aria-busy="true">
        {head}
        <div role="status" className="flex items-center gap-2 py-1 text-fs-secondary text-text-2">
          <Spinner className="size-3" />
          {t("spk.identifying")}
        </div>
      </div>
    )
  }
  if (data.kind === "loading") {
    return (
      <div className={wrap} aria-busy="true">
        {head}
        <div className="flex items-center gap-2 py-1 text-fs-secondary text-text-2">
          <Spinner className="size-3" />
          {t("spk.loading")}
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
      <div className={wrap}>
        {head}
        <div
          role="alert"
          className="flex flex-wrap items-center gap-2 text-fs-secondary text-destructive"
        >
          {data.message || t("spk.loadFail")}
          <button
            type="button"
            className="font-medium underline underline-offset-2"
            onClick={() => {
              setData({ kind: "loading" })
              void load()
            }}
          >
            {t("spk.retry")}
          </button>
        </div>
      </div>
    )
  }
  if (data.kind === "none") {
    return (
      <div className={wrap}>
        {head}
        <p className="text-fs-secondary text-text-2">
          {t("spk.none")}
        </p>
      </div>
    )
  }

  const ids = Object.keys(data.speakers)
  const labelOf = (id: string) => String(data.speakers[id]?.label ?? id)
  const options: FieldOption[] = ids.map((id) => ({ value: id, label: labelOf(id) }))
  const same = !from || !into || from === into

  return (
    <section className={wrap} aria-label={t("spk.title")}>
      {head}
      {conflict ? (
        <div
          role="alert"
          className="mb-2 flex flex-wrap items-center gap-2 rounded-lg bg-warning/10 px-3 py-2 text-fs-secondary text-foreground ring-1 ring-warning/30"
        >
          <span className="min-w-0 flex-1 basis-48">
            {t("spk.edited")}
          </span>
          <Button
            type="button"
            variant="secondary"
            size="sm"
            disabled={busy}
            className="h-8 rounded-lg px-3 text-fs-secondary"
            onClick={() =>
              void regenerate(conflict)
            }
          >
            {t("spk.regen")}
          </Button>
          <Button
            type="button"
            variant="ghost"
            size="sm"
            className="h-8 rounded-lg px-3 text-fs-secondary"
            onClick={() => setConflict(null)}
          >
            {t("spk.keep")}
          </Button>
        </div>
      ) : null}
      <ul className={panel ? "space-y-3" : "space-y-2"}>
        {ids.map((id) => {
          const inputId = `${uid}-${id}`
          const err = errs[id]
          return (
            <li key={id} className={cn(panel && "flex items-center gap-2.5")}>
              {panel ? (
                <span
                  aria-hidden
                  className="mt-[25px] grid size-[30px] shrink-0 place-items-center self-start rounded-full text-[11px] font-bold"
                  style={tintStyle(tintOf(labelOf(id)))}
                >
                  {speakerInitials(labelOf(id))}
                </span>
              ) : null}
              <div className={cn(panel && "min-w-0 flex-1")}>
              <form
                className="flex flex-wrap items-center gap-2"
                onSubmit={(e) => {
                  e.preventDefault()
                  void rename(id)
                }}
              >
                <label
                  htmlFor={inputId}
                  className={cn(
                    "w-full truncate text-fs-secondary font-medium text-text-2",
                    !panel && "sm:w-[34%] sm:max-w-[190px]",
                  )}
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
                  className="h-8 min-w-0 flex-1 basis-32 rounded-lg px-2.5 text-fs-body"
                />
                <Button
                  type="submit"
                  variant="secondary"
                  size="sm"
                  disabled={busy || (drafts[id] ?? "").trim() === labelOf(id)}
                  className="h-8 rounded-lg px-3 text-fs-secondary"
                  aria-label={t("spk.renameAria", { name: labelOf(id) })}
                >
                  {t("spk.rename")}
                </Button>
              </form>
              {err ? (
                <p
                  id={`${inputId}-err`}
                  role="alert"
                  className="mt-1 text-fs-micro text-destructive"
                >
                  {err}
                </p>
              ) : null}
              </div>
            </li>
          )
        })}
      </ul>

      {ids.length > 1 ? (
        <div className={cn("mt-3 border-t border-border/60 pt-3", panel && "-mx-4 mt-3.5 px-4")}>
          <div className="mb-1.5 text-fs-secondary font-medium text-text-2">
            {t("spk.mergeTitle")}
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <SelectField
              value={from}
              options={options}
              onChange={(v) => {
                setFrom(v)
                setMergeErr("")
                setMergeArmed(false)
              }}
              ariaLabel={t("spk.mergeFromAria")}
              placeholder={t("spk.from")}
              className={panel ? "w-[140px]" : "w-[170px]"}
              disabled={busy}
            />
            <span aria-hidden className="text-fs-secondary text-text-3">
              {t("spk.in")}
            </span>
            <SelectField
              value={into}
              options={options}
              onChange={(v) => {
                setInto(v)
                setMergeErr("")
                setMergeArmed(false)
              }}
              ariaLabel={t("spk.mergeIntoAria")}
              placeholder={t("spk.into")}
              className={panel ? "w-[140px]" : "w-[170px]"}
              disabled={busy}
            />
            <Button
              type="button"
              variant={mergeArmed ? "destructive" : "secondary"}
              size="sm"
              disabled={busy || same}
              onClick={armMerge}
              className="h-8 rounded-lg px-3 text-fs-secondary"
              aria-label={
                mergeArmed
                  ? t("spk.confirmMerge")
                  : !same
                    ? t("spk.mergeAria", { a: labelOf(from), b: labelOf(into) })
                    : t("spk.merge")
              }
            >
              {busy ? <Spinner className="size-3" /> : null}
              {mergeArmed ? t("spk.confirmMerge") : t("spk.merge")}
            </Button>
            <span className="sr-only" aria-live="polite">
              {mergeArmed ? t("spk.confirmMerge") : ""}
            </span>
          </div>
          {from && into && from === into ? (
            <p className="mt-1 text-fs-micro text-text-3">
              {t("spk.pickTwo")}
            </p>
          ) : null}
          {mergeErr ? (
            <p role="alert" className="mt-1 text-fs-micro text-destructive">
              {mergeErr}
            </p>
          ) : null}
        </div>
      ) : null}
    </section>
  )
}
