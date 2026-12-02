import { useMemo } from "react"
import { parseDoc, parseInline } from "@/lib/doc-blocks"

/** Todo sale como nodos de texto de React: el HTML del documento queda escapado. */
function InlineText({ text }: { text: string }) {
  return parseInline(text).map((part, i) =>
    part.mark === "strong" ? (
      <strong key={i} className="font-semibold">
        {part.text}
      </strong>
    ) : part.mark === "em" ? (
      <em key={i}>{part.text}</em>
    ) : (
      part.text
    ),
  )
}

export function DocView({ source, empty }: { source: string; empty: string }) {
  const blocks = useMemo(() => parseDoc(source), [source])
  if (!blocks.length) return <p className="text-text-2">{empty}</p>
  return (
    // Ancho de lectura de DESIGN.md (90 caracteres); la caja sí llena la tarjeta.
    <div className="flex max-w-[90ch] flex-col gap-2 break-words">
      {blocks.map((block, i) =>
        block.kind === "heading" ? (
          <h3 key={i} className="mt-1 font-semibold first:mt-0">
            <InlineText text={block.text} />
          </h3>
        ) : block.kind === "list" ? (
          <ul key={i} className="list-disc pl-4">
            {block.items.map((item, j) => (
              <li key={j}>
                <InlineText text={item} />
              </li>
            ))}
          </ul>
        ) : (
          <p key={i} className="whitespace-pre-line">
            <InlineText text={block.text} />
          </p>
        ),
      )}
    </div>
  )
}
