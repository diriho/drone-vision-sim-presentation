/**
 * The external cinematic camera, and the split between the two viewports.
 * Both are pure functions of show time, like everything else in the show.
 */

import * as THREE from 'three'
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

export function cameraAt(t: number): CamShot {
  const d = droneAt(t)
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
      [20, { pos: v(0.46, 0.16, -0.38), look: v(0.02, -0.01, -0.02), fov: 31 }],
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

  // Stitch the shots with short dissolves at the scene boundaries.
  const X = 1.6 // crossfade seconds
  const stops: Array<{ end: number; shot: CamShot }> = [
    { end: S.title.end, shot: shotTitle },
    { end: S.platform.end, shot: shotPlatform },
    { end: S.arch.end, shot: shotArch },
    { end: S.localize.end, shot: shotPerception },
    { end: S.search.end, shot: shotSearch },
    { end: S.control.end, shot: shotControl },
    { end: S.approach.end, shot: shotApproach },
    { end: S.arrival.end, shot: shotArrival },
    { end: S.closing.end, shot: shotClosing },
    { end: Infinity, shot: shotAppendix },
  ]

  let out = stops[stops.length - 1].shot
  for (let i = 0; i < stops.length; i++) {
    if (t < stops[i].end) {
      out = stops[i].shot
      const next = stops[i + 1]
      if (next && t > stops[i].end - X) {
        out = blend(out, next.shot, ramp(t, stops[i].end - X, stops[i].end))
      }
      break
    }
  }

  // A touch of hand-held drift so nothing feels locked to a rail.
  const h = 0.006
  out.pos.x += drift(t, 21, 0.25) * h
  out.pos.y += drift(t, 22, 0.21) * h * 0.6
  out.pos.z += drift(t, 23, 0.23) * h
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

  // Onboard appears just before the detection scene and takes the stage.
  const appear = ramp(t, detect - 2.2, detect + 0.4)
  // It hands the stage back to the external camera for the search.
  const hand = ramp(t, search - 1.8, search + 0.6)
  // It leaves once the drone has landed.
  const leave = ramp(t, arrival + 11, arrival + 13.5)
  const gone = ramp(t, closing - 0.5, closing + 0.8)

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
export function onboardPose(t: number): {
  pos: THREE.Vector3
  forward: THREE.Vector3
  roll: number
} {
  const d = droneAt(t)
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
