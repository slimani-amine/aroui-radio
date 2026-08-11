# خرافات العروي — Next.js + Postgres build spec

Turning the HTML prototype into a real app: episodes in Postgres, audio on object storage, an admin to add حكايات without touching code, and live listener presence.

---

## 1. Stack

| Layer | Choice | Why |
|---|---|---|
| Framework | Next.js 15 (App Router) | Server components for the episode list = free SEO in Arabic |
| DB | PostgreSQL + Prisma | Your default; episode metadata is trivially relational |
| Audio storage | Cloudflare R2 (or Bunny Stream) | Zero egress fees — a 40-minute حكاية at 64kbps mono is ~19MB, and this is a listen-heavy site. S3 egress would hurt |
| Presence | Postgres `LISTEN/NOTIFY` via a tiny SSE route, or Supabase Realtime | Avoids adding Redis just for a counter |
| Auth (admin only) | Auth.js credentials, single admin row | No public accounts in v1 |
| Deploy | Hetzner + Docker + Caddy | Same pattern as your landing-page platform |

**Don't put the audio through Next.js.** Serve signed R2 URLs directly to the `<audio>` element so range requests, seeking, and CDN caching are handled by the storage layer.

---

## 2. Schema

```prisma
model Episode {
  id          String   @id @default(cuid())
  slug        String   @unique          // "jazia-hilaliya"
  titleAr     String                    // "الجازية الهلالية"
  titleFr     String?
  descriptionAr String?  @db.Text
  frequency   String                    // "88.2" — dial label, purely cosmetic
  dialOrder   Int                       // position on the dial, 0-indexed
  audioKey    String                    // R2 object key
  durationSec Int
  sizeBytes   Int
  coverKey    String?
  collection  Collection @relation(fields: [collectionId], references: [id])
  collectionId String
  airedOn     DateTime?                 // original broadcast date if known
  published   Boolean  @default(false)
  playCount   Int      @default(0)
  createdAt   DateTime @default(now())
  updatedAt   DateTime @updatedAt

  @@index([published, dialOrder])
}

model Collection {
  id        String   @id @default(cuid())
  slug      String   @unique            // "sira-hilaliya" | "nawader-jha" | "khourafat-sghar"
  titleAr   String
  episodes  Episode[]
}

model PlayEvent {
  id         String   @id @default(cuid())
  episodeId  String
  episode    Episode  @relation(fields: [episodeId], references: [id], onDelete: Cascade)
  sessionId  String                     // anonymous cookie, not a user
  secondsHeard Int    @default(0)
  createdAt  DateTime @default(now())

  @@index([episodeId, createdAt])
}

model AdminUser {
  id           String @id @default(cuid())
  email        String @unique
  passwordHash String
}
```

`PlayEvent` is what makes this worth a database — you'll find out which خرافة people actually finish versus which they bail on at 4 minutes.

---

## 3. Routes

```
app/
  layout.tsx                 dir="rtl" lang="ar", font preload
  page.tsx                   server component → dial + player, episodes fetched at build/ISR
  h/[slug]/page.tsx          deep link to one حكاية (shareable, generates OG image)
  api/
    presence/route.ts        SSE stream, listener count
    play/route.ts            POST heartbeat every 15s → upsert PlayEvent.secondsHeard
    admin/episodes/route.ts  CRUD, admin-guarded
    admin/upload/route.ts    returns a presigned R2 PUT URL
  admin/
    page.tsx                 episode table, drag to reorder dialOrder
    [id]/page.tsx            edit form + audio upload
```

Revalidate the homepage with `revalidate: 300` and an on-demand `revalidatePath('/')` when an episode is published.

---

## 4. Things the prototype glossed over

**Duration metadata.** Read it server-side on upload with `music-metadata` rather than trusting the browser — the dial needs a duration before the audio element loads.

**Deep links.** `/h/jazia-hilaliya` should tune the dial to that station on mount and render an OG image with the title in Rakkas. This is how the site actually spreads on WhatsApp.

**Rights.** Most El Aroui recordings sit with the ERTT / Radio Tunisienne archive. He died in 1971, so under Tunisian law (life + 50 years) the *literary* work is public domain, but the *sound recordings* are a separate right held by the broadcaster. Worth an email to the Établissement de la Radio Tunisienne before you make it public — the fact that you're preserving and not monetising usually goes a long way, and it's a much better position than a takedown.

**Mobile data.** Encode to 64kbps mono Opus (fallback MP3 for older iOS). A 40-minute حكاية drops from ~38MB to ~19MB, which matters a lot on Tunisian mobile plans.

---

## 5. Claude Code prompt

Paste this into a fresh repo:

> Build a Next.js 15 App Router app called `aroui-radio` — an Arabic RTL web player for the Tunisian radio storyteller Abdelaziz El Aroui's خرافات.
>
> **Stack:** Next.js 15 (App Router, TypeScript), Prisma + PostgreSQL, Tailwind, Auth.js (credentials, admin only), Cloudflare R2 via `@aws-sdk/client-s3` presigned URLs.
>
> **Core concept:** the homepage is a single full-screen scene — a night-time Tunis skyline — with a vintage radio tuning dial as the primary navigation. Each published episode is a "station" on the dial. Dragging the needle (mouse, touch, and arrow keys) tunes to that episode and loads it into a floating player bar pinned to the bottom.
>
> **Build in this order:**
> 1. Prisma schema per the models above (Episode, Collection, PlayEvent, AdminUser), migration, and a seed script with 6 placeholder episodes.
> 2. Homepage as a server component fetching published episodes ordered by `dialOrder`, passing them to a `<Dial>` client component. ISR with `revalidate: 300`.
> 3. `<Dial>`: absolute-positioned tick marks, station frequency labels, draggable needle with pointer events. Snap to nearest station on release. Full keyboard support with `role="slider"` and correct aria-value attributes.
> 4. `<Player>`: HTML5 audio, play/pause/prev/next, seekable progress bar, spinning vinyl artwork, auto-advance on ended.
> 5. `/h/[slug]` — same page, dial pre-tuned to that episode. `generateMetadata` with OG image via `next/og` showing the title.
> 6. `POST /api/play` — heartbeat every 15s from the player, upserts `PlayEvent.secondsHeard` keyed by an anonymous `sessionId` cookie. Increments `Episode.playCount` once per session.
> 7. `GET /api/presence` — SSE endpoint holding a server-side in-memory Set of connected client IDs, pushing the count on connect/disconnect. Show it in the top bar.
> 8. Admin at `/admin`, protected by Auth.js middleware: table of episodes, drag-to-reorder writing `dialOrder`, create/edit form, and audio upload that requests a presigned PUT from `/api/admin/upload`, uploads directly to R2 from the browser, then parses duration with `music-metadata` in a server action.
>
> **Design direction — follow this precisely:**
> - Palette: night `#0C121C`, deep slate `#141F2E`, jasmine `#F4EBD6`, brass `#C99A45`, madder red `#9A2B27` (needle only).
> - Type: Rakkas for display headings, Tajawal 300/400/500 for body, IBM Plex Mono for frequencies, timecodes, and the clock. Arabic-first — no Latin fallback fonts on Arabic text.
> - The skyline is inline SVG, two parallax layers, with minaret silhouettes and a handful of brass-lit windows. Add a subtle SVG-turbulence grain overlay and a radial vignette.
> - Copy is in Tunisian Darija, not Modern Standard Arabic. Example microcopy: "جرّ الإبرة ولا استعمل ← → باش تبدّل الحكاية".
> - Respect `prefers-reduced-motion`, keep visible focus rings, and make the dial usable at 380px wide.
>
> Use `pnpm`. Include a `docker-compose.yml` with Postgres for local dev, a `.env.example`, and a `README.md` covering setup and R2 bucket configuration. Write the seed script so it runs cleanly against an empty database.

---

## 6. After v1

- **Collections view** — group by السيرة الهلالية / نوادر جحا / خرافات الصغار as a second dial band.
- **Transcripts.** Whisper handles Tunisian Darija poorly out of the box, but transcripts would make the whole archive searchable and are the single highest-value addition. Worth testing `whisper-large-v3` with an Arabic prompt before committing.
- **Sleep timer.** People will fall asleep to these. Ten lines of work, disproportionate payoff.
- **"نهار الأحد"** — a weekly featured episode, since that's when he actually broadcast.
