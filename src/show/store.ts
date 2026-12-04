/**
 * The clock, and the presenter's hands on it.
 *
 * The show is a sequence of *beats*: press on to a scene and a few seconds of
 * continuous 3D motion play, ease to a stop, and hold. The hold is open-ended -
 * the presentation waits on the presenter, never the other way round.
 *
 * State is (scene index, beat position). Show time `t` is derived from those
 * two, so it is impossible for the clock and the scene to disagree, and every
 * visual stays a pure function of `t`.
 */

import { create } from 'zustand'
import {
  MAIN_SCENE_COUNT,
  SCENES,
  beatEaseInv,
  sceneIndexAt,
  timeFor,
  type Scene,
} from './timeline'
import { clamp } from '../lib/math'

interface ShowState {
  /** Show time, derived from (index, p). Everything on screen reads this. */
  t: number
  /** Which scene is on. */
  index: number
  /** Position through the current scene's beat, 0-1. */
  p: number
  /** True while the beat is running. */
  playing: boolean
  /** True once the beat has settled and the frame is being held. */
  held: boolean
  help: boolean
  stats: boolean
  inAppendix: boolean
  scene: Scene

  advance: (dt: number) => void
  /** Scrub to a show time; used by the rail and by the automated checks. */
  setT: (t: number) => void
  play: () => void
  pause: () => void
  /** The presenter's one big button: run the beat, or move on from a hold. */
  toggle: () => void
  next: () => void
  prev: () => void
  replay: () => void
  /** Skip the rest of the current beat and hold on its final frame. */
  settle: () => void
  home: () => void
  end: () => void
  goto: (i: number) => void
  gotoHeld: (i: number) => void
  toggleHelp: () => void
  toggleStats: () => void
}

const at = (i: number) => SCENES[Math.min(SCENES.length - 1, Math.max(0, i))]

/** One place builds the derived fields, so they can never drift apart. */
const frame = (index: number, p: number, playing: boolean) => {
  const i = Math.min(SCENES.length - 1, Math.max(0, index))
  const pp = clamp(p)
  const scene = SCENES[i]
  return {
    index: i,
    p: pp,
    playing,
    held: pp >= 0.9999,
    t: timeFor(i, pp),
    scene,
    inAppendix: !!scene.appendix,
  }
}

export const useShow = create<ShowState>((set, get) => ({
  ...frame(0, 0, false),
  help: false,
  stats: false,

  advance: (dt) => {
    const { playing, index, p } = get()
    if (!playing) return
    const np = p + dt / at(index).beat
    // A beat that reaches its end stops there and holds. It never rolls on
    // into the next scene: moving on is always a deliberate act.
    set(frame(index, Math.min(1, np), np < 1))
  },

  setT: (t) => {
    const i = sceneIndexAt(t)
    const s = SCENES[i]
    set(frame(i, beatEaseInv((t - s.start) / s.duration), false))
  },

  play: () => set((s) => frame(s.index, s.held ? 0 : s.p, true)),
  pause: () => set({ playing: false }),

  toggle: () => {
    const s = get()
    if (s.playing) set({ playing: false })
    // Held on the last frame of a scene: the obvious next thing is the next
    // scene, so one key can carry the whole presentation.
    else if (s.held) s.next()
    else set(frame(s.index, s.p, true))
  },

  next: () => {
    const { index } = get()
    if (index < SCENES.length - 1) set(frame(index + 1, 0, true))
    else set(frame(index, 1, false))
  },

  // Stepping back shows the previous scene already resolved, rather than
  // re-running its animation - which is what a presenter backing up wants.
  prev: () => {
    const { index, p } = get()
    if (p > 0.02 && index === 0) set(frame(0, 1, false))
    else set(frame(index - 1, 1, false))
  },

  replay: () => set((s) => frame(s.index, 0, true)),
  settle: () => set((s) => frame(s.index, 1, false)),

  home: () => set(frame(0, 0, true)),
  // The final scene of the presentation proper. The appendix is past it.
  end: () => set(frame(MAIN_SCENE_COUNT - 1, 1, false)),

  goto: (i) => set(frame(i, 0, true)),
  gotoHeld: (i) => set(frame(i, 1, false)),

  toggleHelp: () => set((s) => ({ help: !s.help })),
  toggleStats: () => set((s) => ({ stats: !s.stats })),
}))

/** Read the clock outside React without subscribing - used by the renderer. */
export const showTime = () => useShow.getState().t

// Exposed so a presenter can drive the show from the console, and so the
// automated checks can scrub it without synthesising input events.
declare global {
  interface Window {
    __show?: typeof useShow
    __scenes?: typeof SCENES
  }
}
if (typeof window !== 'undefined') {
  window.__show = useShow
  window.__scenes = SCENES
}
