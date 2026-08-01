"use client"

import { useMemo, useState } from "react"
import { useQuery } from "@tanstack/react-query"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card"
import { Badge } from "@/components/ui/badge"
import {
  FileText,
  Sheet,
  Presentation,
  Folder,
  File,
  ExternalLink,
  Search,
  Loader2,
} from "lucide-react"
import { useRealtimeQuery } from "@/lib/realtime"
import type { DriveFile } from "@/lib/types"
import { formatRelative } from "@/lib/utils"

type FileKind = "docs" | "sheets" | "slides" | "drive" | "all"

const KIND_META: Record<FileKind, { label: string; icon: typeof FileText; mime?: string }> = {
  docs: { label: "Docs", icon: FileText, mime: "document" },
  sheets: { label: "Sheets", icon: Sheet, mime: "spreadsheet" },
  slides: { label: "Slides", icon: Presentation, mime: "presentation" },
  drive: { label: "Drive", icon: Folder, mime: "drive" },
  all: { label: "All files", icon: File, mime: undefined },
}

function FileIcon({ mime }: { mime: string | null }) {
  const m = mime ?? ""
  if (m.includes("google-apps.document")) return <FileText className="h-4 w-4 text-sky-500" />
  if (m.includes("google-apps.spreadsheet")) return <Sheet className="h-4 w-4 text-emerald-500" />
  if (m.includes("google-apps.presentation")) return <Presentation className="h-4 w-4 text-amber-500" />
  if (m.includes("google-apps.folder")) return <Folder className="h-4 w-4 text-yellow-500" />
  if (m.includes("pdf")) return <FileText className="h-4 w-4 text-rose-500" />
  return <File className="h-4 w-4 text-muted-foreground" />
}

function formatSize(bytes: number | null): string {
  if (bytes === null || bytes === undefined) return ""
  if (bytes < 1024) return `${bytes} B`
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`
}

export default function DriveView() {
  const [kind, setKind] = useState<FileKind>("all")
  const [search, setSearch] = useState("")

  const { data: files, isLoading } = useRealtimeQuery<DriveFile>("drive_files", {
    queryKey: ["realtime", "drive_files"],
  })
  const { data: integrations } = useRealtimeQuery<{ id: string; provider: string; base_url: string; enabled: boolean }>("integrations", {
    queryKey: ["realtime", "integrations"],
  })
  const googleEnabled = integrations?.some((i) => i.provider === "google" && i.enabled)

  // Refresh files from the proxy (page load / button).
  const refresh = useQuery({
    queryKey: ["google", "drive", "refresh"],
    queryFn: async () => {
      const kinds = kind === "all" ? ["docs", "sheets", "slides", "drive"] : [kind]
      const results = await Promise.all(
        kinds.map(async (k) => {
          const mime = KIND_META[k as FileKind]?.mime
          const res = await fetch(`/api/proxy/google/drive/list?mime=${mime ?? ""}`)
          if (!res.ok) return []
          const json = (await res.json()) as { files?: Array<Record<string, unknown>> }
          return json.files ?? []
        })
      )
      return results.flat()
    },
    enabled: !!googleEnabled,
    refetchInterval: 60_000,
    refetchIntervalInBackground: false,
    select: (data) => data,
  })

  const filtered = useMemo(() => {
    if (!files) return []
    const q = search.toLowerCase()
    return [...files]
      .sort((a, b) => new Date(b.modified_at ?? 0).getTime() - new Date(a.modified_at ?? 0).getTime())
      .filter((f) => {
        if (q && !f.name.toLowerCase().includes(q)) return false
        if (kind === "all") return true
        const mime = KIND_META[kind].mime
        return mime ? (f.mime_type ?? "").includes(`google-apps.${mime}`) : true
      })
  }, [files, kind, search])

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap gap-1">
          {(Object.keys(KIND_META) as FileKind[]).map((k) => (
            <Button
              key={k}
              variant={kind === k ? "default" : "outline"}
              size="sm"
              onClick={() => setKind(k)}
            >
              {KIND_META[k].label}
            </Button>
          ))}
        </div>
        <div className="relative w-full max-w-xs">
          <Search className="absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground" />
          <Input placeholder="Search files…" value={search} onChange={(e) => setSearch(e.target.value)} className="pl-8" />
        </div>
      </div>

      {!googleEnabled ? (
        <Card>
          <CardHeader>
            <CardTitle>Google not connected</CardTitle>
            <CardDescription>Add your Google proxy in Settings to see Gmail, Drive, Docs, Sheets and Slides.</CardDescription>
          </CardHeader>
        </Card>
      ) : (
        <Card>
          <CardContent className="pt-5">
            {isLoading || refresh.isLoading ? (
              <div className="flex items-center justify-center gap-2 py-10 text-sm text-muted-foreground">
                <Loader2 className="h-4 w-4 animate-spin" /> Loading files…
              </div>
            ) : filtered.length === 0 ? (
              <p className="py-10 text-center text-sm text-muted-foreground">
                No files found. {refresh.isRefetching ? "" : "Press the refresh button to sync from Google."}
              </p>
            ) : (
              <div className="grid gap-1 sm:grid-cols-2 lg:grid-cols-3">
                {filtered.map((f) => (
                  <a
                    key={f.id}
                    href={f.web_view_link ?? undefined}
                    target="_blank"
                    rel="noreferrer"
                    className="group flex items-start gap-3 rounded-lg border p-3 transition-colors hover:bg-accent"
                  >
                    <div className="mt-0.5 shrink-0"><FileIcon mime={f.mime_type} /></div>
                    <div className="min-w-0 flex-1">
                      <div className="truncate text-sm font-medium group-hover:text-primary">{f.name}</div>
                      <div className="mt-0.5 flex items-center gap-2 text-xs text-muted-foreground">
                        <span>{f.modified_at ? formatRelative(f.modified_at) : "—"}</span>
                        {formatSize(f.size) && <span>· {formatSize(f.size)}</span>}
                        <Badge variant="outline" className="text-[9px]">
                          {f.mime_type?.includes("google-apps.document") ? "Doc" :
                           f.mime_type?.includes("google-apps.spreadsheet") ? "Sheet" :
                           f.mime_type?.includes("google-apps.presentation") ? "Slides" :
                           f.mime_type?.includes("google-apps.folder") ? "Folder" : "File"}
                        </Badge>
                      </div>
                    </div>
                    <ExternalLink className="h-3.5 w-3.5 shrink-0 text-muted-foreground opacity-0 transition-opacity group-hover:opacity-100" />
                  </a>
                ))}
              </div>
            )}
          </CardContent>
        </Card>
      )}
    </div>
  )
}
