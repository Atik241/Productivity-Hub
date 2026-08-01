"use client"

import { useEffect } from "react"
import { useEditor, EditorContent, type Content } from "@tiptap/react"
import StarterKit from "@tiptap/starter-kit"
import Placeholder from "@tiptap/extension-placeholder"
import { cn } from "@/lib/utils"
import type { Json } from "@/lib/database.types"

interface RichTextEditorProps {
  content: Json
  onChange: (json: Json) => void
  placeholder?: string
  className?: string
}

export function RichTextEditor({ content, onChange, placeholder, className }: RichTextEditorProps) {
  const editor = useEditor({
    extensions: [
      StarterKit.configure({ codeBlock: { exitOnTripleEnter: false } }),
      Placeholder.configure({ placeholder: placeholder ?? "Write something…" }),
    ],
    content: content as unknown as Content,
    editorProps: {
      attributes: {
        class: "prose-sm focus:outline-none",
      },
    },
    onUpdate: ({ editor }) => {
      onChange(editor.getJSON() as Json)
    },
  })

  // Sync external content changes (e.g. selecting a different note).
  useEffect(() => {
    if (!editor) return
    const current = JSON.stringify(editor.getJSON())
    const next = JSON.stringify(content ?? { type: "doc", content: [] })
    if (current !== next) {
      editor.commands.setContent(content as never)
    }
  }, [editor, content])

  if (!editor) return null

  return (
    <div className={cn("rich-editor", className)}>
      <EditorContent editor={editor} />
    </div>
  )
}
