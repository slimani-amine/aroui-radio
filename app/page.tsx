import { Scene } from '@/components/Scene'
import { RadioStage } from '@/components/RadioStage'
import { getPublishedStations } from '@/lib/episodes'

// Server-rendered so the episode titles are in the HTML — the whole point of
// putting an Arabic archive on the open web. Revalidated on a timer, and
// immediately via revalidatePath('/') whenever an episode is published.
export const revalidate = 300

export default async function HomePage() {
  const stations = await getPublishedStations()

  return (
    <>
      <Scene />
      <RadioStage stations={stations} />
    </>
  )
}
