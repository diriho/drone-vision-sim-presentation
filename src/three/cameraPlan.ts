/**
 * The external cinematic camera, and the split between the two viewports.
 *
 * Each scene owns a shot. The move between two shots happens at the *start* of
 * the incoming scene, never at the end of the outgoing one - because a scene
 * now holds on its final frame for as long as the presenter talks, and a move
 * that ran at the end of a scene would arrive at the next scene's framing
 * while the presenter was still on this one.
 *
 * Moves are flown on an arc rather than a straight line, and the whole rig
 * floats on the ambient clock, so a held frame keeps breathing instead of
 * freezing.
 */

import * as THREE from 'three'
import { ambient } from '../show/ambient'
import { droneAt, SIGN_BEARING, STOP_SIGN } from '../show/flightPlan'
import { sceneById } from '../show/timeline'
import { clamp, drift, lerp, ramp, smootherstep } from '../lib/math'
import { toWorld } from './Props'

export interface CamShot {
  pos: THREE.Vector3
  look: THREE.Vector3
  fov: number
}

const v = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z)

/** Orbit around a point at a radius and height. */
function orbit(center: THREE.Vector3, angle: number, radius: number, height: number): THREE.Vector3 {
  return v(center.x + Math.cos(angle) * radius, center.y + height, center.z + Math.sin(angle) * radius)
}

const tmpA = new THREE.Vector3()
const tmpB = new THREE.Vector3()

function blend(a: CamShot, b: CamShot, k: number): CamShot {
  const t = smootherstep(k)
  return {
    pos: tmpA.copy(a.pos).lerp(b.pos, t).clone(),
    look: tmpB.copy(a.look).lerp(b.look, t).clone(),
    fov: lerp(a.fov, b.fov, t),
  }
}

/**
 * A move between two shots, flown as an arc: positions are interpolated and
 * then pushed out sideways and up, peaking mid-move. A straight lerp between
 * two camera positions reads as a slide down a rail; a drone operator's move
 * curves.
 */
function blendArc(a: CamShot, b: CamShot, k: number): CamShot {
  const e = smootherstep(k)
  const pos = a.pos.clone().lerp(b.pos, e)
  const look = a.look.clone().lerp(b.look, e)
  const delta = b.pos.clone().sub(a.pos)
  const len = delta.length()
  if (len > 1e-4) {
    const lateral = v(-delta.z, 0, delta.x).normalize()
    const bulge = Math.sin(Math.PI * e) * Math.min(0.3, len * 0.17)
    pos.addScaledVector(lateral, bulge)
    pos.y += bulge * 0.4
  }
  return { pos, look, fov: lerp(a.fov, b.fov, e) }
}

export function cameraAt(t: number, amb = ambient()): CamShot {
  const d = droneAt(t, amb)
  const dronePos = v(d.x, d.z, -d.y)
  const signPos = v(...toWorld(STOP_SIGN.x, STOP_SIGN.y, STOP_SIGN.z))

  const S = {
    title: sceneById('title'),
    platform: sceneById('platform'),
    arch: sceneById('architecture'),
    detect: sceneById('detect'),
    localize: sceneById('localize'),
    search: sceneById('search'),
    control: sceneById('control'),
    approach: sceneById('approach'),
    arrival: sceneById('arrival'),
    closing: sceneById('closing'),
    milestones: sceneById('milestones'),
  }

  /* --- 1. opening: a slow low orbit of the grounded airframe ----------- */
  const shotTitle: CamShot = (() => {
    const k = ramp(t, S.title.start, S.title.end)
    const a = -0.35 + k * 1.05
    return {
      pos: orbit(v(0, 0.06, 0), a, lerp(1.5, 1.0, smootherstep(k)), lerp(0.46, 0.26, smootherstep(k))),
      look: v(0, lerp(0.1, 0.06, k), 0),
      fov: lerp(34, 29, k),
    }
  })()

  /* --- 2. the platform: travel across the airframe, part by part ------- */
  const shotPlatform: CamShot = (() => {
    const l = t - S.platform.start
    const legs: Array<[number, CamShot]> = [
      // [start second, shot]
      [0, { pos: v(0.56, 0.3, 0.5), look: v(0, 0.03, 0.02), fov: 30 }],
      [5, { pos: v(-0.33, 0.14, 0.42), look: v(0, 0.0, 0.11), fov: 28 }], // camera mount
      [10, { pos: v(-0.3, 0.33, -0.34), look: v(0, 0.05, -0.01), fov: 30 }], // Pi + HUT
      [15, { pos: v(0.46, 0.16, -0.38), look: v(0.02, -0.01, -0.02), fov: 31 }], // battery + ToF
      // Pull out to a complete three-quarter view for the hold. A detail shot
      // is the wrong frame to leave a presenter talking over, and the look
      // point sits left of the airframe so the text column stays clear of it.
      [18.4, { pos: v(0.82, 0.44, 0.68), look: v(-0.1, 0.055, 0.03), fov: 30 }],
      [20, { pos: v(0.82, 0.44, 0.68), look: v(-0.1, 0.055, 0.03), fov: 30 }],
    ]
    for (let i = 0; i < legs.length - 1; i++) {
      const [t0, a] = legs[i]
      const [t1, b] = legs[i + 1]
      if (l < t1) return blend(a, b, ramp(l, t0 + 0.6, t1))
    }
    return legs[legs.length - 1][1]
  })()

  /* --- 3. architecture: wide, airframe low in frame, then the climb ---- */
  const shotArch: CamShot = (() => {
    const k = ramp(t, S.arch.start, S.arch.start + 6)
    const climb = ramp(t, S.arch.start + 13, S.arch.end + 2)
    return {
      pos: blend(
        { pos: v(0.72, 0.42, 1.08), look: v(0, 0.1, 0), fov: 32 },
        { pos: v(0.88, 0.56, 1.26), look: v(0, 0.32, 0), fov: 34 },
        k,
      ).pos.lerp(v(0.98, 0.78, 1.38), smootherstep(climb)),
      // Looking above the airframe keeps it in the lower third, clear of
      // the pipeline board.
      look: v(0, lerp(0.5, 0.86, smootherstep(climb)), 0),
      fov: 34,
    }
  })()

  /* --- 4-5. perception: the external camera is the inset, held steady -- */
  const shotPerception: CamShot = (() => {
    const k = ramp(t, S.detect.start, S.localize.end)
    const a = 0.55 + k * 0.9
    return {
      pos: orbit(dronePos, a, 1.25, 0.38),
      look: dronePos.clone().add(v(0, -0.02, 0)),
      fov: 33,
    }
  })()

  /* --- 6. search: high three-quarter view so the yaw sweep reads ------- */
  const shotSearch: CamShot = (() => {
    const k = ramp(t, S.search.start, S.search.end)
    return {
      pos: v(
        lerp(1.78, 1.42, smootherstep(k)),
        lerp(1.02, 0.86, smootherstep(k)),
        lerp(1.25, 0.98, smootherstep(k)),
      ),
      look: dronePos.clone().add(v(0, -0.12, 0)),
      fov: lerp(36, 33, k),
    }
  })()

  /* --- 7. control: side-on, drone and sign both in frame --------------- */
  const shotControl: CamShot = (() => {
    const k = ramp(t, S.control.start, S.control.end)
    const mid = dronePos.clone().lerp(signPos, 0.35)
    return {
      pos: orbit(mid, -0.15 + k * 0.45, lerp(2.15, 1.85, smootherstep(k)), lerp(0.95, 0.78, smootherstep(k))),
      look: mid.add(v(0, -0.05, 0)),
      fov: 34,
    }
  })()

  /* --- 8. approach: a tracking camera that leads the drone in ---------- */
  const shotApproach: CamShot = (() => {
    const k = ramp(t, S.approach.start, S.approach.end)
    // Start wide and to the side, end close over the shoulder.
    const side = v(
      Math.cos(SIGN_BEARING + Math.PI / 2),
      0,
      -Math.sin(SIGN_BEARING + Math.PI / 2),
    )
    const behind = v(-Math.cos(SIGN_BEARING), 0, Math.sin(SIGN_BEARING))
    const wide = dronePos
      .clone()
      .add(side.clone().multiplyScalar(1.55))
      .add(behind.clone().multiplyScalar(0.5))
      .add(v(0, 0.6, 0))
    const close = dronePos
      .clone()
      .add(side.clone().multiplyScalar(0.78))
      .add(behind.clone().multiplyScalar(1.05))
      .add(v(0, 0.42, 0))
    const mid = dronePos.clone().lerp(signPos, 0.45)
    return {
      pos: wide.lerp(close, smootherstep(k)),
      look: mid.add(v(0, -0.03, 0)),
      fov: lerp(36, 31, k),
    }
  })()

  /* --- 9. arrival: settle, then look along the standoff ---------------- */
  const shotArrival: CamShot = (() => {
    const k = ramp(t, S.arrival.start, S.arrival.end)
    const mid = dronePos.clone().lerp(signPos, 0.5)
    const side = v(Math.cos(SIGN_BEARING + Math.PI / 2), 0, -Math.sin(SIGN_BEARING + Math.PI / 2))
    return {
      pos: mid
        .clone()
        .add(side.multiplyScalar(lerp(1.35, 1.6, smootherstep(k))))
        .add(v(0, lerp(0.5, 0.68, smootherstep(k)), 0)),
      look: mid.add(v(0, -0.02, 0)),
      fov: 32,
    }
  })()

  /* --- 10. closing: a slow orbit of the finished scene ----------------- */
  const shotClosing: CamShot = (() => {
    const k = ramp(t, S.closing.start, S.closing.end + 2)
    const mid = dronePos.clone().lerp(signPos, 0.5)
    return {
      pos: orbit(mid, 1.5 + k * 1.1, lerp(1.3, 1.75, smootherstep(k)), lerp(0.45, 0.8, smootherstep(k))),
      look: mid.add(v(0, 0.03, 0)),
      fov: 33,
    }
  })()

  /* --- appendix: a quiet wide hold behind the board -------------------- */
  const shotAppendix: CamShot = {
    pos: v(1.6, 1.15, 2.0),
    look: v(-0.1, 0.18, -0.35),
    fov: 34,
  }

  // One leg per scene, in order. The incoming leg owns the move.
  const legs: Array<{ start: number; shot: CamShot }> = [
    { start: S.title.start, shot: shotTitle },
    { start: S.platform.start, shot: shotPlatform },
    { start: S.arch.start, shot: shotArch },
    { start: S.detect.start, shot: shotPerception },
    { start: S.search.start, shot: shotSearch },
    { start: S.control.start, shot: shotControl },
    { start: S.approach.start, shot: shotApproach },
    { start: S.arrival.start, shot: shotArrival },
    { start: S.milestones.start, shot: shotAppendix },
    { start: S.closing.start, shot: shotClosing },
  ]

  // Authored seconds the move takes. The beat's velocity profile is slowest at
  // its start, so this lands as a couple of real seconds of travel as a scene
  // opens - long enough to read as a flight, short enough not to delay the
  // content.
  const TRAVEL = 3.6

  let i = 0
  for (let k = legs.length - 1; k >= 0; k--) {
    if (t >= legs[k].start) {
      i = k
      break
    }
  }
  let out = legs[i].shot
  if (i > 0 && t < legs[i].start + TRAVEL) {
    out = blendArc(legs[i - 1].shot, out, ramp(t, legs[i].start, legs[i].start + TRAVEL))
  }

  // Hand-held float, on the ambient clock rather than show time. This is what
  // keeps a held frame alive: the mission is paused, the operator is not.
  const h = 0.011
  out.pos.x += (Math.sin(amb * 0.23) * 0.6 + drift(amb, 21, 0.25)) * h
  out.pos.y += (Math.sin(amb * 0.19 + 1.1) * 0.5 + drift(amb, 22, 0.21)) * h * 0.55
  out.pos.z += (Math.cos(amb * 0.21 + 0.4) * 0.6 + drift(amb, 23, 0.23)) * h
  out.look.x += drift(amb, 24, 0.17) * 0.0045
  out.look.y += drift(amb, 25, 0.15) * 0.0035
  return out
}

/* ------------------------------------------------------------------ *
 * Viewport split
 * ------------------------------------------------------------------ */

export interface Layout {
  /** 1 = the onboard feed fills the stage, 0 = it is an inset panel. */
  onboardWeight: number
  /** 0 hides the onboard feed entirely. */
  onboardShown: number
  /**
   * 0 hides the external view. Scenes 4 and 5 are about what the camera
   * sees, so the feed is left alone on a clean page; the two synchronised
   * views come back for the search, the approach and the stop.
   */
  externalShown: number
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
  const externalShown = 1 - smootherstep(ramp(onboardWeight, 0.3, 0.72))
  return { onboardWeight, onboardShown, externalShown }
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
