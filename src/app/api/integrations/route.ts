import { NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'

/**
 * GET /api/integrations — returns enabled integrations (without tokens).
 * POST /api/integrations — saves/updates an integration (tokens encrypted server-side).
 */
export async function GET() {
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user) return NextResponse.json({ error: 'unauthorized' }, { status: 401 })

  const { data, error } = await supabase
    .from('integrations')
    .select('id, provider, name, base_url, enabled, last_sync_at, created_at, updated_at')
    .order('provider')
  if (error) return NextResponse.json({ error: error.message }, { status: 500 })
  return NextResponse.json({ integrations: data })
}

export async function POST(req: Request) {
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user) return NextResponse.json({ error: 'unauthorized' }, { status: 401 })

  const body = (await req.json()) as {
    id?: string
    provider: string
    name: string
    base_url: string
    token?: string
    enabled?: boolean
  }
  if (!body.provider || !body.base_url) {
    return NextResponse.json({ error: 'provider and base_url required' }, { status: 400 })
  }

  // Encrypt token if provided, keep existing if not.
  let tokenEnc: string | null | undefined = undefined
  if (body.token) {
    const { encrypt } = await import('@/lib/encryption')
    tokenEnc = encrypt(body.token)
  }

  const payload = {
    user_id: user.id,
    provider: body.provider,
    name: body.name || body.provider,
    base_url: body.base_url,
    enabled: body.enabled ?? true,
    ...(tokenEnc !== undefined ? { token_enc: tokenEnc } : {}),
  }

  if (body.id) {
    const { data, error } = await supabase.from('integrations').update(payload).eq('id', body.id).eq('user_id', user.id).select().single()
    if (error) return NextResponse.json({ error: error.message }, { status: 500 })
    return NextResponse.json({ integration: data })
  }

  const { data, error } = await supabase.from('integrations').upsert(payload, { onConflict: 'user_id,provider' }).select().single()
  if (error) return NextResponse.json({ error: error.message }, { status: 500 })
  return NextResponse.json({ integration: data })
}
