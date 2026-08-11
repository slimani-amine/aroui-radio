import { NextResponse } from 'next/server'
import { auth } from './auth'

/**
 * Guard for /api/admin/*. The middleware only covers pages, so these routes
 * answer 401 JSON rather than a 307 to /login that a fetch() would follow and
 * hand back as a 200 page of HTML.
 */
export async function requireAdmin(): Promise<NextResponse | null> {
  const session = await auth()
  if (!session?.user) {
    return NextResponse.json({ error: 'unauthorized' }, { status: 401 })
  }
  return null
}
