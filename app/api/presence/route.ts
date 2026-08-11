import { NextResponse } from 'next/server'
import { z } from 'zod'
import { PING_INTERVAL_MS, leave, touch } from '@/lib/presence'

export const dynamic = 'force-dynamic'
export const runtime = 'nodejs'

const idSchema = z.string().uuid()

/**
 * Presence ping. The client calls this every PING_INTERVAL_MS with a per-tab id
 * and gets back the current listener count.
 *
 * Polling rather than SSE: a stream held open for minutes is fine on a single
 * Node process and impossible on serverless, where the function is killed at its
 * timeout and the client reconnects in a loop anyway.
 */
export async function GET(request: Request) {
  const id = new URL(request.url).searchParams.get('id')
  const parsed = idSchema.safeParse(id)
  if (!parsed.success) {
    return NextResponse.json({ error: 'invalid id' }, { status: 400 })
  }

  const count = await touch(parsed.data)

  return NextResponse.json(
    { count, nextPingMs: PING_INTERVAL_MS },
    { headers: { 'Cache-Control': 'no-store' } },
  )
}

/** Sent via sendBeacon on pagehide so the count drops promptly on close. */
export async function DELETE(request: Request) {
  const id = new URL(request.url).searchParams.get('id')
  const parsed = idSchema.safeParse(id)
  if (!parsed.success) {
    return NextResponse.json({ error: 'invalid id' }, { status: 400 })
  }

  await leave(parsed.data)
  return NextResponse.json({ ok: true })
}
