import { create } from 'zustand'
import { SCENES, SHOW_DURATION, TOTAL_DURATION, sceneAt, type Scene } from './timeline'

interface ShowState {
  t: number
  playing: boolean
  /** Shows the keyboard-shortcut card. */
  help: boolean
  /** Shows the per-frame renderer stats. */
  stats: boolean
  /** True once the presenter has stepped past the 240 s automatic run. */
  inAppendix: boolean
  scene: Scene
  setT: (t: number) => void
  advance: (dt: number) => void
  play: () => void
  pause: () => void
  toggle: () => void
  next: () => void
  prev: () => void
  replay: () => void
  home: () => void
  end: () => void
  goto: (i: number) => void
  toggleHelp: () => void
  toggleStats: () => void
}

const clampT = (t: number) => Math.min(TOTAL_DURATION - 0.001, Math.max(0, t))

export const useShow = create<ShowState>((set, get) => ({
  t: 0,
  playing: false,
  help: false,
  stats: false,
  inAppendix: false,
  scene: SCENES[0],

  setT: (t) => {
    const nt = clampT(t)
    const scene = sceneAt(nt)
    set({ t: nt, scene, inAppendix: !!scene.appendix })
  },

  advance: (dt) => {
    const { t, playing } = get()
    if (!playing) return
    const nt = t + dt
    // The automatic run stops at the end of the 240 s show. Stepping into the
    // appendix is a deliberate act, never something autoplay does.
    if (t < SHOW_DURATION && nt >= SHOW_DURATION) {
      set({ t: SHOW_DURATION - 0.001, playing: false, scene: sceneAt(SHOW_DURATION - 0.001) })
      return
    }
    if (nt >= TOTAL_DURATION) {
      set({ t: TOTAL_DURATION - 0.001, playing: false, scene: sceneAt(TOTAL_DURATION - 0.001) })
      return
    }
    const scene = sceneAt(nt)
    set({ t: nt, scene, inAppendix: !!scene.appendix })
  },

  play: () => set({ playing: true }),
  pause: () => set({ playing: false }),
  toggle: () => set((s) => ({ playing: !s.playing })),

  next: () => {
    const i = get().scene.n - 1
    get().goto(Math.min(SCENES.length - 1, i + 1))
  },
  prev: () => {
    const { t, scene } = get()
    // A press early in a scene goes back a scene; later it restarts this one,
    // which is how a presenter expects a deck to behave.
    if (t - scene.start > 1.2) get().goto(scene.n - 1)
    else get().goto(Math.max(0, scene.n - 2))
  },
  replay: () => get().goto(get().scene.n - 1),

  home: () => {
    get().goto(0)
    set({ playing: true })
  },
  end: () => get().goto(SCENES.length - 1),

  goto: (i) => {
    const s = SCENES[Math.min(SCENES.length - 1, Math.max(0, i))]
    set({ t: s.start + 0.001, scene: s, inAppendix: !!s.appendix })
  },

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
