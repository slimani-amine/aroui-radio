import 'dotenv/config'
import bcrypt from 'bcryptjs'
import { prisma } from '../lib/prisma'

// Idempotent: every write is an upsert keyed on a natural unique column, so this
// runs cleanly against an empty database and safely against a populated one.

const COLLECTIONS = [
  { slug: 'sira-hilaliya', titleAr: 'السيرة الهلالية' },
  { slug: 'nawader-jha', titleAr: 'نوادر جحا' },
  { slug: 'khourafat-sghar', titleAr: 'خرافات الصغار' },
]

// The six stations from the prototype dial. `audioKey` points at objects that do
// not exist yet — upload real recordings through /admin and these get replaced.
const EPISODES = [
  {
    slug: 'jazia-hilaliya',
    titleAr: 'الجازية الهلالية',
    titleFr: 'La Jazia Hilalienne',
    descriptionAr: 'من السيرة الهلالية · رواية الأحد',
    frequency: '88.2',
    dialOrder: 0,
    collectionSlug: 'sira-hilaliya',
    durationSec: 2412,
    airedOn: new Date('1966-03-13T19:00:00Z'),
  },
  {
    slug: 'ali-baba',
    titleAr: 'حكاية علي بابا',
    titleFr: 'Ali Baba',
    descriptionAr: 'ليالي · نسخة العروي بالدارجة',
    frequency: '91.5',
    dialOrder: 1,
    collectionSlug: 'khourafat-sghar',
    durationSec: 1980,
    airedOn: new Date('1964-11-08T19:00:00Z'),
  },
  {
    slug: 'jha-w-lhmar',
    titleAr: 'جحا والحمار',
    titleFr: 'Jha et son âne',
    descriptionAr: 'نوادر · ضحك ودروس',
    frequency: '94.8',
    dialOrder: 2,
    collectionSlug: 'nawader-jha',
    durationSec: 1145,
    airedOn: new Date('1963-05-19T19:00:00Z'),
  },
  {
    slug: 'ommi-sissi',
    titleAr: 'أمّي سيسي',
    titleFr: 'Ommi Sissi',
    descriptionAr: 'خرافة الصغار · مساء الأحد',
    frequency: '98.1',
    dialOrder: 3,
    collectionSlug: 'khourafat-sghar',
    durationSec: 1620,
    airedOn: null,
  },
  {
    slug: 'sabaa-bnat',
    titleAr: 'سبع بنات وسبع أولاد',
    titleFr: 'Sept filles et sept garçons',
    descriptionAr: 'من التراث الشفوي التونسي',
    frequency: '101.4',
    dialOrder: 4,
    collectionSlug: 'khourafat-sghar',
    durationSec: 2040,
    airedOn: null,
  },
  {
    slug: 'bagrat-lytama',
    titleAr: 'بقرة اليتامى',
    titleFr: "La vache des orphelins",
    descriptionAr: 'خرافة · تسجيل الإذاعة الوطنية',
    frequency: '104.7',
    dialOrder: 5,
    collectionSlug: 'sira-hilaliya',
    durationSec: 2280,
    airedOn: new Date('1968-01-21T19:00:00Z'),
  },
]

async function main() {
  const collections = new Map<string, string>()
  for (const c of COLLECTIONS) {
    const row = await prisma.collection.upsert({
      where: { slug: c.slug },
      update: { titleAr: c.titleAr },
      create: c,
    })
    collections.set(c.slug, row.id)
  }
  console.log(`✔ ${COLLECTIONS.length} collections`)

  for (const e of EPISODES) {
    const { collectionSlug, ...rest } = e
    const collectionId = collections.get(collectionSlug)!
    // Roughly what 64kbps mono Opus weighs — replaced on real upload.
    const sizeBytes = Math.round((e.durationSec * 64_000) / 8)
    await prisma.episode.upsert({
      where: { slug: e.slug },
      update: { ...rest, collectionId },
      create: {
        ...rest,
        collectionId,
        audioKey: `episodes/${e.slug}.opus`,
        sizeBytes,
        published: true,
      },
    })
  }
  console.log(`✔ ${EPISODES.length} episodes`)

  const email = process.env.ADMIN_EMAIL
  const password = process.env.ADMIN_PASSWORD
  if (email && password) {
    const passwordHash = await bcrypt.hash(password, 12)
    await prisma.adminUser.upsert({
      where: { email },
      update: { passwordHash },
      create: { email, passwordHash },
    })
    console.log(`✔ admin ${email}`)
  } else {
    console.log('… no ADMIN_EMAIL / ADMIN_PASSWORD set, skipping admin user')
  }
}

main()
  .then(() => prisma.$disconnect())
  .catch(async (err) => {
    console.error(err)
    await prisma.$disconnect()
    process.exit(1)
  })
