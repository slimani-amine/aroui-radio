import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import { Scene } from '@/components/Scene'
import { RadioStage } from '@/components/RadioStage'
import { getEpisodeBySlug, getPublishedStations } from '@/lib/episodes'
import { prisma } from '@/lib/prisma'

export const revalidate = 300

type Params = { params: Promise<{ slug: string }> }

export async function generateStaticParams() {
  const episodes = await prisma.episode.findMany({
    where: { published: true },
    select: { slug: true },
  })
  return episodes.map(({ slug }) => ({ slug }))
}

// This is how the site actually spreads: someone pastes /h/jazia-hilaliya into a
// WhatsApp group and the card shows the title of that حكاية, not the homepage.
export async function generateMetadata({ params }: Params): Promise<Metadata> {
  const { slug } = await params
  const episode = await getEpisodeBySlug(slug)
  if (!episode || !episode.published) return { title: 'الحكاية ما تلقاتش' }

  const description = episode.descriptionAr ?? `من ${episode.collection.titleAr} · رواية عبد العزيز العروي`

  return {
    title: episode.titleAr,
    description,
    alternates: { canonical: `/h/${episode.slug}` },
    openGraph: {
      title: episode.titleAr,
      description,
      url: `/h/${episode.slug}`,
      type: 'music.song',
    },
    twitter: { card: 'summary_large_image', title: episode.titleAr, description },
  }
}

export default async function EpisodePage({ params }: Params) {
  const { slug } = await params
  const [episode, stations] = await Promise.all([getEpisodeBySlug(slug), getPublishedStations()])

  if (!episode || !episode.published) notFound()

  return (
    <>
      <Scene />
      <RadioStage stations={stations} initialSlug={episode.slug} />
    </>
  )
}
