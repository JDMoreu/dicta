import { useEffect, useRef, useState, type CSSProperties } from "react"
import { Icon } from "@/components/Icon"
import { SettingsGroup, SettingsRow, PaneHead, Hint, Spinner } from "@/components/app-ui"
import { SelectField, type FieldOption } from "@/components/fields"
import { DbScale, LevelTrack } from "@/components/level-bar"
import { Kbd } from "@/components/ui/kbd"
import { Switch } from "@/components/ui/switch"
import { fetchState, type AppState, type DictationState } from "@/lib/api"
import {
  LANG_CODES,
  LANG_LABEL,
  engineLabel,
  engineOptions,
  gpuDevices,
  gpuShortName,
  hotkeyPretty,
  modelOptions,
} from "@/lib/format"
import { DB_FLOOR, dbOf, fmtDb, linOfDb, meterPct } from "@/lib/meter"
import { useLoadedApp } from "@/lib/store"
import { cn } from "@/lib/utils"


/** Historial de amplitudes de la onda (la más nueva en el centro). */
const WAVE_HISTORY = 8

interface LiveMic {
  rms: number
  thr: number
  voice: boolean
  has: boolean
  /** Estado en vivo del dictado (`dictation_state` de /state). */
  dictation: DictationState
  /** Amplitudes 0..1 de las últimas consultas, la más reciente primero. */
  history: number[]
}

/** Si Dicta es anterior a `dictation_state`, se deduce de `st`. */
function dictationOf(s: Pick<AppState, "dictation_state" | "st">): DictationState {
  if (s.dictation_state) return s.dictation_state
  if (s.st === "recording") return "listening"
  if (s.st === "transcribing") return "transcribing"
  return "ready"
}

/** Nivel → amplitud de la onda: −70 dB o menos es silencio, −20 dB llena. */
const ampOf = (rms: number) =>
  Math.max(0, Math.min(1, (dbOf(rms) + 70) / 50))

/**
 * Una sola consulta rápida a /state (cada 150 ms) para la tarjeta de estado
 * y el medidor de «Entrada y umbral».
 */
function useLiveMic(initial: AppState): LiveMic {
  const [mic, setMic] = useState<LiveMic>(() => ({
    rms: 0,
    thr: 0,
    voice: false,
    has: false,
    dictation: dictationOf(initial),
    history: Array(WAVE_HISTORY).fill(0),
  }))
  useEffect(() => {
    let alive = true
    let timer = 0
    const tick = async () => {
      const s = await fetchState()
      if (alive && s) {
        const rms = Number(s.rms) || 0
        setMic((prev) => ({
          rms,
          thr: Number(s.thr) || 0,
          voice: !!s.voice,
          has: true,
          dictation: dictationOf(s),
          history: [ampOf(rms), ...prev.history].slice(0, WAVE_HISTORY),
        }))
      }
      if (alive) timer = window.setTimeout(tick, 150)
    }
    void tick()
    return () => {
      alive = false
      window.clearTimeout(timer)
    }
  }, [])
  return mic
}

/**
 * «Entrada y umbral»: la fila de Ajustes con el umbral en la cabecera y,
 * debajo, la barra de nivel de −80 a 0 dB. El nivel se pinta en el acento:
 * atenuado hasta el umbral (lo que se ignora) y lleno por encima (voz). El
 * umbral es una línea vertical con su pulgar que se arrastra (o se mueve con
 * las flechas; Mayús = 5 dB).
 */
function MicLevelRow({ live }: { live: LiveMic }) {
  const { state, t, send } = useLoadedApp()
  const [dragDb, setDragDb] = useState<number | null>(null)
  const dragRef = useRef<number | null>(null)
  const boxRef = useRef<HTMLDivElement | null>(null)

  const sens = Math.max(0.2, Number(state.sens) || 1)
  const thrLin =
    live.has && live.thr > 0 ? live.thr : (Number(state.voice_threshold) || 0) / sens
  const thrDb = dragDb ?? dbOf(thrLin)
  const levelDb = dbOf(live.has ? live.rms : state.rms)
  const levelPct = meterPct(levelDb)
  const thrPct = meterPct(thrDb)
  const value = Number.isFinite(thrDb) ? Math.round(thrDb) : null

  const updateFromX = (clientX: number) => {
    const box = boxRef.current
    if (!box) return
    const r = box.getBoundingClientRect()
    const pct = Math.min(1, Math.max(0, (clientX - r.left) / r.width))
    const db = Math.round(DB_FLOOR + pct * -DB_FLOOR)
    dragRef.current = db
    setDragDb(db)
  }

  const commit = () => {
    const db = dragRef.current
    if (db === null) return
    const lin = Math.min(1, Math.max(0, linOfDb(db) * sens))
    const next = Math.round(lin * 1e5) / 1e5
    dragRef.current = null
    setDragDb(null)
    void send("voice_threshold", next)
  }

  return (
    <SettingsRow
      compact
      icon="sliders"
      title={t("ui.levelTitle")}
      className="flex-wrap"
      control={
        <span className="text-fs-body leading-[18px] text-text-2 tabular-nums">
          {t("ui.micMeterThr")}{" "}
          <span className="font-semibold text-foreground">
            {value === null ? "—" : fmtDb(value)}
          </span>
        </span>
      }
    >
      <div className="basis-full pb-1 pl-11">
        <div
          ref={boxRef}
          role="slider"
          tabIndex={0}
          aria-label={t("ui.sensPeak")}
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={Math.round(thrPct)}
          aria-valuetext={value === null ? "—" : `${value} ${t("ui.micMeterDb")}`}
          title={t("ui.micMeterDrag")}
          className="group relative cursor-pointer touch-none rounded-md outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-card"
          onPointerDown={(e) => {
            e.currentTarget.setPointerCapture(e.pointerId)
            updateFromX(e.clientX)
          }}
          onPointerMove={(e) => {
            if (e.buttons === 1) updateFromX(e.clientX)
          }}
          onPointerUp={() => commit()}
          onPointerCancel={() => commit()}
          onKeyDown={(e) => {
            const base = Number.isFinite(thrDb) ? thrDb : DB_FLOOR
            const step = e.shiftKey ? 5 : 1
            let next = base
            if (e.key === "ArrowRight" || e.key === "ArrowUp") next += step
            else if (e.key === "ArrowLeft" || e.key === "ArrowDown") next -= step
            else return
            e.preventDefault()
            const db = Math.max(DB_FLOOR, Math.min(0, Math.round(next)))
            dragRef.current = db
            setDragDb(db)
            commit()
          }}
        >
          {/* Nivel: un solo tono, atenuado bajo el umbral y lleno encima. */}
          <LevelTrack levelPct={levelPct} thrPct={thrPct} />
        </div>
        <DbScale className="mt-1.5" />
      </div>
    </SettingsRow>
  )
}

const WAIT_MIN = 0.5
const WAIT_MAX = 10
const WAIT_STEP = 0.5
/** Redondea al paso de 0,5 s dentro del rango de siempre (0,5–10 s). */
const clampWait = (v: number) =>
  Math.min(WAIT_MAX, Math.max(WAIT_MIN, Math.round(v / WAIT_STEP) * WAIT_STEP))
const waitText = (v: number, locale: string) =>
  locale === "en" ? v.toFixed(1) : v.toFixed(1).replace(".", ",")

/**
 * «Espera antes de transcribir» en una sola fila: un campo numérico corto con
 * su unidad y los pasos − / + a los lados (mismo rango y paso que el
 * deslizador anterior). Se escribe a mano o con ↑ ↓; se guarda al confirmar.
 */
function WaitField() {
  const { state, t, send, patch, locale } = useLoadedApp()
  const saved = clampWait(Number(state.silence_wait) || 1.5)
  const [draft, setDraft] = useState<string | null>(null)

  const commit = (v: number) => {
    const next = clampWait(v)
    setDraft(null)
    if (next === saved) return
    patch({ silence_wait: next })
    void send("silence_wait", next)
  }
  const fromDraft = () => {
    if (draft === null) return
    const v = Number(draft.replace(",", "."))
    if (Number.isFinite(v)) commit(v)
    else setDraft(null)
  }

  const stepBtn =
    "grid size-[26px] place-items-center rounded-full text-text-2 outline-none transition-colors duration-(--t-micro) hover:bg-accent hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring disabled:pointer-events-none disabled:opacity-40"

  return (
    <div className="flex h-8 items-center gap-0.5 rounded-lg bg-secondary px-[3px] ring-1 ring-border/80">
      <button
        type="button"
        className={stepBtn}
        aria-label={t("ui.waitLess")}
        title={t("ui.waitLess")}
        disabled={saved <= WAIT_MIN}
        onClick={() => commit(saved - WAIT_STEP)}
      >
        <Icon name="minus" size={13} />
      </button>
      <label className="flex h-full cursor-text items-baseline justify-center gap-[3px] px-0.5 font-mono text-fs-secondary leading-none tabular-nums">
        <input
          role="spinbutton"
          inputMode="decimal"
          aria-label={t("ui.waitAria")}
          aria-valuemin={WAIT_MIN}
          aria-valuemax={WAIT_MAX}
          aria-valuenow={saved}
          aria-valuetext={`${waitText(saved, locale)} s`}
          value={draft ?? waitText(saved, locale)}
          onChange={(e) => setDraft(e.target.value.replace(/[^\d.,]/g, "").slice(0, 4))}
          onFocus={(e) => e.currentTarget.select()}
          onBlur={fromDraft}
          onKeyDown={(e) => {
            if (e.key === "Enter") {
              e.preventDefault()
              fromDraft()
            } else if (e.key === "Escape") {
              setDraft(null)
            } else if (e.key === "ArrowUp" || e.key === "ArrowDown") {
              e.preventDefault()
              commit(saved + (e.key === "ArrowUp" ? WAIT_STEP : -WAIT_STEP))
            }
          }}
          className="h-full w-[4ch] bg-transparent text-right text-foreground outline-none"
        />
        <span aria-hidden className="text-text-2">s</span>
      </label>
      <button
        type="button"
        className={stepBtn}
        aria-label={t("ui.waitMore")}
        title={t("ui.waitMore")}
        disabled={saved >= WAIT_MAX}
        onClick={() => commit(saved + WAIT_STEP)}
      >
        <Icon name="plus" size={13} />
      </button>
    </div>
  )
}
/** Tope del aviso «Aplicando…» si Dicta no contesta. */
const GPU_MAX_WAIT = 15000

function GpuRow() {
  const { state, t, send, patch, refresh } = useLoadedApp()
  const devices = gpuDevices(state)
  const [applying, setApplying] = useState(false)

  const raw = state.gpu_device as unknown
  const current =
    raw && typeof raw === "object"
      ? String((raw as { index?: number }).index ?? "auto")
      : String(raw ?? "auto")


  if (!devices.length) return null

  const options: FieldOption[] = [
    { value: "auto", label: t("ui.gpuAuto") },
    ...devices.map((d) => ({
      value: String(d.index),
      label: gpuShortName(d.name),
      disabled: applying,
    })),
  ]

  const choose = async (v: string) => {
    if (applying || v === current) return
    setApplying(true)
    patch({ gpu_device: v })
    const res = await send("gpu_device", v === "auto" ? "auto" : { index: Number(v) })
    // El aviso acaba cuando Dicta confirma el dispositivo y su estado lo
    // refleja (sin mínimo fijo); si no contesta, como mucho a los 15 s.
    if (res.ok !== false) {
      const want = String(res.gpu_device_resolved ?? "auto")
      const until = Date.now() + GPU_MAX_WAIT
      while (Date.now() < until) {
        const next = await refresh()
        if (next && String(next.gpu_device_resolved ?? "auto") === want) break
        await new Promise((done) => window.setTimeout(done, 300))
      }
    }
    setApplying(false)
  }

  const note = String(state.gpu_device_note || "").trim()

  return (
    <SettingsRow
      compact
      icon="gpu"
      title={t("ui.gpuTitle")}
      sub={
        <span className="flex flex-col gap-1">
          <span>{t("ui.gpuHint")}</span>
          {applying ? (
            <span className="inline-flex items-center gap-1.5 text-fs-micro text-primary">
              <Spinner className="size-3" />
              {t("ui.gpuApplying")}
            </span>
          ) : null}
          {note ? <Hint>{note}</Hint> : null}
        </span>
      }
      control={
        <SelectField
          value={current}
          options={options}
          onChange={(v) => void choose(v)}
          disabled={applying}
          ariaLabel={t("ui.gpuAria")}
        />
      }
    />
  )
}

/** Lo que el resultado de la prueba se queda a la vista antes de volver al reposo. */
const TEST_RESULT_MS = 4500
/** El nivel de la prueba (0..1) es RMS / 0,08 (`MicTest` de dicta.py). */
const TEST_FULL_RMS = 0.08

type TestResult = "ok" | "low" | "silent" | "error"

/**
 * «Probar entrada»: un solo botón que cambia de estado en su sitio, sin cajas
 * ni avisos. Reposo (icono y texto) → escuchando (el propio botón lleva una
 * barra fina con el nivel en vivo; pulsarlo detiene la prueba) → resultado
 * sobrio con el nivel medido, que se queda unos segundos y vuelve solo al
 * reposo. Las etiquetas se apilan en la misma celda, así el botón no cambia de
 * ancho entre estados. Al lado, «Escuchar» reproduce lo grabado.
 */
function MicTest() {
  const { state, t, send } = useLoadedApp()
  const mt = state.mic_test || ({} as Partial<AppState["mic_test"]>)
  const active = !!mt.active
  const [pending, setPending] = useState(false)
  const [showResult, setShowResult] = useState(false)
  const [playing, setPlaying] = useState(false)
  const [prevActive, setPrevActive] = useState(active)
  const audioRef = useRef<HTMLAudioElement | null>(null)

  // Fin de la prueba (activa → no activa): se enseña el resultado. Se deriva
  // al pintar (patrón de React para «cambió una prop»), sin efecto.
  if (prevActive !== active) {
    setPrevActive(active)
    if (active) setPending(false)
    else setShowResult(true)
  }

  // El resultado vuelve solo al reposo (salvo mientras se escucha).
  useEffect(() => {
    if (!showResult || playing) return
    const timer = window.setTimeout(() => setShowResult(false), TEST_RESULT_MS)
    return () => window.clearTimeout(timer)
  }, [showResult, playing])

  useEffect(
    () => () => {
      audioRef.current?.pause()
    },
    [],
  )

  const listening = active || pending
  const phase = listening ? "listening" : showResult ? "result" : "idle"

  const peak = Number(mt.peak) || 0
  const peakDb = dbOf(peak * TEST_FULL_RMS)
  const db = Number.isFinite(peakDb) ? fmtDb(peakDb) : "—"
  const result: TestResult = mt.error
    ? "error"
    : mt.silent || peak <= 0
      ? "silent"
      : peak < 0.05
        ? "low"
        : "ok"
  const resultText = {
    ok: t("ui.testResultOk", { db }),
    low: t("ui.testResultLow", { db }),
    silent: t("ui.testResultSilent"),
    error: t("ui.testResultError"),
  }[result]

  const amp = active ? ampOf((Number(mt.level) || 0) * TEST_FULL_RMS) : 0

  const toggle = async () => {
    audioRef.current?.pause()
    setPlaying(false)
    setShowResult(false)
    if (active) {
      await send("mic.test", "stop")
      return
    }
    setPending(true)
    const res = await send("mic.test", "start")
    if (res.ok === false) {
      setPending(false)
      setShowResult(true)
    }
  }

  const listen = () => {
    if (playing) {
      audioRef.current?.pause()
      setPlaying(false)
      return
    }
    const audio = new Audio(String(mt.wav || "/panel/mictest.wav"))
    audioRef.current = audio
    audio.onended = () => setPlaying(false)
    audio.onerror = () => setPlaying(false)
    setPlaying(true)
    void audio.play().catch(() => setPlaying(false))
  }

  // Etiquetas de cada estado; todas ocupan la misma celda (la más ancha manda).
  const labels: { key: string; icon: string; text: string; iconClass?: string }[] = [
    { key: "idle", icon: "mic", text: t("ui.testRowTitle") },
    { key: "listening", icon: "stop", text: t("ui.testListening"), iconClass: "text-primary" },
    {
      key: "result",
      icon: result === "ok" ? "check" : result === "low" ? "info" : "mic-off",
      text: resultText,
      iconClass:
        result === "ok"
          ? "text-success"
          : result === "low"
            ? "text-warning"
            : "text-text-2",
    },
  ]
  const sizer = [
    t("ui.testRowTitle"),
    t("ui.testListening"),
    t("ui.testResultOk", { db: "−00 dB" }),
    t("ui.testResultLow", { db: "−00 dB" }),
    t("ui.testResultSilent"),
  ]

  const hint =
    phase === "idle"
      ? t("ui.testRowHint")
      : phase === "listening"
        ? t("ui.testHint")
        : ""

  return (
    <div className="flex min-w-0 items-center gap-3">
      <button
        type="button"
        data-phase={phase}
        onClick={() => void toggle()}
        aria-label={
          phase === "listening"
            ? `${t("ui.testListening")} · ${t("ui.testStop")}`
            : undefined
        }
        title={phase === "listening" ? t("ui.testStop") : undefined}
        className={cn(
          "group/test relative inline-grid h-8 shrink-0 items-center overflow-hidden rounded-lg bg-card px-3 text-fs-body font-semibold text-foreground shadow-lift outline-none",
          "transition-[background-color,box-shadow,scale] duration-(--t-fast) ease-(--ease-out) hover:bg-accent/70 active:scale-[0.98] focus-visible:ring-2 focus-visible:ring-ring",
          phase === "listening" && "ring-1 ring-primary/40 dark:ring-primary/45",
        )}
      >
        {/* Medida: las etiquetas de todos los estados, invisibles, fijan el ancho. */}
        {sizer.map((text) => (
          <span
            key={text}
            aria-hidden
            className="invisible col-start-1 row-start-1 flex items-center justify-center gap-[7px] whitespace-nowrap"
          >
            <span className="size-[14px]" />
            {text}
          </span>
        ))}
        {labels
          .filter((l) => l.key === phase)
          .map((l) => (
            <span
              key={`${l.key}-${l.text}`}
              className="col-start-1 row-start-1 flex items-center justify-center gap-[7px] whitespace-nowrap animate-in fade-in-0 duration-(--t-base)"
            >
              <Icon
                name={l.icon}
                size={l.icon === "stop" ? 12 : 14}
                className={cn("shrink-0", l.icon === "stop" && "mx-px", l.iconClass)}
              />
              {l.text}
            </span>
          ))}
        {/* Nivel en vivo: barra fina al pie del botón, sin parpadeos. */}
        <span
          aria-hidden
          className={cn(
            "pointer-events-none absolute inset-x-3 bottom-[4px] h-[2px] overflow-hidden rounded-full bg-primary/12 transition-opacity duration-(--t-fast)",
            phase === "listening" ? "opacity-100" : "opacity-0",
          )}
        >
          <span
            className="block h-full origin-left rounded-full bg-primary transition-transform duration-(--t-fast) ease-(--ease-out)"
            style={{ transform: `scaleX(${amp})` }}
          />
        </span>
      </button>

      {phase === "result" && mt.wav ? (
        <button
          type="button"
          onClick={listen}
          aria-label={t(playing ? "ui.testListenStop" : "ui.testListen")}
          title={t(playing ? "ui.testListenStop" : "ui.testListen")}
          className="inline-flex h-8 shrink-0 items-center gap-1.5 rounded-lg px-2.5 text-fs-secondary font-medium text-text-2 outline-none transition-colors duration-(--t-micro) animate-in fade-in-0 hover:bg-accent/70 hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring"
        >
          <Icon name={playing ? "pause" : "play"} size={12} />
          {t("ui.testListen")}
        </button>
      ) : null}

      {hint ? (
        <span
          key={phase}
          title={hint}
          className="min-w-0 truncate text-fs-secondary leading-4 text-text-2 animate-in fade-in-0 duration-(--t-base)"
        >
          {hint}
        </span>
      ) : null}

      <span role="status" className="sr-only">
        {phase === "listening"
          ? t("ui.testListening")
          : phase === "result"
            ? resultText
            : ""}
      </span>
    </div>
  )
}
/** Perfil de las cápsulas (orgánico, no simétrico), multiplicado por el nivel. */
const WAVE_SHAPE = [0.28, 0.42, 0.62, 0.8, 0.55, 0.92, 1, 0.74, 0.86, 0.6, 0.95, 0.7, 0.48, 0.66, 0.38, 0.24]
const WAVE_BARS = WAVE_SHAPE.length
/** Tono atenuado bajo el umbral: el mismo de la barra de «Entrada y umbral». */
const WAVE_DIM = "color-mix(in srgb, var(--primary) 38%, transparent)"

/**
 * Onda grande de la tarjeta, con el lenguaje de «Entrada y umbral»: un solo
 * tono de acento, atenuado mientras la lectura no pasa el umbral y lleno
 * cuando lo pasa. Cada cápsula toma una de las últimas lecturas del nivel real
 * de entrada (la más reciente en el centro) por su perfil; en silencio quedan
 * puntos. Ocupa el alto que le da su franja. Decorativa.
 */
function BigWave({ history, thrAmp }: { history: number[]; thrAmp: number }) {
  return (
    <div
      aria-hidden
      className="flex min-h-0 flex-1 items-center justify-between [--ww:9px] @max-[760px]:[--ww:6px] @min-[1400px]:[--ww:11px]"
    >
      {WAVE_SHAPE.map((shape, i) => {
        const age = Math.floor(Math.abs(i - (WAVE_BARS - 1) / 2))
        const amp = history[Math.min(age, history.length - 1)] || 0
        const style: CSSProperties = {
          height: `max(var(--ww), ${Math.round(amp * shape * 1000) / 10}%)`,
          backgroundColor: amp > 0 && amp >= thrAmp ? "var(--primary)" : WAVE_DIM,
        }
        return (
          <span
            key={i}
            className="w-(--ww) rounded-full transition-[height,background-color] duration-(--t-fast) ease-(--ease-out)"
            style={style}
          />
        )
      })}
    </div>
  )
}

function Keycaps({ spec }: { spec: string }) {
  const { t, locale } = useLoadedApp()
  const keys = String(spec || "").split("+").filter(Boolean)
  if (!keys.length) {
    return <span className="text-fs-secondary text-text-3">{t("ui.hkNone")}</span>
  }
  return (
    <span className="flex items-center gap-1">
      {keys.map((k, i) => (
        <span key={`${k}-${i}`} className="flex items-center gap-1">
          {i ? <span aria-hidden className="text-fs-micro text-text-3">+</span> : null}
          <Kbd className="h-7 min-w-8 rounded-md bg-surface-2 px-2 font-sans text-fs-body font-semibold text-foreground shadow-lift">
            {hotkeyPretty(k, locale)}
          </Kbd>
        </span>
      ))}
    </span>
  )
}

/**
 * Tarjeta de estado (propuesta C): lo primero que se ve. Una sola retícula de
 * dos columnas. Arriba a la izquierda, idioma · motor · modelo en una línea
 * discreta; debajo, el estado real del dictado y los atajos configurados. A la
 * derecha, la franja de la onda (alto del título más los atajos, así su borde
 * de arriba y su base coinciden con los de la izquierda) con la línea de
 * estado al pie: voz detectada / sin voz y el umbral, en el mismo estilo.
 * Al pie de la tarjeta, en otro tono y sin filete, «Probar entrada» y su
 * ayuda en una sola fila.
 */
function StatusCard({ live }: { live: LiveMic }) {
  const { state, t, locale } = useLoadedApp()
  const models = modelOptions(state)
  const lang = state.language === "en" ? "en" : "es"
  const context = [
    LANG_LABEL[lang],
    engineLabel(state.engine_resolved || state.engine || "cpu", locale),
    models.find((m) => m.value === state.model)?.label || state.model,
  ]
    .filter(Boolean)
    .join(" · ")

  const dictation = live.has ? live.dictation : dictationOf(state)
  const title = t(
    dictation === "listening"
      ? "ui.statusListening"
      : dictation === "transcribing"
        ? "ui.statusTranscribing"
        : "ui.statusReady",
  )
  const sens = Math.max(0.2, Number(state.sens) || 1)
  const thrLin =
    live.has && live.thr > 0 ? live.thr : (Number(state.voice_threshold) || 0) / sens
  const thrDb = dbOf(thrLin)
  const voice = live.has ? live.voice : !!state.voice
  const h = state.hotkeys || {}

  const shortcuts = [
    { spec: h.dictation ?? state.hotkey, title: "ui.dictateKey", hint: "ui.dictateHint" },
    { spec: h.cancel ?? state.cancel_key, title: "ui.cancelKey", hint: "ui.cancelHint" },
  ]

  return (
    <section
      aria-label={t("dict.cardAria")}
      className="overflow-hidden rounded-2xl bg-card shadow-lift"
    >
      <div className="grid grid-cols-[minmax(0,1fr)_var(--strip-w)] grid-rows-[auto_1fr] gap-x-8 px-8 pt-7 pb-7 [--strip-w:300px] @max-[760px]:gap-x-6 @max-[760px]:px-6 @max-[760px]:pt-6 @max-[760px]:pb-6 @max-[760px]:[--strip-w:240px] @max-[560px]:grid-cols-1 @max-[560px]:grid-rows-none @min-[1400px]:[--strip-w:360px]">
        <p
          className="col-start-1 truncate text-fs-secondary leading-4 font-medium text-text-3"
          title={context}
        >
          {context}
        </p>

        <div data-hero-left className="col-start-1 row-start-2 min-w-0 @max-[560px]:row-start-auto">
          <div role="status" aria-live="polite">
            <h2 className="mt-2 font-display text-[40px] leading-[46px] font-semibold tracking-[-0.028em] @max-[760px]:text-[32px] @max-[760px]:leading-[38px]">
              {title}
            </h2>
          </div>
          <dl className="mt-5 grid grid-cols-[auto_minmax(0,1fr)] items-center gap-x-4 gap-y-3">
            {shortcuts.map((s) => (
              <div key={s.title} className="contents">
                <dt>
                  <Keycaps spec={String(s.spec ?? "")} />
                </dt>
                <dd className="min-w-0">
                  <span className="block truncate text-fs-body leading-[18px] font-semibold">
                    {t(s.title)}
                  </span>
                  <span className="block truncate text-fs-secondary leading-4 text-text-2">
                    {t(s.hint)}
                  </span>
                </dd>
              </div>
            ))}
          </dl>
        </div>

        {/* Franja de la onda: misma fila que el título y los atajos, estirada a
            su alto (borde de arriba con el título, base con el último atajo). */}
        <div
          data-wave-strip
          className="col-start-2 row-start-2 mt-2 flex min-h-[120px] flex-col gap-2 rounded-xl bg-surface-2 px-4 pt-3 pb-3 @max-[560px]:col-start-1 @max-[560px]:row-start-auto @max-[560px]:mt-6 @max-[560px]:h-36"
        >
          <BigWave history={live.history} thrAmp={ampOf(thrLin)} />
          <div
            data-hero-status
            className="flex items-center justify-between gap-3 text-fs-secondary leading-4 whitespace-nowrap text-text-2 tabular-nums"
          >
            <span className="inline-flex min-w-0 items-center gap-1.5">
              <span
                aria-hidden
                className={cn(
                  "size-1.5 shrink-0 rounded-full transition-colors duration-(--t-fast)",
                  voice ? "bg-success" : "bg-text-3/60",
                )}
              />
              <span className={cn("truncate", voice && "font-medium text-foreground")}>
                {t(voice ? "ui.micVoice" : "ui.micNoVoice")}
              </span>
            </span>
            <span>
              {t("ui.micMeterThr")}{" "}
              <span className="font-medium text-foreground">
                {Number.isFinite(thrDb) ? fmtDb(thrDb) : "—"}
              </span>
            </span>
          </div>
        </div>
      </div>

      <div className="bg-surface-2/70 px-8 py-3 @max-[760px]:px-6 dark:bg-surface-2/50">
        <MicTest />
      </div>
    </section>
  )
}

export function DictationSection() {
  const { state, t, send, patch, locale } = useLoadedApp()
  const live = useLiveMic(state)
  const engines = engineOptions(state)
  const models = modelOptions(state)

  const engineFields: FieldOption[] = engines.map((o) => ({
    value: o.key,
    label: engineLabel(o.key, locale, o.label),
    // Sin notas de compatibilidad: el motor que no existe en este equipo se
    // muestra desactivado y ya.
    disabled: !o.available,
  }))

  return (
    <>
      <PaneHead title={t("ui.secDictation")} hint={t("ui.secDictationHint")} />

      <StatusCard live={live} />

      <div className="mt-[30px] mb-3 flex flex-wrap items-baseline gap-x-2.5 gap-y-0.5">
        <h2 className="text-[15px] leading-5 font-semibold">{t("dict.settings")}</h2>
        <span className="text-fs-secondary text-text-2">
          {t("ui.grpRecognitionHint")}
        </span>
      </div>

      {/* Una columna con poco lienzo; dos desde 880 px (cabe la fila con su
          selector sin partir palabras); tres desde 1400 px, para que las filas
          no se estiren de lado a lado en pantallas anchas. Cada tarjeta mide
          lo que su contenido: sin estirarse a la altura de la vecina. */}
      <div className="grid items-start gap-4 @min-[880px]:grid-cols-2 @min-[1400px]:grid-cols-3">
        <SettingsGroup stacked title={t("ui.grpRecognition")}>
          <SettingsRow
            compact
            icon="globe"
            title={t("ui.language")}
            sub={t("ui.languageHint")}
            control={
              <SelectField
                value={state.language === "en" ? "en" : "es"}
                options={LANG_CODES.map((c) => ({
                  value: c,
                  label: LANG_LABEL[c],
                }))}
                ariaLabel={t("ui.language")}
                onChange={(v) => {
                  patch({ language: v })
                  void send("language", v)
                }}
              />
            }
          />
          <SettingsRow
            compact
            icon="chip"
            title={t("ui.engine")}
            sub={t("ui.engineDesc")}
            control={
              <SelectField
                value={state.engine}
                options={engineFields}
                ariaLabel={t("ui.engine")}
                onChange={(v) => {
                  patch({ engine: v })
                  void send("engine", v)
                }}
              />
            }
          />
          <GpuRow />
          <SettingsRow
            compact
            icon="layers"
            title={t("ui.model")}
            sub={t("ui.modelHint")}
            control={
              <SelectField
                value={state.model}
                options={models}
                ariaLabel={t("ui.model")}
                onChange={(v) => {
                  patch({ model: v })
                  void send("model", v)
                }}
              />
            }
          />
          <SettingsRow
            compact
            icon="timer"
            title={t("ui.grpWait")}
            sub={t("ui.waitHint")}
            control={<WaitField />}
          />
        </SettingsGroup>

        <div className="grid content-start gap-4 @min-[1400px]:contents">
          <SettingsGroup stacked title={t("ui.mic")} hint={t("ui.micGroupHint")}>
            <SettingsRow
              compact
              icon="mic"
              title={t("ui.micDevice")}
              sub={t("ui.micHint")}
              control={
                <SelectField
                  value={String(state.mic ?? "")}
                  options={state.mics.map((m) => ({
                    value: String(m.idx),
                    label: /asignador de sonido microsoft|microsoft sound mapper/i.test(
                      m.name,
                    )
                      ? t("ui.micSystemDefault")
                      : m.name,
                  }))}
                  ariaLabel={t("ui.micDevice")}
                  onChange={(v) => {
                    patch({ mic: Number(v) })
                    void send("mic", Number(v))
                  }}
                />
              }
            />
            <MicLevelRow live={live} />
          </SettingsGroup>

          <SettingsGroup stacked title={t("ui.grpApp")}>
            <SettingsRow
              compact
              icon="power"
              title={t("ui.autostartTitle")}
              sub={t("ui.autostartHint")}
              control={
                <Switch
                  checked={!!state.start_with_windows}
                  aria-label={t("ui.autostartTitle")}
                  onCheckedChange={(on) => {
                    patch({ start_with_windows: on })
                    void send("start_with_windows", on)
                  }}
                  className="data-[state=unchecked]:bg-text-3/80"
                />
              }
            />
            <SettingsRow
              compact
              icon="refresh"
              title={t("ui.updAutoTitle")}
              sub={t("ui.updAutoHint")}
              control={
                <Switch
                  checked={state.check_updates !== false}
                  aria-label={t("ui.checkUpdates")}
                  onCheckedChange={(on) => {
                    patch({ check_updates: on })
                    void send("check_updates", on)
                    if (on) void send("check_update")
                  }}
                  className="data-[state=unchecked]:bg-text-3/80"
                />
              }
            />
          </SettingsGroup>
        </div>
      </div>
    </>
  )
}
