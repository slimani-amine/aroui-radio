import Link from 'next/link'
import { prisma } from '@/lib/prisma'
import { EpisodeForm } from '@/components/admin/EpisodeForm'
import { createEpisode } from '../actions'
import { r2Configured } from '@/lib/r2'

export const dynamic = 'force-dynamic'
// Same as the edit page: the duration probe reads the object back from storage.
export const maxDuration = 60

export default async function NewEpisodePage() {
  const collections = await prisma.collection.findMany({ orderBy: { titleAr: 'asc' } })
  const last = await prisma.episode.findFirst({ orderBy: { dialOrder: 'desc' }, select: { frequency: true } })

  return (
    <>
      <div className="mb-6">
        <Link href="/admin" className="tb-link text-sm">
          ← ارجع للحكايات
        </Link>
        <h1 className="mt-2 text-2xl" style={{ fontFamily: 'var(--font-rakkas)' }}>
          حكاية جديدة
        </h1>
      </div>

      <EpisodeForm
        action={createEpisode}
        collections={collections}
        submitLabel="سجّل الحكاية"
        r2Configured={r2Configured}
        initial={{
          slug: '',
          titleAr: '',
          titleFr: '',
          descriptionAr: '',
          // Nudge the next frequency up the band so the dial stays evenly spaced.
          frequency: last ? (Number(last.frequency) + 3.3).toFixed(1) : '88.2',
          collectionId: collections[0]?.id ?? '',
          airedOn: '',
          published: false,
          audioKey: '',
          durationSec: 0,
          sizeBytes: 0,
        }}
      />
    </>
  )
}
