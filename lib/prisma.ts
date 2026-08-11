import { PrismaPg } from '@prisma/adapter-pg'
import { PrismaClient } from './generated/prisma/client'

// Prisma 7 talks to Postgres through a driver adapter. One client per process,
// cached on globalThis so Next's dev-mode module reloading doesn't open a new
// connection pool on every save.
const globalForPrisma = globalThis as unknown as {
  prisma?: PrismaClient
}

function createClient() {
  const connectionString = process.env.DATABASE_URL
  if (!connectionString) {
    throw new Error('DATABASE_URL is not set — copy .env.example to .env')
  }
  return new PrismaClient({ adapter: new PrismaPg({ connectionString }) })
}

export const prisma = globalForPrisma.prisma ?? createClient()

if (process.env.NODE_ENV !== 'production') globalForPrisma.prisma = prisma

export type { Episode, Collection, PlayEvent, AdminUser } from './generated/prisma/client'
