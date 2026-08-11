import { NextResponse } from 'next/server'
import { z } from 'zod'
import { requireAdmin } from '@/lib/admin-guard'
import { prisma } from '@/lib/prisma'
import { revalidatePath } from 'next/cache'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

const createSchema = z.object({
  slug: z
    .string()
    .min(1)
    .max(80)
    .regex(/^[a-z0-9-]+$/),
  titleAr: z.string().min(1).max(200),
  titleFr: z.string().max(200).nullish(),
  descriptionAr: z.string().max(4000).nullish(),
  frequency: z.string().min(1).max(10),
  collectionId: z.string().min(1),
  audioKey: z.string().min(1).max(300),
  durationSec: z.number().int().min(0).default(0),
  sizeBytes: z.number().int().min(0).default(0),
  coverKey: z.string().max(300).nullish(),
  airedOn: z.iso.datetime().nullish(),
  published: z.boolean().default(false),
})

export async function GET() {
  const denied = await requireAdmin()
  if (denied) return denied

  const episodes = await prisma.episode.findMany({
    orderBy: { dialOrder: 'asc' },
    include: { collection: { select: { id: true, slug: true, titleAr: true } } },
  })
  return NextResponse.json({ episodes })
}

export async function POST(request: Request) {
  const denied = await requireAdmin()
  if (denied) return denied

  const parsed = createSchema.safeParse(await request.json().catch(() => null))
  if (!parsed.success) {
    return NextResponse.json({ error: parsed.error.issues[0]?.message ?? 'invalid body' }, { status: 400 })
  }
  const data = parsed.data

  const clash = await prisma.episode.findUnique({ where: { slug: data.slug }, select: { id: true } })
  if (clash) return NextResponse.json({ error: 'slug already exists' }, { status: 409 })

  const last = await prisma.episode.findFirst({ orderBy: { dialOrder: 'desc' }, select: { dialOrder: true } })

  const episode = await prisma.episode.create({
    data: {
      ...data,
      airedOn: data.airedOn ? new Date(data.airedOn) : null,
      dialOrder: (last?.dialOrder ?? -1) + 1,
    },
  })

  revalidatePath('/')
  return NextResponse.json({ episode }, { status: 201 })
}
