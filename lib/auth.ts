import NextAuth from 'next-auth'
import Credentials from 'next-auth/providers/credentials'
import bcrypt from 'bcryptjs'
import { z } from 'zod'
import { authConfig } from './auth.config'
import { prisma } from './prisma'

const credentialsSchema = z.object({
  email: z.string().email(),
  password: z.string().min(1),
})

// No public accounts in v1 — a single row in AdminUser, seeded from env.
export const { handlers, auth, signIn, signOut } = NextAuth({
  ...authConfig,
  providers: [
    Credentials({
      credentials: {
        email: { label: 'البريد', type: 'email' },
        password: { label: 'كلمة السر', type: 'password' },
      },
      async authorize(raw) {
        const parsed = credentialsSchema.safeParse(raw)
        if (!parsed.success) return null

        const { email, password } = parsed.data
        const admin = await prisma.adminUser.findUnique({ where: { email } })
        if (!admin) {
          // Hash anyway so a missing account and a wrong password take the same
          // time — otherwise the response latency enumerates valid emails.
          await bcrypt.compare(password, '$2a$12$invalidinvalidinvalidinvalidinvalidinvalidinvalidinvalidin')
          return null
        }

        const ok = await bcrypt.compare(password, admin.passwordHash)
        if (!ok) return null

        return { id: admin.id, email: admin.email }
      },
    }),
  ],
})
