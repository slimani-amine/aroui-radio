'use server'

import { revalidatePath } from 'next/cache'
import { redirect } from 'next/navigation'
import { parseBuffer } from 'music-metadata'
import { z } from 'zod'
import { auth, signOut } from '@/lib/auth'
import { prisma } from '@/lib/prisma'
import { deleteObject, getObjectBytes, r2Configured } from '@/lib/r2'

async function assertAdmin() {
  const session = await auth()
  if (!session?.user) throw new Error('unauthorized')
}

/** Publishing changes what the homepage shows, so bust its ISR cache immediately. */
function revalidatePublic(slug?: string) {
  revalidatePath('/')
  if (slug) revalidatePath(`/h/${slug}`)
}

const episodeSchema = z.object({
  slug: z
    .string()
    .min(1)
    .max(80)
    .regex(/^[a-z0-9-]+$/, 'الـ slug لازم يكون حروف صغيرة وأرقام وشرطات برك'),
  titleAr: z.string().min(1).max(200),
  titleFr: z.string().max(200).optional().nullable(),
  descriptionAr: z.string().max(4000).optional().nullable(),
  frequency: z.string().min(1).max(10),
  collectionId: z.string().min(1),
  airedOn: z.string().optional().nullable(),
  published: z.boolean(),
  audioKey: z.string().max(300).optional().nullable(),
  durationSec: z.number().int().min(0).optional(),
  sizeBytes: z.number().int().min(0).optional(),
})

function readForm(formData: FormData) {
  const raw = {
    slug: String(formData.get('slug') ?? '').trim(),
    titleAr: String(formData.get('titleAr') ?? '').trim(),
    titleFr: (String(formData.get('titleFr') ?? '').trim() || null) as string | null,
    descriptionAr: (String(formData.get('descriptionAr') ?? '').trim() || null) as string | null,
    frequency: String(formData.get('frequency') ?? '').trim(),
    collectionId: String(formData.get('collectionId') ?? ''),
    airedOn: (String(formData.get('airedOn') ?? '').trim() || null) as string | null,
    published: formData.get('published') === 'on' || formData.get('published') === 'true',
    audioKey: (String(formData.get('audioKey') ?? '').trim() || null) as string | null,
    durationSec: Number(formData.get('durationSec') ?? 0) || 0,
    sizeBytes: Number(formData.get('sizeBytes') ?? 0) || 0,
  }
  return episodeSchema.parse(raw)
}

export type ActionState = { error?: string; ok?: boolean }

export async function createEpisode(_prev: ActionState, formData: FormData): Promise<ActionState> {
  await assertAdmin()

  let data
  try {
    data = readForm(formData)
  } catch (err) {
    return { error: err instanceof z.ZodError ? err.issues[0].message : 'المعطيات ماهيش صحيحة' }
  }

  if (!data.audioKey) return { error: 'لازم ترفع تسجيل قبل ما تسجّل الحكاية' }

  const existing = await prisma.episode.findUnique({ where: { slug: data.slug }, select: { id: true } })
  if (existing) return { error: 'فمّا حكاية بنفس الـ slug' }

  const last = await prisma.episode.findFirst({ orderBy: { dialOrder: 'desc' }, select: { dialOrder: true } })

  await prisma.episode.create({
    data: {
      slug: data.slug,
      titleAr: data.titleAr,
      titleFr: data.titleFr,
      descriptionAr: data.descriptionAr,
      frequency: data.frequency,
      collectionId: data.collectionId,
      airedOn: data.airedOn ? new Date(data.airedOn) : null,
      published: data.published,
      audioKey: data.audioKey,
      durationSec: data.durationSec ?? 0,
      sizeBytes: data.sizeBytes ?? 0,
      dialOrder: (last?.dialOrder ?? -1) + 1,
    },
  })

  revalidatePublic(data.slug)
  revalidatePath('/admin')
  redirect('/admin')
}

export async function updateEpisode(id: string, _prev: ActionState, formData: FormData): Promise<ActionState> {
  await assertAdmin()

  let data
  try {
    data = readForm(formData)
  } catch (err) {
    return { error: err instanceof z.ZodError ? err.issues[0].message : 'المعطيات ماهيش صحيحة' }
  }

  const current = await prisma.episode.findUnique({ where: { id } })
  if (!current) return { error: 'الحكاية ما تلقاتش' }

  const clash = await prisma.episode.findUnique({ where: { slug: data.slug }, select: { id: true } })
  if (clash && clash.id !== id) return { error: 'فمّا حكاية أخرى بنفس الـ slug' }

  const audioKey = data.audioKey || current.audioKey
  const replaced = audioKey !== current.audioKey

  await prisma.episode.update({
    where: { id },
    data: {
      slug: data.slug,
      titleAr: data.titleAr,
      titleFr: data.titleFr,
      descriptionAr: data.descriptionAr,
      frequency: data.frequency,
      collectionId: data.collectionId,
      airedOn: data.airedOn ? new Date(data.airedOn) : null,
      published: data.published,
      audioKey,
      // Only trust the probed numbers when a new file actually arrived.
      durationSec: replaced && data.durationSec ? data.durationSec : current.durationSec,
      sizeBytes: replaced && data.sizeBytes ? data.sizeBytes : current.sizeBytes,
    },
  })

  // Drop the orphaned object only after the row points somewhere else.
  if (replaced && current.audioKey) {
    await deleteObject(current.audioKey).catch(() => {
      // A leaked object is cheaper than a failed save.
    })
  }

  revalidatePublic(data.slug)
  if (current.slug !== data.slug) revalidatePublic(current.slug)
  revalidatePath('/admin')
  return { ok: true }
}

export async function deleteEpisode(id: string): Promise<void> {
  await assertAdmin()
  const episode = await prisma.episode.findUnique({ where: { id } })
  if (!episode) return

  await prisma.episode.delete({ where: { id } })
  await deleteObject(episode.audioKey).catch(() => {})

  revalidatePublic(episode.slug)
  revalidatePath('/admin')
}

export async function togglePublished(id: string, published: boolean): Promise<void> {
  await assertAdmin()
  const episode = await prisma.episode.update({ where: { id }, data: { published } })
  revalidatePublic(episode.slug)
  revalidatePath('/admin')
}

/** Drag-to-reorder writes the whole new order in one transaction. */
export async function reorderEpisodes(ids: string[]): Promise<void> {
  await assertAdmin()
  await prisma.$transaction(
    ids.map((id, dialOrder) => prisma.episode.update({ where: { id }, data: { dialOrder } })),
  )
  revalidatePublic()
  revalidatePath('/admin')
}

export type Probe = { durationSec: number; sizeBytes: number; error?: string }

/**
 * Reads duration server-side after the browser finishes its direct-to-R2 upload.
 * The dial needs a duration before the audio element ever loads, and the
 * browser's own reading of it is both late and unreliable.
 */
export async function probeAudio(key: string): Promise<Probe> {
  await assertAdmin()
  if (!r2Configured) return { durationSec: 0, sizeBytes: 0, error: 'R2 موش مضبوط' }

  try {
    const bytes = await getObjectBytes(key)
    // Hint by filename — music-metadata's extension dispatch is dependable,
    // its MIME-type lookup is not.
    const metadata = await parseBuffer(bytes, { path: key })
    return {
      durationSec: Math.round(metadata.format.duration ?? 0),
      sizeBytes: bytes.byteLength,
    }
  } catch {
    return { durationSec: 0, sizeBytes: 0, error: 'ما نجّمناش نقراو مدّة التسجيل — عمّرها بيدك' }
  }
}

export async function logout(): Promise<void> {
  await signOut({ redirectTo: '/login' })
}
