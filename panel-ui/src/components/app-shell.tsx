import { useState, type ReactNode } from "react"
import { BrandMark } from "@/components/brand-mark"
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
import { dragFromHead, HeadSlotContext } from "@/lib/app-head"
import { useLoadedApp, type SectionId } from "@/lib/store"
import { cn } from "@/lib/utils"

const RAIL: { id: SectionId; icon: string; key: string }[] = [
  { id: "dictado", icon: "mic", key: "ui.secDictation" },
  { id: "diccionario", icon: "book", key: "ui.dict" },
  { id: "reunion", icon: "users", key: "ui.meeting" },
  { id: "audios", icon: "file-audio", key: "ui.audiosDocs" },
  { id: "atajos", icon: "keyboard", key: "ui.shortcuts" },
  { id: "apariencia", icon: "sun", key: "ui.appearance" },
]

function QuitButton() {
  const { t, send } = useLoadedApp()
  const [open, setOpen] = useState(false)
  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        aria-label={t("ui.quit")}
        title={t("ui.quit")}
        className="grid size-[34px] place-items-center rounded-[9px] text-text-2 outline-none transition-colors duration-(--t-micro) hover:bg-accent/70 hover:text-destructive focus-visible:ring-2 focus-visible:ring-ring"
      >
        <Icon name="power" size={17} />
      </button>
      <AlertDialog open={open} onOpenChange={setOpen}>
        <AlertDialogContent className="w-[400px] max-w-[calc(100vw-2rem)] gap-0 rounded-[16px] border-0 bg-card p-5 shadow-lift-lg">
          <AlertDialogHeader className="gap-2.5 text-left">
            <span className="grid size-10 place-items-center rounded-[12px] bg-destructive/10 text-destructive ring-1 ring-destructive/15">
              <Icon name="power" size={18} />
            </span>
            <AlertDialogTitle className="text-fs-title leading-5 font-semibold">
              {t("ui.quitTitle")}
            </AlertDialogTitle>
            <AlertDialogDescription className="text-fs-secondary leading-[18px] text-muted-foreground">
              {t("ui.quitBody")}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter className="mt-4 flex-row justify-end gap-2">
            <AlertDialogCancel variant="secondary" className="h-9 rounded-[9px] px-3.5 text-fs-body shadow-lift">
              {t("ui.cancel")}
            </AlertDialogCancel>
            <AlertDialogAction
              onClick={() => void send("quit")}
              className="h-9 rounded-[9px] bg-destructive px-3.5 text-fs-body text-destructive-foreground hover:bg-destructive/90"
            >
              <Icon name="power" size={14} />
              {t("ui.quitConfirm")}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  )
}

/**
 * Raíl de la propuesta C: solo iconos. La marca no va aquí sino en el renglón
 * superior, en la misma columna de 64 px (ver `AppShell`). La etiqueta de cada
 * sección va en `aria-label` (lector de pantalla) y en `title` (al pasar el
 * ratón); sin recuentos. Salir queda abajo del todo.
 */
function Rail() {
  const { t, section, setSection } = useLoadedApp()

  return (
    <nav
      aria-label={t("ui.sections")}
      className="flex min-h-0 w-16 shrink-0 flex-col items-center gap-1.5 pt-5 pb-5"
    >
      {RAIL.map((item) => {
        const active = section === item.id
        const label = t(item.key)
        return (
          <button
            key={item.id}
            type="button"
            onClick={() => setSection(item.id)}
            aria-current={active ? "page" : undefined}
            aria-label={label}
            title={label}
            className={cn(
              "grid h-10 w-[42px] place-items-center rounded-[11px] outline-none transition-[color,background-color,scale] duration-(--t-micro) active:scale-[0.96]",
              "focus-visible:ring-2 focus-visible:ring-ring",
              active
                ? "bg-card text-primary shadow-lift"
                : "text-text-3 hover:bg-accent/70 hover:text-foreground",
            )}
          >
            <Icon name={item.icon} size={20} />
          </button>
        )
      })}
      <span className="flex-1" />
      <QuitButton />
    </nav>
  )
}

export function AppShell({ children }: { children: ReactNode }) {
  const { section } = useLoadedApp()
  const [headSlot, setHeadSlot] = useState<HTMLDivElement | null>(null)
  return (
    <HeadSlotContext value={headSlot}>
      <div className="shell flex h-full min-h-0 flex-col overflow-clip">
        {/* Renglón superior, de lado a lado de la ventana y con el fondo del
            panel (sin línea ni franja distinta): la marca en la columna del
            raíl (64 px) y, en el hueco, la cabecera de la sección (`PaneHead`
            la proyecta aquí): título, descripción y estado de la
            actualización. En la ventana de escritorio los botones de ventana
            de panel/desktop.js ocupan su extremo derecho con la misma altura
            (`--app-head-h`; ver `.dt-desktop` en index.css) y el hueco les
            reserva su ancho. La parte vacía arrastra la ventana. */}
        <header
          data-app-head
          onMouseDown={dragFromHead}
          className="flex h-(--app-head-h) shrink-0 items-center"
        >
          <div className="grid h-full w-16 shrink-0 place-items-center">
            <BrandMark size={26} />
          </div>
          <div
            ref={setHeadSlot}
            data-head-slot
            className="flex h-full min-w-0 flex-1 items-center px-5"
          />
        </header>
        <div className="flex min-h-0 flex-1">
          <Rail />
          <main
            key={section}
            className="min-w-0 flex-1 overflow-x-clip overflow-y-auto animate-in fade-in-0 slide-in-from-bottom-1 duration-(--t-fast)"
          >
            {/* En TODAS las secciones el contenido ocupa el ancho útil con el
                mismo margen a los dos lados: 20 px tras el raíl y 20 px hasta
                el borde derecho (sin anchos máximos que dejen hueco). Arriba,
                20 px desde el renglón superior (lo mismo que a los lados);
                abajo, 20. Es el contenedor de las consultas @container, así
                que las columnas (880, 1100, 1400 px…) se cuentan sobre el
                ancho útil. */}
            <div className="contenido @container w-full px-5 pt-5 pb-5">
              {children}
            </div>
          </main>
        </div>
      </div>
    </HeadSlotContext>
  )
}
