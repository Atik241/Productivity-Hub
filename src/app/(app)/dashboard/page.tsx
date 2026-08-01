"use client"

import Link from "next/link"
import {
  StickyNote,
  FolderGit2,
  CalendarDays,
  Mail,
  MessageSquare,
  ChevronRight,
  AtSign,
  Sparkles,
} from "lucide-react"
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { useRealtimeQuery } from "@/lib/realtime"
import type { Note, Project, GoogleEvent, GmailMessage, SlackMessage } from "@/lib/types"
import { cn, timeAgo, formatTime } from "@/lib/utils"
import { isToday, isTomorrow, format, parseISO } from "date-fns"

function Greeting() {
  const hour = new Date().getHours()
  if (hour < 12) return "Good morning"
  if (hour < 18) return "Good afternoon"
  return "Good evening"
}

export default function DashboardPage() {
  const { data: notes } = useRealtimeQuery<Note>("notes", { queryKey: ["realtime", "notes"] })
  const { data: projects } = useRealtimeQuery<Project>("projects", { queryKey: ["realtime", "projects"] })
  const { data: events } = useRealtimeQuery<GoogleEvent>("google_events", { queryKey: ["realtime", "google_events"] })
  const { data: mails } = useRealtimeQuery<GmailMessage>("gmail_messages", { queryKey: ["realtime", "gmail_messages"] })
  const { data: slack } = useRealtimeQuery<SlackMessage>("slack_messages", { queryKey: ["realtime", "slack_messages"] })
  const { data: integrations } = useRealtimeQuery<{ id: string; provider: string; base_url: string; enabled: boolean }>("integrations", {
    queryKey: ["realtime", "integrations"],
  })

  const unread = (mails ?? []).filter((m) => !m.is_read).length
  const mentions = (slack ?? []).filter((m) => m.is_mention).length
  const pinnedNotes = (notes ?? []).filter((n) => n.pinned && !n.trashed_at)
  const activeProjects = (projects ?? []).filter((p) => p.status !== "archived").length

  const todayEvents = (events ?? [])
    .filter((e) => e.start_at && (isToday(parseISO(e.start_at)) || isTomorrow(parseISO(e.start_at))))
    .sort((a, b) => new Date(a.start_at!).getTime() - new Date(b.start_at!).getTime())
    .slice(0, 5)

  const todayLabel = (d: string) => (isToday(parseISO(d)) ? "Today" : isTomorrow(parseISO(d)) ? "Tomorrow" : format(parseISO(d), "EEE"))

  const latestMail = (mails ?? []).sort((a, b) => new Date(b.internal_date).getTime() - new Date(a.internal_date).getTime()).slice(0, 4)
  const latestSlack = (slack ?? []).sort((a, b) => new Date(b.received_at).getTime() - new Date(a.received_at).getTime()).slice(0, 4)

  const connected = (integrations ?? []).filter((i) => i.enabled).length

  const statCards = [
    { label: "Unread mail", value: unread, icon: Mail, href: "/google" },
    { label: "Mentions", value: mentions, icon: AtSign, href: "/slack" },
    { label: "Active projects", value: activeProjects, icon: FolderGit2, href: "/projects" },
    { label: "Pinned notes", value: pinnedNotes.length, icon: StickyNote, href: "/notes" },
  ]

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">
            <Greeting /> <Sparkles className="inline h-5 w-5 text-primary" />
          </h1>
          <p className="text-sm text-muted-foreground">
            {new Date().toLocaleDateString(undefined, { weekday: "long", month: "long", day: "numeric" })}
            {" · "}
            {connected > 0 ? `${connected} integrations connected` : "No integrations connected yet"}
          </p>
        </div>
        <div className="flex gap-2">
          <Button variant="outline" size="sm" asChild>
            <Link href="/notes">New note</Link>
          </Button>
          <Button variant="outline" size="sm" asChild>
            <Link href="/calendar?new=1">New event</Link>
          </Button>
        </div>
      </div>

      {/* Stat cards */}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {statCards.map((s) => (
          <Link key={s.label} href={s.href} className="group">
            <Card className="transition-colors group-hover:border-primary/40">
              <CardContent className="flex items-center gap-3 p-4">
                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary">
                  <s.icon className="h-5 w-5" />
                </div>
                <div className="min-w-0">
                  <div className="text-2xl font-bold leading-none">{s.value}</div>
                  <div className="mt-1 truncate text-xs text-muted-foreground">{s.label}</div>
                </div>
              </CardContent>
            </Card>
          </Link>
        ))}
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        {/* Today's agenda */}
        <Card>
          <CardHeader className="flex-row items-center justify-between space-y-0 pb-2">
            <div>
              <CardTitle className="flex items-center gap-2"><CalendarDays className="h-4 w-4 text-primary" /> Agenda</CardTitle>
              <CardDescription>Today & tomorrow</CardDescription>
            </div>
            <Button variant="ghost" size="iconSm" asChild>
              <Link href="/calendar"><ChevronRight className="h-4 w-4" /></Link>
            </Button>
          </CardHeader>
          <CardContent className="space-y-1">
            {todayEvents.length === 0 && <p className="py-4 text-center text-sm text-muted-foreground">Nothing scheduled.</p>}
            {todayEvents.map((e) => (
              <div key={e.id} className="flex items-center gap-3 rounded-lg p-2 transition-colors hover:bg-accent">
                <div className="w-16 shrink-0 text-xs font-medium text-muted-foreground">
                  {e.start_at ? formatTime(e.start_at) : "All day"}
                </div>
                <div className="min-w-0 flex-1">
                  <div className="truncate text-sm font-medium">{e.summary}</div>
                  {e.location && <div className="truncate text-xs text-muted-foreground">{e.location}</div>}
                </div>
                <Badge variant="outline" className="shrink-0 text-[9px]">{todayLabel(e.start_at!)}</Badge>
              </div>
            ))}
          </CardContent>
        </Card>

        {/* Pinned notes */}
        <Card>
          <CardHeader className="flex-row items-center justify-between space-y-0 pb-2">
            <div>
              <CardTitle className="flex items-center gap-2"><StickyNote className="h-4 w-4 text-primary" /> Pinned notes</CardTitle>
              <CardDescription>Your important notes</CardDescription>
            </div>
            <Button variant="ghost" size="iconSm" asChild>
              <Link href="/notes"><ChevronRight className="h-4 w-4" /></Link>
            </Button>
          </CardHeader>
          <CardContent className="space-y-1">
            {pinnedNotes.length === 0 && <p className="py-4 text-center text-sm text-muted-foreground">Pin a note to see it here.</p>}
            {pinnedNotes.slice(0, 4).map((n) => (
              <Link key={n.id} href="/notes" className="block rounded-lg p-2 transition-colors hover:bg-accent">
                <div className="flex items-center justify-between gap-2">
                  <span className="truncate text-sm font-medium">{n.title || "Untitled"}</span>
                  <span className="shrink-0 text-xs text-muted-foreground">{timeAgo(n.updated_at)}</span>
                </div>
                {n.tags?.length > 0 && (
                  <div className="mt-1 flex gap-1">
                    {n.tags.slice(0, 3).map((t) => <Badge key={t} variant="secondary" className="text-[9px]">{t}</Badge>)}
                  </div>
                )}
              </Link>
            ))}
          </CardContent>
        </Card>

        {/* Latest mail */}
        <Card>
          <CardHeader className="flex-row items-center justify-between space-y-0 pb-2">
            <div>
              <CardTitle className="flex items-center gap-2"><Mail className="h-4 w-4 text-primary" /> Latest mail</CardTitle>
              <CardDescription>{unread} unread</CardDescription>
            </div>
            <Button variant="ghost" size="iconSm" asChild>
              <Link href="/google"><ChevronRight className="h-4 w-4" /></Link>
            </Button>
          </CardHeader>
          <CardContent className="space-y-1">
            {latestMail.length === 0 && <p className="py-4 text-center text-sm text-muted-foreground">No mail yet.</p>}
            {latestMail.map((m) => (
              <Link key={m.id} href="/google" className="block rounded-lg p-2 transition-colors hover:bg-accent">
                <div className="flex items-center justify-between gap-2">
                  <span className={cn("truncate text-sm", !m.is_read ? "font-semibold" : "text-muted-foreground")}>
                    {m.from ?? "Unknown"}
                  </span>
                  <span className="shrink-0 text-xs text-muted-foreground">{timeAgo(m.internal_date)}</span>
                </div>
                <div className={cn("truncate text-sm", !m.is_read && "font-medium")}>{m.subject || "(no subject)"}</div>
              </Link>
            ))}
          </CardContent>
        </Card>

        {/* Slack activity */}
        <Card>
          <CardHeader className="flex-row items-center justify-between space-y-0 pb-2">
            <div>
              <CardTitle className="flex items-center gap-2"><MessageSquare className="h-4 w-4 text-primary" /> Slack activity</CardTitle>
              <CardDescription>{mentions} mentions</CardDescription>
            </div>
            <Button variant="ghost" size="iconSm" asChild>
              <Link href="/slack"><ChevronRight className="h-4 w-4" /></Link>
            </Button>
          </CardHeader>
          <CardContent className="space-y-1">
            {latestSlack.length === 0 && <p className="py-4 text-center text-sm text-muted-foreground">No Slack activity yet.</p>}
            {latestSlack.map((m) => (
              <Link key={m.id} href="/slack" className="block rounded-lg p-2 transition-colors hover:bg-accent">
                <div className="flex items-center justify-between gap-2">
                  <span className="flex items-center gap-1.5 text-sm font-medium">
                    {m.is_mention && <AtSign className="h-3.5 w-3.5 text-primary" />}
                    <span className="truncate">{m.sender ?? "Unknown"}</span>
                    <span className="text-xs font-normal text-muted-foreground">in #{m.channel_name ?? "channel"}</span>
                  </span>
                  <span className="shrink-0 text-xs text-muted-foreground">{timeAgo(m.received_at)}</span>
                </div>
                <p className="mt-0.5 truncate text-sm text-muted-foreground">{m.text}</p>
              </Link>
            ))}
          </CardContent>
        </Card>
      </div>
    </div>
  )
}
