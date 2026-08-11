import { prisma } from './prisma'

/**
 * Listener presence, backed by one small table.
 *
 * The first version kept a Set of open SSE connections in module scope. That is
 * right for a single long-lived Node process and wrong everywhere else: on
 * serverless each invocation is its own instance, so the Set fragments and every
 * visitor is told they are alone. Long-lived streams also get cut at the
 * platform's function timeout.
 *
 * So: each tab pings with an anonymous id, and the count is "distinct ids seen
 * recently". Accurate across any number of instances, and the whole thing is two
 * queries.
 */

/** A tab is considered present for this long after its last ping. */
const PRESENT_FOR_MS = 45_000
/** How often the client re-pings. Must be comfortably under PRESENT_FOR_MS. */
export const PING_INTERVAL_MS = 20_000

export async function touch(id: string): Promise<number> {
  const now = new Date()
  const cutoff = new Date(now.getTime() - PRESENT_FOR_MS)

  const [, , count] = await prisma.$transaction([
    prisma.listener.upsert({
      where: { id },
      update: { seenAt: now },
      create: { id, seenAt: now },
    }),
    // Opportunistic sweep. At this scale a delete-on-write is cheaper than a
    // cron, and it keeps the table from growing without bound.
    prisma.listener.deleteMany({ where: { seenAt: { lt: cutoff } } }),
    prisma.listener.count({ where: { seenAt: { gte: cutoff } } }),
  ])

  return count
}

export async function leave(id: string): Promise<void> {
  await prisma.listener.deleteMany({ where: { id } })
}
