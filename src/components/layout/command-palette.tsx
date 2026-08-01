"use client"

import { useEffect, useState } from "react"
import { useRouter } from "next/navigation"
import { Command } from "cmdk"
import { useQueryClient } from "@tanstack/react-query"
import {
  LayoutDashboard,
  CalendarDays,
  MessageSquare,
  Mail,
  FolderGit2,
  StickyNote,
  Settings,
  Plus,
} from "lucide-react"

export function CommandPalette() {
  const [open, setOpen] = useState(false)
  const router = useRouter()
  const queryClient = useQueryClient()

  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault()
        setOpen((o) => !o)
      }
    }
    window.addEventListener("keydown", onKey)
    return () => window.removeEventListener("keydown", onKey)
  }, [])

  function go(href: string) {
    setOpen(false)
    router.push(href)
  }

  function newNote() {
    setOpen(false)
    queryClient.setQueryData(["draft-note"], true)
    router.push("/notes")
  }

  return (
    <Command.Dialog
      open={open}
      onOpenChange={setOpen}
      className="fixed left-1/2 top-[20%] z-50 w-full max-w-lg -translate-x-1/2 overflow-hidden rounded-xl border bg-popover shadow-2xl"
    >
      <Command.Input
        placeholder="Search or jump to…"
        className="flex h-12 w-full border-b bg-transparent px-4 text-sm outline-none placeholder:text-muted-foreground"
      />
      <Command.List className="max-h-80 overflow-y-auto p-2">
        <Command.Empty className="px-4 py-6 text-center text-sm text-muted-foreground">
          No results found.
        </Command.Empty>

        <Command.Group heading="Navigate" className="px-2 py-1 text-xs text-muted-foreground">
          <Command.Item onSelect={() => go("/dashboard")} className="flex cursor-pointer items-center gap-3 rounded-md px-3 py-2 text-sm data-[selected=true]:bg-accent">
            <LayoutDashboard className="h-4 w-4" /> Dashboard
          </Command.Item>
          <Command.Item onSelect={() => go("/notes")} className="flex cursor-pointer items-center gap-3 rounded-md px-3 py-2 text-sm data-[selected=true]:bg-accent">
            <StickyNote className="h-4 w-4" /> Notes
          </Command.Item>
          <Command.Item onSelect={() => go("/calendar")} className="flex cursor-pointer items-center gap-3 rounded-md px-3 py-2 text-sm data-[selected=true]:bg-accent">
            <CalendarDays className="h-4 w-4" /> Calendar
          </Command.Item>
          <Command.Item onSelect={() => go("/slack")} className="flex cursor-pointer items-center gap-3 rounded-md px-3 py-2 text-sm data-[selected=true]:bg-accent">
            <MessageSquare className="h-4 w-4" /> Slack
          </Command.Item>
          <Command.Item onSelect={() => go("/google")} className="flex cursor-pointer items-center gap-3 rounded-md px-3 py-2 text-sm data-[selected=true]:bg-accent">
            <Mail className="h-4 w-4" /> Google
          </Command.Item>
          <Command.Item onSelect={() => go("/projects")} className="flex cursor-pointer items-center gap-3 rounded-md px-3 py-2 text-sm data-[selected=true]:bg-accent">
            <FolderGit2 className="h-4 w-4" /> Projects
          </Command.Item>
          <Command.Item onSelect={() => go("/settings")} className="flex cursor-pointer items-center gap-3 rounded-md px-3 py-2 text-sm data-[selected=true]:bg-accent">
            <Settings className="h-4 w-4" /> Settings
          </Command.Item>
        </Command.Group>

        <Command.Group heading="Actions" className="px-2 py-1 text-xs text-muted-foreground">
          <Command.Item onSelect={newNote} className="flex cursor-pointer items-center gap-3 rounded-md px-3 py-2 text-sm data-[selected=true]:bg-accent">
            <Plus className="h-4 w-4" /> New note
          </Command.Item>
          <Command.Item onSelect={() => go("/calendar?new=1")} className="flex cursor-pointer items-center gap-3 rounded-md px-3 py-2 text-sm data-[selected=true]:bg-accent">
            <Plus className="h-4 w-4" /> New calendar event
          </Command.Item>
          <Command.Item onSelect={() => go("/projects?new=1")} className="flex cursor-pointer items-center gap-3 rounded-md px-3 py-2 text-sm data-[selected=true]:bg-accent">
            <Plus className="h-4 w-4" /> New project
          </Command.Item>
        </Command.Group>
      </Command.List>
    </Command.Dialog>
  )
}
