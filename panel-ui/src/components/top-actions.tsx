import { useEffect, useState } from "react"
import { Icon } from "@/components/Icon"
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog"
import { verText } from "@/lib/format"
import { useLoadedApp } from "@/lib/store"
import {
  updateAvailable,
  updateDisplay,
  updateDownloading,
} from "@/lib/update"
import { cn } from "@/lib/utils"

function UpdDialogs({
  open,
  mode,
  onOpenChange,
  onInstall,
  onSearch,
}: {
  open: boolean
  mode: "check" | "install"
  onOpenChange: (open: boolean) => void
  onInstall: () => void
  onSearch: () => void
}) {
  const { state, t } = useLoadedApp()
  const u = state.update || {}
  const latest = verText(u.latest) || verText(state.version)

  return (
    <AlertDialog open={open} onOpenChange={onOpenChange}>
      <AlertDialogContent className="w-[400px] max-w-[calc(100vw-2rem)] gap-0 rounded-[16px] border-0 bg-card p-5 shadow-lift-lg">
        <AlertDialogHeader className="gap-2.5 text-left">
          <span className="grid size-10 place-items-center rounded-[12px] bg-primary/9 text-primary ring-1 ring-primary/12">
            <Icon name={mode === "install" ? "download" : "search"} size={18} />
          </span>
          <AlertDialogTitle className="text-fs-title leading-5 font-semibold">
            {t(mode === "install" ? "ui.updDialogTitle" : "ui.updSearchTitle")}
          </AlertDialogTitle>
          <AlertDialogDescription className="text-fs-secondary leading-[18px] text-muted-foreground">
            {mode === "install"
              ? t("ui.updDialogBody", { v: latest })
              : t("ui.updSearchBody")}
          </AlertDialogDescription>
          {mode === "install" && u.notes ? (
            <div className="mt-1 max-h-[180px] overflow-auto rounded-[10px] bg-secondary/70 p-2.5 text-fs-micro leading-[17px] whitespace-pre-line text-text-2 ring-1 ring-border/60">
              {u.notes}
            </div>
          ) : null}
        </AlertDialogHeader>
        <AlertDialogFooter className="mt-4 flex-row justify-end gap-2">
          <AlertDialogCancel variant="secondary" className="h-9 px-3.5 text-fs-body shadow-lift">
            {t("ui.cancel")}
          </AlertDialogCancel>
          <AlertDialogAction
            onClick={mode === "install" ? onInstall : onSearch}
            className="h-9 px-3.5 text-fs-body"
          >
            <Icon
              name={mode === "install" ? "download" : "search"}
              size={14}
            />
            {t(mode === "install" ? "ui.updateNow" : "ui.updSearchGo")}
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  )
}

/**
 * Esquina superior derecha de cada sección (propuesta C): estado de la
 * actualización (o «sin conexión»). Sin botón «Listo»: los ajustes se guardan
 * al cambiarlos y lo único que hacía era ocultar el panel (`hide`), lo mismo
 * que el ✕ de la barra de la ventana o Alt+F4 (el panel queda en la bandeja).
 * El botón de salir está al pie del raíl.
 */
export function TopActions() {
  const { state, t, send, offline } = useLoadedApp()
  const [dialogOpen, setDialogOpen] = useState(false)
  const [mode, setMode] = useState<"check" | "install">("check")
  const [searching, setSearching] = useState(false)
  const [busy, setBusy] = useState(false)

  const downloading = updateDownloading(state, busy)
  const avail = updateAvailable(state)
  const status = updateDisplay(state, searching, busy)
  const u = state.update || {}
  const pctRaw = Number(u.progress) || 0
  const pct = Math.max(0, Math.min(100, pctRaw <= 1 ? pctRaw * 100 : pctRaw))

  useEffect(() => {
    if (!busy) return
    if (
      u.applied ||
      u.error ||
      pct >= 100 ||
      (u.checked_at && !u.available)
    ) {
      setBusy(false)
    }
  }, [busy, u.applied, u.error, pct, u.available, u.checked_at])

  useEffect(() => {
    if (!busy) return
    const timer = window.setTimeout(() => setBusy(false), 90000)
    return () => window.clearTimeout(timer)
  }, [busy])

  const openStatus = () => {
    if (downloading || searching) return
    setMode(avail ? "install" : "check")
    setDialogOpen(true)
  }

  const onSearch = async () => {
    setDialogOpen(false)
    setSearching(true)
    await send("check_update", { force: true })
    setSearching(false)
  }

  const onInstall = async () => {
    setDialogOpen(false)
    setBusy(true)
    await send("update")
  }

  return (
    <div className="flex shrink-0 items-center gap-1.5">
      {offline ? (
        <span
          role="status"
          className="flex h-8 items-center gap-1.5 px-2 text-fs-secondary font-medium text-destructive"
        >
          <span aria-hidden className="size-1.5 rounded-full bg-destructive" />
          {t("ui.offline")}
        </span>
      ) : status ? (
        <>
          {/* Píldora fija en acento suave (no solo al pasar el ratón): invita
              a comprobar o instalar la actualización. El tono del estado va
              en el punto; al pasar el ratón el fondo se marca un poco más. */}
          <button
            type="button"
            data-update-pill
            onClick={openStatus}
            disabled={downloading || searching}
            className={cn(
              "group flex h-8 items-center gap-1.5 rounded-full bg-accent-soft px-3 text-fs-secondary font-medium whitespace-nowrap text-accent-soft-foreground outline-none transition-colors duration-(--t-micro)",
              "focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background",
              downloading || searching
                ? "cursor-default"
                : "cursor-pointer hover:bg-[color-mix(in_oklab,var(--accent-soft),var(--primary)_10%)] active:bg-[color-mix(in_oklab,var(--accent-soft),var(--primary)_16%)]",
            )}
            title={t("ui.updSearchAria")}
          >
            <span
              aria-hidden
              className={cn(
                "size-1.5 rounded-full",
                status.tone === "run" && "animate-pulse bg-primary",
                status.tone === "err" && "bg-destructive",
                status.tone === "new" && "bg-primary",
                status.tone === "pend" && "bg-warning",
                status.tone === "ok" && "bg-success/80",
              )}
            />
            <span>
              {t(status.key)}
              {status.pct !== undefined && status.pct > 0
                ? ` ${Math.round(status.pct <= 1 ? status.pct * 100 : status.pct)}%`
                : status.v
                  ? ` · ${status.v}`
                  : ""}
            </span>
          </button>
          {downloading ? (
            <span
              role="progressbar"
              aria-label={t("ui.updDownload")}
              aria-valuemin={0}
              aria-valuemax={100}
              aria-valuenow={Math.round(pct)}
              className="-ml-1 block h-1 w-14 overflow-hidden rounded-full bg-border"
            >
              <span
                className="block h-full w-full rounded-full bg-primary transition-transform duration-(--t-base)"
                style={{ transform: `translateX(${Math.max(4, pct) - 100}%)` }}
              />
            </span>
          ) : null}
          {/* El texto del botón cambia solo: se anuncia sin el porcentaje. */}
          <span role="status" className="sr-only">
            {t(status.key)}
            {status.v ? ` ${status.v}` : ""}
          </span>
        </>
      ) : null}

      <UpdDialogs
        open={dialogOpen}
        mode={mode}
        onOpenChange={setDialogOpen}
        onInstall={() => void onInstall()}
        onSearch={() => void onSearch()}
      />
    </div>
  )
}
