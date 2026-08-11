import NextAuth from 'next-auth'
import { authConfig } from '@/lib/auth.config'

// Edge-runtime auth check. The Credentials provider (bcrypt + Prisma) lives in
// lib/auth.ts and never gets bundled here.
export const { auth: middleware } = NextAuth(authConfig)

export default middleware

// Pages only. /api/admin/* does its own auth() check so it can answer 401 JSON
// instead of a 307 to the login page, which a fetch() would silently follow.
export const config = {
  matcher: ['/admin/:path*'],
}
