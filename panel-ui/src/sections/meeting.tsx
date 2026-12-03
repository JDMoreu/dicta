import { useCallback, useEffect, useMemo, useRef, useState } from "react"
import { Icon } from "@/components/Icon"
import { AudioPreview } from "@/components/audio-preview"
import { DbScale, LevelBar } from "@/components/level-bar"
import {
  PaneHead,
  SettingsGroup,
  SettingsRow,
  Spinner,
  Status,
} from "@/components/app-ui"
import { SelectField, type FieldOption } from "@/components/fields"
import { Button } from "@/components/ui/button"
import { Switch } from "@/components/ui/switch"
import { SpeakersBlock } from "@/components/meeting-speakers"
import { useMediaActions } from "@/components/use-media-actions"
import { Input } from "@/components/ui/input"
import { fetchDoc, fetchState } from "@/lib/api"
import { docStem, fmtTime, isDiarizingDoc } from "@/lib/format"
import { useLoadedApp } from "@/lib/store"
import { deriveMedia, type MediaItem } from "@/lib/media"
import {
  parseLiveTranscript,
  parseTranscript,
  speakerOrder,
  tintStyle,
} from "@/lib/transcript"
import { cn } from "@/lib/utils"

const fileBase = (p?: string | null) =>
  p ? String(p).split(/[\\/]/).pop() || "" : ""

/** `below`: el selector va bajo el título (columna estrecha de la reunión guardada). */
function SourceRow({ below = false }: { below?: boolean }) {
  const { state, t, send, patch } = useLoadedApp()
  const m = state.meeting || {}
  const list = state.sources?.length
    ? state.sources.slice()
    : [{ key: "all", label: t("ui.srcAll"), playing: true }]
  const cur = String(state.meeting_source || "all")
  if (!list.some((s) => s.key === cur)) {
    list.unshift({ key: cur, label: t("ui.srcMissing"), playing: false })
  }
  const current = list.find((s) => s.key === cur)
  const options: FieldOption[] = list.map((s) => ({
    value: s.key,
    label: s.key === "all" ? t("ui.srcAll") : s.label,
  }))

  return (
    <SettingsRow
      icon="monitor"
      title={t("ui.meetSource")}
      sub={t("ui.meetSourceHint")}
      below={below}
      control={
        <div className="flex items-center gap-2">
          <span
            aria-hidden
            title={t(current?.playing ? "ui.srcLegendOn" : "ui.srcLegendOff")}
            className={cn(
              "size-2 shrink-0 rounded-full ring-2 ring-card transition-colors",
              current?.playing
                ? "bg-success shadow-[0_0_0_3px_color-mix(in_srgb,var(--success)_18%,transparent)]"
                : "bg-text-3/40",
            )}
          />
          <SelectField
            value={cur}
            options={options}
            disabled={!!m.active}
            ariaLabel={t("ui.meetSource")}
            onChange={(v) => {
              patch({ meeting_source: v })
              void send("meeting_source", v)
            }}
          />
        </div>
      }
    />
  )
}

function MeetingMicRow() {
  const { state, t, send, patch } = useLoadedApp()
  const on = state.meeting_mic !== false
  return (
    <SettingsRow
      icon="mic"
      title={t("ui.meetMic")}
      sub={t("ui.meetMicHint")}
      control={
        <div className="flex items-center gap-2.5">
          <span className="text-fs-secondary text-text-2">
            {t(on ? "ui.meetMicOn" : "ui.meetMicOff")}
          </span>
          <Switch
            checked={on}
            aria-label={t("ui.meetMic")}
            onCheckedChange={(v) => {
              patch({ meeting_mic: v })
              void send("meeting_mic", v)
            }}
            className="data-[state=unchecked]:bg-text-3/80"
          />
        </div>
      }
    />
  )
}

function IdleCard() {
  const { state, t, send } = useLoadedApp()
  const [starting, setStarting] = useState(false)
  const status = String(state.meeting?.status || "")

  const start = async () => {
    if (starting) return
    setStarting(true)
    await send("meeting", "start")
    setStarting(false)
  }

  return (
    <section className="relative overflow-hidden rounded-xl bg-card shadow-lift">
      <div
        aria-hidden
        className="pointer-events-none absolute inset-0 opacity-[0.55] dark:opacity-[0.38]"
        style={{
          background:
            "radial-gradient(120% 90% at 50% 0%, color-mix(in srgb, var(--brand-2) 10%, transparent), transparent 62%)",
        }}
      />
      <div className="relative flex flex-col items-center px-6 py-9 text-center">
        <div className="mb-5 flex h-9 items-end gap-1">
          {[7, 14, 22, 30, 22, 34, 18, 26, 12, 20, 9, 15].map((h, i) => (
            <span
              key={i}
              className="w-[3px] rounded-full bg-primary/35"
              style={{ height: h }}
            />
          ))}
        </div>
        <h3 className="text-fs-title font-semibold tracking-[-0.01em] text-foreground">
          {t("ui.meetTitle")}
        </h3>
        <p className="mt-1 max-w-[430px] text-fs-secondary leading-relaxed text-text-2">
          {t("ui.meetDesc")}
        </p>
        <button
          type="button"
          onClick={() => void start()}
          disabled={starting}
          aria-label={t("ui.meetTitle")}
          title={t("ui.meetTitle")}
          className={cn(
            "mt-5 grid size-12 place-items-center rounded-full bg-primary text-primary-foreground outline-none",
            "shadow-[0_8px_22px_-8px_color-mix(in_srgb,var(--primary)_65%,transparent)]",
            "transition-transform duration-(--t-micro) hover:scale-[1.04] active:scale-95",
            "focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-card",
            "disabled:opacity-70",
          )}
        >
          {starting ? <Spinner className="size-5 text-primary-foreground" /> : <Icon name="play" size={19} />}
        </button>
        <Status
          tone={status.startsWith("error") ? "err" : "wait"}
          className="mt-4 block h-4"
        >
          {status || t("ui.meetLiveNote")}
        </Status>
      </div>
    </section>
  )
}

/** Punto de estado de la grabación: rojo que late al grabar, ámbar en pausa. */
function RecDot({ paused, className }: { paused?: boolean; className?: string }) {
  return (
    <span
      aria-hidden
      className={cn(
        "size-2 shrink-0 rounded-full",
        paused ? "bg-warning" : "animate-pulse bg-destructive",
        className,
      )}
    />
  )
}

/**
 * Transcripción en vivo: un párrafo por turno con la etiqueta del hablante
 * (su tinte, el mismo que en la reunión guardada), la marca de tiempo discreta
 * y el texto a 14/20 px en el color principal. Se pega abajo al llegar texto.
 */
function LiveTranscript({ text, paused }: { text: string; paused: boolean }) {
  const { t } = useLoadedApp()
  const ref = useRef<HTMLDivElement | null>(null)
  const lines = useMemo(() => parseLiveTranscript(text), [text])
  const order = useMemo(() => speakerOrder(lines), [lines])

  useEffect(() => {
    const el = ref.current
    if (el) el.scrollTop = el.scrollHeight
  }, [text])

  return (
    <div
      ref={ref}
      data-live-tr
      role="log"
      aria-live="polite"
      aria-label={t("ui.meetLiveTr")}
      tabIndex={0}
      className="h-[240px] max-h-[52vh] min-h-[120px] resize-none overflow-y-auto overscroll-contain rounded-lg bg-secondary/50 px-4 ring-1 ring-border/60 outline-none focus-visible:ring-2 focus-visible:ring-ring"
    >
      {lines.length ? (
        lines.map((l, i) =>
          l.kind === "turn" ? (
            <p
              key={i}
              className="grid gap-y-1 border-border/60 py-3 [&+p]:border-t"
            >
              <span className="flex items-center gap-2">
                {l.who ? (
                  <span
                    className="inline-flex h-[22px] items-center rounded-full px-[9px] text-fs-secondary font-semibold"
                    style={tintStyle(order.indexOf(l.who))}
                  >
                    {l.who}
                  </span>
                ) : null}
                <span className="text-fs-micro text-text-3 tabular-nums">{l.ts}</span>
              </span>
              <span data-tr-text className="max-w-[90ch] text-fs-row leading-5 text-foreground">
                {l.text}
              </span>
            </p>
          ) : (
            <p
              key={i}
              data-tr-text
              className="max-w-[90ch] border-border/60 py-3 text-fs-row leading-5 whitespace-pre-wrap text-foreground [&+p]:border-t"
            >
              {l.text}
            </p>
          ),
        )
      ) : (
        <div className="flex h-full items-center justify-center gap-2 text-fs-body text-text-2">
          <RecDot paused={paused} />
          {paused ? t("ui.meetStatePaused") : t("ui.meetWaitVoice")}
        </div>
      )}
    </div>
  )
}

function LiveCard() {
  const { state, t, send, setSection } = useLoadedApp()
  const m = state.meeting || {}
  const [cancelArmed, setCancelArmed] = useState(false)
  const [busy, setBusy] = useState<string | null>(null)

  const act = async (action: string) => {
    if (busy) return
    setBusy(action)
    await send("meeting", action)
    setBusy(null)
  }

  const stop = async () => {
    if (busy) return
    setBusy("stop")
    await send("meeting", "stop")
    const next = await fetchState()
    setBusy(null)
    const doc = fileBase(next?.meeting?.doc)
    if (doc) {
      setSection("audios")
      window.setTimeout(
        () => window.dispatchEvent(new CustomEvent("dicta:focus-doc", { detail: doc })),
        220,
      )
    }
  }

  const cancel = async () => {
    if (!cancelArmed) {
      setCancelArmed(true)
      window.setTimeout(() => setCancelArmed(false), 2600)
      return
    }
    setCancelArmed(false)
    await act("cancel")
  }

  const transcript = String((m as { transcript?: string }).transcript || m.last || "")
  const err = String(m.status || "").startsWith("error")
  const paused = !!m.paused

  return (
    <section
      data-live-card
      aria-label={paused ? t("ui.meetStatePaused") : t("ui.meetStateRec")}
      className="overflow-hidden rounded-[14px] bg-card shadow-lift"
    >
      {/* Estado a la izquierda (qué pasa y cuánto lleva), acciones a la derecha. */}
      <div data-live-pad className="flex flex-wrap items-center gap-x-4 gap-y-3 px-5 pt-4 pb-4">
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-2">
            <RecDot paused={paused} />
            <span
              className={cn(
                "text-fs-row leading-5 font-semibold",
                paused ? "text-warning" : "text-destructive",
              )}
            >
              {paused ? t("ui.meetStatePaused") : t("ui.meetStateRec")}
            </span>
            <span className="text-fs-row leading-5 font-semibold text-foreground tabular-nums">
              {fmtTime(Number(m.seconds) || 0)}
            </span>
          </div>
          <p className="mt-0.5 truncate pl-4 text-fs-secondary leading-4 text-text-2">
            {t("ui.meetRecNote")}
          </p>
        </div>
        <div className="flex shrink-0 items-center gap-2">
          <Button
            type="button"
            variant="secondary"
            size="icon-sm"
            className="rounded-lg"
            aria-label={t(paused ? "ui.resume" : "ui.pause")}
            title={t(paused ? "ui.resume" : "ui.pause")}
            disabled={!!busy}
            onClick={() => void act(paused ? "resume" : "pause")}
          >
            <Icon name={paused ? "play" : "pause"} size={14} />
          </Button>
          <Button
            type="button"
            variant="default"
            size="sm"
            className="rounded-lg px-3 text-fs-body"
            title={t("ui.meetSave")}
            disabled={!!busy}
            onClick={() => void stop()}
          >
            {busy === "stop" ? (
              <Spinner className="size-3.5 text-primary-foreground" />
            ) : (
              <Icon name="stop" size={13} />
            )}
            {t("ui.meetSave")}
          </Button>
          <Button
            type="button"
            variant={cancelArmed ? "destructive" : "secondary"}
            size={cancelArmed ? "sm" : "icon-sm"}
            className={cn("rounded-lg", cancelArmed && "text-fs-body")}
            aria-label={t(cancelArmed ? "ui.confirmCancel" : "ui.meetCancel")}
            title={t(cancelArmed ? "ui.confirmCancel" : "ui.meetCancel")}
            disabled={!!busy}
            onClick={() => void cancel()}
          >
            <Icon name="x" size={14} />
            {cancelArmed ? t("ui.confirmCancel") : null}
          </Button>
          <span className="sr-only" aria-live="polite">
            {cancelArmed ? t("ui.confirmCancel") : ""}
          </span>
        </div>
      </div>

      {/* Un medidor por línea con la pista de «Entrada y umbral»; las columnas
          (etiqueta, pista, dB) son comunes y la escala en dB va una vez debajo.
          Sin marcador de umbral: la grabación de reunión no usa el umbral del
          dictado (todo lo que entra se graba). */}
      <div
        data-live-pad
        className="grid grid-cols-[88px_minmax(0,1fr)_48px] items-center gap-x-3 gap-y-1 border-t border-border/60 px-5 pt-2.5 pb-3"
      >
        <LevelBar
          label={t("ui.lvSys")}
          icon="monitor"
          active={!!m.active}
          paused={paused}
          level={m.level_sys ?? m.level}
          db={m.db_sys}
        />
        {state.meeting_mic !== false ? (
          <LevelBar
            label={t("ui.lvMic")}
            icon="mic"
            active={!!m.active}
            paused={paused}
            level={m.level_mic}
            db={m.db_mic}
          />
        ) : null}
        <DbScale className="col-start-2 mt-0.5" />
      </div>

      <div data-live-pad className="px-5 pt-1 pb-5">
        <div className="mb-2 text-fs-micro leading-4 font-medium tracking-[0.04em] text-text-2 uppercase">
          {t("ui.meetLiveTr")}
        </div>
        <LiveTranscript text={transcript} paused={paused} />
        {err ? (
          <Status tone="err" className="mt-2 block">
            {t("ui.meetError")} {m.status}
          </Status>
        ) : null}
      </div>
    </section>
  )
}

function DoneCard({ onClose }: { onClose: () => void }) {
  const { state, t, send, setSection } = useLoadedApp()
  const m = state.meeting || {}
  const [note, setNote] = useState("")
  const [noteTone, setNoteTone] = useState<"ok" | "err" | "wait">("wait")
  const [busy, setBusy] = useState(false)
  const doc = fileBase(m.doc)
  const diarizing = isDiarizingDoc(m, doc)
  const saved = m.status === "guardada" || diarizing
  const wav = saved ? fileBase(m.wav) : ""

  const download = async () => {
    if (!wav || busy) return
    setBusy(true)
    setNote(t("ui.saveChoose"))
    setNoteTone("wait")
    const res = await send("export", { name: wav, kind: "wav" })
    setBusy(false)
    setNote(res.ok === false ? res.error || t("ui.saveFail") : t("ui.saveDone"))
    setNoteTone(res.ok === false ? "err" : "ok")
  }

  return (
    <section className="overflow-hidden rounded-xl bg-card p-5 shadow-lift">
      <div className="flex items-start gap-3">
        <span
          className={cn(
            "mt-0.5 grid size-9 shrink-0 place-items-center rounded-full ring-1",
            saved
              ? "bg-success/12 text-success ring-success/20"
              : "bg-secondary text-text-2 ring-border",
          )}
        >
          <Icon name={saved ? "check" : "x"} size={16} />
        </span>
        <div className="min-w-0 flex-1">
          <h3 className="text-fs-row font-semibold text-foreground">
            {t(saved ? "ui.meetSaved" : "ui.meetCancelled")}
          </h3>
          {diarizing ? (
            <p role="status" className="flex items-center gap-1.5 text-fs-secondary text-text-2">
              <Spinner className="size-3" />
              {t("spk.identifyingShort")}
            </p>
          ) : null}
          <p className="truncate text-fs-secondary text-text-2">
            {doc || t("ui.meetEmptyTr")}
          </p>
        </div>
        <Button
          type="button"
          variant="ghost"
          size="icon-sm"
          className="size-8 rounded-lg text-text-3"
          aria-label={t("ui.docClose")}
          title={t("ui.docClose")}
          onClick={() => {
            onClose()
            void send("meeting", "dismiss")
          }}
        >
          <Icon name="x" size={14} />
        </Button>
      </div>

      {saved && wav ? (
        <div className="mt-4">
          <AudioPreview name={wav} src={`/audio?name=${encodeURIComponent(wav)}`} />
        </div>
      ) : null}

      <div className="mt-4 flex flex-wrap items-center gap-2">
        {saved && doc ? (
          <Button
            type="button"
            variant="secondary"
            size="sm"
            className="h-8 rounded-lg px-3 text-fs-secondary"
            onClick={() => {
              setSection("audios")
              window.setTimeout(
                () =>
                  window.dispatchEvent(
                    new CustomEvent("dicta:focus-doc", { detail: doc }),
                  ),
                120,
              )
            }}
          >
            <Icon name="file-text" size={13} />
            {t("ui.meetOpen")}
          </Button>
        ) : null}
        {saved && wav ? (
          <Button
            type="button"
            variant="secondary"
            size="sm"
            className="h-8 rounded-lg px-3 text-fs-secondary"
            disabled={busy}
            onClick={() => void download()}
          >
            {busy ? <Spinner className="size-3" /> : <Icon name="download" size={13} />}
            {t("ui.meetDl")}
          </Button>
        ) : null}
        {note ? <Status tone={noteTone}>{note}</Status> : null}
      </div>
    </section>
  )
}

/**
 * Reunión guardada (propuesta C): el documento abierto. Arriba, la tarjeta con
 * el .wav y los hablantes; debajo, la transcripción («Yo», «User N»…) con un
 * tinte discreto por hablante y, al lado, Hablantes (renombrar y fusionar) y
 * la fuente de audio.
 */
function SavedMeeting({ onClose }: { onClose: () => void }) {
  const { state, t, send, setSection } = useLoadedApp()
  const m = state.meeting || {}
  const doc = fileBase(m.doc)
  const wav = fileBase(m.wav)
  const item: MediaItem = deriveMedia(state).find((entry) => entry.doc === doc) || {
    kind: "doc", key: `doc:${doc}`, stem: docStem(doc), name: doc,
    size: 0, duration: 0, play: wav, hasWav: !!wav, doc, docName: doc,
    upName: "", transcribe: true, state: "listo", progress: 100,
  }
  const fileActions = useMediaActions(item, () => {
    onClose()
    void send("meeting", "dismiss")
  })
  const { renameInput } = fileActions
  const diarizing = isDiarizingDoc(m, doc)
  const [text, setText] = useState<string | null>(null)
  const [failed, setFailed] = useState(false)
  const [busy, setBusy] = useState(false)
  const [note, setNote] = useState("")
  const [noteTone, setNoteTone] = useState<"ok" | "err" | "wait">("wait")

  // `rev` vuelve a pedir el .md (tras renombrar/fusionar o «Repetir»).
  const [rev, setRev] = useState(0)
  const load = useCallback(() => setRev((r) => r + 1), [])

  useEffect(() => {
    if (!doc) return
    let alive = true
    void fetchDoc(doc).then((txt) => {
      if (!alive) return
      if (txt === null) setFailed(true)
      else {
        setFailed(false)
        setText(txt)
      }
    })
    return () => {
      alive = false
    }
  }, [doc, rev])

  const lines = useMemo(() => parseTranscript(text || ""), [text])
  const order = useMemo(() => speakerOrder(lines), [lines])
  const tintOf = useCallback((label: string) => order.indexOf(label), [order])

  const exportAs = async (kind: "md" | "txt" | "wav") => {
    if (busy) return
    setBusy(true)
    setNote(t("ui.saveChoose"))
    setNoteTone("wait")
    const res = await send("export", { name: kind === "wav" ? wav : docStem(doc), kind })
    setBusy(false)
    if (res.ok === true && res.path) {
      setNote(`${t("ui.saveDone")} ${res.path}`)
      setNoteTone("ok")
    } else if (res.ok === true && res.canceled) {
      setNote(t("ui.saveCancel"))
      setNoteTone("wait")
    } else {
      setNote(res.error ? String(res.error) : t("ui.saveFail"))
      setNoteTone("err")
    }
  }

  const exportBtn = (kind: "md" | "txt" | "wav", icon: string, label: string) => (
    <Button
      type="button"
      variant="ghost"
      size="sm"
      disabled={busy}
      className="h-8 gap-1.5 rounded-lg px-2.5 text-fs-body font-medium text-text-2"
      aria-label={label}
      title={label}
      onClick={() => void exportAs(kind)}
    >
      <Icon name={icon} size={14} />.{kind}
    </Button>
  )

  return (
    <>
      <PaneHead title={t("ui.meeting")} hint={t("ui.meetingHint")} />

      <section
        aria-label={t("ui.meetSaved")}
        className="rounded-[20px] bg-card px-7 pt-6 pb-5 shadow-lift @max-[760px]:px-5"
      >
        <div className="flex flex-wrap items-center gap-3">
          <span className="grid size-[34px] shrink-0 place-items-center rounded-full bg-success/12 text-success">
            <Icon name="check" size={16} />
          </span>
          <div className="min-w-0 flex-1">
            <h2 className="font-display text-[26px] leading-8 font-semibold tracking-[-0.02em]">
              {t("ui.meetSaved")}
            </h2>
            {fileActions.renaming ? (
              <div className="flex min-w-0 items-center gap-1">
                <Input ref={renameInput} value={fileActions.draft} onChange={(e) => fileActions.setDraft(e.target.value)} onBlur={() => void fileActions.commitRename()} onKeyDown={(e) => {
                  if (e.key === "Enter") { e.preventDefault(); void fileActions.commitRename() }
                  if (e.key === "Escape") { e.preventDefault(); fileActions.cancelRename() }
                }} className="h-7 min-w-0 max-w-80 text-fs-body" />
                <span className="text-fs-micro text-text-3">.md</span>
              </div>
            ) : <p className="truncate text-fs-body text-text-2" title={doc}>{doc}</p>}
            {fileActions.renameErr ? <Status tone="err">{fileActions.renameErr}</Status> : null}
          </div>
          <div className="flex shrink-0 items-center gap-0.5">
            <Button type="button" variant="ghost" size="icon-sm" className="size-8 rounded-lg text-text-2" aria-label={t("ui.docRename")} title={t("ui.docRename")} onClick={fileActions.startRename}>
              <Icon name="pencil" size={14} />
            </Button>
            <Button type="button" variant={fileActions.armed ? "destructive" : "ghost"} size={fileActions.armed ? "sm" : "icon-sm"} className="h-8 rounded-lg" disabled={fileActions.busy} aria-label={t(fileActions.armed ? "ui.confirmDelete" : "ui.docDelete")} title={t(fileActions.armed ? "ui.confirmDelete" : "ui.docDelete")} onClick={fileActions.arm}>
              <Icon name="trash" size={14} />{fileActions.armed ? t("ui.confirmDelete") : null}
            </Button>
            <span className="sr-only" aria-live="polite">{fileActions.armed ? t("ui.confirmDelete") : ""}</span>
            <Button
              type="button"
              variant="ghost"
              size="icon-sm"
              className="ml-1 size-8 rounded-lg text-text-3"
              aria-label={t("ui.docClose")}
              title={t("ui.docClose")}
              onClick={() => {
                onClose()
                void send("meeting", "dismiss")
              }}
            >
              <Icon name="x" size={14} />
            </Button>
          </div>
        </div>

        {wav ? (
          <div className="mt-5">
            <AudioPreview name={wav} src={`/audio?name=${encodeURIComponent(wav)}`} className="bg-transparent px-0 py-1 ring-0 [&_button]:size-11 [&_[role=slider]]:h-14" />
          </div>
        ) : null}

        <div className="mt-4 flex min-h-6 flex-wrap items-center gap-2 text-fs-secondary text-text-2">
          {diarizing ? (
            <span role="status" className="flex items-center gap-1.5">
              <Spinner className="size-3" />
              {t("spk.identifyingShort")}
            </span>
          ) : order.length ? (
            <>
              <span>{t("spk.title")}:</span>
              {order.map((who, i) => (
                <span
                  key={who}
                  className="inline-flex h-6 items-center rounded-full px-2.5 text-fs-secondary font-semibold"
                  style={tintStyle(i)}
                >
                  {who}
                </span>
              ))}
            </>
          ) : null}
          {note ? (
            <Status tone={noteTone} className="ml-auto max-w-full truncate" title={note}>
              {note}
            </Status>
          ) : null}
        </div>
        <div className="mt-3 flex flex-wrap items-center justify-end gap-0.5 border-t border-border/60 pt-2">
          {exportBtn("md", "file-text", t("ui.dlDocMd"))}
          {exportBtn("txt", "download", t("ui.dlDocTxt"))}
          {wav ? exportBtn("wav", "file-audio", t("ui.dlAudio")) : null}
        </div>
      </section>

      <div className="mt-4 grid items-start gap-4 @min-[700px]:grid-cols-[minmax(0,1.55fr)_minmax(0,1fr)] @min-[700px]:items-stretch">
        <SettingsGroup
          title={t("ui.docTranscript")}
          action={
            <Button
              type="button"
              variant="ghost"
              size="sm"
              className="-my-1 h-7 gap-1.5 rounded-md px-2 text-fs-secondary text-text-2"
              onClick={() => {
                setSection("audios")
                window.setTimeout(
                  () =>
                    window.dispatchEvent(
                      new CustomEvent("dicta:focus-doc", { detail: doc }),
                    ),
                  120,
                )
              }}
            >
              <Icon name="file-text" size={13} />
              {t("ui.meetOpen")}
            </Button>
          }
        >
          {failed ? (
            <div className="flex flex-wrap items-center gap-2 px-4 pb-4 text-fs-secondary text-destructive">
              {t("ui.docLoadFail")}
              <button
                type="button"
                className="font-medium underline underline-offset-2"
                onClick={load}
              >
                {t("ui.testAgain")}
              </button>
            </div>
          ) : text === null ? (
            <div className="flex items-center gap-2 px-4 pb-4 text-fs-secondary text-text-2">
              <Spinner className="size-3" />
              {t("ui.docLoading")}
            </div>
          ) : (
            <div
              role="region"
              tabIndex={0}
              aria-label={t("ui.docTranscript")}
              className="max-h-[560px] min-h-[260px] overflow-auto overscroll-contain px-4 pb-2.5 outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset @max-[700px]:max-h-[360px] @max-[700px]:min-h-0"
            >
              {lines.map((l, i) =>
                l.kind === "turn" ? (
                  <p
                    key={i}
                    className="grid gap-y-1 border-border/60 py-[11px] text-fs-body leading-5 [&+p]:border-t"
                  >
                    <span
                      className="inline-flex h-[22px] items-center justify-self-start rounded-full px-[9px] text-fs-secondary font-semibold"
                      style={tintStyle(tintOf(l.who))}
                    >
                      {l.who}
                    </span>
                    <span className="text-fs-micro text-text-3 tabular-nums">
                      {l.ts}
                    </span>
                    {/* Ancho de lectura: en pantallas anchas la línea no pasa de ~90 caracteres. */}
                    <span className="col-span-full max-w-[90ch]">{l.text}</span>
                  </p>
                ) : (
                  <p
                    key={i}
                    className="border-border/60 py-[11px] text-fs-secondary text-text-2 [&+p]:border-t"
                  >
                    {l.text}
                  </p>
                ),
              )}
            </div>
          )}
        </SettingsGroup>

        <div className="grid content-start gap-4">
          <SettingsGroup title={t("spk.title")}>
            <div className="px-4 pb-4">
              <SpeakersBlock
                doc={doc}
                diarizing={diarizing}
                onChanged={load}
                tintOf={tintOf}
              />
            </div>
          </SettingsGroup>
          <SettingsGroup>
            <SourceRow below />
            <MeetingMicRow />
          </SettingsGroup>
        </div>
      </div>
    </>
  )
}

export function MeetingSection() {
  const { state, t } = useLoadedApp()
  const m = state.meeting || {}
  // Reunión cerrada por el usuario: su estado "identificando" no reaparece.
  const [closedDoc, setClosedDoc] = useState("")
  const curDoc = fileBase(m.doc)
  const diarizing = isDiarizingDoc(m, curDoc) && closedDoc !== curDoc
  const finished =
    m.status === "guardada" || m.status === "cancelada" || diarizing

  // Propuesta C: la reunión guardada se abre como documento (transcripción
  // con un tinte por hablante y el bloque Hablantes al lado).
  if (!m.active && curDoc && closedDoc !== curDoc && (m.status === "guardada" || diarizing)) {
    return <SavedMeeting onClose={() => setClosedDoc(curDoc)} />
  }

  return (
    <>
      <PaneHead title={t("ui.meeting")} hint={t("ui.meetingHint")} />
      {/* Una columna con poco lienzo; desde 1100 px, los ajustes de la
          reunión a la izquierda y la grabación a la derecha. */}
      <div className="grid items-start gap-3 @min-[1100px]:grid-cols-[minmax(0,1fr)_minmax(0,1.2fr)]">
        <SettingsGroup>
          <SourceRow />
          <MeetingMicRow />
        </SettingsGroup>
        {m.active ? <LiveCard /> : finished ? <DoneCard onClose={() => setClosedDoc(curDoc)} /> : <IdleCard />}
      </div>
    </>
  )
}
