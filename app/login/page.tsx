import { redirect } from 'next/navigation'
import { AuthError } from 'next-auth'
import { auth, signIn } from '@/lib/auth'

export const metadata = { title: 'الدخول' }

type Props = { searchParams: Promise<{ error?: string; from?: string }> }

export default async function LoginPage({ searchParams }: Props) {
  const session = await auth()
  if (session?.user) redirect('/admin')

  const { error } = await searchParams

  async function login(formData: FormData) {
    'use server'
    try {
      await signIn('credentials', {
        email: String(formData.get('email') ?? ''),
        password: String(formData.get('password') ?? ''),
        redirectTo: '/admin',
      })
    } catch (err) {
      // signIn throws a redirect on success — rethrow anything that isn't an
      // auth failure so Next can act on it.
      if (err instanceof AuthError) redirect('/login?error=credentials')
      throw err
    }
  }

  return (
    <main className="mx-auto flex min-h-screen max-w-md flex-col justify-center px-6 py-16">
      <h1 className="mb-2 text-3xl" style={{ fontFamily: 'var(--font-rakkas)' }}>
        لوحة الإدارة
      </h1>
      <p className="mb-8 text-sm" style={{ color: 'var(--ink-soft)' }}>
        خرافات العروي — الدخول للمشرفين برك.
      </p>

      {error && (
        <p
          className="mb-5 rounded-lg px-4 py-3 text-sm"
          style={{ background: 'rgba(154,43,39,.14)', color: '#D98480' }}
          role="alert"
        >
          البريد ولا كلمة السر ماهمش صحاح.
        </p>
      )}

      <form action={login} className="flex flex-col gap-4">
        <label className="flex flex-col gap-2 text-sm">
          البريد
          <input
            name="email"
            type="email"
            required
            autoComplete="username"
            dir="ltr"
            className="rounded-lg border px-3 py-2 text-base"
            style={{ borderColor: 'var(--hair)', background: 'var(--bg-2)', color: 'var(--ink)' }}
          />
        </label>

        <label className="flex flex-col gap-2 text-sm">
          كلمة السر
          <input
            name="password"
            type="password"
            required
            autoComplete="current-password"
            dir="ltr"
            className="rounded-lg border px-3 py-2 text-base"
            style={{ borderColor: 'var(--hair)', background: 'var(--bg-2)', color: 'var(--ink)' }}
          />
        </label>

        <button
          type="submit"
          className="mt-2 rounded-lg px-4 py-2.5 font-medium"
          style={{ background: 'var(--play-bg)', color: 'var(--play-fg)' }}
        >
          ادخل
        </button>
      </form>
    </main>
  )
}
