import { NextResponse } from 'next/server'
import { revalidatePath } from 'next/cache'
import { z } from 'zod'
import { requireAdmin } from '@/lib/admin-guard'
import { prisma } from '@/lib/prisma'
import { deleteObject } from '@/lib/r2'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

type Params = { params: Promise<{ id: string }> }

const patchSchema = z.object({
  slug: z
    .string()
    .min(1)
    .max(80)
    .regex(/^[a-z0-9-]+$/)
    .optional(),
  titleAr: z.string().min(1).max(200).optional(),
  titleFr: z.string().max(200).nullish(),
  descriptionAr: z.string().max(4000).nullish(),
  frequency: z.string().min(1).max(10).optional(),
  collectionId: z.string().min(1).optional(),
  audioKey: z.string().min(1).max(300).optional(),
  durationSec: z.number().int().min(0).optional(),
  sizeBytes: z.number().int().min(0).optional(),
  coverKey: z.string().max(300).nullish(),
  airedOn: z.iso.datetime().nullish(),
  published: z.boolean().optional(),
  dialOrder: z.number().int().min(0).optional(),
})

export async function GET(_request: Request, { params }: Params) {
  const denied = await requireAdmin()
  if (denied) return denied

  const { id } = await params
  const episode = await prisma.episode.findUnique({
    where: { id },
    include: { collection: true },
  })
  if (!episode) return NextResponse.json({ error: 'not found' }, { status: 404 })

  return NextResponse.json({ episode })
}

export async function PATCH(request: Request, { params }: Params) {
  const denied = await requireAdmin()
  if (denied) return denied

  const { id } = await params
  const parsed = patchSchema.safeParse(await request.json().catch(() => null))
  if (!parsed.success) {
    return NextResponse.json({ error: parsed.error.issues[0]?.message ?? 'invalid body' }, { status: 400 })
  }

  const current = await prisma.episode.findUnique({ where: { id } })
  if (!current) return NextResponse.json({ error: 'not found' }, { status: 404 })

  const { airedOn, ...rest } = parsed.data

  if (rest.slug && rest.slug !== current.slug) {
    const clash = await prisma.episode.findUnique({ where: { slug: rest.slug }, select: { id: true } })
    if (clash) return NextResponse.json({ error: 'slug already exists' }, { status: 409 })
  }

  const episode = await prisma.episode.update({
    where: { id },
    data: {
      ...rest,
      ...(airedOn !== undefined ? { airedOn: airedOn ? new Date(airedOn) : null } : {}),
    },
  })

  if (rest.audioKey && rest.audioKey !== current.audioKey) {
    await deleteObject(current.audioKey).catch(() => {})
  }

  revalidatePath('/')
  revalidatePath(`/h/${episode.slug}`)
  if (current.slug !== episode.slug) revalidatePath(`/h/${current.slug}`)

  return NextResponse.json({ episode })
}

export async function DELETE(_request: Request, { params }: Params) {
  const denied = await requireAdmin()
  if (denied) return denied

  const { id } = await params
  const episode = await prisma.episode.findUnique({ where: { id } })
  if (!episode) return NextResponse.json({ error: 'not found' }, { status: 404 })

  await prisma.episode.delete({ where: { id } })
  await deleteObject(episode.audioKey).catch(() => {})

  revalidatePath('/')
  revalidatePath(`/h/${episode.slug}`)

  return NextResponse.json({ ok: true })
}
