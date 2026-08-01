/**
 * Google proxy worker — holds your Google session cookie (from browser devtools)
 * as a secret and exposes narrow REST endpoints for Gmail, Drive, Docs, Sheets,
 * Slides and Calendar, plus Calendar push webhook handling.
 *
 * Secrets (wrangler secret put):
 *   GOOGLE_COOKIE      — full Google session cookie header value
 *   APP_WEBHOOK_URL    — https://yourapp.vercel.app/api/webhooks/google
 *   WEBHOOK_SECRET     — shared secret for the webhook
 *   APP_USER_ID        — Supabase user id
 *   GOOGLE_USER_EMAIL  — your google account email (for push channel target)
 *
 * Routes:
 *   GET  /gmail/inbox?max=30&query=
 *   PATCH /gmail/:id   { read: true }
 *   GET  /drive/list?mime=docs|sheets|slides|drive
 *   GET  /docs/list
 *   GET  /calendar/events?from=ISO&to=ISO
 *   POST /calendar/events            { summary, description, start, end, location }
 *   PATCH /calendar/events/:id       (same shape)
 *   DELETE /calendar/events/:id
 *   POST /calendar/push              (Google push channel callback)
 *   GET  /health
 */
export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const url = new URL(request.url)
    const path = url.pathname
    const headers = { Cookie: env.GOOGLE_COOKIE }

    if (path === '/health') return new Response('ok')

    if (path === '/gmail/inbox') {
      const q = url.searchParams.get('query') ?? ''
      const max = url.searchParams.get('max') ?? '30'
      const res = await fetch(`https://mail.google.com/sync/u/0/i/rpc?rt=j`, {
        headers,
        method: 'POST',
        body: JSON.stringify([['getThreadList', [], { query: `${q} in:inbox`, labelIds: ['INBOX'], maxResults: Number(max) }]]),
      })
      return proxyJson(res)
    }

    if (path.startsWith('/gmail/') && request.method === 'PATCH') {
      const id = path.split('/')[2]
      const body = await request.json() as { read?: boolean }
      const res = await fetch(`https://mail.google.com/sync/u/0/i/rpc?rt=j`, {
        headers,
        method: 'POST',
        body: JSON.stringify([['modifyMessage', [], { id, addLabelIds: body.read ? [] : ['UNREAD'], removeLabelIds: body.read ? ['UNREAD'] : [] }]]),
      })
      return proxyJson(res)
    }

    if (path === '/drive/list' || path === '/docs/list') {
      const mime = url.searchParams.get('mime') ?? ''
      const q = url.searchParams.get('query') ?? ''
      const mimeFilter = mime ? ` mimeType contains 'application/vnd.google-apps.${mime}'` : ''
      const query = `trashed=false${mimeFilter}${q ? ` and name contains '${q}'` : ''}`
      const res = await fetch(`https://www.googleapis.com/drive/v3/files?q=${encodeURIComponent(query)}&pageSize=100&fields=files(id,name,mimeType,size,modifiedTime,webViewLink,parents)&supportsAllDrives=true`, {
        headers: { Authorization: `Bearer ${env.GOOGLE_TOKEN ?? ''}` },
      })
      if (res.status === 401 && env.GOOGLE_TOKEN) {
        // token path needs refresh; caller re-syncs
      }
      return proxyJson(res)
    }

    if (path === '/calendar/events') {
      const from = url.searchParams.get('from') ?? ''
      const to = url.searchParams.get('to') ?? ''
      const timeMin = from ? `&timeMin=${encodeURIComponent(from)}` : ''
      const timeMax = to ? `&timeMax=${encodeURIComponent(to)}` : ''
      const res = await fetch(`https://www.googleapis.com/calendar/v3/calendars/primary/events?maxResults=250&singleEvents=true&orderBy=startTime${timeMin}${timeMax}`, {
        headers: { Authorization: `Bearer ${env.GOOGLE_TOKEN ?? ''}` },
      })
      return proxyJson(res)
    }

    if (path === '/calendar/events' && request.method === 'POST') {
      const body = await request.json() as Record<string, unknown>
      const res = await fetch('https://www.googleapis.com/calendar/v3/calendars/primary/events', {
        method: 'POST',
        headers: { Authorization: `Bearer ${env.GOOGLE_TOKEN ?? ''}`, 'Content-Type': 'application/json' },
        body: JSON.stringify(convertEvent(body)),
      })
      return proxyJson(res)
    }

    if (path.startsWith('/calendar/events/') && request.method === 'PATCH') {
      const id = path.split('/')[3]
      const body = await request.json() as Record<string, unknown>
      const res = await fetch(`https://www.googleapis.com/calendar/v3/calendars/primary/events/${id}`, {
        method: 'PATCH',
        headers: { Authorization: `Bearer ${env.GOOGLE_TOKEN ?? ''}`, 'Content-Type': 'application/json' },
        body: JSON.stringify(convertEvent(body)),
      })
      return proxyJson(res)
    }

    if (path.startsWith('/calendar/events/') && request.method === 'DELETE') {
      const id = path.split('/')[3]
      const res = await fetch(`https://www.googleapis.com/calendar/v3/calendars/primary/events/${id}`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${env.GOOGLE_TOKEN ?? ''}` },
      })
      return new Response(res.ok ? '{}' : await res.text(), { status: res.ok ? 200 : res.status })
    }

    if (path === '/calendar/push' && request.method === 'POST') {
      // Google push notification: forward to app webhook for realtime upsert.
      const body = await request.text()
      await fetch(env.APP_WEBHOOK_URL, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'x-webhook-secret': env.WEBHOOK_SECRET },
        body: JSON.stringify({ user_id: env.APP_USER_ID, type: 'calendar_push', payload: body ? JSON.parse(body) : {} }),
      })
      return new Response('{}', { status: 200 })
    }

    return new Response('Not found', { status: 404 })
  },
} satisfies ExportedHandler<Env>

interface Env {
  GOOGLE_COOKIE: string
  GOOGLE_TOKEN?: string
  APP_WEBHOOK_URL: string
  WEBHOOK_SECRET: string
  APP_USER_ID: string
}

function convertEvent(body: Record<string, unknown>) {
  return {
    summary: body.summary,
    description: body.description ?? undefined,
    location: body.location ?? undefined,
    start: { dateTime: body.start, timeZone: Intl.DateTimeFormat().resolvedOptions().timeZone },
    end: { dateTime: body.end, timeZone: Intl.DateTimeFormat().resolvedOptions().timeZone },
  }
}

async function proxyJson(res: Response) {
  const text = await res.text()
  try {
    return new Response(text, { status: res.status, headers: { 'Content-Type': 'application/json' } })
  } catch {
    return new Response(text, { status: res.status })
  }
}
