"use client"

import { useState } from "react"
import { useMutation, useQueryClient } from "@tanstack/react-query"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Switch } from "@/components/ui/switch"
import { Badge } from "@/components/ui/badge"
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from "@/components/ui/dialog"
import { toast } from "sonner"
import { MessageSquare, Mail, GitBranch, Triangle, Plus, Loader2, Pencil, Trash2 } from "lucide-react"
import { useRealtimeQuery } from "@/lib/realtime"

const PROVIDERS = [
  { id: "slack", label: "Slack", icon: MessageSquare, desc: "Channels, messages, mentions" },
  { id: "google", label: "Google", icon: Mail, desc: "Gmail, Drive, Docs, Sheets, Slides, Calendar" },
  { id: "github", label: "GitHub", icon: GitBranch, desc: "Repositories, issues, commits" },
  { id: "vercel", label: "Vercel", icon: Triangle, desc: "Projects, deployments" },
] as const

type IntegrationRow = { id: string; provider: string; name: string; base_url: string; enabled: boolean; last_sync_at: string | null }

export default function SettingsPage() {
  const [editing, setEditing] = useState<IntegrationRow | null>(null)
  const [dialogOpen, setDialogOpen] = useState(false)
  const queryClient = useQueryClient()

  const { data: integrations, isLoading } = useRealtimeQuery<IntegrationRow>("integrations", {
    queryKey: ["realtime", "integrations"],
  })

  const saveIntegration = useMutation({
    mutationFn: async (values: { id?: string; provider: string; name: string; base_url: string; token?: string; enabled?: boolean }) => {
      const res = await fetch("/api/integrations", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(values),
      })
      const json = await res.json()
      if (!res.ok) throw new Error(json.error ?? "Failed to save")
      return json.integration
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["realtime", "integrations"] })
      setDialogOpen(false)
      setEditing(null)
      toast.success("Integration saved")
    },
    onError: (e: Error) => toast.error(e.message),
  })

  const toggleEnabled = useMutation({
    mutationFn: async ({ id, enabled }: { id: string; enabled: boolean }) => {
      const res = await fetch("/api/integrations", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id, enabled }),
      })
      if (!res.ok) throw new Error("Failed to update")
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["realtime", "integrations"] }),
    onError: (e: Error) => toast.error(e.message),
  })

  const deleteIntegration = useMutation({
    mutationFn: async (id: string) => {
      const { error } = await (await import("@/lib/supabase/client")).createClient().from("integrations").delete().eq("id", id)
      if (error) throw error
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["realtime", "integrations"] })
      toast.success("Integration removed")
    },
    onError: (e: Error) => toast.error(e.message),
  })

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight">Settings</h1>
        <p className="text-sm text-muted-foreground">Connect your services through personal proxy workers.</p>
      </div>

      <div className="grid gap-4 md:grid-cols-2">
        {PROVIDERS.map((p) => {
          const integration = integrations?.find((i) => i.provider === p.id)
          return (
            <Card key={p.id}>
              <CardHeader className="flex-row items-start justify-between space-y-0">
                <div className="flex items-start gap-3">
                  <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary">
                    <p.icon className="h-5 w-5" />
                  </div>
                  <div>
                    <CardTitle className="flex items-center gap-2 text-base">
                      {p.label}
                      {integration && (
                        <Badge variant={integration.enabled ? "default" : "outline"}>
                          {integration.enabled ? "Connected" : "Disabled"}
                        </Badge>
                      )}
                    </CardTitle>
                    <CardDescription>{p.desc}</CardDescription>
                  </div>
                </div>
              </CardHeader>
              <CardContent>
                {integration ? (
                  <div className="space-y-3">
                    <div className="truncate rounded-md bg-muted px-3 py-2 font-mono text-xs text-muted-foreground">
                      {integration.base_url}
                    </div>
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-1.5 text-xs text-muted-foreground">
                        <Switch
                          checked={integration.enabled}
                          onCheckedChange={(enabled) => toggleEnabled.mutate({ id: integration.id, enabled })}
                        />
                        Enabled
                      </div>
                      <div className="flex gap-1">
                        <Button variant="ghost" size="iconSm" onClick={() => { setEditing(integration); setDialogOpen(true) }}>
                          <Pencil className="h-4 w-4" />
                        </Button>
                        <Button variant="ghost" size="iconSm" onClick={() => deleteIntegration.mutate(integration.id)}>
                          <Trash2 className="h-4 w-4 text-destructive" />
                        </Button>
                      </div>
                    </div>
                    {integration.last_sync_at && (
                      <p className="text-xs text-muted-foreground">
                        Last sync: {new Date(integration.last_sync_at).toLocaleString()}
                      </p>
                    )}
                  </div>
                ) : (
                  <Button variant="outline" size="sm" onClick={() => { setEditing(null); setDialogOpen(true) }}>
                    <Plus className="h-4 w-4" /> Connect {p.label}
                  </Button>
                )}
              </CardContent>
            </Card>
          )
        })}
      </div>

      {isLoading && <p className="text-sm text-muted-foreground">Loading…</p>}

      <Card>
        <CardHeader>
          <CardTitle className="text-base">How proxies work</CardTitle>
          <CardDescription className="space-y-2">
            <p>
              Each service runs as a Cloudflare Worker that holds your token/cookie as a secret and exposes a
              narrow API. Your app talks to the worker; the worker talks to Slack/Google/GitHub/Vercel.
            </p>
            <p>
              Deploy the workers in <code className="rounded bg-muted px-1 py-0.5 text-xs">proxies/</code> with{" "}
              <code className="rounded bg-muted px-1 py-0.5 text-xs">wrangler deploy</code>, then paste each
              worker&apos;s URL here.
            </p>
          </CardDescription>
        </CardHeader>
      </Card>

      <IntegrationDialog
        open={dialogOpen}
        onOpenChange={setDialogOpen}
        integration={editing}
        onSave={(values) => saveIntegration.mutate(values)}
        saving={saveIntegration.isPending}
      />
    </div>
  )
}

function IntegrationDialog({
  open,
  onOpenChange,
  integration,
  onSave,
  saving,
}: {
  open: boolean
  onOpenChange: (o: boolean) => void
  integration: IntegrationRow | null
  onSave: (values: { id?: string; provider: string; name: string; base_url: string; token?: string; enabled?: boolean }) => void
  saving: boolean
}) {
  const [provider, setProvider] = useState(integration?.provider ?? "slack")
  const [name, setName] = useState(integration?.name ?? "")
  const [baseUrl, setBaseUrl] = useState(integration?.base_url ?? "")
  const [token, setToken] = useState("")

  const key = integration?.id ?? "new"
  const [lastKey, setLastKey] = useState(key)
  if (key !== lastKey) {
    setLastKey(key)
    setProvider(integration?.provider ?? "slack")
    setName(integration?.name ?? "")
    setBaseUrl(integration?.base_url ?? "")
    setToken("")
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>{integration ? "Edit integration" : "Connect integration"}</DialogTitle>
          <DialogDescription>
            Token is optional — most proxies authenticate via their own secrets. Leave blank to keep the existing one.
          </DialogDescription>
        </DialogHeader>
        <div className="space-y-4">
          <div className="space-y-2">
            <Label>Provider</Label>
            <select
              value={provider}
              onChange={(e) => setProvider(e.target.value)}
              className="flex h-9 w-full rounded-md border border-input bg-transparent px-3 py-1 text-sm focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
            >
              {PROVIDERS.map((p) => <option key={p.id} value={p.id}>{p.label}</option>)}
            </select>
          </div>
          <div className="space-y-2">
            <Label>Name</Label>
            <Input value={name} onChange={(e) => setName(e.target.value)} placeholder="My Slack proxy" />
          </div>
          <div className="space-y-2">
            <Label>Proxy base URL</Label>
            <Input value={baseUrl} onChange={(e) => setBaseUrl(e.target.value)} placeholder="https://hub-slack-proxy.username.workers.dev" />
          </div>
          <div className="space-y-2">
            <Label>Token (optional)</Label>
            <Input type="password" value={token} onChange={(e) => setToken(e.target.value)} placeholder="Stored encrypted" />
          </div>
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>Cancel</Button>
          <Button
            onClick={() => onSave({ id: integration?.id, provider, name, base_url: baseUrl, token: token || undefined, enabled: integration?.enabled ?? true })}
            disabled={saving || !baseUrl.trim()}
          >
            {saving && <Loader2 className="h-4 w-4 animate-spin" />} Save
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
