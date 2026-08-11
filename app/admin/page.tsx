import Link from 'next/link'
import { prisma } from '@/lib/prisma'
import { EpisodeTable } from '@/components/admin/EpisodeTable'
import { r2Configured } from '@/lib/r2'

export const dynamic = 'force-dynamic'

export default async function AdminHome() {
  const episodes = await prisma.episode.findMany({
    orderBy: { dialOrder: 'asc' },
    include: {
      collection: { select: { titleAr: true } },
      _count: { select: { playEvents: true } },
    },
  })

  return (
    <>
      <div className="mb-6 flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl" style={{ fontFamily: 'var(--font-rakkas)' }}>
            الحكايات
          </h1>
          <p className="mt-1 text-sm" style={{ color: 'var(--ink-soft)' }}>
            {episodes.length} حكاية · جرّ الصفوف باش تبدّل ترتيبهم على الموجة
          </p>
        </div>

        <Link
          href="/admin/new"
          className="rounded-lg px-4 py-2 text-sm font-medium"
          style={{ background: 'var(--play-bg)', color: 'var(--play-fg)' }}
        >
          + زيد حكاية
        </Link>
      </div>

      {!r2Configured && (
        <p
          className="mb-6 rounded-lg px-4 py-3 text-sm"
          style={{ background: 'rgba(201,154,69,.12)', color: 'var(--accent)' }}
        >
          R2 موش مضبوط — عمّر <code dir="ltr">R2_ACCOUNT_ID</code>،{' '}
          <code dir="ltr">R2_ACCESS_KEY_ID</code> و <code dir="ltr">R2_SECRET_ACCESS_KEY</code> في{' '}
          <code dir="ltr">.env</code> باش تنجّم ترفع تسجيلات.
        </p>
      )}

      <EpisodeTable
        episodes={episodes.map((e) => ({
          id: e.id,
          slug: e.slug,
          titleAr: e.titleAr,
          frequency: e.frequency,
          durationSec: e.durationSec,
          published: e.published,
          playCount: e.playCount,
          listeners: e._count.playEvents,
          collectionAr: e.collection.titleAr,
        }))}
      />
    </>
  )
}
