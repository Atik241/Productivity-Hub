"use client"

import { useMemo, useState } from "react"
import { useMutation, useQueryClient } from "@tanstack/react-query"
import { createClient } from "@/lib/supabase/client"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Badge } from "@/components/ui/badge"
import { toast } from "sonner"
import { Mail, Search, Archive, Loader2 } from "lucide-react"
import { useRealtimeQuery } from "@/lib/realtime"
import type { GmailMessage } from "@/lib/types"
import { cn, timeAgo } from "@/lib/utils"

export default function GmailView() {
  const [search, setSearch] = useState("")
  const [selected, setSelected] = useState<GmailMessage | null>(null)
  const queryClient = useQueryClient()
  const supabase = createClient()

  const { data: messages, isLoading } = useRealtimeQuery<GmailMessage>("gmail_messages", {
    queryKey: ["realtime", "gmail_messages"],
  })

  const unread = useMemo(() => (messages ?? []).filter((m) => !m.is_read).length, [messages])

  const filtered = useMemo(() => {
    if (!messages) return []
    const q = search.toLowerCase()
    return [...messages]
      .sort((a, b) => new Date(b.internal_date).getTime() - new Date(a.internal_date).getTime())
      .filter((m) => !q || m.subject.toLowerCase().includes(q) || (m.from ?? "").toLowerCase().includes(q))
  }, [messages, search])

  const markRead = useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.from("gmail_messages").update({ is_read: true }).eq("id", id)
      if (error) throw error
      // Also tell the proxy so Google's UI stays consistent.
      const msg = messages?.find((m) => m.id === id)
      if (msg) {
        fetch(`/api/proxy/google/gmail/${msg.message_id}`, {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ read: true }),
        }).catch(() => {})
      }
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["realtime", "gmail_messages"] }),
    onError: (e: Error) => toast.error(e.message),
  })

  function openMessage(m: GmailMessage) {
    setSelected(m)
    if (!m.is_read) markRead.mutate(m.id)
  }

  return (
    <div className="flex h-[calc(100vh-10rem)] gap-4">
      {/* List */}
      <div className={cn("flex w-full flex-col rounded-xl border bg-card lg:w-96 lg:shrink-0", selected && "hidden lg:flex")}>
        <div className="space-y-3 border-b p-3">
          <div className="flex items-center justify-between">
            <h1 className="text-lg font-semibold">Inbox</h1>
            {unread > 0 && <Badge>{unread} unread</Badge>}
          </div>
          <div className="relative">
            <Search className="absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground" />
            <Input placeholder="Search mail…" value={search} onChange={(e) => setSearch(e.target.value)} className="pl-8" />
          </div>
        </div>

        <div className="flex-1 overflow-y-auto">
          {isLoading && (
            <div className="flex items-center justify-center gap-2 py-10 text-sm text-muted-foreground">
              <Loader2 className="h-4 w-4 animate-spin" /> Loading…
            </div>
          )}
          {filtered.map((m) => (
            <button
              key={m.id}
              onClick={() => openMessage(m)}
              className={cn(
                "w-full border-b p-3 text-left transition-colors hover:bg-accent",
                !m.is_read && "bg-primary/5"
              )}
            >
              <div className="flex items-center justify-between gap-2">
                <span className={cn("truncate text-sm", !m.is_read ? "font-semibold" : "text-muted-foreground")}>
                  {m.from ?? "Unknown"}
                </span>
                <span className="shrink-0 text-xs text-muted-foreground">{timeAgo(m.internal_date)}</span>
              </div>
              <div className={cn("mt-0.5 truncate text-sm", !m.is_read && "font-medium")}>{m.subject || "(no subject)"}</div>
              <div className="mt-0.5 truncate text-xs text-muted-foreground">{m.snippet}</div>
            </button>
          ))}
          {!isLoading && filtered.length === 0 && (
            <p className="py-10 text-center text-sm text-muted-foreground">No messages.</p>
          )}
        </div>
      </div>

      {/* Detail */}
      <div className={cn("hidden flex-1 flex-col rounded-xl border bg-card lg:flex", selected ? "flex" : "")}>
        {selected ? (
          <>
            <div className="flex items-center justify-between gap-2 border-b p-4">
              <div className="min-w-0">
                <h2 className="truncate text-lg font-semibold">{selected.subject}</h2>
                <p className="text-sm text-muted-foreground">
                  {selected.from} → {selected.to}
                </p>
              </div>
              <Button variant="ghost" size="iconSm" onClick={() => setSelected(null)}>
                <Archive className="h-4 w-4" />
              </Button>
            </div>
            <div className="flex-1 overflow-y-auto whitespace-pre-wrap p-5 text-sm leading-relaxed">
              {selected.body ?? selected.snippet ?? "No content."}
            </div>
          </>
        ) : (
          <div className="flex flex-1 items-center justify-center text-sm text-muted-foreground">
            <div className="flex flex-col items-center gap-2">
              <Mail className="h-8 w-8 text-muted-foreground/40" />
              Select a message to read
            </div>
          </div>
        )}
      </div>
    </div>
  )
}
