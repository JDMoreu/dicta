import { useEffect, useRef, useState, type CSSProperties } from "react"
import { Icon } from "@/components/Icon"
import { SettingsGroup, SettingsRow, PaneHead, Hint, Spinner } from "@/components/app-ui"
import { SelectField, type FieldOption } from "@/components/fields"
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
import { useLoadedApp } from "@/lib/store"
import { cn } from "@/lib/utils"

const DB_FLOOR = -80
const dbOf = (v: number) => (v > 0 ? 20 * Math.log10(v) : -Infinity)
const meterPct = (db: number) =>
  Math.max(
    0,
    Math.min(100, ((Math.max(DB_FLOOR, Math.min(0, db)) - DB_FLOOR) / -DB_FLOOR) * 100),
  )
const linOfDb = (db: number) => Math.pow(10, db / 20)
const fmtDb = (db: number) => {
  const v = Math.round(db)
  return `${v < 0 ? "−" : ""}${Math.abs(v)} dB`
}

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

/** Marcas de la escala bajo la barra, en dB (el 0 lleva la unidad). */
const SCALE = [-80, -60, -40, -20, 0]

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
          className="group relative flex h-6 cursor-pointer touch-none items-center rounded-md outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-card"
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
          <span className="relative block h-1.5 w-full overflow-hidden rounded-full bg-surface-3">
            {/* Nivel: un solo tono, atenuado bajo el umbral y lleno encima. */}
            <span
              aria-hidden
              className="absolute inset-0 transition-[clip-path] duration-(--t-micro) ease-out"
              style={{
                background: `linear-gradient(to right, color-mix(in srgb, var(--primary) 38%, transparent) 0 ${thrPct}%, var(--primary) ${thrPct}% 100%)`,
                clipPath: `inset(0 ${100 - levelPct}% 0 0)`,
              }}
            />
          </span>
          <span
            aria-hidden
            className="pointer-events-none absolute top-1/2 h-5 w-1 -translate-x-1/2 -translate-y-1/2 rounded-full bg-foreground ring-2 ring-card transition-transform duration-(--t-micro) group-active:scale-y-110"
            style={{ left: `${thrPct}%` }}
          />
        </div>
        <div className="mt-1.5 flex justify-between text-fs-micro leading-4 text-text-3 tabular-nums">
          {SCALE.map((db) => (
            <span key={db}>{db === 0 ? "0 dB" : `−${Math.abs(db)}`}</span>
          ))}
        </div>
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
    "grid size-[26px] place-items-center rounded-[7px] text-text-2 outline-none transition-colors duration-(--t-micro) hover:bg-accent hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring disabled:pointer-events-none disabled:opacity-40"

  return (
    <div className="flex h-8 items-center gap-0.5 rounded-[10px] bg-secondary px-[3px] ring-1 ring-border/80">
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
    <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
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
          "group/test relative inline-grid h-8 items-center overflow-hidden rounded-[10px] bg-card px-3 text-fs-body font-semibold text-foreground shadow-[0_1px_2px_rgba(0,0,0,.05)] ring-1 ring-input outline-none",
          "transition-[background-color,box-shadow,scale] duration-(--t-fast) ease-(--ease-out) hover:bg-accent/70 active:scale-[0.98] focus-visible:ring-2 focus-visible:ring-ring",
          phase === "listening" && "ring-primary/40 dark:ring-primary/45",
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
          className="inline-flex h-8 items-center gap-1.5 rounded-[10px] px-2.5 text-fs-secondary font-medium text-text-2 outline-none transition-colors duration-(--t-micro) animate-in fade-in-0 hover:bg-accent/70 hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring"
        >
          <Icon name={playing ? "pause" : "play"} size={12} />
          {t("ui.testListen")}
        </button>
      ) : null}

      {hint ? (
        <span
          key={phase}
          className="text-fs-secondary text-text-2 animate-in fade-in-0 duration-(--t-base)"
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
/** Paradas de la onda de la isla (DESIGN.md · Onda de voz). */
const WAVE_STOPS: Record<"dark" | "light", Record<"cool" | "warm", string[]>> = {
  dark: {
    cool: ["#3DD9C4", "#5B9DFF", "#9B7BFF"],
    warm: ["#FFC24A", "#FF7A6B", "#FF5FA2"],
  },
  light: {
    cool: ["#0C917E", "#1F7FE0", "#6D46D6"],
    warm: ["#C2760A", "#D6402F", "#C41E7A"],
  },
}

function mixHex(a: string, b: string, k: number) {
  const pa = [1, 3, 5].map((i) => parseInt(a.slice(i, i + 2), 16))
  const pb = [1, 3, 5].map((i) => parseInt(b.slice(i, i + 2), 16))
  return (
    "#" +
    pa
      .map((v, i) =>
        Math.round(v + (pb[i] - v) * k)
          .toString(16)
          .padStart(2, "0"),
      )
      .join("")
  )
}

function stopColor(stops: string[], k: number) {
  return k < 0.5
    ? mixHex(stops[0], stops[1], k * 2)
    : mixHex(stops[1], stops[2], (k - 0.5) * 2)
}

const WAVE_BARS = 16
/** Perfil de las cápsulas (orgánico, no simétrico), multiplicado por el nivel. */
const WAVE_SHAPE = [0.28, 0.42, 0.62, 0.8, 0.55, 0.92, 1, 0.74, 0.86, 0.6, 0.95, 0.7, 0.48, 0.66, 0.38, 0.24]

/**
 * Onda grande de la tarjeta: las cápsulas de la isla con sus colores. Cada
 * barra toma una de las últimas lecturas del nivel real de entrada (la más
 * reciente en el centro) por su perfil; en silencio quedan puntos. Decorativa.
 */
function BigWave({ history, warm }: { history: number[]; warm: boolean }) {
  const { state } = useLoadedApp()
  const stops = WAVE_STOPS[state.theme === "dark" ? "dark" : "light"][warm ? "warm" : "cool"]
  return (
    <div
      aria-hidden
      className="flex h-(--wh) items-center gap-(--wg) [--wg:8px] [--wh:132px] [--ww:11px] @max-[760px]:[--wg:5px] @max-[760px]:[--wh:92px] @max-[760px]:[--ww:7px] @min-[1400px]:[--wg:10px] @min-[1400px]:[--wh:156px] @min-[1400px]:[--ww:13px]"
    >
      {WAVE_SHAPE.map((shape, i) => {
        const age = Math.floor(Math.abs(i - (WAVE_BARS - 1) / 2))
        const amp = history[Math.min(age, history.length - 1)] || 0
        const style: CSSProperties = {
          height: `max(var(--ww), ${Math.round(amp * shape * 1000) / 10}%)`,
          backgroundColor: stopColor(stops, i / (WAVE_BARS - 1)),
        }
        return (
          <span
            key={i}
            className="w-(--ww) rounded-full transition-[height] duration-(--t-fast) ease-(--ease-out)"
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
    <span className="flex items-center gap-[5px]">
      {keys.map((k, i) => (
        <span key={`${k}-${i}`} className="flex items-center gap-[5px]">
          {i ? <span aria-hidden className="text-fs-secondary text-text-3">+</span> : null}
          <Kbd className="h-[30px] min-w-[34px] rounded-lg bg-card px-[9px] font-sans text-fs-body font-semibold text-foreground shadow-[inset_0_0_0_1px_var(--input),inset_0_-2px_0_var(--input)]">
            {hotkeyPretty(k, locale)}
          </Kbd>
        </span>
      ))}
    </span>
  )
}

/**
 * Tarjeta de estado (propuesta C): lo primero que se ve. Estado real del
 * dictado, idioma · motor · modelo, la onda con el nivel real de entrada, los
 * atajos configurados, voz detectada / umbral y «Probar la entrada».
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

  return (
    <section
      aria-label={t("dict.cardAria")}
      className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-7 rounded-[20px] bg-card px-[34px] pt-[30px] pb-7 shadow-lift @max-[760px]:gap-[18px] @max-[760px]:px-6 @max-[760px]:pt-6 @max-[760px]:pb-[22px] @max-[560px]:grid-cols-1"
    >
      <div className="min-w-0">
        <p className="truncate text-fs-body leading-[17px] font-semibold text-text-2" title={context}>
          {context}
        </p>
        <div role="status" aria-live="polite">
          <h2 className="mt-2.5 font-display text-[40px] leading-[46px] font-semibold tracking-[-0.028em] @max-[760px]:text-[32px] @max-[760px]:leading-[38px]">
            {title}
          </h2>
        </div>
        <dl className="mt-5 grid grid-cols-[auto_minmax(0,1fr)] items-center gap-x-3.5 gap-y-2.5">
          <dt>
            <Keycaps spec={String(h.dictation ?? state.hotkey ?? "")} />
          </dt>
          <dd className="min-w-0">
            <span className="block text-fs-row leading-[18px] font-semibold">{t("ui.dictateKey")}</span>
            <span className="block text-fs-secondary leading-[17px] text-text-2">{t("ui.dictateHint")}</span>
          </dd>
          <dt>
            <Keycaps spec={String(h.cancel ?? state.cancel_key ?? "")} />
          </dt>
          <dd className="min-w-0">
            <span className="block text-fs-row leading-[18px] font-semibold">{t("ui.cancelKey")}</span>
            <span className="block text-fs-secondary leading-[17px] text-text-2">{t("ui.cancelHint")}</span>
          </dd>
        </dl>
      </div>

      <div className="flex flex-col items-center gap-4 pr-1.5 @max-[560px]:pr-0">
        <BigWave history={live.history} warm={dictation === "transcribing"} />
        <div className="flex items-center gap-2.5 @max-[760px]:flex-col @max-[760px]:gap-1.5">
          <span
            className={cn(
              "inline-flex h-[26px] items-center rounded-full px-3 text-fs-secondary font-semibold",
              voice ? "bg-success/12 text-success" : "bg-secondary text-text-2",
            )}
          >
            {t(voice ? "ui.micVoice" : "ui.micNoVoice")}
          </span>
          <span className="text-fs-secondary whitespace-nowrap text-text-2 tabular-nums">
            {t("ui.micMeterThr")} {Number.isFinite(thrDb) ? fmtDb(thrDb) : "—"}
          </span>
        </div>
      </div>

      <div className="col-span-full mt-0.5 pt-5 shadow-[inset_0_1px_0_var(--border)]">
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
          no se estiren de lado a lado en pantallas anchas. */}
      <div className="grid items-stretch gap-4 @min-[880px]:grid-cols-2 @min-[1400px]:grid-cols-3 @min-[1400px]:items-start">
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
