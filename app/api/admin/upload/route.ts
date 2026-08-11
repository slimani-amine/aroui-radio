import { NextResponse } from 'next/server'
import { z } from 'zod'
import { requireAdmin } from '@/lib/admin-guard'
import { audioKeyFor, presignUpload, r2Configured } from '@/lib/r2'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

const bodySchema = z.object({
  slug: z
    .string()
    .min(1)
    .max(80)
    .regex(/^[a-z0-9-]+$/, 'slug must be lowercase letters, digits and dashes'),
  filename: z.string().min(1).max(255),
  contentType: z
    .string()
    .min(1)
    .max(100)
    .refine((t) => t.startsWith('audio/') || t === 'application/ogg', 'not an audio type'),
  sizeBytes: z
    .number()
    .int()
    .positive()
    .max(500 * 1024 * 1024, 'file is larger than 500MB'),
})

/**
 * Hands the browser a presigned PUT so the upload goes straight to R2. A
 * 19MB حكاية never passes through Next, which keeps the app's memory flat and
 * sidesteps the body-size limit entirely.
 */
export async function POST(request: Request) {
  const denied = await requireAdmin()
  if (denied) return denied

  if (!r2Configured) {
    return NextResponse.json(
      { error: 'R2 is not configured — set R2_ACCOUNT_ID, R2_ACCESS_KEY_ID and R2_SECRET_ACCESS_KEY' },
      { status: 503 },
    )
  }

  const parsed = bodySchema.safeParse(await request.json().catch(() => null))
  if (!parsed.success) {
    return NextResponse.json({ error: parsed.error.issues[0]?.message ?? 'invalid body' }, { status: 400 })
  }

  const { slug, filename, contentType } = parsed.data
  const key = audioKeyFor(slug, filename)
  const { url } = await presignUpload(key, contentType)

  return NextResponse.json({ url, key, contentType })
}
