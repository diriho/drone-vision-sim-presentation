import { useLive } from '../hooks'
import { sceneById } from '../../show/timeline'
import { Title } from './Title'
import { Platform } from './Platform'
import { Architecture } from './Architecture'
import { Detect } from './Detect'
import { Localize } from './Localize'
import { Search } from './Search'
import { Control } from './Control'
import { Approach } from './Approach'
import { Arrival } from './Arrival'
import { Closing } from './Closing'
import { Challenges, Milestones } from './Appendix'

/** Keep the six slide rail while the detail inside each scene evolves. */
export function OpeningScene() {
  return useLive() < sceneById('platform').start ? <Title /> : <Platform />
}

export function PerceptionScene() {
  const t = useLive()
  if (t < sceneById('detect').start) return <Architecture />
  return t < sceneById('localize').start ? <Detect /> : <Localize />
}

export function AcquisitionScene() {
  return useLive() < sceneById('control').start ? <Search /> : <Control />
}

export function ApproachScene() {
  return useLive() < sceneById('arrival').start ? <Approach /> : <Arrival />
}

export function EvidenceScene() {
  return useLive() < sceneById('milestones').start ? <Closing /> : <Milestones />
}

export function NextStepsScene() {
  return <Challenges />
}
