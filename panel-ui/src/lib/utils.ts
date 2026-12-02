import { clsx, type ClassValue } from "clsx"
import { extendTailwindMerge } from "tailwind-merge"

// Los seis pasos de letra de DESIGN.md (`text-fs-*`, ver index.css). Sin esto,
// tailwind-merge los toma por colores y borra el `text-<color>` de al lado.
const twMerge = extendTailwindMerge({
  extend: {
    theme: {
      text: ["fs-display", "fs-title", "fs-row", "fs-body", "fs-secondary", "fs-micro"],
    },
  },
})

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs))
}
