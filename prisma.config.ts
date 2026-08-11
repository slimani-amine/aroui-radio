import 'dotenv/config'
import { defineConfig } from 'prisma/config'

// Prisma 7 no longer reads the connection URL from schema.prisma. Migrate and
// introspect read it from here; the runtime client gets it via the pg driver
// adapter in lib/prisma.ts.
//
// Read through process.env rather than Prisma's env() helper: env() throws when
// the variable is missing, which breaks `prisma generate` during a deploy's
// install step even though generation needs no database at all. Migrate commands
// still fail loudly, just on connect instead of on config load.
export default defineConfig({
  schema: 'prisma/schema.prisma',
  datasource: {
    url: process.env.DATABASE_URL ?? '',
  },
  migrations: {
    seed: 'tsx prisma/seed.ts',
  },
})
