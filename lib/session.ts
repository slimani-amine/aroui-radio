import { cookies } from 'next/headers'

export const SESSION_COOKIE = 'aroui_sid'
const ONE_YEAR = 60 * 60 * 24 * 365

/**
 * Anonymous listener id — not a user account, not tied to anything identifying.
 * It exists so PlayEvent can tell "one person listened to 40 minutes" apart from
 * "forty people listened to one minute".
 */
export async function getOrCreateSessionId(): Promise<string> {
  const jar = await cookies()
  const existing = jar.get(SESSION_COOKIE)?.value
  if (existing) return existing

  const id = crypto.randomUUID()
  jar.set(SESSION_COOKIE, id, {
    httpOnly: true,
    sameSite: 'lax',
    secure: process.env.NODE_ENV === 'production',
    path: '/',
    maxAge: ONE_YEAR,
  })
  return id
}
