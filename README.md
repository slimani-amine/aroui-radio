# خرافات العروي — `aroui-radio`

An Arabic, RTL web player for the خرافات of Abdelaziz El Aroui (عبد العزيز العروي, 1898–1971), the
storyteller whose Sunday broadcasts on Radio Tunis gathered families around the set.

The homepage is a single full-screen night scene over Tunis. A vintage tuning dial is the navigation:
every published episode is a station, and dragging the needle tunes to it.

Built from `prototype/aroui-radio-nextjs-spec.md`. The original HTML prototype is kept in
[`prototype/`](prototype/) for reference — the design here is a direct port of it.

---

## Before you publish this

Most El Aroui recordings sit with the **ERTT / Radio Tunisienne** archive. He died in 1971, so under
Tunisian law (life + 50 years) the *literary* work is public domain — but the *sound recordings* are a
separate neighbouring right held by the broadcaster.

Send an email to the Établissement de la Radio Tunisienne before making this public. Being a
preservation project that isn't monetising usually goes a long way, and it is a far better position to
be in than a takedown.

---

## Stack

| Layer | Choice |
|---|---|
| Framework | Next.js 15 (App Router, TypeScript, Turbopack) |
| DB | PostgreSQL + Prisma 7 (via the `pg` driver adapter) |
| Audio storage | Cloudflare R2, presigned URLs, direct browser ↔ R2 |
| Presence | SSE (`/api/presence`) over an in-process registry |
| Auth | Auth.js v5 credentials, a single `AdminUser` row |
| Styling | Design tokens in `app/globals.css`; Tailwind v4 for admin layout |

**Audio never passes through Next.** The `<audio>` element hits R2 directly, so range requests, seeking
and CDN caching are the storage layer's problem. Uploads go the same way in reverse: the browser gets a
presigned `PUT` and streams the file straight to the bucket.

---

## Getting started

```bash
cp .env.example .env          # works as-is for local dev
docker compose up -d          # Postgres :5435 + MinIO :9000 (console :9001)
pnpm install
pnpm prisma migrate dev       # create the schema
pnpm db:seed                  # 3 collections, 6 episodes, 1 admin
pnpm dev
```

- Site: <http://localhost:3000>
- Admin: <http://localhost:3000/admin> (credentials from `ADMIN_EMAIL` / `ADMIN_PASSWORD`)

Postgres is on host port **5435**, not 5432, so it doesn't fight a Postgres you already run.

Generate a real `AUTH_SECRET` with `openssl rand -base64 32`.

The seed is idempotent — every write is an upsert on a natural key, so it is safe to re-run.

### Scripts

| Command | Does |
|---|---|
| `pnpm dev` | dev server |
| `pnpm build` / `pnpm start` | production build and serve |
| `pnpm typecheck` | `tsc --noEmit` |
| `pnpm db:migrate` | create + apply a migration |
| `pnpm db:deploy` | apply migrations (production) |
| `pnpm db:seed` | seed |
| `pnpm db:studio` | Prisma Studio |

---

## Object storage

Anything speaking the S3 API works. `R2_ENDPOINT` selects which: set it for MinIO or any other
S3-compatible service, leave it blank and the Cloudflare R2 endpoint is derived from `R2_ACCOUNT_ID`.
No application code changes between the two.

### Local (MinIO) — the default

`docker compose up -d` starts MinIO alongside Postgres and creates the `aroui-audio` bucket. Nothing to
sign up for. Console at <http://localhost:9001>, login `arouiadmin` / `arouiadmin`.

CORS is wide open via `MINIO_API_CORS_ALLOW_ORIGIN` — the local equivalent of the bucket CORS policy
below, and the reason browser uploads work out of the box.

MinIO is for development. It's a single container with no CDN in front of it, so don't serve a public
archive from it.

### Production (Cloudflare R2)

1. Cloudflare dashboard → **R2** → create a bucket, e.g. `aroui-audio`.
2. **Manage R2 API Tokens** → create a token with **Object Read & Write** scoped to that bucket.
   Put the account id, access key id and secret into `.env`.
3. **CORS** — the browser uploads directly, so the bucket must allow it. In the bucket's settings add:

   ```json
   [
     {
       "AllowedOrigins": ["http://localhost:3000", "https://your-domain.tn"],
       "AllowedMethods": ["PUT", "GET", "HEAD"],
       "AllowedHeaders": ["content-type"],
       "ExposeHeaders": ["etag"],
       "MaxAgeSeconds": 3600
     }
   ]
   ```

   Without this, uploads fail in the browser with an opaque CORS error while `curl` works fine.

4. **Serving** — two options:
   - **Leave `R2_PUBLIC_BASE_URL` empty.** Playback uses presigned GET URLs (valid for
     `R2_SIGNED_URL_TTL`). Works immediately, but every listener gets a unique URL, so nothing is
     shared-cacheable.
   - **Bind a custom domain to the bucket and set `R2_PUBLIC_BASE_URL`** (e.g.
     `https://cdn.your-domain.tn`). Playback then uses plain public URLs that Cloudflare's CDN caches
     at the edge. **This is what you want for a listen-heavy archive** — the second listener onward is
     served from cache, not from R2.

## Importing recordings in bulk

The admin form is fine for one episode. For a folder of them:

```bash
pnpm import:audio                              # dry run — prints exactly what it would do
pnpm import:audio -- --apply                   # upload + create episodes
pnpm import:audio -- --apply --transcode       # re-encode to mono Opus first
pnpm import:audio -- --apply --prune-missing   # also drop rows whose audio object is gone
```

Options: `--dir <path>` (default `public`), `--collection <slug>`, `--bitrate 48k`.

It derives the slug from the filename, keeps the Latin filename as `titleFr`, reads the duration with
`music-metadata`, uploads, and spreads the stations evenly across the FM band. Idempotent — keyed on
slug, and it won't re-upload an object already in the bucket, so re-running after fixing a title is
cheap.

Arabic titles come from a lookup table at the top of [`scripts/import-audio.ts`](scripts/import-audio.ts).
They are transliterated from the Latin filenames and are **a starting point, not authoritative** — check
them in `/admin`.

### Encoding

Encode to **64 kbps mono Opus**, with an MP3 fallback for older iOS:

```bash
ffmpeg -i input.wav -c:a libopus -b:a 64k -ac 1 -application audio output.opus
ffmpeg -i input.wav -c:a libmp3lame -b:a 64k -ac 1 output.mp3
```

A 40-minute حكاية drops from ~38 MB to ~19 MB. That difference matters a great deal on Tunisian mobile
plans, and it is the single highest-leverage thing you can do for the listening experience.

---

## How it fits together

```text
app/
  page.tsx                    server component; published episodes → <RadioStage>, ISR 300
  h/[slug]/page.tsx           deep link, dial pre-tuned, generateStaticParams
  h/[slug]/opengraph-image.tsx  share card via next/og
  api/presence/route.ts       SSE listener count
  api/play/route.ts           playback heartbeat → PlayEvent
  api/admin/episodes/…        REST CRUD, admin-guarded
  api/admin/upload/route.ts   presigned R2 PUT
  admin/                      table + drag reorder, create/edit form, upload
components/
  Scene.tsx                   the skyline, stars, grain, vignette
  RadioStage.tsx              tuning state, the audio element, heartbeat, URL sync
  Dial.tsx                    pointer + touch + keyboard, snap-to-station
  Player.tsx                  transport, seek bar, spinning vinyl
lib/
  episodes.ts                 DB → client-safe `Station` (no R2 keys leak)
  r2.ts, presence.ts, session.ts, bidi.ts
prototype/                    the original HTML, the spec, a standalone ws presence server
```

### Deep links

Tuning the dial rewrites the address bar to `/h/<slug>` with `history.replaceState` — no navigation, no
re-render, but any share is a deep link. `/h/<slug>` mounts with the dial already on that station and
generates an OG card with the title in Rakkas. This is how the site actually spreads on WhatsApp.

### Play analytics

`POST /api/play` fires every 15 s while playing and once on `pagehide` (via `sendBeacon`). It carries
seconds actually *heard* — accumulated from `timeupdate` deltas, with jumps over 2 s discarded — so
scrubbing to the end does not report a full listen.

One `PlayEvent` per `(episode, anonymous session)`, and it only ever moves forward, so a late beacon
can't walk the number back. `Episode.playCount` counts distinct sessions and is incremented exactly
once, when the row is created. The episode edit page turns this into the number that matters: **how far
into a حكاية people get before they bail.**

The session id is an anonymous `httpOnly` cookie. It is not an account and is tied to nothing
identifying.

### Presence

Each open tab pings `GET /api/presence?id=<uuid>` every 20 s and gets the current count back. A tab
counts as present for 45 s after its last ping, and `DELETE` on the same route drops it immediately on
close. The `Listener` table is swept on every write, so it never grows.

This started as an SSE stream over an in-memory `Set`, which is correct for one long-lived Node process
and wrong anywhere that scales horizontally: each instance holds its own `Set`, so the count fragments
and every visitor is told they are alone. Serverless platforms also cut long-lived streams at the
function timeout. Polling a table is less elegant and actually correct.

`prototype/presence-server.js` is a standalone WebSocket version if you would rather run presence as its
own always-on process.

### Sound

Playback volume and mute live in the top bar, next to the clock, and persist across visits. iOS ignores
programmatic volume — there the hardware buttons are the control — but mute still works.

Next to it is the ambience menu: **طنين الراديو · مطر · ريح · بحر · كانون**. They layer, so you can put
rain behind the radio. All five are synthesised in the Web Audio graph by
[`lib/ambience.ts`](lib/ambience.ts) — filtered white and brown noise, slow LFOs for drift, and a small
scheduler for the brazier's crackle. **Zero bytes over the network**, which is the point on the mobile
plans this site is aimed at.

Everything directional is mirrored for RTL: the transport glyphs, the seek bar (the track starts at the
right edge, so a click 25% in from the right seeks to 25%), and the volume sliders.

### Theme

Two hand-built palettes, not one inverted: `night` (the Sunday broadcast) and `day` (midday medina,
whitewash and cobalt shutters). The first visit picks from the visitor's own clock — the site is about a
time of day — and the choice is then remembered. A blocking inline script in the root layout sets
`data-theme` before first paint so the page never flashes the wrong palette.

---

## Deploying (Hetzner + Docker + Caddy)

Build and run the app, point Caddy at it, and give SSE room to breathe:

```caddy
radio.your-domain.tn {
    encode zstd gzip

    # SSE must not be buffered or the listener count arrives in bursts.
    @sse path /api/presence
    reverse_proxy @sse localhost:3000 {
        flush_interval -1
    }

    reverse_proxy localhost:3000
}
```

Set `NEXT_PUBLIC_SITE_URL` to the public origin so canonical URLs and OG images resolve. Run
`pnpm db:deploy` on release, not `migrate dev`.

---

## Known limits

- **Presence is per-process** (see above).
- **Satori has no bidi pass.** `next/og` shapes Arabic glyphs correctly but lays words out in source
  order, so `lib/bidi.ts` reorders them before rendering the share card. It is a word-level
  approximation of UAX #9 — fine for short titles, not for body text. Verified by rendering, not
  assumed.
- **Duration is editable.** `music-metadata` reads it from the uploaded object server-side, because the
  dial needs a duration before any `<audio>` element loads. It cannot read every container, so the
  field stays hand-editable rather than silently showing `0:00`.

## After v1

- **Collections as a second dial band** — السيرة الهلالية / نوادر جحا / خرافات الصغار.
- **Transcripts.** The highest-value addition by far: it would make the whole archive searchable.
  Whisper handles Tunisian Darija poorly out of the box — test `whisper-large-v3` with an Arabic prompt
  before committing to it.
- **Sleep timer.** People will fall asleep to these. Ten lines, disproportionate payoff.
- **نهار الأحد** — a weekly featured episode, since Sunday is when he actually broadcast.
