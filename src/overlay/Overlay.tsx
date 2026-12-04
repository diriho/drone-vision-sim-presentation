/**
 * Picks the overlay for the scene the clock is in. Mounting only the current
 * scene is what keeps the show safe to scrub: there is never a second scene's
 * animation still running somewhere off screen.
 */

import { useShow } from '../show/store'
import { Title } from './scenes/Title'
import { Platform } from './scenes/Platform'
import { Architecture } from './scenes/Architecture'
import { Detect } from './scenes/Detect'
import { Localize } from './scenes/Localize'
import { Search } from './scenes/Search'
import { Control } from './scenes/Control'
import { Approach } from './scenes/Approach'
import { Arrival } from './scenes/Arrival'
import { Closing } from './scenes/Closing'
import { Challenges, Milestones } from './scenes/Appendix'
import { SceneBadge } from './SceneBadge'

export function Overlay() {
  const id = useShow((s) => s.scene.id)

  return (
    <>
      {id === 'title' && <Title />}
      {id === 'platform' && <Platform />}
      {id === 'architecture' && <Architecture />}
      {id === 'detect' && <Detect />}
      {id === 'localize' && <Localize />}
      {id === 'search' && <Search />}
      {id === 'control' && <Control />}
      {id === 'approach' && <Approach />}
      {id === 'arrival' && <Arrival />}
      {id === 'closing' && <Closing />}
      {id === 'milestones' && <Milestones />}
      {id === 'challenges' && <Challenges />}
      {/* After the scene, so a scene's scrim can never wash it out. */}
      <SceneBadge />
    </>
  )
}
