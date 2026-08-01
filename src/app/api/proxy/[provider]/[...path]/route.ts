import { NextResponse } from "next/server"
import { proxyFetch } from "@/lib/proxy"

/** GET /api/proxy/:provider/... — forwards to the configured proxy worker. */
export async function GET(
  _req: Request,
  { params }: { params: Promise<{ provider: string; path: string[] }> }
) {
  const { provider, path } = await params
  const joined = path.length ? `/${path.join("/")}` : "/"
  const url = new URL(_req.url)
  const query = url.search

  const res = await proxyFetch(provider, `${joined}${query}`, { method: "GET" })
  const body = await res.text()
  return new NextResponse(body, { status: res.status, headers: { "Content-Type": "application/json" } })
}

/** POST /api/proxy/:provider/... — forwards with a JSON body. */
export async function POST(
  req: Request,
  { params }: { params: Promise<{ provider: string; path: string[] }> }
) {
  const { provider, path } = await params
  const joined = path.length ? `/${path.join("/")}` : "/"
  const body = await req.text()

  const res = await proxyFetch(provider, joined, {
    method: "POST",
    body: body || undefined,
  })
  const text = await res.text()
  return new NextResponse(text, { status: res.status, headers: { "Content-Type": "application/json" } })
}

/** PATCH /api/proxy/:provider/... — forwards with a JSON body. */
export async function PATCH(
  req: Request,
  { params }: { params: Promise<{ provider: string; path: string[] }> }
) {
  const { provider, path } = await params
  const joined = path.length ? `/${path.join("/")}` : "/"
  const body = await req.text()

  const res = await proxyFetch(provider, joined, {
    method: "PATCH",
    body: body || undefined,
  })
  const text = await res.text()
  return new NextResponse(text, { status: res.status, headers: { "Content-Type": "application/json" } })
}

/** DELETE /api/proxy/:provider/... */
export async function DELETE(
  _req: Request,
  { params }: { params: Promise<{ provider: string; path: string[] }> }
) {
  const { provider, path } = await params
  const joined = path.length ? `/${path.join("/")}` : "/"

  const res = await proxyFetch(provider, joined, { method: "DELETE" })
  const text = await res.text()
  return new NextResponse(text, { status: res.status, headers: { "Content-Type": "application/json" } })
}
