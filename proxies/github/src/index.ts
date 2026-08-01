/**
 * GitHub proxy worker — holds a fine-grained personal access token as a secret.
 * Secrets (wrangler secret put): GITHUB_TOKEN
 * Routes:
 *   GET /repos?per_page=30
 *   GET /repos/:owner/:repo/issues?state=open
 *   GET /repos/:owner/:repo/commits?per_page=20
 *   GET /issues  (assigned to you, open)
 *   GET /health
 */
export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const url = new URL(request.url)
    const path = url.pathname
    const headers = {
      Authorization: `Bearer ${env.GITHUB_TOKEN}`,
      Accept: 'application/vnd.github+json',
      'X-GitHub-Api-Version': '2022-11-28',
      'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/150.0.0.0 Safari/537.36',
    }

    if (path === '/health') return new Response('ok')

    let apiPath: string
    if (path === '/repos') {
      apiPath = `/user/repos?sort=updated&per_page=${url.searchParams.get('per_page') ?? '30'}`
    } else if (path === '/issues') {
      apiPath = `/issues?filter=assigned&state=open&sort=updated`
    } else if (path.startsWith('/repos/')) {
      const rest = path.slice('/repos/'.length)
      if (rest.endsWith('/commits')) {
        const owner = rest.split('/')[0]
        const repo = rest.split('/')[1]
        apiPath = `/repos/${owner}/${repo}/commits?per_page=${url.searchParams.get('per_page') ?? '20'}`
      } else {
        apiPath = `/repos/${rest}/issues?state=open`
      }
    } else {
      return new Response('Not found', { status: 404 })
    }

    const res = await fetch(`https://api.github.com${apiPath}`, { headers })
    const body = await res.text()
    return new Response(body, { status: res.status, headers: { 'Content-Type': 'application/json' } })
  },
} satisfies ExportedHandler<Env>

interface Env {
  GITHUB_TOKEN: string
}
