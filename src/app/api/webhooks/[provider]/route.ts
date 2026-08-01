import { NextResponse } from 'next/server'
import { createServiceClient } from '@/lib/supabase/service'
import type { Json } from '@/lib/database.types'

export const runtime = 'nodejs'

/**
 * Single webhook endpoint for all proxy workers.
 * Verifies the shared secret, then upserts provider data into Supabase,
 * which triggers realtime broadcasts to the live UI.
 */
export async function POST(
  req: Request,
  { params }: { params: Promise<{ provider: string }> }
) {
  const { provider } = await params

  if (req.headers.get('x-webhook-secret') !== process.env.WEBHOOK_SECRET) {
    return NextResponse.json({ error: 'unauthorized' }, { status: 401 })
  }

  let payload: Record<string, unknown>
  try {
    payload = (await req.json()) as Record<string, unknown>
  } catch {
    return NextResponse.json({ error: 'invalid json' }, { status: 400 })
  }

  const userId = payload.user_id
  if (!userId || typeof userId !== 'string') {
    return NextResponse.json({ error: 'missing user_id' }, { status: 400 })
  }

  const supabase = createServiceClient()

  switch (provider) {
    case 'slack': {
      const m = payload.message as Record<string, unknown> | undefined
      if (!m) return NextResponse.json({ error: 'missing message' }, { status: 400 })
      const { error } = await supabase.from('slack_messages').upsert({
        user_id: userId,
        channel_id: m.channel_id as string,
        channel_name: (m.channel_name as string) ?? null,
        sender: (m.sender as string) ?? null,
        text: (m.text as string) ?? '',
        ts: m.ts as string,
        permalink: (m.permalink as string) ?? null,
        is_mention: Boolean(m.is_mention),
        received_at: new Date().toISOString(),
      }, { onConflict: 'user_id,channel_id,ts', ignoreDuplicates: true })
      if (error) return NextResponse.json({ error: error.message }, { status: 500 })
      return NextResponse.json({ ok: true })
    }

    case 'google': {
      if (payload.type === 'calendar_push') {
        // Push notification — instruct proxy to re-fetch events.
        return NextResponse.json({ ok: true, action: 'resync' })
      }
      if (payload.type === 'events') {
        const events = payload.events as Array<Record<string, unknown>>
        if (!Array.isArray(events)) return NextResponse.json({ error: 'missing events' }, { status: 400 })
        for (const e of events) {
          const { error } = await supabase.from('google_events').upsert({
            user_id: userId,
            event_id: e.id as string,
            calendar_id: (e.calendar_id as string) ?? 'primary',
            summary: (e.summary as string) ?? '',
            description: (e.description as string) ?? null,
            start_at: (e.start as string) ?? null,
            end_at: (e.end as string) ?? null,
            location: (e.location as string) ?? null,
            html_link: (e.html_link as string) ?? null,
            raw: e as Json,
          }, { onConflict: 'user_id,calendar_id,event_id' })
          if (error) return NextResponse.json({ error: error.message }, { status: 500 })
        }
        return NextResponse.json({ ok: true })
      }
      if (payload.type === 'events_deleted') {
        const ids = payload.ids as string[]
        if (Array.isArray(ids)) {
          const { error } = await supabase.from('google_events').delete().eq('user_id', userId).in('event_id', ids)
          if (error) return NextResponse.json({ error: error.message }, { status: 500 })
        }
        return NextResponse.json({ ok: true })
      }
      if (payload.type === 'gmail') {
        const messages = payload.messages as Array<Record<string, unknown>>
        if (!Array.isArray(messages)) return NextResponse.json({ error: 'missing messages' }, { status: 400 })
        for (const m of messages) {
          const { error } = await supabase.from('gmail_messages').upsert({
            user_id: userId,
            message_id: m.id as string,
            thread_id: (m.thread_id as string) ?? null,
            from: (m.from as string) ?? null,
            to: (m.to as string) ?? null,
            subject: (m.subject as string) ?? '',
            snippet: (m.snippet as string) ?? null,
            body: (m.body as string) ?? null,
            labels: (m.labels as string[]) ?? [],
            is_read: Boolean(m.is_read),
            internal_date: (m.internal_date as string) ?? new Date().toISOString(),
          }, { onConflict: 'user_id,message_id' })
          if (error) return NextResponse.json({ error: error.message }, { status: 500 })
        }
        return NextResponse.json({ ok: true })
      }
      if (payload.type === 'gmail_read') {
        const { error } = await supabase
          .from('gmail_messages')
          .update({ is_read: true })
          .eq('user_id', userId)
          .eq('message_id', payload.message_id as string)
        if (error) return NextResponse.json({ error: error.message }, { status: 500 })
        return NextResponse.json({ ok: true })
      }
      if (payload.type === 'drive') {
        const files = payload.files as Array<Record<string, unknown>>
        if (!Array.isArray(files)) return NextResponse.json({ error: 'missing files' }, { status: 400 })
        for (const f of files) {
          const { error } = await supabase.from('drive_files').upsert({
            user_id: userId,
            file_id: f.id as string,
            name: (f.name as string) ?? '',
            mime_type: (f.mime_type as string) ?? null,
            size: (f.size as number) ?? null,
            modified_at: (f.modified_at as string) ?? null,
            web_view_link: (f.web_view_link as string) ?? null,
            parents: (f.parents as string[]) ?? [],
          }, { onConflict: 'user_id,file_id' })
          if (error) return NextResponse.json({ error: error.message }, { status: 500 })
        }
        return NextResponse.json({ ok: true })
      }
      return NextResponse.json({ error: 'unknown google payload type' }, { status: 400 })
    }

    case 'github':
    case 'vercel':
      // These are read-only pulls via the proxy; no push needed yet.
      return NextResponse.json({ ok: true })

    default:
      return NextResponse.json({ error: 'unknown provider' }, { status: 400 })
  }
}
