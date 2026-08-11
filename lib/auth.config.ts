import type { NextAuthConfig } from 'next-auth'

/**
 * Edge-safe half of the Auth.js config: no providers, no Prisma, no bcrypt.
 * `middleware.ts` imports only this so the matcher can run at the edge, while
 * `lib/auth.ts` adds the Credentials provider for the Node runtime.
 */
export const authConfig = {
  pages: {
    signIn: '/login',
  },
  session: { strategy: 'jwt' },
  callbacks: {
    // Gate everything under /admin. Returning a Response would let us redirect
    // manually; returning false lets Auth.js send the user to `pages.signIn`.
    authorized({ auth, request }) {
      const isAdminArea = request.nextUrl.pathname.startsWith('/admin')
      if (!isAdminArea) return true
      return Boolean(auth?.user)
    },
    jwt({ token, user }) {
      if (user) token.sub = user.id
      return token
    },
    session({ session, token }) {
      if (token.sub) session.user.id = token.sub
      return session
    },
  },
  providers: [],
} satisfies NextAuthConfig
