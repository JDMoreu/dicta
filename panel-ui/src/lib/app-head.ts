import { createContext, useContext, type MouseEvent } from "react"

/**
 * Renglón superior del panel (la «barra»): una franja de lado a lado de la
 * ventana que lleva la marca, el título de la sección con su descripción, el
 * estado de la actualización y, en la ventana de escritorio, los botones de
 * ventana de panel/desktop.js. El shell (`AppShell`) pone el renglón y deja un
 * hueco; cada sección proyecta allí su `PaneHead` con un portal. Este contexto
 * es ese hueco (null hasta que el shell lo monta).
 */
export const HeadSlotContext = createContext<HTMLElement | null>(null)

export function useHeadSlot() {
  return useContext(HeadSlotContext)
}

type DesktopApi = { drag_window?: () => unknown }

/**
 * El renglón hace de barra de título: pulsar en su parte vacía (o en el
 * texto, o en la marca) mueve la ventana, como en una ventana nativa. Solo en
 * la ventana de escritorio (`html.dt-desktop`, que pone panel/desktop.js) y
 * nunca sobre un control. Lo mueve el backend (`pywebview.api.drag_window()`),
 * igual que el hueco de arrastre de desktop.js.
 */
export function dragFromHead(e: MouseEvent<HTMLElement>) {
  if (e.button !== 0 || e.defaultPrevented) return
  if (!document.documentElement.classList.contains("dt-desktop")) return
  const target = e.target as HTMLElement
  if (target.closest("button, a, input, select, textarea, [role], [tabindex]")) return
  const api = (window as { pywebview?: { api?: DesktopApi } }).pywebview?.api
  if (typeof api?.drag_window !== "function") return
  e.preventDefault()
  void api.drag_window()
}
