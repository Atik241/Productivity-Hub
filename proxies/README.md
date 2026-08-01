# Proxy Workers

Each folder is an independent Cloudflare Worker. They hold your **provider credentials as Worker secrets** so your main app and database never see them.

## Deployment (per worker)

```bash
cd proxies/<name>
npm init -y
npm i -D wrangler
npx wrangler login
npx wrangler deploy
```

### slack

Holds your Slack **session cookie**. Because you don't own the workspace, this is the only reliable way to act as your user.

1. Log into Slack in Chrome.
2. DevTools → Network → click any request to `slack.com/api`.
3. Copy the full `Cookie` header value.
4. `npx wrangler secret put SLACK_COOKIE`

Also set: `APP_WEBHOOK_URL` (your `/api/webhooks/slack`), `WEBHOOK_SECRET`, `APP_USER_ID` (your Supabase user id from `auth.users`), `SLACK_USER_ID` (your Slack member id), `ACTIVE_CHANNELS` (comma-separated channel ids to poll).

The worker polls `conversations.history` every 15s (cron) and pushes new messages to your webhook → realtime UI.

### google

Holds your **Google session cookie** (works for Gmail and Drive) plus an optional `GOOGLE_TOKEN` (OAuth access token) for Calendar/Docs APIs.

Extract the cookie the same way as Slack from `mail.google.com`.

- `npx wrangler secret put GOOGLE_COOKIE`
- `npx wrangler secret put GOOGLE_TOKEN` (optional)
- Set `APP_WEBHOOK_URL`, `WEBHOOK_SECRET`, `APP_USER_ID`

Calendar push: set up a Google Calendar push channel pointing at `https://<worker>/calendar/push` (the worker forwards to your webhook). Renew it weekly with a scheduled cron (see worker source).

### github

Holds a fine-grained **personal access token** (repo read scope).

- `npx wrangler secret put GITHUB_TOKEN`

### vercel

Holds a **Vercel access token** (read scope).

- `npx wrangler secret put VERCEL_TOKEN`

## Secrets recap

| Worker  | Secrets required                                                        |
| ------- | ----------------------------------------------------------------------- |
| slack   | `SLACK_COOKIE`, `APP_WEBHOOK_URL`, `WEBHOOK_SECRET`, `APP_USER_ID`, `SLACK_USER_ID`, `ACTIVE_CHANNELS` |
| google  | `GOOGLE_COOKIE`, `GOOGLE_TOKEN` (opt), `APP_WEBHOOK_URL`, `WEBHOOK_SECRET`, `APP_USER_ID` |
| github  | `GITHUB_TOKEN`                                                          |
| vercel  | `VERCEL_TOKEN`                                                          |

## Worker endpoints used by the app

| App route                        | Worker endpoint                        |
| -------------------------------- | -------------------------------------- |
| `/api/proxy/slack/channels`      | `GET /channels`                        |
| `/api/proxy/slack/history`       | `GET /history?channel=`                |
| `/api/proxy/slack/post`          | `POST /post`                           |
| `/api/proxy/google/drive/list`   | `GET /drive/list?mime=`                |
| `/api/proxy/google/calendar/events` | `GET/POST /calendar/events`         |
| `/api/proxy/google/calendar/events/:id` | `PATCH/DELETE /calendar/events/:id` |
| `/api/proxy/google/gmail/:id`    | `PATCH /gmail/:id`                     |
| `/api/proxy/github/repos`        | `GET /repos`                           |
| `/api/proxy/vercel/deployments`  | `GET /deployments?project=`            |
