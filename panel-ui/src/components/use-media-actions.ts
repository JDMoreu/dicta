import { useEffect, useRef, useState } from "react"
import { rpcRaw } from "@/lib/api"
import { baseName, stripExt } from "@/lib/format"
import type { MediaItem } from "@/lib/media"
import { useLoadedApp } from "@/lib/store"

/** Las mismas acciones de archivo se comparten entre Audios y Reunión. */
export function useMediaActions(item: MediaItem, onChanged?: () => void) {
  const { state, t, send, refresh, patch } = useLoadedApp()
  const [armed, setArmed] = useState(false)
  const [renaming, setRenaming] = useState(false)
  const [draft, setDraft] = useState("")
  const [renameErr, setRenameErr] = useState("")
  const [busy, setBusy] = useState(false)
  const armTimer = useRef(0)
  const renameInput = useRef<HTMLInputElement | null>(null)
  const renameDone = useRef(false)

  useEffect(() => () => window.clearTimeout(armTimer.current), [])
  useEffect(() => {
    if (renaming) {
      renameDone.current = false
      window.setTimeout(() => {
        renameInput.current?.focus()
        renameInput.current?.select()
      }, 0)
    }
  }, [renaming])

  const remove = async () => {
    if (busy) return
    setBusy(true)
    const doc = item.doc
    const up = item.upName
    if (doc) {
      await rpcRaw({ action: "doc.delete", doc })
      patch({ docs: state.docs.filter((d) => baseName(d.name) !== doc) })
    }
    if (up) {
      await send("upload.remove", up)
      patch({ uploads: (state.uploads || []).filter((u) => u.name !== up) })
    } else {
      await refresh()
    }
    setBusy(false)
    onChanged?.()
  }
  const arm = () => {
    if (armed) {
      setArmed(false)
      window.clearTimeout(armTimer.current)
      void remove()
      return
    }
    setArmed(true)
    window.clearTimeout(armTimer.current)
    armTimer.current = window.setTimeout(() => setArmed(false), 2600)
  }
  const commitRename = async () => {
    if (renameDone.current) return
    const val = draft.trim()
    const original = stripExt(baseName(item.docName || item.name))
    if (!val || val === original) {
      renameDone.current = true
      setRenaming(false)
      return
    }
    renameDone.current = true
    const res = await rpcRaw({ action: "doc.rename", doc: baseName(item.docName), name: val })
    if (res.ok) {
      setRenaming(false)
      setRenameErr("")
      await refresh()
      onChanged?.()
    } else {
      renameDone.current = false
      setRenameErr(res.error === "exists" ? t("ui.docExists") : res.error === "locked" && typeof res.message === "string" && res.message ? res.message.slice(0, 240) : t("ui.docRenameFail"))
      window.setTimeout(() => {
        renameInput.current?.focus()
        renameInput.current?.select()
      }, 0)
    }
  }
  const startRename = () => {
    setDraft(stripExt(baseName(item.docName || item.name)))
    setRenameErr("")
    setRenaming(true)
  }
  const cancelRename = () => {
    renameDone.current = true
    setRenaming(false)
    setRenameErr("")
  }
  return { armed, arm, renaming, draft, setDraft, renameErr, renameInput, startRename, cancelRename, commitRename, busy, setBusy }
}
