/**
 * Slack proxy worker — authenticates with your Slack web session token
 * (xoxc-...) from the browser's network tab, and exposes a narrow REST API
 * + background polling that pushes new messages to your app's webhook.
 *
 * Secrets (wrangler secret put):
 *   SLACK_TOKEN       — xoxc-... token from slack web request payload
 *   SLACK_HOST        — your workspace api host, e.g. inside0401.slack.com
 *   SLACK_TEAM_ID     — your team id, e.g. T01QTLAQW9E
 *   APP_WEBHOOK_URL   — https://yourapp.vercel.app/api/webhooks/slack
 *   WEBHOOK_SECRET    — shared secret for the webhook
 *   APP_USER_ID       — Supabase user id (webhook target user)
 *   SLACK_USER_ID     — your slack member id (for mention detection)
 *   ACTIVE_CHANNELS   — comma-separated channel ids to poll
 *
 * Routes:
 *   GET  /channels?types=public_channel,private_channel
 *   GET  /history?channel=CHANNEL_ID&limit=50
 *   GET  /mentions?limit=20
 *   POST /post            { channel, text }
 *   GET  /whoami
 */
export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const url = new URL(request.url)
    const path = url.pathname

    if (path === '/channels') return slackFetch(env, 'conversations.list', { types: url.searchParams.get('types') ?? 'public_channel,private_channel', limit: '200' })
    if (path === '/history') return slackFetch(env, 'conversations.history', { channel: url.searchParams.get('channel') ?? '', limit: url.searchParams.get('limit') ?? '50' })
    if (path === '/mentions') return slackFetch(env, 'search.messages', { query: 'from:me OR mentions:me', sort: 'timestamp', count: url.searchParams.get('limit') ?? '20' })
    if (path === '/whoami') return slackFetch(env, 'auth.test', {})
    if (path === '/post' && request.method === 'POST') {
      const body = await request.json() as { channel: string; text: string }
      return slackFetch(env, 'chat.postMessage', { channel: body.channel, text: body.text })
    }
    if (path === '/health') return new Response('ok')

    return new Response('Not found', { status: 404 })
  },

  async scheduled(_event: ScheduledEvent, env: Env, ctx: ExecutionContext): Promise<void> {
    // Poll recent messages for the user's active channels and push diffs.
    ctx.waitUntil(pollSlack(env))
  },
} satisfies ExportedHandler<Env>

interface Env {
  SLACK_TOKEN: string
  SLACK_HOST: string
  SLACK_TEAM_ID: string
  SLACK_COOKIE: string
  APP_WEBHOOK_URL: string
  WEBHOOK_SECRET: string
  APP_USER_ID: string
  SLACK_USER_ID: string
  ACTIVE_CHANNELS: string
}

function slackUrl(env: Env, method: string): string {
  // Match the browser: call your workspace host with slack_route + x_id-ish params.
  const base = `https://${env.SLACK_HOST}/api/${method}`
  const q = new URLSearchParams({
    slack_route: env.SLACK_TEAM_ID,
    _x_app_name: 'client',
    fp: '71',
    _x_num_retries: '0',
  })
  return `${base}?${q.toString()}`
}

async function slackFetch(env: Env, method: string, params: Record<string, string>) {
  // Browser sends token in the POST body (form-encoded). GET endpoints here
  // are rare; we still POST everything like the web client does.
  const body = new URLSearchParams()
  body.set('token', env.SLACK_TOKEN)
  for (const [k, v] of Object.entries(params)) if (v) body.set(k, v)

  try {
    const res = await fetch(slackUrl(env, method), {
      method: 'POST',
      headers: {
        'Content-Type': 'application/x-www-form-urlencoded',
        'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/150.0.0.0 Safari/537.36',
        'Origin': 'https://app.slack.com',
        'Referer': `https://app.slack.com/client/${env.SLACK_TEAM_ID}/`,
        'Accept': 'application/json, text/javascript, */*; q=0.01',
        'sec-fetch-dest': 'empty',
        'sec-fetch-mode': 'cors',
        'sec-fetch-site': 'same-site',
        ...(env.SLACK_COOKIE ? { Cookie: env.SLACK_COOKIE } : {}),
      },
      body: body.toString(),
    })
    const text = await res.text()
    try {
      const json = JSON.parse(text) as { ok: boolean; error?: string; [key: string]: unknown }
      if (!json.ok) return Response.json({ error: json.error ?? 'slack error', raw: text.slice(0, 300) }, { status: 502 })
      return Response.json(json)
    } catch {
      return Response.json({ error: 'slack returned non-json', status: res.status, raw: text.slice(0, 300) }, { status: 502 })
    }
  } catch (err) {
    return Response.json({ error: 'fetch failed', detail: String(err) }, { status: 502 })
  }
}

async function pollSlack(env: Env) {
  const channels = (env.ACTIVE_CHANNELS ?? '').split(',').filter(Boolean)
  if (!channels.length || !env.APP_WEBHOOK_URL) return

  const kv = caches.default
  const cutoff = Date.now() / 1000 - 300 // 5 min lookback, dedupe by ts

  for (const channel of channels) {
    try {
      const body = new URLSearchParams()
      body.set('token', env.SLACK_TOKEN)
      body.set('channel', channel)
      body.set('limit', '20')
      const res = await fetch(slackUrl(env, 'conversations.history'), {
        method: 'POST',
        headers: {
          'Content-Type': 'application/x-www-form-urlencoded',
          ...(env.SLACK_COOKIE ? { Cookie: env.SLACK_COOKIE } : {}),
        },
        body: body.toString(),
      })
      const json = await res.json() as { ok: boolean; messages?: Array<{ ts: string; text?: string; user?: string; permalink?: string }> }
      if (!json.ok || !json.messages) continue

      for (const msg of json.messages.reverse()) {
        if (parseFloat(msg.ts) < cutoff) continue
        const cacheKey = `slack:${channel}:${msg.ts}`
        if (await kv.match(cacheKey)) continue
        await kv.put(cacheKey, '1', { ttl: 600 })

        await fetch(env.APP_WEBHOOK_URL, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', 'x-webhook-secret': env.WEBHOOK_SECRET },
          body: JSON.stringify({
            user_id: env.APP_USER_ID,
            type: 'message',
            message: {
              channel_id: channel,
              ts: msg.ts,
              sender: msg.user ?? null,
              text: msg.text ?? '',
              permalink: msg.permalink ?? null,
              is_mention: (msg.text ?? '').includes(`<@${env.SLACK_USER_ID}>`),
            },
          }),
        })
      }
    } catch {
      // transient; next poll retries
    }
  }
}
