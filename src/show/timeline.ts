/**
 * The master timeline.
 *
 * The automatic show is exactly 240 s. Scenes 1-10 are the cinematic run and
 * their durations are the production target from the brief. Scenes 11-12 are
 * an appendix for questions: autoplay stops at 240 s and never enters them,
 * but the presenter can step into them with the arrow keys.
 *
 * Everything in the show is a pure function of `t`, so scrubbing backwards,
 * replaying a scene and jumping around can never leave an animation running
 * or a value stale. There is one clock and no per-scene loops.
 */

export type SceneId =
  | 'title'
  | 'platform'
  | 'architecture'
  | 'detect'
  | 'localize'
  | 'search'
  | 'control'
  | 'approach'
  | 'arrival'
  | 'closing'
  | 'milestones'
  | 'challenges'

export interface Scene {
  id: SceneId
  n: number
  title: string
  subtitle: string
  duration: number
  /** Appendix scenes sit outside the 240 s automatic run. */
  appendix?: boolean
  start: number
  end: number
}

const RAW: Omit<Scene, 'start' | 'end' | 'n'>[] = [
  { id: 'title', title: 'Seek-and-Fly', subtitle: 'Opening and system initialisation', duration: 15 },
  { id: 'platform', title: 'The platform', subtitle: 'Duckiedrone DD24 and the mission', duration: 20 },
  { id: 'architecture', title: 'Architecture', subtitle: 'Perception and control as one loop', duration: 20 },
  { id: 'detect', title: 'Detection', subtitle: 'YOLOv8n inference and HSV colour verification', duration: 35 },
  { id: 'localize', title: 'Localisation', subtitle: 'Bounding box to normalised image error', duration: 25 },
  { id: 'search', title: 'Search', subtitle: 'Bounded in-place yaw scan', duration: 30 },
  { id: 'control', title: 'Control', subtitle: 'Image error to PX4 setpoints', duration: 30 },
  { id: 'approach', title: 'Approach', subtitle: 'Closed-loop visual approach', duration: 40 },
  { id: 'arrival', title: 'Arrival', subtitle: 'Visual arrival cue and landing', duration: 15 },
  { id: 'closing', title: 'Debrief', subtitle: 'Challenges, milestones, conclusion', duration: 10 },
  { id: 'milestones', title: 'Milestones', subtitle: 'Appendix — project progression', duration: 26, appendix: true },
  { id: 'challenges', title: 'Challenges', subtitle: 'Appendix — proposal vs. built', duration: 30, appendix: true },
]

export const SCENES: Scene[] = (() => {
  let t = 0
  return RAW.map((s, i) => {
    const scene = { ...s, n: i + 1, start: t, end: t + s.duration }
    t += s.duration
    return scene
  })
})()

/** Length of the automatic run: the brief's 240 s, appendix excluded. */
export const SHOW_DURATION = SCENES.filter((s) => !s.appendix).reduce((a, s) => a + s.duration, 0)
/** Length of everything, including the appendix, for manual navigation. */
export const TOTAL_DURATION = SCENES[SCENES.length - 1].end
export const MAIN_SCENE_COUNT = SCENES.filter((s) => !s.appendix).length

if (SHOW_DURATION !== 240) {
  // Guards the brief's hard requirement against an accidental edit above.
  console.warn(`[timeline] automatic run is ${SHOW_DURATION}s, expected 240s`)
}

export function sceneAt(t: number): Scene {
  for (const s of SCENES) if (t < s.end) return s
  return SCENES[SCENES.length - 1]
}

export function sceneById(id: SceneId): Scene {
  const s = SCENES.find((x) => x.id === id)
  if (!s) throw new Error(`unknown scene ${id}`)
  return s
}

/** Progress through a scene, 0-1. */
export function sceneProgress(t: number, s: Scene): number {
  return Math.min(1, Math.max(0, (t - s.start) / s.duration))
}

/** Seconds since a scene started, clamped to the scene. */
export function local(t: number, id: SceneId): number {
  const s = sceneById(id)
  return Math.min(s.duration, Math.max(0, t - s.start))
}
