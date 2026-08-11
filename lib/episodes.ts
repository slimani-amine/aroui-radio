import { prisma } from './prisma'
import { audioUrl } from './r2'

/** What the client actually needs. No R2 keys, no play counts, no unpublished rows. */
export type Station = {
  id: string
  slug: string
  titleAr: string
  descriptionAr: string
  frequency: string
  durationSec: number
  collectionAr: string
  src: string
}

export async function getPublishedStations(): Promise<Station[]> {
  const episodes = await prisma.episode.findMany({
    where: { published: true },
    orderBy: { dialOrder: 'asc' },
    include: { collection: { select: { titleAr: true } } },
  })

  // Signing is a local HMAC, not a network call, so mapping in parallel is cheap
  // and stays cheap as the archive grows.
  return Promise.all(
    episodes.map(async (e) => ({
      id: e.id,
      slug: e.slug,
      titleAr: e.titleAr,
      descriptionAr: e.descriptionAr ?? e.collection.titleAr,
      frequency: e.frequency,
      durationSec: e.durationSec,
      collectionAr: e.collection.titleAr,
      src: await audioUrl(e.audioKey),
    })),
  )
}

export async function getEpisodeBySlug(slug: string) {
  return prisma.episode.findUnique({
    where: { slug },
    include: { collection: { select: { titleAr: true, slug: true } } },
  })
}
