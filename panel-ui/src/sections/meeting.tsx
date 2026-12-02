import { useEffect, useId, useRef, useState } from "react"
import { Icon } from "@/components/Icon"
import { AudioPreview } from "@/components/audio-preview"
import { LevelBar } from "@/components/level-bar"
import {
  PaneHead,
  SettingsGroup,
  SettingsRow,
  Spinner,
  Status,
} from "@/components/app-ui"
import { SelectField, type FieldOption } from "@/components/fields"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { clean } from "@/components/meeting-speakers"
import { Switch } from "@/components/ui/switch"
import { fetchState } from "@/lib/api"
import { fmtTime, isDiarizingDoc } from "@/lib/format"
import { useLoadedApp } from "@/lib/store"
import { cn } from "@/lib/utils"

const fileBase = (p?: string | null) =>
  p ? String(p).split(/[\\/]/).pop() || "" : ""

function SourceRow() {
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

/** "Tu nombre": guarda al salir del campo o con Intro. */
function MyNameRow() {
  const { state, t, send, patch } = useLoadedApp()
  const id = useId()
  const saved = String(state.meeting_my_name ?? "")
  const [draft, setDraft] = useState(saved)
  const editing = useRef(false)

  // Si el valor guardado cambia desde fuera y no se está editando, se refleja.
  useEffect(() => {
    if (!editing.current) setDraft(saved)
  }, [saved])

  const commit = () => {
    editing.current = false
    // Sin saltos de línea ni asteriscos (se usan en el .md de la reunión).
    const v = clean(draft).trim().slice(0, 40)
    setDraft(v)
    if (v !== saved) {
      patch({ meeting_my_name: v })
      void send("meeting_my_name", v)
    }
  }

  return (
    <SettingsRow
      stack
      icon="users"
      title={<label htmlFor={id}>{t("ui.myName")}</label>}
      sub={t("ui.myNameHint")}
    >
      <Input
        id={id}
        type="text"
        maxLength={40}
        value={draft}
        autoComplete="off"
        spellCheck={false}
        onFocus={() => {
          editing.current = true
        }}
        onChange={(e) => setDraft(e.target.value)}
        onBlur={commit}
        onKeyDown={(e) => {
          if (e.key === "Enter") {
            e.preventDefault()
            commit()
          }
        }}
        className="h-8 w-full max-w-[320px] rounded-[9px] bg-secondary px-2.5 text-fs-body shadow-none"
      />
    </SettingsRow>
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

  // Transcripción completa: se pega abajo cuando llega texto nuevo.
  const trRef = useRef<HTMLDivElement | null>(null)
  const transcript = String((m as { transcript?: string }).transcript || m.last || "")
  useEffect(() => {
    const el = trRef.current
    if (el) el.scrollTop = el.scrollHeight
  }, [transcript])

  const err = String(m.status || "").startsWith("error")

  return (
    <section className="overflow-hidden rounded-[14px] bg-card shadow-lift">
      <div className="flex items-center gap-3 px-4 pt-3.5 pb-3">
        <span
          aria-hidden
          className={cn(
            "size-2.5 shrink-0 rounded-full",
            m.paused ? "bg-warning" : "animate-pulse bg-destructive",
          )}
        />
        <div className="min-w-0 flex-1">
          <div className="text-fs-body leading-[18px] font-semibold">
            {m.paused ? t("ui.meetStatePaused") : t("ui.meetStateRec")}
          </div>
          <div className="mt-0.5 flex items-center gap-1.5 text-fs-secondary leading-4 text-muted-foreground">
            <span className="font-mono text-fs-secondary tabular-nums text-text-2">
              {fmtTime(Number(m.seconds) || 0)}
            </span>
            <span aria-hidden className="text-text-3">·</span>
            <span className="truncate">{t("ui.meetLiveNote")}</span>
          </div>
        </div>
        <div className="flex shrink-0 items-center gap-1.5">
          <Button
            type="button"
            variant="secondary"
            size="icon-sm"
            className="size-8 rounded-lg"
            aria-label={t(m.paused ? "ui.resume" : "ui.pause")}
            title={t(m.paused ? "ui.resume" : "ui.pause")}
            disabled={!!busy}
            onClick={() => void act(m.paused ? "resume" : "pause")}
          >
            <Icon name={m.paused ? "play" : "pause"} size={14} />
          </Button>
          <Button
            type="button"
            variant="default"
            size="icon-sm"
            className="size-8 rounded-lg"
            aria-label={t("ui.meetSave")}
            title={t("ui.meetSave")}
            disabled={!!busy}
            onClick={() => void stop()}
          >
            {busy === "stop" ? (
              <Spinner className="size-3.5 text-primary-foreground" />
            ) : (
              <Icon name="stop" size={13} />
            )}
          </Button>
          <Button
            type="button"
            variant={cancelArmed ? "destructive" : "secondary"}
            size={cancelArmed ? "sm" : "icon-sm"}
            className={cn(
              "h-8 rounded-lg",
              cancelArmed ? "gap-1.5 px-2 text-fs-micro" : "w-8 px-0",
            )}
            aria-label={t(cancelArmed ? "ui.confirmCancel" : "ui.meetCancel")}
            title={t(cancelArmed ? "ui.confirmCancel" : "ui.meetCancel")}
            disabled={!!busy}
            onClick={() => void cancel()}
          >
            <Icon name="x" size={13} />
            {cancelArmed ? t("ui.confirmCancel") : null}
          </Button>
          <span className="sr-only" aria-live="polite">
            {cancelArmed ? t("ui.confirmCancel") : ""}
          </span>
        </div>
      </div>

      <div className="flex items-center gap-4 px-4 pb-3">
        <LevelBar
          label={t("ui.lvSys")}
          icon="monitor"
          active={!!m.active}
          paused={!!m.paused}
          level={m.level_sys ?? m.level}
          db={m.db_sys}
        />
        {state.meeting_mic !== false ? (
          <LevelBar
            label={t("ui.lvMic")}
            icon="mic"
            active={!!m.active}
            paused={!!m.paused}
            level={m.level_mic}
            db={m.db_mic}
          />
        ) : null}
      </div>

      <div className="px-4 pb-3">
        <div className="mb-1.5 text-fs-micro font-medium tracking-[0.04em] text-text-3 uppercase">
          {t("ui.meetLiveTr")}
        </div>
        <div
          ref={trRef}
          className="h-[190px] max-h-[52vh] min-h-[96px] resize-y overflow-y-auto overscroll-contain rounded-lg bg-secondary/50 px-3 py-2 ring-1 ring-border/60"
        >
          <p
            className={cn(
              "whitespace-pre-wrap text-fs-body leading-relaxed",
              m.paused || !transcript ? "text-text-3" : "text-foreground",
            )}
          >
            {transcript || t("ui.meetEmptyTr")}
          </p>
        </div>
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

export function MeetingSection() {
  const { state, t } = useLoadedApp()
  const m = state.meeting || {}
  // Reunión cerrada por el usuario: su estado "identificando" no reaparece.
  const [closedDoc, setClosedDoc] = useState("")
  const curDoc = fileBase(m.doc)
  const finished =
    m.status === "guardada" ||
    m.status === "cancelada" ||
    (isDiarizingDoc(m, curDoc) && closedDoc !== curDoc)

  return (
    <>
      <PaneHead title={t("ui.meeting")} hint={t("ui.meetingHint")} />
      <div className="space-y-3">
        <SettingsGroup>
          <SourceRow />
          <MeetingMicRow />
          <MyNameRow />
        </SettingsGroup>
        {m.active ? <LiveCard /> : finished ? <DoneCard onClose={() => setClosedDoc(curDoc)} /> : <IdleCard />}
      </div>
    </>
  )
}
