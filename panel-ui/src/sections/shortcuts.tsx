import {
  Fragment,
  useEffect,
  useId,
  useRef,
  useState,
  type KeyboardEvent as ReactKeyboardEvent,
} from "react"
import { Icon } from "@/components/Icon"
import { PaneHead, SettingsGroup, SettingsRow, Hint, Status } from "@/components/app-ui"
import { Button } from "@/components/ui/button"
import { Kbd } from "@/components/ui/kbd"
import type { AppState, RpcResult } from "@/lib/api"
import { hotkeyPretty, meetStopName } from "@/lib/format"
import { useLoadedApp } from "@/lib/store"
import { cn } from "@/lib/utils"

type Target = "hotkey" | "cancel_key" | "panel_key" | "meeting" | "meeting_cancel"

const MAX_KEYS = 3
const MODS = ["ctrl", "alt", "shift", "cmd"]
const MOD_MAP: Record<string, string> = {
  alt: "alt",
  control: "ctrl",
  ctrl: "ctrl",
  shift: "shift",
  meta: "cmd",
  os: "cmd",
}
const NAMED: Record<string, string> = {
  tab: "tab",
  enter: "enter",
  insert: "insert",
  delete: "delete",
  home: "home",
  end: "end",
  pageup: "pageup",
  pagedown: "pagedown",
  left: "left",
  up: "up",
  right: "right",
  down: "down",
}

const meetStopSpec = (state: AppState) => {
  const h = state.hotkeys || {}
  return h.meeting_stop ?? h.meeting_cancel ?? state.meeting_stop_key ?? ""
}

const currentSpec = (state: AppState, target: Target) => {
  if (target === "hotkey") return String(state.hotkey || "")
  if (target === "cancel_key") return String(state.cancel_key || "")
  if (target === "panel_key") return String(state.panel_key || "")
  if (target === "meeting") return String(state.hotkeys?.meeting ?? state.meeting_key ?? "")
  return meetStopSpec(state)
}

const tokenOf = (e: KeyboardEvent | ReactKeyboardEvent): string | null => {
  const key = String(e.key || "")
  const mod = MOD_MAP[key.toLowerCase()]
  if (mod) return mod
  if (/^F(?:[1-9]|1[0-9]|2[0-4])$/i.test(key)) return key.toLowerCase()
  if (key.length === 1 && /^[a-z0-9]$/i.test(key)) return key.toLowerCase()
  if (NAMED[key.toLowerCase()]) return NAMED[key.toLowerCase()]
  if (e.code?.startsWith("Key")) return e.code.slice(3).toLowerCase()
  if (e.code?.startsWith("Digit")) return e.code.slice(5).toLowerCase()
  return null
}

const specOf = (keys: string[]) => {
  const mods = MODS.filter((m) => keys.includes(m))
  const main = keys.filter((k) => !MODS.includes(k))
  return mods.concat(main).join("+")
}

function why(res: RpcResult, t: (k: string) => string) {
  const code = String(res.error || "").trim()
  if (code.startsWith("unknown key"))
    return `${t("ui.hotkeyUnknown")} ${code.split(":").pop()?.trim() || ""}`
  if (code.startsWith("duplicate modifier"))
    return `${t("ui.hotkeyDupMod")} ${code.split(":").pop()?.trim() || ""}`
  if (code === "too many keys (max 3)") return t("ui.hotkeyTooMany")
  if (code === "only one main key allowed" || code === "missing main key")
    return t("ui.hotkeyNeedMain")
  if (code === "empty" || code === "empty part") return t("ui.hotkeyInvalid")
  if (code === "timeout" || code === "connection") return t("ui.hotkeyTimeout")
  if (code === "invalid") return t("ui.hotkeyInvalid")
  return t("ui.hotkeyUnavailable")
}

function Keycaps({ spec, empty, locale }: { spec: string; empty: string; locale: "es" | "en" }) {
  if (!spec) {
    return <span className="px-1 text-fs-micro text-text-3">{empty}</span>
  }
  return (
    <span className="flex items-center gap-1">
      {spec.split("+").map((k, i) => (
        <span key={`${k}-${i}`} className="flex items-center gap-1">
          {i ? <span className="text-fs-micro text-text-3">+</span> : null}
          <Kbd className="h-6 min-w-6 rounded-md bg-secondary px-1.5 font-sans text-fs-micro font-medium text-text-2 ring-1 ring-border/70">
            {hotkeyPretty(k, locale)}
          </Kbd>
        </span>
      ))}
    </span>
  )
}

export function ShortcutsSection() {
  const { state, t, locale, send, refresh } = useLoadedApp()
  const [target, setTarget] = useState<Target | null>(null)
  const [keys, setKeys] = useState<string[]>([])
  const [error, setError] = useState("")
  const [saving, setSaving] = useState(false)
  const boxRef = useRef<HTMLDivElement | null>(null)
  const rowBtn = useRef<Partial<Record<Target, HTMLButtonElement | null>>>({})
  const returnTo = useRef<Target | null>(null)
  const hintId = useId()

  // Al abrir, el foco va a la zona de captura; al cerrar, vuelve a su fila.
  useEffect(() => {
    if (target) {
      boxRef.current?.focus()
    } else if (returnTo.current) {
      rowBtn.current[returnTo.current]?.focus()
      returnTo.current = null
    }
  }, [target])

  const open = (next: Target) => {
    returnTo.current = next
    setTarget(next)
    setKeys([])
    setError("")
    // Si ya estaba abierta en esta fila, el efecto no se repite: se enfoca aquí.
    if (next === target) boxRef.current?.focus()
  }

  const close = () => {
    setTarget(null)
    setKeys([])
    setError("")
  }

  /**
   * Teclas de la zona de captura (solo cuando ELLA tiene el foco). Tab y
   * Mayús+Tab sin otro modificador pasan, para llegar a los botones de abajo;
   * con Ctrl, Alt o Win, Tab sigue siendo una tecla capturable.
   */
  const onCaptureKey = (e: ReactKeyboardEvent<HTMLDivElement>) => {
    if (e.target !== e.currentTarget) return
    if (e.key === "Tab" && !e.ctrlKey && !e.altKey && !e.metaKey) return
    e.preventDefault()
    e.stopPropagation()
    if (e.key === "Escape") {
      close()
      return
    }
    if (e.key === "Backspace") {
      setKeys((prev) => prev.slice(0, -1))
      setError("")
      return
    }
    const token = tokenOf(e)
    if (!token) return
    if (keys.includes(token)) {
      setError(t("ui.hkDup"))
      return
    }
    if (keys.length >= MAX_KEYS) {
      setError(t("ui.hotkeyTooMany"))
      return
    }
    setKeys((prev) => [...prev, token])
    setError("")
  }

  /** Tras un clic con el ratón en «Borrar última»/«Empezar de cero», se sigue capturando. */
  const backToBox = (e: { detail: number }) => {
    if (e.detail > 0) boxRef.current?.focus()
  }

  const save = async () => {
    if (!target || saving) return
    if (!keys.length) {
      setError(t("ui.hkEmpty"))
      return
    }
    if (!keys.some((k) => !MODS.includes(k))) {
      setError(t("ui.hotkeyNeedMain"))
      return
    }
    const spec = specOf(keys)
    if (spec === currentSpec(state, target).toLowerCase()) {
      setError(t("ui.hotkeySame"))
      return
    }
    setSaving(true)
    let res: RpcResult
    if (target === "meeting" || target === "meeting_cancel") {
      const name = target === "meeting_cancel" ? meetStopName(state) : "meeting"
      res = await send("hotkey", { name, keys: spec })
    } else {
      const action =
        target === "cancel_key"
          ? "set_cancel_key"
          : target === "panel_key"
            ? "set_panel_key"
            : "set_hotkey"
      res = await send(action, spec)
    }
    setSaving(false)
    if (res.ok) {
      close()
      await refresh()
      return
    }
    setError(why(res, t))
  }

  const rows: { target: Target; icon: string; title: string; sub: string; key: string }[] = [
    {
      target: "hotkey",
      icon: "mic",
      title: t("ui.dictateKey"),
      sub: t("ui.dictateHint"),
      key: "hotkey",
    },
    {
      target: "cancel_key",
      icon: "x",
      title: t("ui.cancelKey"),
      sub: t("ui.cancelHint"),
      key: "cancel_key",
    },
    {
      target: "panel_key",
      icon: "settings",
      title: t("ui.panelKey"),
      sub: t("ui.panelHint"),
      key: "panel_key",
    },
    {
      target: "meeting",
      icon: "users",
      title: t("ui.meetingKey"),
      sub: t("ui.meetingKeyHint"),
      key: "meeting",
    },
    {
      target: "meeting_cancel",
      icon: "stop",
      title: t("ui.meetCancelKey"),
      sub: t("ui.meetCancelKeyHint"),
      key: "meeting_cancel",
    },
  ]

  const changeLabel: Record<Target, string> = {
    hotkey: "ui.ttChangeDictate",
    cancel_key: "ui.ttChangeCancel",
    panel_key: "ui.ttChangePanel",
    meeting: "ui.ttChangeMeeting",
    meeting_cancel: "ui.ttChangeMeetCancel",
  }

  return (
    <>
      <PaneHead title={t("ui.shortcuts")} hint={t("ui.shortcutsHint")} />

      {/* Una columna de filas con poco lienzo y dos desde 880 px; la captura
          de un atajo ocupa la fila entera, bajo la pareja de su atajo. */}
      <SettingsGroup columns title={t("ui.grpKeys")} hint={t("ui.grpKeysHint")}>
        {rows.map((row) => {
          const spec = currentSpec(state, row.target)
          const pretty = spec
            ? spec
                .split("+")
                .map((k) => hotkeyPretty(k, locale))
                .join(" + ")
            : t("ui.hkNone")
          const editing = target === row.target
          return (
            <Fragment key={row.target}>
              <SettingsRow
                icon={row.icon}
                title={row.title}
                sub={row.sub}
                control={
                  <button
                    type="button"
                    ref={(el) => {
                      rowBtn.current[row.target] = el
                    }}
                    className="group flex h-8 items-center gap-2 rounded-lg pl-1 outline-none transition-[scale] duration-(--t-micro) focus-visible:ring-2 focus-visible:ring-ring active:scale-[0.97]"
                    aria-label={t("ui.hkChangeAria", {
                      label: t(changeLabel[row.target]),
                      keys: pretty,
                    })}
                    aria-expanded={editing}
                    title={t(changeLabel[row.target])}
                    onClick={() => open(row.target)}
                  >
                    <Keycaps spec={spec} empty="—" locale={locale} />
                    <span
                      aria-hidden
                      className="grid size-8 place-items-center rounded-lg bg-secondary text-secondary-foreground transition-colors group-hover:bg-secondary/80"
                    >
                      <Icon name="keyboard" size={14} />
                    </span>
                  </button>
                }
              />

              {editing ? (
                <div
                  className="col-span-full px-4 py-3.5"
                  onKeyDown={(e) => {
                    // Esc desde cualquier botón de la captura también la cierra.
                    if (e.key === "Escape") {
                      e.preventDefault()
                      close()
                    }
                  }}
                >
                  <div className="flex items-center gap-2">
                    <span
                      className={cn(
                        "size-2 shrink-0 rounded-full bg-primary",
                        "shadow-[0_0_0_4px_color-mix(in_srgb,var(--primary)_14%,transparent)]",
                      )}
                    />
                    <p
                      id={hintId}
                      aria-live="polite"
                      className="min-w-0 flex-1 text-fs-secondary text-text-2"
                    >
                      <span className="font-semibold text-foreground">{row.title}</span>
                      {" · "}
                      {t("ui.pressKeys")}
                    </p>
                    <span className="shrink-0 font-mono text-fs-micro text-text-3 tabular-nums">
                      {keys.length}/{MAX_KEYS}
                    </span>
                  </div>

                  <div
                    ref={boxRef}
                    tabIndex={0}
                    role="group"
                    aria-label={`${row.title}: ${t("ui.hkCombo")}`}
                    aria-describedby={hintId}
                    onKeyDown={onCaptureKey}
                    className="mt-3 flex min-h-9 flex-wrap items-center gap-1.5 rounded-lg bg-secondary/55 px-2.5 py-1.5 ring-1 ring-border/60 outline-none focus:ring-2 focus:ring-ring"
                  >
                    <div role="list" aria-live="polite" className="flex flex-wrap items-center gap-1.5">
                      {keys.length ? (
                        keys.map((k, i) => (
                          <span key={`${k}-${i}`} className="flex items-center gap-1.5" role="listitem">
                            {i ? <span className="text-fs-micro text-text-3">+</span> : null}
                            <Kbd className="h-6 min-w-6 rounded-md bg-card px-1.5 font-sans text-fs-micro font-medium text-foreground ring-1 ring-border/70">
                              {hotkeyPretty(k, locale)}
                            </Kbd>
                          </span>
                        ))
                      ) : (
                        <span className="text-fs-micro text-text-3">—</span>
                      )}
                    </div>
                  </div>

                  <Hint className="mt-2">{t("ui.hkHint")}</Hint>
                  {error ? (
                    <Status tone="err" className="mt-2 block">
                      {error}
                    </Status>
                  ) : null}

                  <div className="mt-3 flex flex-wrap items-center gap-2">
                    <Button
                      type="button"
                      variant="secondary"
                      size="sm"
                      className="h-8 rounded-lg px-2.5 text-fs-micro"
                      disabled={!keys.length}
                      onClick={(e) => {
                        setKeys((prev) => prev.slice(0, -1))
                        setError("")
                        backToBox(e)
                      }}
                    >
                      {t("ui.hkBack")}
                    </Button>
                    <Button
                      type="button"
                      variant="secondary"
                      size="sm"
                      className="h-8 rounded-lg px-2.5 text-fs-micro"
                      disabled={!keys.length}
                      onClick={(e) => {
                        setKeys([])
                        setError("")
                        backToBox(e)
                      }}
                    >
                      {t("ui.hkClear")}
                    </Button>
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon-sm"
                      className="ml-auto size-8 rounded-lg text-text-3"
                      aria-label={t("ui.cancel")}
                      title={t("ui.cancel")}
                      onClick={close}
                    >
                      <Icon name="x" size={14} />
                    </Button>
                    <Button
                      type="button"
                      size="sm"
                      className="h-8 rounded-lg px-3 text-fs-micro"
                      disabled={!keys.length || saving}
                      onClick={() => void save()}
                    >
                      {saving ? "…" : t("ui.hkSave")}
                    </Button>
                  </div>
                </div>
              ) : null}
            </Fragment>
          )
        })}
      </SettingsGroup>
    </>
  )
}
