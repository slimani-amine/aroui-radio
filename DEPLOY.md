# Deploying to Vercel

The app is ready for Vercel. What it still needs is a **hosted database** and **hosted object storage** —
the local Docker Postgres and MinIO are not reachable from a deployment.

Supabase covers both from one account and asks for no payment card, which is why it's used below. Any
S3-compatible storage works: only `R2_ENDPOINT` and the keys change.

---

## 1. Database and storage

At <https://supabase.com>, create a project. Then collect four things:

**Connection string** — Project Settings → Database → Connection string → **Transaction pooler** (port
6543, *not* 5432). Serverless functions open a connection per invocation and will exhaust a direct
Postgres connection limit; the pooler is what makes that safe.

**Storage bucket** — Storage → New bucket, named `aroui-audio`. Leave it private; the app serves
presigned URLs.

**S3 credentials** — Project Settings → Storage → S3 access keys → New access key. Note the access key
id, the secret, and the S3 endpoint, which looks like
`https://<project-ref>.supabase.co/storage/v1/s3`.

**CORS** — the browser uploads straight to storage from `/admin`, so the bucket must allow `PUT` from
your deployed origin. Without it uploads fail in the browser while `curl` works fine.

---

## 2. Migrate and seed the hosted database

Point your local `.env` at the hosted database temporarily and run:

```bash
pnpm db:deploy        # apply migrations (not `migrate dev` — never on production)
pnpm db:seed          # creates the admin user from ADMIN_EMAIL / ADMIN_PASSWORD
```

Set a real `ADMIN_PASSWORD` in `.env` before seeding. The default `changeme` is fine for Docker on your
laptop and not for anything with a public URL.

---

## 3. Re-upload the recordings

The 9 MP3s are in local MinIO, which the deployment cannot see. They are still on disk in
`media/source/`, so with `.env` pointing at the hosted storage:

```bash
pnpm import:audio -- --dir media/source              # dry run, shows what it would do
pnpm import:audio -- --dir media/source --apply      # upload + create episodes
```

It's keyed on slug, so if the episode rows already exist it updates them rather than duplicating.

---

## 4. Deploy

```bash
npx vercel login
npx vercel            # preview deployment
npx vercel --prod     # production
```

`vercel login` is interactive, so it has to be you.

There is no git repository here, so the CLI uploads the directory directly. `.vercelignore` keeps
`media/` and `prototype/` out of the upload. If you'd rather deploy from GitHub, `git init` and push
first, then import the repo in the Vercel dashboard.

---

## 5. Environment variables

Set these in the Vercel dashboard (Project → Settings → Environment Variables), for **Production,
Preview and Development** — `prisma generate` runs during install and the build will fail confusingly if
`DATABASE_URL` is missing from any environment you build.

| Variable | Value |
|---|---|
| `DATABASE_URL` | Supabase **transaction pooler** URL (port 6543) |
| `AUTH_SECRET` | `openssl rand -base64 32` — generate a fresh one, don't reuse the dev value |
| `ADMIN_EMAIL` | your admin login |
| `ADMIN_PASSWORD` | only needed if you re-run the seed |
| `R2_ENDPOINT` | `https://<project-ref>.supabase.co/storage/v1/s3` |
| `R2_REGION` | the region shown next to your S3 keys, e.g. `eu-central-1` |
| `R2_ACCESS_KEY_ID` | from Supabase S3 access keys |
| `R2_SECRET_ACCESS_KEY` | from Supabase S3 access keys |
| `R2_BUCKET` | `aroui-audio` |
| `NEXT_PUBLIC_SITE_URL` | your deployed origin, e.g. `https://aroui.vercel.app` |

Leave `R2_ACCOUNT_ID` and `R2_PUBLIC_BASE_URL` unset. The first is only for Cloudflare R2; the second
switches playback to unsigned public URLs, which you want only once a CDN-backed custom domain is bound
to the bucket.

`NEXT_PUBLIC_SITE_URL` must be right or the OG share cards will point at localhost.

---

## Notes specific to this deployment

**Region.** Vercel defaults to Washington DC. For a Tunisian audience, `cdg1` (Paris) or `fra1`
(Frankfurt) roughly halves the round trip. Set it under Project → Settings → Functions. Audio is served
straight from storage, so this affects page loads, not playback.

**Presence.** Rewritten for this deployment. It was an SSE stream over an in-memory `Set`, which
fragments across serverless instances and gets cut at the function timeout. It's now a 20-second poll
against a `Listener` table, which is accurate on any number of instances. See the README.

**Duration probing.** `probeAudio` reads the uploaded object back to parse its duration, so the admin
pages declare `maxDuration = 60`. Free-plan function limits are lower than that; if uploads of long
recordings time out, the duration field is hand-editable and everything else still works.

**Playback bandwidth.** Audio never passes through Vercel — the browser fetches presigned URLs directly
from storage, so listening counts against your storage provider's bandwidth, not Vercel's.

**Before it's public.** The recordings are ERTT / Radio Tunisienne archive material; the README covers
the rights position. If you want the site up before that's settled, Vercel's Deployment Protection
(Project → Settings → Deployment Protection) puts the whole thing behind a login, and episodes can be
left unpublished so nothing appears on the dial.
