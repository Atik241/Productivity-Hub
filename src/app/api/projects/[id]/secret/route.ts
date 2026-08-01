import { NextResponse } from "next/server"
import { createClient } from "@/lib/supabase/server"
import { encrypt, decrypt } from "@/lib/encryption"

/**
 * GET /api/projects/:id/secret — decrypts a stored credential for the current user.
 * POST /api/projects/:id/secret — stores/updates an encrypted credential.
 */
export async function GET(
  _req: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user) return NextResponse.json({ error: "unauthorized" }, { status: 401 })

  const { data, error } = await supabase
    .from("projects")
    .select("password_enc")
    .eq("id", id)
    .eq("user_id", user.id)
    .maybeSingle()
  if (error) return NextResponse.json({ error: error.message }, { status: 500 })
  if (!data?.password_enc) return NextResponse.json({ secret: null })

  try {
    return NextResponse.json({ secret: decrypt(data.password_enc) })
  } catch {
    return NextResponse.json({ error: "decryption failed" }, { status: 500 })
  }
}

export async function POST(
  req: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user) return NextResponse.json({ error: "unauthorized" }, { status: 401 })

  const body = (await req.json()) as { secret?: string }
  if (typeof body.secret !== "string") {
    return NextResponse.json({ error: "secret required" }, { status: 400 })
  }

  const { error } = await supabase
    .from("projects")
    .update({ password_enc: encrypt(body.secret) })
    .eq("id", id)
    .eq("user_id", user.id)
  if (error) return NextResponse.json({ error: error.message }, { status: 500 })
  return NextResponse.json({ ok: true })
}
