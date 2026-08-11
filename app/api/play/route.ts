import { NextResponse } from 'next/server'
import { z } from 'zod'
import { prisma } from '@/lib/prisma'
import { getOrCreateSessionId } from '@/lib/session'

export const dynamic = 'force-dynamic'
export const runtime = 'nodejs'

const bodySchema = z.object({
  episodeId: z.string().min(1).max(64),
  secondsHeard: z.number().int().min(0).max(24 * 60 * 60),
})

/**
 * Playback heartbeat, sent every 15s and once on pagehide.
 *
 * One PlayEvent per (episode, anonymous session): the row accumulates rather
 * than multiplying, so the interesting query — how far into a حكاية people get
 * before they bail — stays a single scan.
 */
export async function POST(request: Request) {
  let json: unknown
  try {
    json = await request.json()
  } catch {
    return NextResponse.json({ error: 'invalid json' }, { status: 400 })
  }

  const parsed = bodySchema.safeParse(json)
  if (!parsed.success) {
    return NextResponse.json({ error: 'invalid body' }, { status: 400 })
  }

  const { episodeId, secondsHeard } = parsed.data
  const sessionId = await getOrCreateSessionId()

  const episode = await prisma.episode.findUnique({
    where: { id: episodeId },
    select: { id: true, published: true },
  })
  if (!episode || !episode.published) {
    return NextResponse.json({ error: 'unknown episode' }, { status: 404 })
  }

  // Try the first-listen path optimistically. A 15s heartbeat and a pagehide
  // beacon can land together, so "check then create" would race into a unique
  // violation — let the constraint arbitrate instead.
  try {
    await prisma.$transaction([
      prisma.playEvent.create({ data: { episodeId, sessionId, secondsHeard } }),
      // playCount is "distinct sessions", so it increments exactly once per
      // session — here, on the row's creation, not on every heartbeat.
      prisma.episode.update({ where: { id: episodeId }, data: { playCount: { increment: 1 } } }),
    ])
    return NextResponse.json({ ok: true, secondsHeard })
  } catch (err) {
    if (!isUniqueViolation(err)) throw err
  }

  // Already listening. Monotonic: a late beacon carrying an earlier tick's total
  // must not walk the number backwards.
  const updated = await prisma.playEvent.updateMany({
    where: { episodeId, sessionId, secondsHeard: { lt: secondsHeard } },
    data: { secondsHeard },
  })

  return NextResponse.json({ ok: true, applied: updated.count > 0 })
}

function isUniqueViolation(err: unknown): boolean {
  return typeof err === 'object' && err !== null && (err as { code?: string }).code === 'P2002'
}
