import { useEffect, useState } from 'react'
import { useShow } from '../show/store'
import { sceneById, type SceneId } from '../show/timeline'
import { clamp, ramp, smootherstep } from '../lib/math'

/** Unquantised show time, for live numeric readouts. */
export function useLive(): number {
  return useShow((s) => s.t)
}

/**
 * Re-render at `hz` on the wall clock, for readouts that keep moving while a
 * scene holds (the show clock is frozen then, so useLive alone would stop).
 */
export function useTick(hz = 15): void {
  const [, set] = useState(0)
  useEffect(() => {
    const id = window.setInterval(() => set((n) => n + 1), 1000 / hz)
    return () => window.clearInterval(id)
  }, [hz])
}

/** Seconds since the given scene began. */
export function useSceneTime(id: SceneId, hz = 10): number {
  const s = sceneById(id)
  return useShow((st) => clamp(Math.round(st.t * hz) / hz - s.start, 0, s.duration))
}

/** A 0-1 reveal that eases in at `from` and, optionally, out at `until`. */
export function reveal(l: number, from: number, dur = 0.6, until?: number, outDur = 0.5): number {
  const inK = smootherstep(ramp(l, from, from + dur))
  const outK = until === undefined ? 0 : smootherstep(ramp(l, until, until + outDur))
  return clamp(inK * (1 - outK))
}

/** Style for a reveal: fades and lifts, nothing else. */
export function revealStyle(k: number, lift = 12): React.CSSProperties {
  return {
    opacity: k,
    transform: `translateY(${(1 - k) * lift}px)`,
    willChange: k > 0 && k < 1 ? 'opacity, transform' : undefined,
  }
}
