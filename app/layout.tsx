import type { Metadata, Viewport } from 'next'
import { Rakkas, Tajawal, IBM_Plex_Mono } from 'next/font/google'
import './globals.css'

// Arabic-first: no Latin fallback on Arabic text. Rakkas carries the display
// voice, Tajawal the body, Plex Mono the frequencies and timecodes.
const rakkas = Rakkas({
  weight: '400',
  subsets: ['arabic', 'latin'],
  variable: '--font-rakkas',
  display: 'swap',
})

const tajawal = Tajawal({
  weight: ['300', '400', '500', '700'],
  subsets: ['arabic', 'latin'],
  variable: '--font-tajawal',
  display: 'swap',
})

const plexMono = IBM_Plex_Mono({
  weight: ['400', '500'],
  subsets: ['latin'],
  variable: '--font-mono',
  display: 'swap',
})

const siteUrl = process.env.NEXT_PUBLIC_SITE_URL ?? 'http://localhost:3000'

export const metadata: Metadata = {
  metadataBase: new URL(siteUrl),
  title: {
    default: 'خرافات العروي — راديو الأحد',
    template: '%s · خرافات العروي',
  },
  description: 'أرشيف خرافات عبد العزيز العروي. دوّر على الموجة واسمع الحكاية.',
  openGraph: {
    type: 'website',
    locale: 'ar_TN',
    siteName: 'خرافات العروي',
    // Site-wide share card. Episode pages override this with a generated one
    // carrying their own title — see app/h/[slug]/opengraph-image.tsx.
    images: [{ url: '/share.jpg', width: 1200, height: 800, alt: 'خرافات العروي' }],
  },
  twitter: {
    card: 'summary_large_image',
    images: ['/share.jpg'],
  },
}

export const viewport: Viewport = {
  themeColor: [
    { media: '(prefers-color-scheme: dark)', color: '#0C121C' },
    { media: '(prefers-color-scheme: light)', color: '#EFE6D2' },
  ],
}

// Runs before first paint so the page never flashes the wrong palette. The site
// is about a time of day, so it starts from the visitor's own clock.
const themeScript = `(function(){var d=document.documentElement;try{
var s=localStorage.getItem('aroui-theme');
if(s!=='day'&&s!=='night'){var h=new Date().getHours();
s=(h>=7&&h<19&&!matchMedia('(prefers-color-scheme: dark)').matches)?'day':'night';}
d.dataset.theme=s;
var c=localStorage.getItem('aroui-scene');
d.dataset.scene=(c==='medina'||c==='sea')?c:'tunis';
}catch(e){d.dataset.theme='night';d.dataset.scene='tunis';}})()`

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="ar" dir="rtl" data-theme="night" data-scene="tunis" suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: themeScript }} />
      </head>
      <body className={`${rakkas.variable} ${tajawal.variable} ${plexMono.variable}`}>{children}</body>
    </html>
  )
}
