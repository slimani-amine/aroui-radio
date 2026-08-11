import { readFile } from 'node:fs/promises'
import { join } from 'node:path'
import { ImageResponse } from 'next/og'
import { getEpisodeBySlug } from '@/lib/episodes'
import { toVisualRtl } from '@/lib/bidi'

export const size = { width: 1200, height: 630 }
export const contentType = 'image/png'
export const alt = 'خرافات العروي'

// Fonts are read off disk rather than fetched from Google at request time — the
// card has to render on a Hetzner box with no outbound internet assumptions.
async function font(file: string) {
  return readFile(join(process.cwd(), 'assets', 'fonts', file))
}

export default async function OpengraphImage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params
  const episode = await getEpisodeBySlug(slug)

  // Satori has no bidi pass, so everything Arabic goes in pre-reordered.
  const title = toVisualRtl(episode?.titleAr ?? 'خرافات العروي')
  const subtitle = toVisualRtl(
    episode?.descriptionAr ?? episode?.collection.titleAr ?? 'أرشيف خرافات عبد العزيز العروي',
  )
  const frequency = episode?.frequency ?? '88.2'

  const [rakkas, tajawal] = await Promise.all([font('Rakkas-Regular.ttf'), font('Tajawal-Regular.ttf')])

  return new ImageResponse(
    (
      <div
        style={{
          width: '100%',
          height: '100%',
          display: 'flex',
          flexDirection: 'column',
          justifyContent: 'space-between',
          padding: 72,
          background: 'linear-gradient(150deg, #24354B 0%, #16202E 45%, #0C121C 100%)',
          color: '#F4EBD6',
          direction: 'rtl',
        }}
      >
        {/* dial strip */}
        <div style={{ display: 'flex', alignItems: 'flex-end', gap: 8, height: 46 }}>
          {Array.from({ length: 48 }, (_, i) => (
            <div
              key={i}
              style={{
                width: 2,
                height: i % 5 === 0 ? 26 : 13,
                background: '#C99A45',
                opacity: i % 5 === 0 ? 0.75 : 0.4,
              }}
            />
          ))}
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-end' }}>
          <div
            style={{
              fontFamily: 'Rakkas',
              fontSize: title.length > 22 ? 76 : 104,
              lineHeight: 1.25,
              textAlign: 'right',
              direction: 'rtl',
            }}
          >
            {title}
          </div>
          <div
            style={{
              fontFamily: 'Tajawal',
              fontSize: 34,
              color: 'rgba(244,235,214,0.62)',
              marginTop: 18,
              direction: 'rtl',
            }}
          >
            {subtitle}
          </div>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
          <div style={{ display: 'flex', fontSize: 30, color: '#C99A45', letterSpacing: 4 }}>
            {frequency} FM
          </div>
          <div style={{ display: 'flex', fontFamily: 'Tajawal', fontSize: 30 }}>
            {toVisualRtl('خرافات عبد العزيز العروي')}
          </div>
        </div>
      </div>
    ),
    {
      ...size,
      fonts: [
        { name: 'Rakkas', data: rakkas, style: 'normal', weight: 400 },
        { name: 'Tajawal', data: tajawal, style: 'normal', weight: 400 },
      ],
    },
  )
}
