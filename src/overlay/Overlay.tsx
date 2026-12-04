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

/**
 * A soft wash down each edge of the stage.
 *
 * Scenes put their text in the outer columns while the airframe works in the
 * middle, and a held frame is read for minutes rather than glanced at - so
 * wherever a dark propeller passes behind a paragraph it has to stop being a
 * contrast problem. The wash is the room's own background colour, falling off
 * to nothing well before the onboard feed, so it reads as depth rather than
 * as a panel.
 */
function EdgeWash() {
  return (
    <>
      <div className="edge-wash left" />
      <div className="edge-wash right" />
    </>
  )
}

export function Overlay() {
  const id = useShow((s) => s.scene.id)

  return (
    <>
      {/* First, so every scene's content sits above it. */}
      <EdgeWash />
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
