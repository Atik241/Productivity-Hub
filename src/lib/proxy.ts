import { createClient } from '@/lib/supabase/server'
import { decrypt, isEncrypted } from '@/lib/encryption'

/**
 * Resolves an enabled integration for the current user and returns its
 * proxy base_url plus a decrypted bearer token (if stored).
 */
export async function getIntegration(provider: string) {
  const supabase = await createClient()
  const { data, error } = await supabase
    .from('integrations')
    .select('id, name, base_url, token_enc, enabled')
    .eq('provider', provider)
    .eq('enabled', true)
    .maybeSingle()

  if (error || !data) return null

  let token: string | null = null
  if (data.token_enc && isEncrypted(data.token_enc)) {
    try {
      token = decrypt(data.token_enc)
    } catch {
      token = null
    }
  }

  return {
    id: data.id,
    name: data.name,
    baseUrl: data.base_url.replace(/\/+$/, ''),
    token,
  }
}

/** Server-side forwarding to a proxy worker (auth handled on this server). */
export async function proxyFetch(
  provider: string,
  path: string,
  init?: RequestInit
): Promise<Response> {
  const integration = await getIntegration(provider)
  if (!integration) return Response.json({ error: `${provider} integration not configured` }, { status: 400 })

  const headers = new Headers(init?.headers)
  headers.set('Content-Type', 'application/json')
  if (integration.token) headers.set('Authorization', `Bearer ${integration.token}`)

  try {
    return await fetch(`${integration.baseUrl}${path}`, { ...init, headers })
  } catch {
    return Response.json({ error: `${provider} proxy unreachable` }, { status: 502 })
  }
}
