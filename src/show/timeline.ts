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
  | 'title'
  | 'architecture'
  | 'detect'
  | 'localize'
  | 'search'
  | 'control'
  | 'approach'
  | 'challenges'
  | 'videoSim'
  | 'videoDuck'
  | 'videoMulti'

export interface Scene {
  id: SceneId
  n: number
  title: string
  subtitle: string
  /** Authored span, in mission seconds. */
  duration: number
  /** Real seconds the beat takes to play that span. */
  beat: number
  /** Appendix scenes sit past the end of the presentation proper. */
  appendix?: boolean
  start: number
  end: number
}

const RAW: Omit<Scene, 'start' | 'end' | 'n'>[] = [
  { id: 'title', title: 'Seek-and-Fly', subtitle: 'Opening', duration: 15, beat: 6 },
  { id: 'architecture', title: 'How it works', subtitle: 'See it, then fly to it', duration: 20, beat: 7 },
  { id: 'detect', title: 'Detection', subtitle: 'What counts as the target', duration: 35, beat: 8 },
  { id: 'localize', title: 'Aiming', subtitle: 'How far off-centre it looks', duration: 25, beat: 6 },
  { id: 'search', title: 'Search', subtitle: 'Turning until it is seen', duration: 30, beat: 8 },
  { id: 'control', title: 'Control', subtitle: 'From a picture to motion', duration: 30, beat: 8 },
  // The approach now carries the stop, the hold and the landing too.
  { id: 'approach', title: 'Approach', subtitle: 'Creep in, stop, land', duration: 44, beat: 11 },
  { id: 'challenges', title: 'Challenges', subtitle: 'Appendix - what was hard', duration: 30, beat: 6, appendix: true },
  // The show ends on footage. Each video scene's beat is only its fade-in; the
  // video itself plays on its own clock (see overlay/scenes/Video.tsx), and the
  // captions and file names live in show/videos.ts.
  { id: 'videoSim', title: 'Simulation', subtitle: 'Simulator and camera dashboard', duration: 6, beat: 2.5 },
  { id: 'videoDuck', title: 'Duck landing', subtitle: 'Real flight - the duck', duration: 6, beat: 2.5 },
  { id: 'videoMulti', title: 'Dashboard + room', subtitle: 'Real flight - side by side', duration: 6, beat: 2.5 },
]

export const SCENES: Scene[] = (() => {
  let t = 0
  return RAW.map((s, i) => {
    const scene = { ...s, n: i + 1, start: t, end: t + s.duration }
    t += s.duration
    return scene
  })
})()
/** Authored span of everything, including the appendix. */
export const TOTAL_DURATION = SCENES[SCENES.length - 1].end
export const MAIN_SCENE_COUNT = SCENES.filter((s) => !s.appendix).length
/** Scene numbers of the appendix, for the help card. */
export const APPENDIX_NUMBERS = SCENES.filter((s) => s.appendix).map((s) => s.n)

/**
 * Mission anchors, in mission seconds. The stop, the hold and the landing had
 * a scene of their own; they now close out the approach, so everything that
 * used to key off that scene keys off these instead.
 */
export const MISSION = (() => {
  const a = SCENES.find((s) => s.id === 'approach')
  const start = a ? a.start : 0
  return {
    /** Forward motion begins. */
    approachFrom: start + 2,
    /** The size cue is met: stop advancing. */
    stopAt: start + 32,
    /** Held still long enough; the descent begins. */
    landFrom: start + 35,
    /** On the ground, disarmed. */
    landTo: start + 42,
  }
})()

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
function beatEase(p: number): number {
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

export function sceneIndexAt(t: number): number {
  for (let i = 0; i < SCENES.length; i++) if (t < SCENES[i].end) return i
  return SCENES.length - 1
}

export function sceneById(id: SceneId): Scene {
  const s = SCENES.find((x) => x.id === id)
  if (!s) throw new Error(`unknown scene ${id}`)
  return s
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
