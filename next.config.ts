import path from 'node:path'
import type { NextConfig } from 'next'

const nextConfig: NextConfig = {
  // Without this, Turbopack walks up and finds a stray lockfile in the home
  // directory and infers the wrong workspace root.
  turbopack: {
    root: path.resolve(import.meta.dirname),
  },
  // The audio never routes through Next, but presigned R2 URLs are what the
  // <audio> element hits, so keep the connection warm early.
  poweredByHeader: false,
}

export default nextConfig
