# Hub — Personal Productivity

One browser app to manage everything: notes, projects (with encrypted credentials), Slack, Google (Gmail, Drive, Docs, Sheets, Slides, Calendar), GitHub, and Vercel — all realtime, no refresh, mobile responsive.

## Stack

- **Next.js 16** (App Router, TypeScript, Tailwind v4)
- **Supabase** (Postgres, Auth, Realtime) — free tier
- **Vercel** — hosting (free)
- **Cloudflare Workers** — personal proxy workers that hold your provider tokens (never stored in this app)

## Architecture

```
┌────────────┐   HTTPS + token   ┌──────────────┐   provider API   ┌──────────┐
│  Your app  │ ────────────────► │ Proxy Worker │ ───────────────► │ Slack /  │
│ (Vercel)   │ ◄──────────────── │ (Cloudflare) │ ◄─────────────── │ Google / │
└────────────┘      webhooks     └──────────────┘                  │ GitHub / │
        │  ▲                                                        │ Vercel  │
        │  │ Supabase Realtime (postgres_changes)                   └─────────┘
        ▼  │
   ┌────────────┐
   │  Supabase  │  Postgres + RLS + Realtime
   └────────────┘
```

Because you don't administer the Slack workspace and your Google account isn't a service account, the app never holds provider tokens. Each provider runs as a tiny Cloudflare Worker (in `proxies/`) that stores your session cookie / PAT as a **Worker secret** and exposes a narrow REST API. Workers can also push webhooks (Slack polling, Google Calendar push) to `/api/webhooks/*` which lands in Supabase and broadcasts to every open tab via Realtime.

## Setup

### 1. Supabase

1. Create a project at [supabase.com](https://supabase.com) (free tier).
2. Run the migration in `supabase/migrations/001_initial.sql` (SQL editor → paste → run).
3. Enable Google sign-in in **Authentication → Providers** if you want it.
4. Copy `.env.example` to `.env.local` and fill in:
   - `NEXT_PUBLIC_SUPABASE_URL` / `NEXT_PUBLIC_SUPABASE_ANON_KEY` — from project settings → API
   - `SUPABASE_SERVICE_ROLE_KEY` — from project settings → API (server-only)
   - `WEBHOOK_SECRET` — any long random string (shared with your workers)
   - `ENCRYPTION_KEY` — `openssl rand -base64 32`

### 2. Run

```bash
npm install
npm run dev
```

Open http://localhost:3000, sign in (or sign up via Google), and you're in.

### 3. Deploy proxy workers

Each folder under `proxies/` is its own Cloudflare Worker. The `proxies/README.md` explains how to capture the session cookies / tokens and set secrets.

```bash
cd proxies/slack
npx wrangler login
npx wrangler secret put SLACK_COOKIE
npx wrangler secret put APP_WEBHOOK_URL
npx wrangler secret put WEBHOOK_SECRET
npx wrangler secret put APP_USER_ID
npx wrangler deploy
```

Repeat for `google`, `github`, `vercel`.

### 4. Connect in the app

Settings → connect each service with its worker URL. Done — everything updates in realtime.

### 5. Deploy the app

Push to GitHub, import into Vercel, set the same env vars. Webhook routes need `WEBHOOK_SECRET` and the service-role key.

## Modules

- **Dashboard** — agenda, unread mail, Slack mentions, pinned notes, quick actions
- **Notes** — rich text (TipTap), tags, pin, color, trash, search, realtime autosave
- **Calendar** — month view, create/edit/delete events on Google Calendar, live sync via push
- **Slack** — channel list, live message stream, post messages, mention badges (cookie-based proxy)
- **Google** — Gmail inbox (read/unread), Drive / Docs / Sheets / Slides file lists
- **Projects** — dev/staging URLs + username/password vault (AES-256-GCM encrypted at rest), GitHub repos, Vercel deployments
- **Settings** — manage integration proxies

## Security notes

- Provider tokens live only in Cloudflare Worker secrets, never in this repo or Supabase.
- Project passwords are AES-256-GCM encrypted with `ENCRYPTION_KEY` before storage.
- All tables have Row Level Security scoped to `auth.uid()`.
- Webhook routes verify a shared secret.

## Out of scope

AI features, Slack workspace administration, real-time co-editing, native mobile apps.
