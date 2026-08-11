import Link from 'next/link'
import { redirect } from 'next/navigation'
import { auth } from '@/lib/auth'
import { logout } from './actions'

export const metadata = { title: 'الإدارة' }

export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  // The middleware already gates /admin; this is the belt to its braces, and it
  // gives us the email for the header.
  const session = await auth()
  if (!session?.user) redirect('/login')

  return (
    <div className="min-h-screen" style={{ background: 'var(--bg)' }}>
      <header
        className="flex flex-wrap items-center justify-between gap-4 border-b px-6 py-4"
        style={{ borderColor: 'var(--hair)' }}
      >
        <div className="flex items-baseline gap-4">
          <Link href="/admin" className="text-xl" style={{ fontFamily: 'var(--font-rakkas)' }}>
            خرافات العروي
          </Link>
          <span className="text-xs" style={{ color: 'var(--ink-soft)' }}>
            لوحة الإدارة
          </span>
        </div>

        <div className="flex items-center gap-5 text-sm">
          <Link href="/" className="tb-link" target="_blank">
            الموقع ↗
          </Link>
          <span dir="ltr" style={{ color: 'var(--ink-soft)' }}>
            {session.user.email}
          </span>
          <form action={logout}>
            <button type="submit" className="tb-link">
              اخرج
            </button>
          </form>
        </div>
      </header>

      <main className="mx-auto max-w-5xl px-6 py-8">{children}</main>
    </div>
  )
}
