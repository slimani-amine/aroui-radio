import Link from 'next/link'
import { notFound } from 'next/navigation'
import { prisma } from '@/lib/prisma'
import { EpisodeForm } from '@/components/admin/EpisodeForm'
import { DeleteEpisodeButton } from '@/components/admin/DeleteEpisodeButton'
import { updateEpisode } from '../actions'
import { r2Configured } from '@/lib/r2'
import { formatTime } from '@/lib/format'

export const dynamic = 'force-dynamic'
// probeAudio pulls the uploaded object back to read its duration, which on a
// long recording takes longer than the default serverless timeout allows.
export const maxDuration = 60

export default async function EditEpisodePage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params

  const [episode, collections] = await Promise.all([
    prisma.episode.findUnique({ where: { id } }),
    prisma.collection.findMany({ orderBy: { titleAr: 'asc' } }),
  ])

  if (!episode) notFound()

  // The question the PlayEvent table exists to answer: how far in do people get
  // before they bail?
  const stats = await prisma.playEvent.aggregate({
    where: { episodeId: id },
    _avg: { secondsHeard: true },
    _max: { secondsHeard: true },
    _count: true,
  })

  const avgHeard = Math.round(stats._avg.secondsHeard ?? 0)
  const completion = episode.durationSec > 0 ? Math.round((avgHeard / episode.durationSec) * 100) : null

  const updateThis = updateEpisode.bind(null, episode.id)

  return (
    <>
      <div className="mb-6 flex flex-wrap items-start justify-between gap-4">
        <div>
          <Link href="/admin" className="tb-link text-sm">
            ← ارجع للحكايات
          </Link>
          <h1 className="mt-2 text-2xl" style={{ fontFamily: 'var(--font-rakkas)' }}>
            {episode.titleAr}
          </h1>
          <Link href={`/h/${episode.slug}`} target="_blank" className="tb-link text-xs" dir="ltr">
            /h/{episode.slug} ↗
          </Link>
        </div>

        <DeleteEpisodeButton id={episode.id} title={episode.titleAr} />
      </div>

      {stats._count > 0 && (
        <dl
          className="mb-8 grid grid-cols-2 gap-4 rounded-lg border p-4 text-sm sm:grid-cols-4"
          style={{ borderColor: 'var(--hair)' }}
        >
          <div>
            <dt style={{ color: 'var(--ink-soft)' }}>سمعوها</dt>
            <dd dir="ltr" className="mt-1 text-lg" style={{ fontFamily: 'var(--font-mono)' }}>
              {episode.playCount}
            </dd>
          </div>
          <div>
            <dt style={{ color: 'var(--ink-soft)' }}>معدّل السماع</dt>
            <dd dir="ltr" className="mt-1 text-lg" style={{ fontFamily: 'var(--font-mono)' }}>
              {formatTime(avgHeard)}
            </dd>
          </div>
          <div>
            <dt style={{ color: 'var(--ink-soft)' }}>أطول سماع</dt>
            <dd dir="ltr" className="mt-1 text-lg" style={{ fontFamily: 'var(--font-mono)' }}>
              {formatTime(stats._max.secondsHeard ?? 0)}
            </dd>
          </div>
          <div>
            <dt style={{ color: 'var(--ink-soft)' }}>كمّلوها</dt>
            <dd dir="ltr" className="mt-1 text-lg" style={{ fontFamily: 'var(--font-mono)' }}>
              {completion === null ? '—' : `${completion}%`}
            </dd>
          </div>
        </dl>
      )}

      <EpisodeForm
        action={updateThis}
        collections={collections}
        submitLabel="سجّل التبديلات"
        r2Configured={r2Configured}
        initial={{
          id: episode.id,
          slug: episode.slug,
          titleAr: episode.titleAr,
          titleFr: episode.titleFr ?? '',
          descriptionAr: episode.descriptionAr ?? '',
          frequency: episode.frequency,
          collectionId: episode.collectionId,
          airedOn: episode.airedOn ? episode.airedOn.toISOString().slice(0, 10) : '',
          published: episode.published,
          audioKey: episode.audioKey,
          durationSec: episode.durationSec,
          sizeBytes: episode.sizeBytes,
        }}
      />
    </>
  )
}
