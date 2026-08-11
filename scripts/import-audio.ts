/**
 * Batch import recordings from a folder into storage + the database.
 *
 *   pnpm import:audio                       # dry run: shows exactly what it would do
 *   pnpm import:audio -- --apply            # do it
 *   pnpm import:audio -- --apply --transcode   # re-encode to mono Opus first
 *   pnpm import:audio -- --apply --prune-missing  # also drop rows whose audio is gone
 *
 * Idempotent: keyed on slug, and it skips re-uploading a file whose object is
 * already in the bucket. Safe to re-run after fixing a title.
 */
import 'dotenv/config'
import { readdir, readFile, stat } from 'node:fs/promises'
import { execFile } from 'node:child_process'
import { promisify } from 'node:util'
import { basename, extname, join, resolve } from 'node:path'
import { tmpdir } from 'node:os'
import { parseBuffer } from 'music-metadata'
import { prisma } from '../lib/prisma'
import { objectExists, putObject, r2Configured } from '../lib/r2'

const run = promisify(execFile)

const AUDIO_EXT = new Set(['.mp3', '.m4a', '.opus', '.ogg', '.oga', '.wav', '.flac'])

const MIME: Record<string, string> = {
  '.mp3': 'audio/mpeg',
  '.m4a': 'audio/mp4',
  '.opus': 'audio/ogg',
  '.ogg': 'audio/ogg',
  '.oga': 'audio/ogg',
  '.wav': 'audio/wav',
  '.flac': 'audio/flac',
}

// ---------------------------------------------------------------------------
// Titles.
//
// The files are named in Latin transliteration, so the Latin name goes straight
// into `titleFr` and the Arabic below is my reading of it. THESE ARE A STARTING
// POINT — check them in /admin and fix anything that is off. Confidence is noted
// where the transliteration is genuinely ambiguous.
// ---------------------------------------------------------------------------
const TITLES: Record<string, string> = {
  'aamil-fi-eddenya-taylaa-fi-eddenya': 'عامل في الدنيا تلقى في الدنيا', // proverb — check
  'achek-edhab-or': 'عاشق الذهب',
  'adam-thakafit-errjal-fi-ennssa': 'آدم وثقة الرجال في النساء', // least certain — check
  'al-aarabi-wel-jamal': 'العربي والجمل',
  'al-amana-sawwdit-ouejh-lighraab': 'الأمانة سوّدت وجه الغراب',
  'ejjnan-ou-charit-el-khoukh': 'الجنان وشجرة الخوخ', // "charit" read as شجرة — check
  'el-azouza-wel-mallakh': 'العزوزة والملاّح',
  'el-hajj': 'الحاج',
  'el-hattab-ou-kassam-larzaak': 'الحطّاب وقسّام الأرزاق',
}

const args = process.argv.slice(2)
const flag = (name: string) => args.includes(`--${name}`)
const opt = (name: string, fallback: string) => {
  const i = args.indexOf(`--${name}`)
  return i >= 0 && args[i + 1] ? args[i + 1] : fallback
}

const APPLY = flag('apply')
const TRANSCODE = flag('transcode')
const PRUNE = flag('prune-missing')
const DIR = resolve(process.cwd(), opt('dir', 'public'))
const COLLECTION_SLUG = opt('collection', 'khourafat')
const COLLECTION_TITLE = opt('collection-title', 'خرافات العروي')
const OPUS_BITRATE = opt('bitrate', '48k')

/** "El Hattab ou Kassam larzaak.mp3" → "el-hattab-ou-kassam-larzaak" */
function slugify(filename: string): string {
  return basename(filename, extname(filename))
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '') // strip combining accents
    .toLowerCase()
    .replace(/['’]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
}

/** Latin filename, tidied, for titleFr. */
function latinTitle(filename: string): string {
  return basename(filename, extname(filename)).replace(/\s+/g, ' ').trim()
}

/**
 * Spread stations across the FM band. Purely cosmetic — the dial just needs
 * plausible, evenly-rising numbers.
 */
function frequencyFor(index: number, total: number): string {
  if (total <= 1) return '88.2'
  return (88.2 + index * (18.5 / (total - 1))).toFixed(1)
}

async function transcodeToOpus(source: string): Promise<{ buffer: Uint8Array; ext: string }> {
  const out = join(tmpdir(), `aroui-${slugify(source)}-${Date.now()}.opus`)
  // Mono is the real win on these: the source is joint-stereo speech, so the
  // second channel carries almost nothing. `-application voip` would over-tune
  // for telephony; `audio` keeps the music stings and crowd noise intact.
  await run('ffmpeg', [
    '-hide_banner', '-loglevel', 'error', '-y',
    '-i', source,
    '-c:a', 'libopus', '-b:a', OPUS_BITRATE, '-ac', '1', '-application', 'audio',
    out,
  ])
  const buffer = await readFile(out)
  return { buffer, ext: '.opus' }
}

async function main() {
  if (!r2Configured) {
    console.error('Object storage is not configured — check R2_* in .env')
    process.exit(1)
  }

  const entries = await readdir(DIR).catch(() => {
    console.error(`No such directory: ${DIR}`)
    process.exit(1)
  })

  const files = (entries as string[]).filter((f) => AUDIO_EXT.has(extname(f).toLowerCase())).sort()

  if (files.length === 0) {
    console.log(`No audio files in ${DIR}`)
    return
  }

  console.log(`${APPLY ? 'Importing' : 'DRY RUN —'} ${files.length} file(s) from ${DIR}`)
  if (TRANSCODE) console.log(`Transcoding to mono Opus @ ${OPUS_BITRATE}`)
  if (!APPLY) console.log('Nothing will be written. Re-run with --apply.\n')

  const collection = APPLY
    ? await prisma.collection.upsert({
        where: { slug: COLLECTION_SLUG },
        update: {},
        create: { slug: COLLECTION_SLUG, titleAr: COLLECTION_TITLE },
      })
    : { id: '(dry-run)', titleAr: COLLECTION_TITLE }

  // Continue the dial after whatever is already there.
  const last = await prisma.episode.findFirst({ orderBy: { dialOrder: 'desc' }, select: { dialOrder: true } })
  let dialOrder = (last?.dialOrder ?? -1) + 1

  let imported = 0
  let skipped = 0

  for (const [i, file] of files.entries()) {
    const source = join(DIR, file)
    const slug = slugify(file)
    const titleAr = TITLES[slug] ?? latinTitle(file)
    const existing = await prisma.episode.findUnique({ where: { slug } })

    let payload: Uint8Array
    let ext = extname(file).toLowerCase()

    if (TRANSCODE) {
      const t = await transcodeToOpus(source)
      payload = t.buffer
      ext = t.ext
    } else {
      payload = await readFile(source)
    }

    // Never swallow this silently: a 0:00 duration means the dial shows nothing
    // useful before the audio loads, which is the one thing it exists to avoid.
    // Hint by filename, not mimeType: music-metadata dispatches on extension
    // reliably, while its MIME lookup fails under tsx ("Guessed MIME-type not
    // supported: audio/mpeg") even for formats it plainly supports.
    const meta = await parseBuffer(payload, { path: `x${ext}` }).catch((err: unknown) => {
      console.warn(`      ! could not read duration: ${err instanceof Error ? err.message : err}`)
      return null
    })
    const durationSec = Math.round(meta?.format.duration ?? 0)
    const sizeBytes = payload.byteLength
    const originalSize = (await stat(source)).size
    const key = existing?.audioKey?.startsWith('episodes/') ? existing.audioKey : `episodes/${slug}${ext}`

    const saving = TRANSCODE ? ` (${(originalSize / 1048576).toFixed(1)}MB → ${(sizeBytes / 1048576).toFixed(1)}MB)` : ''
    console.log(
      `  ${String(i + 1).padStart(2)}. ${titleAr}\n` +
        `      ${slug}  ${Math.floor(durationSec / 60)}:${String(durationSec % 60).padStart(2, '0')}  ` +
        `${(sizeBytes / 1048576).toFixed(1)}MB${saving}  →  ${key}`,
    )

    if (!APPLY) {
      skipped++
      continue
    }

    if (await objectExists(key)) {
      console.log('      object already in bucket, skipping upload')
    } else {
      await putObject(key, payload, MIME[ext] ?? 'audio/mpeg')
    }

    const data = {
      titleAr,
      titleFr: latinTitle(file),
      frequency: existing?.frequency ?? frequencyFor(dialOrder, files.length),
      collectionId: collection.id,
      audioKey: key,
      durationSec,
      sizeBytes,
      published: true,
    }

    if (existing) {
      await prisma.episode.update({ where: { slug }, data })
    } else {
      await prisma.episode.create({ data: { ...data, slug, dialOrder: dialOrder++ } })
    }
    imported++
  }

  if (PRUNE && APPLY) {
    // Seed placeholders point at objects that were never uploaded. Anything whose
    // audio is genuinely missing is a broken station on the dial.
    const all = await prisma.episode.findMany()
    for (const e of all) {
      if (!(await objectExists(e.audioKey))) {
        await prisma.episode.delete({ where: { id: e.id } })
        console.log(`  pruned "${e.titleAr}" — no object at ${e.audioKey}`)
      }
    }
    // Close the gaps the pruning left in the dial.
    const remaining = await prisma.episode.findMany({ orderBy: { dialOrder: 'asc' } })
    await prisma.$transaction(
      remaining.map((e, order) =>
        prisma.episode.update({
          where: { id: e.id },
          data: { dialOrder: order, frequency: frequencyFor(order, remaining.length) },
        }),
      ),
    )
    console.log(`  re-spread ${remaining.length} stations across the dial`)
  }

  console.log(
    APPLY
      ? `\n✔ ${imported} imported. Check the titles at /admin — the Arabic is transliterated, not authoritative.`
      : `\n${skipped} file(s) ready. Re-run with --apply to write them.`,
  )
}

main()
  .then(() => prisma.$disconnect())
  .catch(async (err) => {
    console.error(err)
    await prisma.$disconnect()
    process.exit(1)
  })
