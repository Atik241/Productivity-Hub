"use client"

import { useMemo, useState } from "react"
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import { createClient } from "@/lib/supabase/client"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Badge } from "@/components/ui/badge"
import { toast } from "sonner"
import { Hash, Send, AtSign, Loader2, MessageSquare } from "lucide-react"
import { useRealtimeQuery } from "@/lib/realtime"
import type { SlackMessage } from "@/lib/types"
import { cn, formatTime } from "@/lib/utils"

export default function SlackPage() {
  const [activeChannel, setActiveChannel] = useState<string | null>(null)
  const [draft, setDraft] = useState("")
  const queryClient = useQueryClient()
  const supabase = createClient()

  const { data: messages, isLoading } = useRealtimeQuery<SlackMessage>("slack_messages", {
    queryKey: ["realtime", "slack_messages"],
  })
  const { data: integrations } = useRealtimeQuery<{ id: string; provider: string; base_url: string; enabled: boolean }>("integrations", {
    queryKey: ["realtime", "integrations"],
  })
  const slackEnabled = integrations?.some((i) => i.provider === "slack" && i.enabled)

  const { data: channels } = useQuery({
    queryKey: ["slack", "channels"],
    queryFn: async () => {
      const res = await fetch("/api/proxy/slack/channels?types=public_channel,private_channel")
      if (!res.ok) throw new Error("Slack proxy not configured")
      const json = (await res.json()) as { channels?: Array<{ id: string; name: string; is_private?: boolean }> }
      return json.channels ?? []
    },
    enabled: !!slackEnabled,
  })

  const { data: history } = useQuery({
    queryKey: ["slack", "history", activeChannel],
    queryFn: async () => {
      if (!activeChannel) return []
      const res = await fetch(`/api/proxy/slack/history?channel=${activeChannel}&limit=60`)
      if (!res.ok) throw new Error("Failed to fetch history")
      const json = (await res.json()) as { messages?: Array<{ ts: string; text?: string; user?: string }> }
      const msgs = (json.messages ?? []).map((m) => ({
        user_id: "",
        channel_id: activeChannel,
        sender: m.user ?? null,
        text: m.text ?? "",
        ts: m.ts,
        is_mention: false,
        received_at: new Date(parseFloat(m.ts) * 1000).toISOString(),
      }))
      await supabase.from("slack_messages").upsert(msgs, { onConflict: "user_id,channel_id,ts" })
      return msgs
    },
    enabled: !!slackEnabled && !!activeChannel,
  })

  const postMessage = useMutation({
    mutationFn: async (text: string) => {
      if (!activeChannel) throw new Error("Select a channel first")
      const res = await fetch("/api/proxy/slack/post", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ channel: activeChannel, text }),
      })
      if (!res.ok) throw new Error("Failed to post")
      setDraft("")
    },
    onSuccess: () => {
      toast.success("Message posted")
      queryClient.invalidateQueries({ queryKey: ["slack", "history", activeChannel] })
    },
    onError: (e: Error) => toast.error(e.message),
  })

  const channelMessages = useMemo(() => {
    if (!activeChannel) return []
    const fromDb = (messages ?? []).filter((m) => m.channel_id === activeChannel)
    const ids = new Set(fromDb.map((m) => m.ts))
    const fromHistory = (history ?? []).filter((m) => !ids.has(m.ts))
    return [...fromDb, ...fromHistory]
      .sort((a, b) => parseFloat(a.ts) - parseFloat(b.ts))
      .slice(-100)
  }, [messages, history, activeChannel])

  const mentionCount = useMemo(
    () => (messages ?? []).filter((m) => m.is_mention).length,
    [messages]
  )

  return (
    <div className="flex h-[calc(100vh-9rem)] gap-4">
      {/* Channel list */}
      <div className="flex w-52 shrink-0 flex-col rounded-xl border bg-card">
        <div className="border-b p-3">
          <h1 className="text-lg font-semibold">Slack</h1>
          {mentionCount > 0 && (
            <Badge className="mt-1"><AtSign className="h-3 w-3" /> {mentionCount} mentions</Badge>
          )}
        </div>
        <div className="flex-1 space-y-0.5 overflow-y-auto p-2">
          {!slackEnabled && (
            <p className="px-2 py-4 text-xs text-muted-foreground">Connect your Slack proxy in Settings.</p>
          )}
          {channels?.map((c) => (
            <button
              key={c.id}
              onClick={() => setActiveChannel(c.id)}
              className={cn(
                "flex w-full items-center gap-2 rounded-md px-2 py-1.5 text-sm transition-colors",
                activeChannel === c.id ? "bg-primary/10 text-primary" : "text-muted-foreground hover:bg-accent"
              )}
            >
              <Hash className="h-3.5 w-3.5 shrink-0" />
              <span className="truncate">{c.name}</span>
            </button>
          ))}
          {channels?.length === 0 && slackEnabled && (
            <p className="px-2 py-4 text-xs text-muted-foreground">No channels found.</p>
          )}
        </div>
      </div>

      {/* Messages */}
      <div className="flex min-w-0 flex-1 flex-col rounded-xl border bg-card">
        {activeChannel ? (
          <>
            <div className="flex items-center gap-2 border-b px-4 py-3">
              <Hash className="h-4 w-4 text-muted-foreground" />
              <span className="font-semibold">
                {channels?.find((c) => c.id === activeChannel)?.name ?? "channel"}
              </span>
            </div>

            <div className="flex-1 space-y-4 overflow-y-auto p-4">
              {isLoading && (
                <div className="flex items-center gap-2 text-sm text-muted-foreground">
                  <Loader2 className="h-4 w-4 animate-spin" /> Loading…
                </div>
              )}
              {channelMessages.map((m) => (
                <div key={m.ts} className="group flex gap-3">
                  <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-primary/20 text-xs font-semibold text-primary">
                    {(m.sender ?? "?").charAt(0).toUpperCase()}
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-baseline gap-2">
                      <span className="text-sm font-semibold">{m.sender ?? "Unknown"}</span>
                      <span className="text-xs text-muted-foreground">
                        {formatTime(new Date(parseFloat(m.ts) * 1000))}
                      </span>
                      {m.is_mention && <Badge className="text-[9px]">mention</Badge>}
                    </div>
                    <p className="mt-0.5 whitespace-pre-wrap break-words text-sm text-foreground/90">{m.text}</p>
                  </div>
                </div>
              ))}
              {channelMessages.length === 0 && !isLoading && (
                <p className="py-8 text-center text-sm text-muted-foreground">No messages in this channel yet.</p>
              )}
            </div>

            <div className="flex items-center gap-2 border-t p-3">
              <Input
                value={draft}
                onChange={(e) => setDraft(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter" && !e.shiftKey) {
                    e.preventDefault()
                    if (draft.trim()) postMessage.mutate(draft.trim())
                  }
                }}
                placeholder={`Message #${channels?.find((c) => c.id === activeChannel)?.name ?? ""}`}
                className="flex-1"
              />
              <Button
                size="icon"
                onClick={() => draft.trim() && postMessage.mutate(draft.trim())}
                disabled={!draft.trim() || postMessage.isPending}
              >
                {postMessage.isPending ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}
              </Button>
            </div>
          </>
        ) : (
          <div className="flex flex-1 items-center justify-center text-sm text-muted-foreground">
            <div className="flex flex-col items-center gap-2">
              <MessageSquare className="h-8 w-8 text-muted-foreground/40" />
              Select a channel to start
            </div>
          </div>
        )}
      </div>
    </div>
  )
}
