/**
 * The scene table, and the two timebases that drive it.
 *
 * A scene has two lengths, and the difference between them is the whole idea:
 *
 *   `duration` is the scene's **authored span** - how much mission time the
 *   scene covers. Reveal timings, the flight plan and the camera plan are all
 *   written against it, in mission seconds.
 *
 *   `beat` is how many **real seconds** that span takes to play. Press on to a
 *   scene and its beat runs: a short, continuous piece of 3D motion that eases
 *   in, plays, and settles. Then it holds, indefinitely, and the presenter
 *   talks for as long as they like. Nothing advances until they say so.
 *
 * So show time is not wall-clock time. It is
 *
 *     t = scene.start + scene.duration * beatEase(p)
 *
 * where `p` is 0-1 progress through the beat. Everything in the show stays a
 * pure function of `t`, which is what makes scrubbing, replaying and stepping
 * backwards safe - but the clock is now driven by the presenter, not by a
 * stopwatch. Nothing on screen is ever on a countdown.
 */

import { clamp, lerp, smoothstep } from '../lib/math'

export type SceneId =
  | 'opening' | 'perception' | 'acquisition' | 'approachRun' | 'evidence' | 'nextSteps'
  // Internal mission markers preserve the authored animation timings. They
  // are not presentation slides and never appear in the presenter rail.
  | 'title' | 'platform' | 'architecture' | 'detect' | 'localize' | 'search'
  | 'control' | 'approach' | 'arrival' | 'closing' | 'milestones' | 'challenges'

export interface Scene {
  id: SceneId
  n: number
  title: string
  subtitle: string
  /** Authored span, in mission seconds. */
  duration: number
  /** Real seconds the beat takes to play that span. */
  beat: number
  /** Optional marker for historical scene metadata; none of the six slides are appendices. */
  appendix?: boolean
  start: number
  end: number
}

const MARKER_RAW: Omit<Scene, 'start' | 'end' | 'n'>[] = [
  { id: 'title', title: 'Seek-and-Fly', subtitle: 'Opening and system initialisation', duration: 15, beat: 7 },
  { id: 'platform', title: 'The platform', subtitle: 'Duckiedrone DD24 and the mission', duration: 20, beat: 9 },
  { id: 'architecture', title: 'Architecture', subtitle: 'Perception and control as one loop', duration: 20, beat: 8 },
  { id: 'detect', title: 'Detection', subtitle: 'YOLOv8n inference and HSV colour verification', duration: 35, beat: 9 },
  { id: 'localize', title: 'Localisation', subtitle: 'Bounding box to normalised image error', duration: 25, beat: 7 },
  { id: 'search', title: 'Search', subtitle: 'Bounded in-place yaw scan', duration: 30, beat: 10 },
  { id: 'control', title: 'Control', subtitle: 'Image error to PX4 setpoints', duration: 30, beat: 9 },
  { id: 'approach', title: 'Approach', subtitle: 'Closed-loop visual approach', duration: 40, beat: 12 },
  { id: 'arrival', title: 'Arrival', subtitle: 'Visual arrival cue and landing', duration: 15, beat: 7 },
  { id: 'closing', title: 'Debrief', subtitle: 'Challenges, milestones, conclusion', duration: 10, beat: 5 },
  { id: 'milestones', title: 'Milestones', subtitle: 'Project progression', duration: 26, beat: 7 },
  { id: 'challenges', title: 'Challenges', subtitle: 'Proposal vs. built and next steps', duration: 30, beat: 7 },
]

const MARKERS: Scene[] = (() => {
  let t = 0
  return MARKER_RAW.map((s, i) => {
    const scene = { ...s, n: i + 1, start: t, end: t + s.duration }
    t += s.duration
    return scene
  })
})()

const GROUPS: Array<{
  id: Extract<SceneId, 'opening' | 'perception' | 'acquisition' | 'approachRun' | 'evidence' | 'nextSteps'>
  title: string
  subtitle: string
  first: SceneId
  last: SceneId
}> = [
  { id: 'opening', title: 'Opening + airframe', subtitle: 'The Duckiedrone and its onboard systems', first: 'title', last: 'platform' },
  { id: 'perception', title: 'Perception', subtitle: 'YOLO detection and image-space localisation', first: 'architecture', last: 'localize' },
  { id: 'acquisition', title: 'Find + align', subtitle: 'Target search, centring and PX4 control', first: 'search', last: 'control' },
  { id: 'approachRun', title: 'Approach + landing', subtitle: 'Closed-loop flight, arrival and landing', first: 'approach', last: 'arrival' },
  { id: 'evidence', title: 'Results', subtitle: 'Flight evidence and project milestones', first: 'closing', last: 'milestones' },
  { id: 'nextSteps', title: 'Challenges + next steps', subtitle: 'What remains before physical flight', first: 'challenges', last: 'challenges' },
]

/** Six presenter-facing scenes; the finer markers above only drive animation. */
export const SCENES: Scene[] = GROUPS.map((group, i) => {
  const first = MARKERS.find((s) => s.id === group.first)!
  const last = MARKERS.find((s) => s.id === group.last)!
  const members = MARKERS.filter((s) => s.start >= first.start && s.end <= last.end)
  return {
    id: group.id,
    n: i + 1,
    title: group.title,
    subtitle: group.subtitle,
    start: first.start,
    end: last.end,
    duration: last.end - first.start,
    beat: members.reduce((sum, s) => sum + s.beat, 0),
  }
})

/** There are six slides total, including project evidence and next steps. */
export const SHOW_DURATION = SCENES.reduce((a, s) => a + s.duration, 0)
export const TOTAL_DURATION = SCENES[SCENES.length - 1].end
export const MAIN_SCENE_COUNT = SCENES.length
/** Seconds of actual motion across the complete six-scene show. */
export const MAIN_BEAT_SECONDS = SCENES.reduce((a, s) => a + s.beat, 0)

/* ------------------------------------------------------------------ *
 * Beat easing
 * ------------------------------------------------------------------ */

/**
 * Velocity profile of a beat: accelerate out of the hold, run, settle back to
 * a stop. This is the shape of the motion, so it is written as a speed and
 * then integrated - which is the only way to be sure the beat both starts and
 * ends with zero velocity. A beat that began at full speed would snap; one
 * that ended at full speed would be cut off mid-move.
 */
const beatVelocity = (p: number) => smoothstep(p / 0.16) * (1 - smoothstep((p - 0.78) / 0.22))

/** Cumulative, normalised to 1. Sampled once, then read by interpolation. */
const EASE_TABLE = (() => {
  const N = 192
  const out = new Float64Array(N + 1)
  let acc = 0
  for (let i = 1; i <= N; i++) {
    // Trapezoid over the velocity profile.
    const a = beatVelocity((i - 1) / N)
    const b = beatVelocity(i / N)
    acc += ((a + b) / 2) * (1 / N)
    out[i] = acc
  }
  for (let i = 0; i <= N; i++) out[i] /= acc || 1
  return out
})()

/** Fraction of a scene's authored span reached at beat progress `p`. */
export function beatEase(p: number): number {
  const N = EASE_TABLE.length - 1
  const x = clamp(p) * N
  const i = Math.min(N - 1, Math.floor(x))
  return lerp(EASE_TABLE[i], EASE_TABLE[i + 1], x - i)
}

/** Inverse of `beatEase`, so scrubbing to a show time can set a beat position. */
export function beatEaseInv(k: number): number {
  const N = EASE_TABLE.length - 1
  const target = clamp(k)
  // The table is monotonic, so a bisection is exact to within one bucket.
  let lo = 0
  let hi = N
  while (hi - lo > 1) {
    const mid = (lo + hi) >> 1
    if (EASE_TABLE[mid] <= target) lo = mid
    else hi = mid
  }
  const span = EASE_TABLE[hi] - EASE_TABLE[lo]
  const f = span > 1e-12 ? (target - EASE_TABLE[lo]) / span : 0
  return (lo + f) / N
}

/* ------------------------------------------------------------------ *
 * Lookups
 * ------------------------------------------------------------------ */

export function sceneAt(t: number): Scene {
  for (const s of SCENES) if (t < s.end) return s
  return SCENES[SCENES.length - 1]
}

export function sceneIndexAt(t: number): number {
  for (let i = 0; i < SCENES.length; i++) if (t < SCENES[i].end) return i
  return SCENES.length - 1
}

export function sceneById(id: SceneId): Scene {
  const s = MARKERS.find((x) => x.id === id) ?? SCENES.find((x) => x.id === id)
  if (!s) throw new Error(`unknown scene ${id}`)
  return s
}

/** Progress through a scene's authored span, 0-1. */
export function sceneProgress(t: number, s: Scene): number {
  return clamp((t - s.start) / s.duration)
}

/** Authored seconds since a scene started, clamped to the scene. */
export function local(t: number, id: SceneId): number {
  const s = sceneById(id)
  return Math.min(s.duration, Math.max(0, t - s.start))
}

/** Show time for a scene index and a beat position - the one clock equation. */
export function timeFor(index: number, p: number): number {
  const s = SCENES[Math.min(SCENES.length - 1, Math.max(0, index))]
  // Held at the very end of a scene must stay *inside* it, or every lookup
  // keyed on `t` would report the next scene.
  return Math.min(s.end - 0.001, s.start + s.duration * beatEase(p))
}
