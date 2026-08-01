/**
 * Vercel proxy worker — holds a Vercel access token as a secret.
 * Secrets (wrangler secret put): VERCEL_TOKEN
 * Routes:
 *   GET /projects
 *   GET /deployments?project=PROJECT_ID&limit=20
 *   GET /health
 */
export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const url = new URL(request.url)
    const path = url.pathname
    const headers = { Authorization: `Bearer ${env.VERCEL_TOKEN}` }

    if (path === '/health') return new Response('ok')

    let apiPath: string
    if (path === '/projects') {
      apiPath = `/v9/projects?limit=100`
    } else if (path === '/deployments') {
      const project = url.searchParams.get('project')
      const limit = url.searchParams.get('limit') ?? '20'
      apiPath = project ? `/v6/deployments?projectId=${project}&limit=${limit}` : `/v6/deployments?limit=${limit}`
    } else {
      return new Response('Not found', { status: 404 })
    }

    const res = await fetch(`https://api.vercel.com${apiPath}`, { headers })
    const body = await res.text()
    return new Response(body, { status: res.status, headers: { 'Content-Type': 'application/json' } })
  },
} satisfies ExportedHandler<Env>

interface Env {
  VERCEL_TOKEN: string
}
