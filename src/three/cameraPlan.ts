import * as THREE from 'three'
import { ambient } from '../show/ambient'
import { droneAt } from '../show/flightPlan'
import { sceneById } from '../show/timeline'
import { clamp, ramp, smootherstep } from '../lib/math'

export interface Layout {
  /** 1 = the onboard feed fills the stage, 0 = it is an inset panel. */
  onboardWeight: number
  /** 0 hides the onboard feed entirely. */
  onboardShown: number
}

export function layoutAt(t: number): Layout {
  const detect = sceneById('detect').start
  const search = sceneById('search').start
  const arrival = sceneById('arrival').start
  const closing = sceneById('closing').start

  // Every one of these windows opens *after* its scene boundary, never across
  // it. A scene holds on its last frame, so a transition straddling a boundary
  // would be left frozen half-finished while the presenter talked over it.
  // Onboard appears as the detection scene opens, and takes the stage.
  const appear = ramp(t, detect + 0.3, detect + 3.6)
  // It hands the stage back to the external camera for the search.
  const hand = ramp(t, search + 0.3, search + 3.4)
  // It leaves once the drone has landed.
  const leave = ramp(t, arrival + 11, arrival + 13.5)
  const gone = ramp(t, closing + 0.2, closing + 1.8)

  const onboardWeight = clamp(smootherstep(appear) * (1 - smootherstep(hand)))
  const onboardShown = clamp(smootherstep(appear) * (1 - Math.max(smootherstep(leave), smootherstep(gone))))
  return { onboardWeight, onboardShown }
}

/**
 * Pose of the onboard camera: the mount at the front of the bottom plate.
 * Returned as a position, a forward direction and a roll, so the renderer can
 * aim a real THREE camera at it rather than juggling quaternion order.
 */
export function onboardPose(t: number, amb = ambient()): {
  pos: THREE.Vector3
  forward: THREE.Vector3
  roll: number
} {
  const d = droneAt(t, amb)
  // Body forward in world space. Map +Y is world -Z.
  const cy = Math.cos(d.yaw)
  const sy = Math.sin(d.yaw)
  const fwd = new THREE.Vector3(cy, 0, -sy)
  const right = new THREE.Vector3(sy, 0, cy)

  // Mount offset: front edge of the bottom plate, a little below it.
  const pos = new THREE.Vector3(d.x, d.z, -d.y)
    .add(fwd.clone().multiplyScalar(0.126))
    .add(new THREE.Vector3(0, -0.02, 0))

  // The mount tilts the lens down. The airframe's own pitch adds to it.
  // The mount puts the lens well below level: the manual's 60 deg, which is
  // what lets one camera see the floor ahead and the ground underneath.
  const MOUNT_TILT = 0.75 // rad below level
  const tilt = MOUNT_TILT + d.pitch
  const forward = fwd
    .clone()
    .multiplyScalar(Math.cos(tilt))
    .add(new THREE.Vector3(0, -Math.sin(tilt), 0))
    .add(right.clone().multiplyScalar(0))
    .normalize()

  return { pos, forward, roll: d.roll }
}
