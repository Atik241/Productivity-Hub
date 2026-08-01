"use client"

import { useMemo, useState } from "react"
import { useMutation, useQueryClient } from "@tanstack/react-query"
import { createClient } from "@/lib/supabase/client"
import { RichTextEditor } from "@/components/notes/rich-text-editor"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Badge } from "@/components/ui/badge"
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
  DialogDescription,
} from "@/components/ui/dialog"
import { toast } from "sonner"
import {
  Pin,
  Trash2,
  Search,
  Plus,
  EyeOff,
} from "lucide-react"
import { useRealtimeQuery } from "@/lib/realtime"
import type { Note } from "@/lib/types"
import { cn, timeAgo } from "@/lib/utils"
import type { Json } from "@/lib/database.types"

const COLORS = [
  null,
  "bg-amber-500/15 border-amber-500/30",
  "bg-emerald-500/15 border-emerald-500/30",
  "bg-sky-500/15 border-sky-500/30",
  "bg-rose-500/15 border-rose-500/30",
  "bg-violet-500/15 border-violet-500/30",
]

export default function NotesPage() {
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const [search, setSearch] = useState("")
  const [showTrash, setShowTrash] = useState(false)
  const queryClient = useQueryClient()

  const { data: notes, isLoading } = useRealtimeQuery<Note>("notes")

  const supabase = createClient()

  const createNote = useMutation({
    mutationFn: async () => {
      const {
        data: { user },
      } = await supabase.auth.getUser()
      if (!user) throw new Error("not signed in")
      const insert = supabase.from("notes").insert as unknown as (
        v: { user_id: string; title: string; content: Json }
      ) => { select: () => { single: () => Promise<{ data: Note; error: { message: string } | null }> } }
      const { data, error } = await insert({ user_id: user.id, title: "Untitled", content: { type: "doc", content: [] } as Json }).select().single()
      if (error) throw error
      return data
    },
    onSuccess: (note) => {
      queryClient.invalidateQueries({ queryKey: ["realtime", "notes"] })
      setSelectedId(note.id)
      setShowTrash(false)
    },
    onError: (e: Error) => toast.error(e.message),
  })

  const updateNote = useMutation({
    mutationFn: async ({ id, patch }: { id: string; patch: Partial<Note> }) => {
      const update = supabase.from("notes").update as unknown as (
        v: Record<string, unknown>
      ) => { eq: (col: string, val: string) => Promise<{ error: { message: string } | null }> }
      const { error } = await update(patch as unknown as Record<string, unknown>).eq("id", id)
      if (error) throw error
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["realtime", "notes"] }),
    onError: (e: Error) => toast.error(e.message),
  })

  const deleteNote = useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.from("notes").delete().eq("id", id)
      if (error) throw error
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["realtime", "notes"] })
      if (selectedId) setSelectedId(null)
    },
    onError: (e: Error) => toast.error(e.message),
  })

  const filtered = useMemo(() => {
    if (!notes) return []
    let list = notes.filter((n) => showTrash ? n.trashed_at : !n.trashed_at)
    if (search.trim()) {
      const q = search.toLowerCase()
      list = list.filter(
        (n) =>
          n.title.toLowerCase().includes(q) ||
          (n.tags ?? []).some((t) => t.toLowerCase().includes(q))
      )
    }
    return [...list].sort((a, b) => {
      if (showTrash) return new Date(b.trashed_at ?? b.updated_at).getTime() - new Date(a.trashed_at ?? a.updated_at).getTime()
      if (a.pinned !== b.pinned) return a.pinned ? -1 : 1
      return new Date(b.updated_at).getTime() - new Date(a.updated_at).getTime()
    })
  }, [notes, search, showTrash])

  const selected = notes?.find((n) => n.id === selectedId) ?? null

  return (
    <div className="flex h-[calc(100vh-9rem)] gap-4">
      {/* List pane */}
      <div className={cn("flex w-full flex-col rounded-xl border bg-card lg:w-80 lg:shrink-0", selectedId && "hidden lg:flex")}>
        <div className="space-y-3 border-b p-3">
          <div className="flex items-center justify-between">
            <h1 className="text-lg font-semibold">Notes</h1>
            <Button size="sm" onClick={() => createNote.mutate()}>
              <Plus className="h-4 w-4" /> New
            </Button>
          </div>
          <div className="relative">
            <Search className="absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground" />
            <Input placeholder="Search notes…" value={search} onChange={(e) => setSearch(e.target.value)} className="pl-8" />
          </div>
          <div className="flex gap-1 text-xs">
            <button
              onClick={() => setShowTrash(false)}
              className={cn("rounded-full px-3 py-1", !showTrash ? "bg-primary text-primary-foreground" : "bg-muted text-muted-foreground")}
            >
              Active
            </button>
            <button
              onClick={() => setShowTrash(true)}
              className={cn("rounded-full px-3 py-1", showTrash ? "bg-primary text-primary-foreground" : "bg-muted text-muted-foreground")}
            >
              Trash
            </button>
          </div>
        </div>

        <div className="flex-1 space-y-1 overflow-y-auto p-2">
          {isLoading && <div className="px-3 py-2 text-sm text-muted-foreground">Loading…</div>}
          {filtered.map((note) => (
            <button
              key={note.id}
              onClick={() => setSelectedId(note.id)}
              className={cn(
                "w-full rounded-lg border p-3 text-left transition-colors",
                selectedId === note.id ? "border-primary/40 bg-primary/5" : "border-transparent hover:bg-accent",
                note.color ? cn(note.color, "border") : "bg-card"
              )}
            >
              <div className="flex items-center justify-between gap-2">
                <span className="truncate text-sm font-medium">{note.title || "Untitled"}</span>
                {note.pinned && <Pin className="h-3.5 w-3.5 shrink-0 fill-primary text-primary" />}
              </div>
              <div className="mt-1 flex items-center gap-2 text-xs text-muted-foreground">
                <span>{timeAgo(note.updated_at)}</span>
                {note.tags?.slice(0, 2).map((t) => (
                  <Badge key={t} variant="secondary" className="text-[10px]">
                    {t}
                  </Badge>
                ))}
              </div>
            </button>
          ))}
          {!isLoading && filtered.length === 0 && (
            <div className="px-3 py-8 text-center text-sm text-muted-foreground">
              {showTrash ? "Trash is empty" : "No notes yet. Create one!"}
            </div>
          )}
        </div>
      </div>

      {/* Editor pane */}
      <div className={cn("hidden flex-1 flex-col rounded-xl border bg-card lg:flex", selectedId ? "flex" : "")}>
        {selected ? (
          <>
            <div className="flex items-center gap-2 border-b p-3">
              <Input
                value={selected.title}
                onChange={(e) => updateNote.mutate({ id: selected.id, patch: { title: e.target.value } })}
                className="h-8 border-0 bg-transparent text-base font-medium shadow-none focus-visible:ring-0"
                placeholder="Note title"
              />
              <div className="flex items-center gap-1">
                <button
                  onClick={() => updateNote.mutate({ id: selected.id, patch: { pinned: !selected.pinned } })}
                  className={cn("rounded-md p-2 text-muted-foreground hover:bg-accent", selected.pinned && "text-primary")}
                  title="Pin"
                >
                  <Pin className={cn("h-4 w-4", selected.pinned && "fill-current")} />
                </button>
                <button
                  onClick={() => updateNote.mutate({ id: selected.id, patch: { trashed_at: selected.trashed_at ? null : new Date().toISOString() } })}
                  className="rounded-md p-2 text-muted-foreground hover:bg-accent"
                  title={selected.trashed_at ? "Restore" : "Trash"}
                >
                  {selected.trashed_at ? <EyeOff className="h-4 w-4" /> : <Trash2 className="h-4 w-4" />}
                </button>
                {selected.trashed_at && (
                  <Button
                    size="sm"
                    variant="destructive"
                    onClick={() => deleteNote.mutate(selected.id)}
                  >
                    Delete forever
                  </Button>
                )}
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-1 border-b px-3 py-2">
              {COLORS.map((c, i) => (
                <button
                  key={i}
                  onClick={() => updateNote.mutate({ id: selected.id, patch: { color: c } })}
                  className={cn("h-5 w-5 rounded-full border transition-transform hover:scale-110", c ?? "bg-card border-input", selected.color === c && "ring-2 ring-ring ring-offset-2")}
                  title={c ? `Color ${i}` : "Default"}
                />
              ))}
              <div className="mx-1 h-5 w-px bg-border" />
              <div className="flex flex-wrap items-center gap-1">
                {selected.tags?.map((t) => (
                  <Badge key={t} variant="secondary">
                    {t}
                    <button
                      className="ml-1 text-muted-foreground hover:text-foreground"
                      onClick={() => updateNote.mutate({ id: selected.id, patch: { tags: selected.tags.filter((x) => x !== t) } })}
                    >
                      ×
                    </button>
                  </Badge>
                ))}
                <TagInput note={selected} onAdd={(tag) => updateNote.mutate({ id: selected.id, patch: { tags: [...(selected.tags ?? []), tag] } })} />
              </div>
            </div>

            <div className="flex-1 overflow-y-auto p-5">
              <RichTextEditor
                content={(selected.content as Json) ?? ({ type: "doc", content: [] } as Json)}
                onChange={(json) => updateNote.mutate({ id: selected.id, patch: { content: json } })}
                placeholder="Start writing…"
              />
            </div>
          </>
        ) : (
          <div className="flex flex-1 items-center justify-center text-sm text-muted-foreground">
            Select a note to edit
          </div>
        )}
      </div>

      {/* Mobile editor dialog */}
      <Dialog open={!!selectedId && typeof window !== "undefined" && window.innerWidth < 1024} onOpenChange={(o) => !o && setSelectedId(null)}>
        {selected && (
          <DialogContent className="sm:max-w-md">
            <DialogHeader>
              <DialogTitle className="flex items-center gap-2">
                <Input
                  value={selected.title}
                  onChange={(e) => updateNote.mutate({ id: selected.id, patch: { title: e.target.value } })}
                  className="h-8 border-0 bg-transparent text-base font-medium shadow-none focus-visible:ring-0"
                  placeholder="Note title"
                />
              </DialogTitle>
              <DialogDescription className="flex flex-wrap gap-1">
                {selected.tags?.map((t) => (
                  <Badge key={t} variant="secondary">{t}</Badge>
                ))}
                <TagInput note={selected} onAdd={(tag) => updateNote.mutate({ id: selected.id, patch: { tags: [...(selected.tags ?? []), tag] } })} />
              </DialogDescription>
            </DialogHeader>
            <RichTextEditor
              content={(selected.content as Json) ?? ({ type: "doc", content: [] } as Json)}
              onChange={(json) => updateNote.mutate({ id: selected.id, patch: { content: json } })}
              placeholder="Start writing…"
            />
            <DialogFooter>
              <Button variant="outline" onClick={() => updateNote.mutate({ id: selected.id, patch: { pinned: !selected.pinned } })}>
                <Pin className={cn("h-4 w-4", selected.pinned && "fill-current text-primary")} /> {selected.pinned ? "Unpin" : "Pin"}
              </Button>
              <Button
                variant="destructive"
                onClick={() => {
                  updateNote.mutate({ id: selected.id, patch: { trashed_at: new Date().toISOString() } })
                  setSelectedId(null)
                }}
              >
                <Trash2 className="h-4 w-4" /> Trash
              </Button>
            </DialogFooter>
          </DialogContent>
        )}
      </Dialog>
    </div>
  )
}

function TagInput({ note, onAdd }: { note: Note; onAdd: (tag: string) => void }) {
  const [value, setValue] = useState("")

  function submit() {
    const tag = value.trim().replace(/^#/, "")
    if (tag && !(note.tags ?? []).includes(tag)) onAdd(tag)
    setValue("")
  }

  return (
    <Input
      value={value}
      onChange={(e) => setValue(e.target.value)}
      onKeyDown={(e) => {
        if (e.key === "Enter" || e.key === ",") {
          e.preventDefault()
          submit()
        }
      }}
      onBlur={submit}
      placeholder="+ tag"
      className="h-6 w-20 rounded-full px-2 text-xs"
    />
  )
}
