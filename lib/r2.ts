import {
  GetObjectCommand,
  PutObjectCommand,
  DeleteObjectCommand,
  HeadObjectCommand,
  S3Client,
} from '@aws-sdk/client-s3'
import { getSignedUrl } from '@aws-sdk/s3-request-presigner'

// Cloudflare R2 is S3-compatible. Zero egress is the whole reason it's here: a
// 40-minute حكاية at 64kbps mono is ~19MB and this is a listen-heavy site.

const ACCOUNT_ID = process.env.R2_ACCOUNT_ID
const ACCESS_KEY_ID = process.env.R2_ACCESS_KEY_ID
const SECRET_ACCESS_KEY = process.env.R2_SECRET_ACCESS_KEY

/**
 * Any S3-compatible endpoint. Set it to run against local MinIO instead of
 * Cloudflare; leave it blank and the R2 endpoint is derived from the account id.
 * Nothing else in the app changes — that is the point of staying on the S3 API.
 */
const ENDPOINT = process.env.R2_ENDPOINT?.replace(/\/$/, '') ?? ''
const REGION = process.env.R2_REGION ?? 'auto'

export const R2_BUCKET = process.env.R2_BUCKET ?? 'aroui-audio'
export const R2_PUBLIC_BASE_URL = process.env.R2_PUBLIC_BASE_URL?.replace(/\/$/, '') ?? ''
const SIGNED_URL_TTL = Number(process.env.R2_SIGNED_URL_TTL ?? 21_600)

/** True when storage is usable. Lets the app boot (and the dial render) before a bucket exists. */
export const r2Configured = Boolean((ENDPOINT || ACCOUNT_ID) && ACCESS_KEY_ID && SECRET_ACCESS_KEY)

let client: S3Client | null = null

function s3(): S3Client {
  if (!r2Configured) {
    throw new Error(
      'Object storage is not configured — set R2_ACCESS_KEY_ID, R2_SECRET_ACCESS_KEY and either R2_ACCOUNT_ID (Cloudflare) or R2_ENDPOINT (MinIO or another S3 API)',
    )
  }
  client ??= new S3Client({
    region: REGION,
    endpoint: ENDPOINT || `https://${ACCOUNT_ID}.r2.cloudflarestorage.com`,
    // MinIO serves buckets as a path segment; R2 is happy either way.
    forcePathStyle: Boolean(ENDPOINT),
    credentials: {
      accessKeyId: ACCESS_KEY_ID!,
      secretAccessKey: SECRET_ACCESS_KEY!,
    },
  })
  return client
}

/**
 * A URL the `<audio>` element can hit directly.
 *
 * With R2_PUBLIC_BASE_URL set (a custom domain bound to the bucket) this returns
 * a plain public URL so Cloudflare's CDN can cache it and every listener after
 * the first is served from an edge. Without it, we fall back to a presigned GET,
 * which still supports range requests but defeats shared caching.
 */
export async function audioUrl(key: string): Promise<string> {
  if (R2_PUBLIC_BASE_URL) return `${R2_PUBLIC_BASE_URL}/${encodeURI(key)}`
  if (!r2Configured) return ''
  return getSignedUrl(s3(), new GetObjectCommand({ Bucket: R2_BUCKET, Key: key }), {
    expiresIn: SIGNED_URL_TTL,
  })
}

/** Presigned PUT so the browser uploads straight to R2 and the file never touches Next. */
export async function presignUpload(key: string, contentType: string, expiresIn = 900) {
  const url = await getSignedUrl(
    s3(),
    new PutObjectCommand({ Bucket: R2_BUCKET, Key: key, ContentType: contentType }),
    { expiresIn },
  )
  return { url, key }
}

/** Server-side upload. The admin UI presigns instead; this is for batch import from disk. */
export async function putObject(key: string, body: Uint8Array, contentType: string): Promise<void> {
  await s3().send(new PutObjectCommand({ Bucket: R2_BUCKET, Key: key, Body: body, ContentType: contentType }))
}

/** Does this key exist? Lets the importer skip re-uploading and spot orphaned rows. */
export async function objectExists(key: string): Promise<boolean> {
  try {
    await s3().send(new HeadObjectCommand({ Bucket: R2_BUCKET, Key: key }))
    return true
  } catch {
    return false
  }
}

/** Pull an object back server-side — used to read duration with music-metadata after upload. */
export async function getObjectBytes(key: string): Promise<Uint8Array> {
  const res = await s3().send(new GetObjectCommand({ Bucket: R2_BUCKET, Key: key }))
  if (!res.Body) throw new Error(`R2 object ${key} has no body`)
  return res.Body.transformToByteArray()
}

export async function deleteObject(key: string): Promise<void> {
  if (!r2Configured) return
  await s3().send(new DeleteObjectCommand({ Bucket: R2_BUCKET, Key: key }))
}

/** `episodes/jazia-hilaliya-1f3a9c.opus` — slug-readable, collision-proof. */
export function audioKeyFor(slug: string, filename: string): string {
  const ext = filename.includes('.') ? filename.split('.').pop()!.toLowerCase().slice(0, 5) : 'mp3'
  const suffix = Math.random().toString(36).slice(2, 8)
  return `episodes/${slug}-${suffix}.${ext}`
}
