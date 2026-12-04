export const clamp = (v: number, lo = 0, hi = 1) => (v < lo ? lo : v > hi ? hi : v)

export const lerp = (a: number, b: number, t: number) => a + (b - a) * t

/** 0-1 ramp between two times. */
export const ramp = (t: number, a: number, b: number) => clamp((t - a) / (b - a || 1e-6))

export const smoothstep = (x: number) => {
  const t = clamp(x)
  return t * t * (3 - 2 * t)
}

/** Continuous second derivative — what a quadrotor's position profile looks like. */
export const smootherstep = (x: number) => {
  const t = clamp(x)
  return t * t * t * (t * (t * 6 - 15) + 10)
}

export const easeOutCubic = (x: number) => 1 - Math.pow(1 - clamp(x), 3)
export const easeInOutCubic = (x: number) =>
  clamp(x) < 0.5 ? 4 * clamp(x) ** 3 : 1 - Math.pow(-2 * clamp(x) + 2, 3) / 2
export const easeOutBack = (x: number) => {
  const c1 = 1.70158
  const c3 = c1 + 1
  const t = clamp(x)
  return 1 + c3 * Math.pow(t - 1, 3) + c1 * Math.pow(t - 1, 2)
}

/** Eased interpolation between two values over a time window. */
export const seg = (
  t: number,
  t0: number,
  t1: number,
  v0: number,
  v1: number,
  ease: (x: number) => number = smootherstep,
) => lerp(v0, v1, ease(ramp(t, t0, t1)))

/** Wrap to [-pi, pi]. */
export const wrapPi = (a: number) => Math.atan2(Math.sin(a), Math.cos(a))

export const deg = (r: number) => (r * 180) / Math.PI
export const rad = (d: number) => (d * Math.PI) / 180

/** Deterministic value noise — used for hover jitter, never Math.random(). */
export function noise1(x: number, seed = 0): number {
  const i = Math.floor(x)
  const f = x - i
  const h = (n: number) => {
    const s = Math.sin((n + seed * 37.1) * 127.1) * 43758.5453
    return s - Math.floor(s)
  }
  return lerp(h(i), h(i + 1), smoothstep(f)) * 2 - 1
}

/** Sum of two noise octaves — gentle, non-repeating drift. */
export function drift(t: number, seed = 0, rate = 0.6): number {
  return noise1(t * rate, seed) * 0.7 + noise1(t * rate * 2.3, seed + 11) * 0.3
}

export const fmtClock = (s: number) => {
  const m = Math.floor(Math.max(0, s) / 60)
  const sec = Math.floor(Math.max(0, s) % 60)
  return `${m}:${String(sec).padStart(2, '0')}`
}
