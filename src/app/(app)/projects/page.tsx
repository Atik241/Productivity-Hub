"use client"

import { useMemo, useState } from "react"
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import { createClient } from "@/lib/supabase/client"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Textarea } from "@/components/ui/textarea"
import { Label } from "@/components/ui/label"
import { Badge } from "@/components/ui/badge"
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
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
  Plus,
  ExternalLink,
  Eye,
  EyeOff,
  Copy,
  FolderGit2,
  GitBranch,
  Triangle,
  Globe,
  Loader2,
  Search,
  Trash2,
  KeyRound,
} from "lucide-react"
import { useRealtimeQuery } from "@/lib/realtime"
import type { Project } from "@/lib/types"
import { cn, timeAgo } from "@/lib/utils"

type Repo = { id: number; name: string; full_name: string; html_url: string; description: string | null; updated_at: string }
type Deployment = { uid: string; name: string; url: string; state: string; created: number; target: string }

const STATUS_STYLES: Record<string, string> = {
  active: "bg-emerald-500/15 text-emerald-600 dark:text-emerald-400",
  staging: "bg-amber-500/15 text-amber-600 dark:text-amber-400",
  dev: "bg-sky-500/15 text-sky-600 dark:text-sky-400",
  archived: "bg-muted text-muted-foreground",
}

export default function ProjectsPage() {
  const [tab, setTab] = useState("projects")
  const [search, setSearch] = useState("")
  const [dialogOpen, setDialogOpen] = useState(false)
  const [editing, setEditing] = useState<Project | null>(null)
  const queryClient = useQueryClient()
  const supabase = createClient()

  const { data: projects, isLoading } = useRealtimeQuery<Project>("projects")
  const { data: integrations } = useRealtimeQuery<{ id: string; provider: string; base_url: string; enabled: boolean }>("integrations", {
    queryKey: ["realtime", "integrations"],
  })

  const githubEnabled = integrations?.some((i) => i.provider === "github" && i.enabled)
  const vercelEnabled = integrations?.some((i) => i.provider === "vercel" && i.enabled)

  const { data: repos } = useQuery({
    queryKey: ["github", "repos"],
    queryFn: async () => {
      const res = await fetch("/api/proxy/github/repos?per_page=20")
      if (!res.ok) throw new Error("GitHub proxy not configured")
      const json = await res.json()
      return (json as { items?: Repo[] }).items ?? (json as Repo[])
    },
    enabled: !!githubEnabled,
  })

  const { data: deployments } = useQuery({
    queryKey: ["vercel", "deployments"],
    queryFn: async () => {
      const res = await fetch("/api/proxy/vercel/deployments?limit=15")
      if (!res.ok) throw new Error("Vercel proxy not configured")
      const json = await res.json()
      return (json.deployments ?? []) as Deployment[]
    },
    enabled: !!vercelEnabled,
  })

  const saveProject = useMutation({
    mutationFn: async (values: {
      id?: string
      name: string
      url?: string
      staging_url?: string
      username?: string
      password?: string
      status: string
      notes?: string
    }) => {
      const {
        data: { user },
      } = await supabase.auth.getUser()
      if (!user) throw new Error("not signed in")

      if (values.id) {
        const { error } = await supabase
          .from("projects")
          .update({
            name: values.name,
            url: values.url || null,
            staging_url: values.staging_url || null,
            username: values.username || null,
            status: values.status,
            notes: values.notes || null,
          })
          .eq("id", values.id)
          .eq("user_id", user.id)
        if (error) throw error
        if (values.password) {
          await fetch(`/api/projects/${values.id}/secret`, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ secret: values.password }),
          })
        }
      } else {
        const { data, error } = await supabase
          .from("projects")
          .insert({
            user_id: user.id,
            name: values.name,
            url: values.url || null,
            staging_url: values.staging_url || null,
            username: values.username || null,
            status: values.status,
            notes: values.notes || null,
          })
          .select()
          .single()
        if (error) throw error
        if (values.password) {
          await fetch(`/api/projects/${data.id}/secret`, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ secret: values.password }),
          })
        }
      }
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["realtime", "projects"] })
      setDialogOpen(false)
      setEditing(null)
      toast.success("Project saved")
    },
    onError: (e: Error) => toast.error(e.message),
  })

  const deleteProject = useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.from("projects").delete().eq("id", id)
      if (error) throw error
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["realtime", "projects"] })
      toast.success("Project deleted")
    },
    onError: (e: Error) => toast.error(e.message),
  })

  const filtered = useMemo(() => {
    if (!projects) return []
    const q = search.toLowerCase()
    return projects.filter(
      (p) => !q || p.name.toLowerCase().includes(q) || (p.url ?? "").toLowerCase().includes(q)
    )
  }, [projects, search])

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Projects</h1>
          <p className="text-sm text-muted-foreground">Your dev & staging environments, credentials, and deployments.</p>
        </div>
        <Button onClick={() => { setEditing(null); setDialogOpen(true) }}>
          <Plus className="h-4 w-4" /> New project
        </Button>
      </div>

      <Tabs value={tab} onValueChange={setTab}>
        <TabsList>
          <TabsTrigger value="projects">Projects</TabsTrigger>
          <TabsTrigger value="github">GitHub</TabsTrigger>
          <TabsTrigger value="vercel">Vercel</TabsTrigger>
        </TabsList>

        <TabsContent value="projects">
          <div className="mb-4 relative max-w-sm">
            <Search className="absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground" />
            <Input placeholder="Search projects…" value={search} onChange={(e) => setSearch(e.target.value)} className="pl-8" />
          </div>

          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
            {isLoading && <p className="text-sm text-muted-foreground">Loading…</p>}
            {filtered.map((p) => (
              <Card key={p.id} className="flex flex-col">
                <CardHeader className="flex-row items-start justify-between space-y-0">
                  <div className="space-y-1">
                    <CardTitle className="text-base">{p.name}</CardTitle>
                    <Badge className={cn("text-[10px]", STATUS_STYLES[p.status])}>{p.status}</Badge>
                  </div>
                  <div className="flex items-center gap-1">
                    <Button variant="ghost" size="iconSm" onClick={() => { setEditing(p); setDialogOpen(true) }}>
                      <KeyRound className="h-4 w-4" />
                    </Button>
                    <Button variant="ghost" size="iconSm" onClick={() => deleteProject.mutate(p.id)}>
                      <Trash2 className="h-4 w-4 text-destructive" />
                    </Button>
                  </div>
                </CardHeader>
                <CardContent className="flex-1 space-y-3">
                  {p.url && (
                    <a href={p.url} target="_blank" rel="noreferrer" className="flex items-center gap-1.5 text-sm text-primary hover:underline">
                      <Globe className="h-3.5 w-3.5" /> {p.url}
                    </a>
                  )}
                  {p.staging_url && (
                    <a href={p.staging_url} target="_blank" rel="noreferrer" className="flex items-center gap-1.5 text-sm text-primary hover:underline">
                      <ExternalLink className="h-3.5 w-3.5" /> {p.staging_url}
                    </a>
                  )}
                  {p.username && (
                    <div className="flex items-center gap-2 text-sm text-muted-foreground">
                      <span className="font-medium text-foreground">User:</span> {p.username}
                    </div>
                  )}
                  {p.password_enc && <SecretReveal projectId={p.id} />}
                  {p.notes && <p className="text-sm text-muted-foreground line-clamp-2">{p.notes}</p>}
                  <div className="pt-2 text-xs text-muted-foreground">Updated {timeAgo(p.updated_at)}</div>
                </CardContent>
              </Card>
            ))}
            {!isLoading && filtered.length === 0 && (
              <p className="col-span-full py-10 text-center text-sm text-muted-foreground">No projects yet.</p>
            )}
          </div>
        </TabsContent>

        <TabsContent value="github">
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2"><GitBranch className="h-5 w-5" /> GitHub Repositories</CardTitle>
              <CardDescription>
                {githubEnabled ? "Live from your GitHub proxy" : "Connect your GitHub proxy in Settings to see repos."}
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-1">
              {repos?.map((r) => (
                <a key={r.id} href={r.html_url} target="_blank" rel="noreferrer" className="flex items-center justify-between rounded-lg p-3 transition-colors hover:bg-accent">
                  <div className="flex items-center gap-3">
                    <FolderGit2 className="h-4 w-4 text-muted-foreground" />
                    <div>
                      <div className="text-sm font-medium">{r.full_name}</div>
                      <div className="text-xs text-muted-foreground line-clamp-1">{r.description ?? "No description"}</div>
                    </div>
                  </div>
                  <div className="flex items-center gap-2 text-xs text-muted-foreground">
                    <span>{timeAgo(r.updated_at)}</span>
                    <ExternalLink className="h-3.5 w-3.5" />
                  </div>
                </a>
              ))}
              {repos?.length === 0 && <p className="py-6 text-center text-sm text-muted-foreground">No repositories found.</p>}
              {!repos && githubEnabled && (
                <div className="flex items-center gap-2 py-6 text-sm text-muted-foreground"><Loader2 className="h-4 w-4 animate-spin" /> Loading repos…</div>
              )}
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="vercel">
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2"><Triangle className="h-5 w-5" /> Vercel Deployments</CardTitle>
              <CardDescription>
                {vercelEnabled ? "Latest deployments from your Vercel proxy" : "Connect your Vercel proxy in Settings to see deployments."}
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-1">
              {deployments?.map((d) => (
                <a key={d.uid} href={d.url.startsWith("http") ? d.url : `https://${d.url}`} target="_blank" rel="noreferrer" className="flex items-center justify-between rounded-lg p-3 transition-colors hover:bg-accent">
                  <div className="flex items-center gap-3">
                    <Triangle className={cn("h-4 w-4", d.state === "READY" ? "text-emerald-500" : d.state === "ERROR" ? "text-destructive" : "text-amber-500")} />
                    <div>
                      <div className="text-sm font-medium">{d.name}</div>
                      <div className="text-xs text-muted-foreground">Target: {d.target}</div>
                    </div>
                  </div>
                  <div className="flex items-center gap-2 text-xs">
                    <Badge variant={d.state === "READY" ? "default" : "outline"}>{d.state}</Badge>
                    <span className="text-muted-foreground">{new Date(d.created).toLocaleDateString()}</span>
                  </div>
                </a>
              ))}
              {deployments?.length === 0 && <p className="py-6 text-center text-sm text-muted-foreground">No deployments found.</p>}
              {!deployments && vercelEnabled && (
                <div className="flex items-center gap-2 py-6 text-sm text-muted-foreground"><Loader2 className="h-4 w-4 animate-spin" /> Loading deployments…</div>
              )}
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>

      <ProjectDialog
        open={dialogOpen}
        onOpenChange={setDialogOpen}
        project={editing}
        onSave={(values) => saveProject.mutate(values)}
        saving={saveProject.isPending}
      />
    </div>
  )
}

function SecretReveal({ projectId }: { projectId: string }) {
  const [revealed, setRevealed] = useState(false)
  const [secret, setSecret] = useState<string | null>(null)
  const [loading, setLoading] = useState(false)

  async function toggle() {
    if (revealed) {
      setRevealed(false)
      return
    }
    setLoading(true)
    try {
      const res = await fetch(`/api/projects/${projectId}/secret`)
      const json = await res.json()
      setSecret(json.secret)
      setRevealed(true)
    } catch {
      // ignore
    }
    setLoading(false)
  }

  return (
    <div className="flex items-center gap-2 text-sm">
      <KeyRound className="h-3.5 w-3.5 text-muted-foreground" />
      <span className="text-muted-foreground">Password:</span>
      {revealed ? (
        <>
          <code className="rounded bg-muted px-1.5 py-0.5 text-xs">{secret ?? "—"}</code>
          <button onClick={() => { navigator.clipboard?.writeText(secret ?? "") }} className="text-muted-foreground hover:text-foreground" title="Copy">
            <Copy className="h-3.5 w-3.5" />
          </button>
        </>
      ) : (
        <span className="text-xs text-muted-foreground">••••••••</span>
      )}
      <button onClick={toggle} className="text-muted-foreground hover:text-foreground" title={revealed ? "Hide" : "Reveal"}>
        {loading ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : revealed ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
      </button>
    </div>
  )
}

function ProjectDialog({
  open,
  onOpenChange,
  project,
  onSave,
  saving,
}: {
  open: boolean
  onOpenChange: (o: boolean) => void
  project: Project | null
  onSave: (values: { id?: string; name: string; url?: string; staging_url?: string; username?: string; password?: string; status: string; notes?: string }) => void
  saving: boolean
}) {
  const [name, setName] = useState(project?.name ?? "")
  const [url, setUrl] = useState(project?.url ?? "")
  const [stagingUrl, setStagingUrl] = useState(project?.staging_url ?? "")
  const [username, setUsername] = useState(project?.username ?? "")
  const [password, setPassword] = useState("")
  const [status, setStatus] = useState(project?.status ?? "active")
  const [notes, setNotes] = useState(project?.notes ?? "")

  // Reset when dialog opens with a different project.
  const key = project?.id ?? "new"
  const [lastKey, setLastKey] = useState(key)
  if (key !== lastKey) {
    setLastKey(key)
    setName(project?.name ?? "")
    setUrl(project?.url ?? "")
    setStagingUrl(project?.staging_url ?? "")
    setUsername(project?.username ?? "")
    setPassword("")
    setStatus(project?.status ?? "active")
    setNotes(project?.notes ?? "")
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>{project ? "Edit project" : "New project"}</DialogTitle>
          <DialogDescription>Leave password blank to keep the existing one.</DialogDescription>
        </DialogHeader>
        <div className="space-y-4">
          <div className="space-y-2">
            <Label>Name</Label>
            <Input value={name} onChange={(e) => setName(e.target.value)} placeholder="My app" />
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-2">
              <Label>Production URL</Label>
              <Input value={url} onChange={(e) => setUrl(e.target.value)} placeholder="https://app.example.com" />
            </div>
            <div className="space-y-2">
              <Label>Staging URL</Label>
              <Input value={stagingUrl} onChange={(e) => setStagingUrl(e.target.value)} placeholder="https://staging.example.com" />
            </div>
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-2">
              <Label>Username</Label>
              <Input value={username} onChange={(e) => setUsername(e.target.value)} placeholder="admin" />
            </div>
            <div className="space-y-2">
              <Label>Password {project?.password_enc ? "(leave blank to keep)" : ""}</Label>
              <Input type="password" value={password} onChange={(e) => setPassword(e.target.value)} placeholder="••••••••" />
            </div>
          </div>
          <div className="space-y-2">
            <Label>Status</Label>
            <Select value={status} onValueChange={(v) => setStatus(v as typeof status)}>
              <SelectTrigger><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="active">Active</SelectItem>
                <SelectItem value="staging">Staging</SelectItem>
                <SelectItem value="dev">Dev</SelectItem>
                <SelectItem value="archived">Archived</SelectItem>
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-2">
            <Label>Notes</Label>
            <Textarea value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="Deployment details, env vars, gotchas…" />
          </div>
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>Cancel</Button>
          <Button
            onClick={() =>
              onSave({ id: project?.id, name, url, staging_url: stagingUrl, username, password, status, notes })
            }
            disabled={saving || !name.trim()}
          >
            {saving && <Loader2 className="h-4 w-4 animate-spin" />} Save
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
