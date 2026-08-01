"use client"

import { useMemo, useState } from "react"
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import { createClient } from "@/lib/supabase/client"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Textarea } from "@/components/ui/textarea"
import { Label } from "@/components/ui/label"
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from "@/components/ui/dialog"
import { toast } from "sonner"
import {
  ChevronLeft,
  ChevronRight,
  Plus,
  Trash2,
  Loader2,
  CalendarDays,
  ExternalLink,
} from "lucide-react"
import { useRealtimeQuery } from "@/lib/realtime"
import type { GoogleEvent } from "@/lib/types"
import type { Database, Json } from "@/lib/database.types"
import { cn, formatTime } from "@/lib/utils"
import {
  startOfMonth,
  endOfMonth,
  startOfWeek,
  endOfWeek,
  addMonths,
  addDays,
  isSameMonth,
  isToday,
  format,
  parseISO,
} from "date-fns"

function toLocalISO(d: Date): string {
  const tz = d.getTimezoneOffset() * 60000
  return new Date(d.getTime() - tz).toISOString().slice(0, 16)
}

export default function CalendarPage() {
  const [viewDate, setViewDate] = useState(new Date())
  const [initialNewFlag] = useState(() =>
    typeof window !== "undefined" && window.location.search.includes("new=1")
  )
  const [selectedDate, setSelectedDate] = useState<Date | null>(initialNewFlag ? new Date() : null)
  const [dialogOpen, setDialogOpen] = useState(initialNewFlag)
  const [editing, setEditing] = useState<GoogleEvent | null>(null)
  const queryClient = useQueryClient()
  const supabase = createClient()

  const { data: events } = useRealtimeQuery<GoogleEvent>("google_events", {
    queryKey: ["realtime", "google_events"],
  })
  const { data: integrations } = useRealtimeQuery<{ id: string; provider: string; base_url: string; enabled: boolean }>("integrations", {
    queryKey: ["realtime", "integrations"],
  })
  const googleEnabled = integrations?.some((i) => i.provider === "google" && i.enabled)

  // Pull events from the Google proxy for the visible month.
  const range = useMemo(() => {
    const start = startOfMonth(viewDate)
    const end = endOfMonth(viewDate)
    return { from: start.toISOString(), to: end.toISOString() }
  }, [viewDate])

  // Side-effect query: pulls events from the Google proxy for the visible month.
  useQuery({
    queryKey: ["google", "events", range.from, range.to],
    queryFn: async () => {
      const res = await fetch(`/api/proxy/google/calendar/events?from=${encodeURIComponent(range.from)}&to=${encodeURIComponent(range.to)}`)
      if (!res.ok) throw new Error("Google proxy not configured")
      const json = (await res.json()) as { items?: Array<Record<string, unknown>> }
      const items = json.items ?? []
      const {
        data: { user },
      } = await supabase.auth.getUser()
      if (!user) throw new Error("not signed in")
      const rows: Database["public"]["Tables"]["google_events"]["Insert"][] = items.map((e) => ({
        user_id: user.id,
        event_id: e.id as string,
        calendar_id: "primary",
        summary: (e.summary as string) ?? "",
        description: (e.description as string) ?? null,
        start_at: (e.start as Record<string, string> | undefined)?.dateTime ?? (e.start as Record<string, string> | undefined)?.date ?? null,
        end_at: (e.end as Record<string, string> | undefined)?.dateTime ?? (e.end as Record<string, string> | undefined)?.date ?? null,
        location: (e.location as string) ?? null,
        html_link: (e.html_link as string) ?? null,
        raw: e as unknown as Json,
      }))
      const { error } = await (supabase.from("google_events").upsert as unknown as (
        values: typeof rows,
        opts?: { onConflict?: string }
      ) => Promise<{ error: { message: string } | null }>)(rows, { onConflict: "user_id,calendar_id,event_id" })
      if (error) throw error
      return items
    },
    enabled: !!googleEnabled,
  })

  const saveEvent = useMutation({
    mutationFn: async (values: {
      id?: string
      summary: string
      description?: string
      start: string
      end: string
      location?: string
    }) => {
      const res = await fetch(
        values.id
          ? `/api/proxy/google/calendar/events/${values.id}`
          : "/api/proxy/google/calendar/events",
        {
          method: values.id ? "PATCH" : "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            summary: values.summary,
            description: values.description ?? "",
            start: new Date(values.start).toISOString(),
            end: new Date(values.end).toISOString(),
            location: values.location ?? "",
          }),
        }
      )
      if (!res.ok) throw new Error("Failed to save event on Google")
      // Re-sync the month so the new event appears everywhere.
      queryClient.invalidateQueries({ queryKey: ["google", "events"] })
    },
    onSuccess: () => {
      setDialogOpen(false)
      setEditing(null)
      toast.success("Event saved")
    },
    onError: (e: Error) => toast.error(e.message),
  })

  const deleteEvent = useMutation({
    mutationFn: async (id: string) => {
      const res = await fetch(`/api/proxy/google/calendar/events/${id}`, { method: "DELETE" })
      if (!res.ok) throw new Error("Failed to delete event on Google")
      const { error } = await supabase.from("google_events").delete().eq("event_id", id)
      if (error) throw error
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["realtime", "google_events"] })
      toast.success("Event deleted")
    },
    onError: (e: Error) => toast.error(e.message),
  })

  const days = useMemo(() => {
    const start = startOfWeek(startOfMonth(viewDate), { weekStartsOn: 1 })
    const end = endOfWeek(endOfMonth(viewDate), { weekStartsOn: 1 })
    const out: Date[] = []
    let d = start
    while (d <= end) {
      out.push(d)
      d = addDays(d, 1)
    }
    return out
  }, [viewDate])

  const eventsByDay = useMemo(() => {
    const map = new Map<string, GoogleEvent[]>()
    for (const e of events ?? []) {
      const start = e.start_at ? parseISO(e.start_at) : null
      if (!start) continue
      const key = format(start, "yyyy-MM-dd")
      if (!map.has(key)) map.set(key, [])
      map.get(key)!.push(e)
    }
    return map
  }, [events])

  const monthEvents = (date: Date) => eventsByDay.get(format(date, "yyyy-MM-dd")) ?? []

  const upcoming = useMemo(
    () =>
      (events ?? [])
        .filter((e) => e.start_at)
        .sort((a, b) => new Date(a.start_at!).getTime() - new Date(b.start_at!).getTime())
        .slice(0, 6),
    [events]
  )

  function openNew(date?: Date) {
    setEditing(null)
    setSelectedDate(date ?? new Date())
    setDialogOpen(true)
  }

  function openEdit(e: GoogleEvent) {
    setEditing(e)
    setSelectedDate(e.start_at ? parseISO(e.start_at) : new Date())
    setDialogOpen(true)
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Calendar</h1>
          <p className="text-sm text-muted-foreground">{format(viewDate, "MMMM yyyy")}</p>
        </div>
        <div className="flex items-center gap-2">
          <Button variant="outline" size="iconSm" onClick={() => setViewDate((d) => addMonths(d, -1))}>
            <ChevronLeft className="h-4 w-4" />
          </Button>
          <Button variant="outline" size="sm" onClick={() => setViewDate(new Date())}>
            Today
          </Button>
          <Button variant="outline" size="iconSm" onClick={() => setViewDate((d) => addMonths(d, 1))}>
            <ChevronRight className="h-4 w-4" />
          </Button>
          <Button onClick={() => openNew()}>
            <Plus className="h-4 w-4" /> New event
          </Button>
        </div>
      </div>

      {!googleEnabled ? (
        <div className="rounded-xl border bg-card p-8 text-center text-sm text-muted-foreground">
          Connect your Google proxy in Settings to sync your calendar.
        </div>
      ) : (
        <>
          <div className="grid grid-cols-7 gap-px overflow-hidden rounded-xl border bg-border">
            {["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"].map((d) => (
              <div key={d} className="bg-card px-2 py-1.5 text-center text-xs font-medium text-muted-foreground">
                {d}
              </div>
            ))}
            {days.map((day) => {
              const dayEvents = monthEvents(day)
              return (
                <button
                  key={day.toISOString()}
                  onClick={() => openNew(day)}
                  className={cn(
                    "flex min-h-[84px] flex-col items-stretch gap-1 bg-card p-1.5 text-left transition-colors hover:bg-accent/50",
                    !isSameMonth(day, viewDate) && "opacity-40"
                  )}
                >
                  <span
                    className={cn(
                      "flex h-6 w-6 items-center justify-center rounded-full text-xs",
                      isToday(day) ? "bg-primary font-semibold text-primary-foreground" : "text-muted-foreground"
                    )}
                  >
                    {format(day, "d")}
                  </span>
                  <div className="flex flex-col gap-0.5 overflow-hidden">
                    {dayEvents.slice(0, 2).map((e) => (
                      <span
                        key={e.id}
                        onClick={(ev) => {
                          ev.stopPropagation()
                          openEdit(e)
                        }}
                        className="truncate rounded bg-primary/15 px-1 py-0.5 text-[10px] leading-tight text-primary"
                      >
                        {e.start_at ? formatTime(e.start_at) : ""} {e.summary}
                      </span>
                    ))}
                    {dayEvents.length > 2 && (
                      <span className="px-1 text-[10px] text-muted-foreground">+{dayEvents.length - 2} more</span>
                    )}
                  </div>
                </button>
              )
            })}
          </div>

          <div className="grid gap-4 lg:grid-cols-2">
            <div>
              <h2 className="mb-3 text-sm font-semibold text-muted-foreground">Upcoming</h2>
              <div className="space-y-2">
                {upcoming.length === 0 && <p className="text-sm text-muted-foreground">No upcoming events.</p>}
                {upcoming.map((e) => (
                  <button
                    key={e.id}
                    onClick={() => openEdit(e)}
                    className="flex w-full items-center justify-between gap-3 rounded-lg border bg-card p-3 text-left transition-colors hover:bg-accent"
                  >
                    <div className="flex items-center gap-3">
                      <CalendarDays className="h-4 w-4 shrink-0 text-muted-foreground" />
                      <div>
                        <div className="text-sm font-medium">{e.summary}</div>
                        <div className="text-xs text-muted-foreground">
                          {e.start_at ? formatTime(e.start_at) : "All day"} · {e.location ?? "No location"}
                        </div>
                      </div>
                    </div>
                    {e.html_link && (
                      <a href={e.html_link} target="_blank" rel="noreferrer" onClick={(ev) => ev.stopPropagation()}>
                        <ExternalLink className="h-3.5 w-3.5 text-muted-foreground" />
                      </a>
                    )}
                  </button>
                ))}
              </div>
            </div>
          </div>
        </>
      )}

      <EventDialog
        open={dialogOpen}
        onOpenChange={setDialogOpen}
        event={editing}
        defaultDate={selectedDate}
        onSave={(values) => saveEvent.mutate(values)}
        onDelete={editing ? () => deleteEvent.mutate(editing.event_id) : undefined}
        saving={saveEvent.isPending}
      />
    </div>
  )
}

function EventDialog({
  open,
  onOpenChange,
  event,
  defaultDate,
  onSave,
  onDelete,
  saving,
}: {
  open: boolean
  onOpenChange: (o: boolean) => void
  event: GoogleEvent | null
  defaultDate: Date | null
  onSave: (values: { id?: string; summary: string; description?: string; start: string; end: string; location?: string }) => void
  onDelete?: () => void
  saving: boolean
}) {
  const [summary, setSummary] = useState("")
  const [description, setDescription] = useState("")
  const [location, setLocation] = useState("")
  const [start, setStart] = useState("")
  const [end, setEnd] = useState("")

  const key = event?.id ?? "new"
  const [lastKey, setLastKey] = useState(key)
  if (key !== lastKey) {
    setLastKey(key)
    const defaultStart = event?.start_at ? new Date(event.start_at) : (defaultDate ?? new Date())
    const defaultEnd = event?.end_at ? new Date(event.end_at) : new Date(defaultStart.getTime() + 3600000)
    setSummary(event?.summary ?? "")
    setDescription(event?.description ?? "")
    setLocation(event?.location ?? "")
    setStart(toLocalISO(defaultStart))
    setEnd(toLocalISO(defaultEnd))
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>{event ? "Edit event" : "New event"}</DialogTitle>
          <DialogDescription>Saved to your Google Calendar.</DialogDescription>
        </DialogHeader>
        <div className="space-y-4">
          <div className="space-y-2">
            <Label>Title</Label>
            <Input value={summary} onChange={(e) => setSummary(e.target.value)} placeholder="Team sync" />
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-2">
              <Label>Start</Label>
              <Input type="datetime-local" value={start} onChange={(e) => setStart(e.target.value)} />
            </div>
            <div className="space-y-2">
              <Label>End</Label>
              <Input type="datetime-local" value={end} onChange={(e) => setEnd(e.target.value)} />
            </div>
          </div>
          <div className="space-y-2">
            <Label>Location</Label>
            <Input value={location} onChange={(e) => setLocation(e.target.value)} placeholder="Room 2 / Meet link" />
          </div>
          <div className="space-y-2">
            <Label>Description</Label>
            <Textarea value={description} onChange={(e) => setDescription(e.target.value)} placeholder="Agenda, notes…" />
          </div>
        </div>
        <DialogFooter className="justify-between sm:justify-between">
          {onDelete ? (
            <Button variant="destructive" onClick={onDelete}>
              <Trash2 className="h-4 w-4" /> Delete
            </Button>
          ) : <span />}
          <div className="flex gap-2">
            <Button variant="outline" onClick={() => onOpenChange(false)}>Cancel</Button>
            <Button
              onClick={() =>
                onSave({
                  id: event?.event_id,
                  summary,
                  description,
                  location,
                  start,
                  end,
                })
              }
              disabled={saving || !summary.trim() || !start || !end}
            >
              {saving && <Loader2 className="h-4 w-4 animate-spin" />} Save
            </Button>
          </div>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
