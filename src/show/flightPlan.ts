/**
 * The simulated mission, as a pure function of show time.
 *
 * Layout and behaviour follow the repository:
 *   - world is meters; the spawn is (0, 0) and the drone faces +Y, as in
 *     maps/tag_sandbox/frames.yaml
 *   - the duckie sits at (0.16, 0.38), close and right of the nose
 *   - the stop sign sits at (-0.42, 0.90), to the left
 *   - takeoff altitude 0.6 m, search yaw rate -0.31 rad/s, approach speed
 *     capped at 0.08 m/s, 30 s approach budget
 *
 * The drone is not keyframed directly. A *setpoint pose* is keyframed - that
 * is literally what safe_hover.py publishes - and the airframe follows it
 * through a critically damped second-order filter. Acceleration then gives
 * roll and pitch, so every bank and every overshoot in the picture is a
 * consequence of the commanded motion rather than a decoration.
 */

import { ambient } from './ambient'
import { CONTROL, TARGETS } from './facts'
import { MISSION, centerStart, local, sceneById } from './timeline'
import { clamp, drift, lerp, ramp, smootherstep, wrapPi } from '../lib/math'

const SPAWN_YAW = Math.PI / 2 // facing +Y

export const DUCKIE = { x: TARGETS.duckie.pos[0], y: TARGETS.duckie.pos[1], z: 0.045 }
export const STOP_SIGN = { x: TARGETS.stopSign.pos[0], y: TARGETS.stopSign.pos[1], z: 0.16 }
export const DUCKIEBOT = { x: TARGETS.duckiebot.pos[0], y: TARGETS.duckiebot.pos[1], z: 0.05 }

const SIGN_BEARING = Math.atan2(STOP_SIGN.y, STOP_SIGN.x) // ~115 deg, i.e. 25 deg left of spawn heading
const SIGN_RANGE = Math.hypot(STOP_SIGN.x, STOP_SIGN.y)
/**
 * How far the airframe actually travels before the stop cue holds, leaving a
 * standoff of roughly 0.37 m from the sign. The size gates in the repository
 * are strict enough that a real run gets closer than this; the 2026-11-20
 * stop-sign flight never reached them at all and ended on the 30 s budget
 * instead. The show plays the designed success path, and scene 8 quotes that
 * logged run beside it.
 */
const APPROACH_TRAVEL = 0.62
/** The commanded pose runs ahead of the airframe; that gap is why a run can
 *  expire on the 30 s approach budget with the target still ahead of it. */
const SETPOINT_LEAD = 0.14

export type Phase =
  | 'idle'
  | 'warmup'
  | 'takeoff'
  | 'prestream'
  | 'handoff'
  | 'hover'
  | 'search'
  | 'center'
  | 'approach'
  | 'hold'
  | 'landing'
  | 'disarmed'

export interface Setpoint {
  x: number
  y: number
  z: number
  yaw: number
}

export interface DroneState {
  /** Commanded pose - the PoseStamped safe_hover.py streams at 20 Hz. */
  sp: Setpoint
  /** Where the airframe actually is. */
  x: number
  y: number
  z: number
  yaw: number
  roll: number
  pitch: number
  /** Rotor angular speed, rad/s, for the propellers. */
  rotor: number
  armed: boolean
  phase: Phase
  mode: 'AUTO.TAKEOFF' | 'OFFBOARD' | 'AUTO.LAND' | 'STANDBY'
  /** Meters of forward motion commanded so far during the approach. */
  commanded: number
  /** Which prop the mission is currently chasing, if any. */
  target: 'duckie' | 'stopSign' | null
}

/* ------------------------------------------------------------------ *
 * Commanded pose
 * ------------------------------------------------------------------ */

function setpointAt(t: number): { sp: Setpoint; phase: Phase; commanded: number; target: DroneState['target'] } {
  const sp: Setpoint = { x: 0, y: 0, z: 0, yaw: SPAWN_YAW }
  let phase: Phase = 'idle'
  let commanded = 0
  let target: DroneState['target'] = null

  const sTitle = sceneById('title')
  const sArch = sceneById('architecture')
  const sDetect = sceneById('detect')
  const sSearch = sceneById('search')

  // --- grounded, spooling up -------------------------------------------
  if (t < sTitle.start + 6) {
    phase = 'idle'
    return { sp, phase, commanded, target }
  }
  if (t < sArch.start + 12) {
    phase = 'warmup'
    return { sp, phase, commanded, target }
  }

  // --- AUTO.TAKEOFF to 0.6 m, end of the architecture scene -------------
  // The climb finishes just inside its own scene rather than spilling into the
  // next one. Each scene holds on its final frame now, so a manoeuvre left
  // straddling a boundary would be held half-done.
  const climb = ramp(t, sArch.start + 12, sArch.end - 0.6)
  sp.z = CONTROL.takeoffAlt * smootherstep(climb)
  if (t < sArch.end - 0.6) {
    phase = 'takeoff'
    return { sp, phase, commanded, target }
  }
  sp.z = CONTROL.takeoffAlt

  // --- OFFBOARD handoff, then hover while perception is explained -------
  // Detection is shown on the stop sign, so the drone turns to face it as the
  // scene opens; it turns back to the spawn heading for the hold scene.
  if (t < sDetect.end) {
    sp.yaw = SIGN_BEARING
    phase = t < sDetect.start + 3 ? 'handoff' : 'hover'
    target = phase === 'hover' ? 'stopSign' : null
    return { sp, phase, commanded, target }
  }
  if (t < sSearch.start + HOVER_WAIT) {
    // The hold scene, then the opening of the find mission: hovering, waiting
    // for a target name. The drift and the lean back against it are added to
    // the airframe in droneAt (see holdDisturbance).
    phase = 'hover'
    return { sp, phase, commanded, target }
  }

  /* --- bounded in-place yaw scan ---------------------------------------
   * The mission target is now the stop sign, which was never sighted, so
   * safe_hover.py takes the unguided branch: hold x, y, z and sweep at
   * object_search_yaw_rate_rad_s = -0.31 rad/s. Sweeping clockwise from the
   * spawn heading, the sign at +25 deg is reached after a little under a
   * full turn - which is why the sweep budget is one turn plus margin.
   */
  target = 'stopSign'
  const searchFrom = sSearch.start + HOVER_WAIT
  // Clockwise travel from the spawn heading to the heading that puts the sign
  // at the edge of the acquisition gate.
  const ACQUIRE_ERR = 0.46 // normalised image error at which the gate accepts it
  const acquireYaw = SIGN_BEARING + ACQUIRE_ERR * 0.72 // rad of bearing error remaining
  let sweep = wrapPi(SPAWN_YAW - acquireYaw) // positive = clockwise amount
  while (sweep < Math.PI) sweep += 2 * Math.PI // force a near-full turn
  const sweepSeconds = sweep / Math.abs(CONTROL.searchYawRate)
  const searchTo = searchFrom + sweepSeconds

  if (t < searchTo) {
    phase = 'search'
    sp.yaw = SPAWN_YAW - Math.abs(CONTROL.searchYawRate) * (t - searchFrom)
    return { sp, phase, commanded, target }
  }
  const sweptYaw = SPAWN_YAW - sweep

  /* --- centering --------------------------------------------------------
   * Proportional yaw on the horizontal image error: delta = -Kp * error,
   * clamped to the 0.20 rad step limit, with a 0.08 dead-band. Shown as the
   * handful of discrete steps the real node takes, not a smooth slew.
   * 
   */
  const centerFrom = Math.max(searchTo, centerStart())
  const centerTo = centerStart() + 16
  if (t < centerTo) {
    phase = t < centerFrom ? 'search' : 'center'
    sp.yaw = steppedCentering(t, centerFrom, centerTo, sweptYaw, SIGN_BEARING)
    return { sp, phase, commanded, target }
  }
  sp.yaw = SIGN_BEARING

  // Centerd and holding for object_centering_hold_seconds before moving.
  if (t < MISSION.approachFrom) {
    phase = 'center'
    return { sp, phase, commanded, target }
  }

  /* --- approach ---------------------------------------------------------
   * Forward along the current heading, capped at 0.08 m/s and eased down as
   * the box grows. The commanded pose keeps moving while the airframe lags.
   */
  const apFrom = MISSION.approachFrom
  const apTo = MISSION.stopAt // the 30 s budget
  const reach = APPROACH_TRAVEL + SETPOINT_LEAD
  const u = ramp(t, apFrom, apTo)
  // Integral of a speed profile that tapers as the apparent size grows.
  const travelled = reach * approachProfile(u)
  commanded = travelled
  sp.x = Math.cos(SIGN_BEARING) * travelled
  sp.y = Math.sin(SIGN_BEARING) * travelled

  if (t < apTo) {
    phase = 'approach'
    return { sp, phase, commanded, target }
  }

  // Stop cue satisfied: hold the pose while the cue is confirmed stable.
  sp.x = Math.cos(SIGN_BEARING) * reach
  sp.y = Math.sin(SIGN_BEARING) * reach
  commanded = reach
  if (t < MISSION.landFrom) {
    phase = 'hold'
    return { sp, phase, commanded, target }
  }

  // --- AUTO.LAND --------------------------------------------------------
  const land = ramp(t, MISSION.landFrom, MISSION.landTo)
  sp.z = CONTROL.takeoffAlt * (1 - smootherstep(land))
  phase = t < MISSION.landTo ? 'landing' : 'disarmed'
  return { sp, phase, commanded, target }
}

/** Speed tapers as the box grows: fast at first, creeping at the end. */
function approachProfile(u: number): number {
  // Integral of (1 - 0.72 * s) normalised to 1 at u = 1.
  const f = (s: number) => s - 0.36 * s * s
  return f(clamp(u)) / f(1)
}

/**
 * The staircase that proportional, step-limited yaw centering actually
 * produces: each new detection contributes at most
 * CONTROL.centeringStepLimit rad, and corrections stop inside the dead-band.
 */
function steppedCentering(t: number, t0: number, t1: number, from: number, to: number): number {
  const total = wrapPi(to - from)
  const stepPeriod = 1.35 // a correction every few confirmed detections
  const n = Math.floor((t - t0) / stepPeriod)
  let acc = 0
  let remaining = total
  for (let i = 0; i < n; i++) {
    if (Math.abs(remaining) < CONTROL.centeringDeadband) break
    const step = clamp(CONTROL.centeringKp * remaining, -CONTROL.centeringStepLimit, CONTROL.centeringStepLimit)
    acc += step
    remaining -= step
  }
  // Smooth the step currently being applied so the airframe is never jerked.
  const frac = smootherstep(clamp(((t - t0) % stepPeriod) / (stepPeriod * 0.55)))
  let next = 0
  if (Math.abs(remaining) >= CONTROL.centeringDeadband) {
    next = clamp(CONTROL.centeringKp * remaining, -CONTROL.centeringStepLimit, CONTROL.centeringStepLimit)
  }
  const value = from + acc + next * frac
  // Converge exactly by the end of the window.
  return lerp(value, to, smootherstep(ramp(t, t1 - 1.2, t1)))
}

/* ------------------------------------------------------------------ *
 * Airframe response
 * ------------------------------------------------------------------ */

/**
 * Critically damped follow of the commanded pose, evaluated by stepping a
 * fixed-rate filter from t = 0. Deterministic: the same t always gives the
 * same pose, however the presenter got there.
 */
const DT = 1 / 40
const WN_XY = 1.9 // rad/s, horizontal position loop
const WN_Z = 2.6
const WN_YAW = 2.2

interface Cached {
  t: number
  x: number
  y: number
  z: number
  yaw: number
  vx: number
  vy: number
  vz: number
  vyaw: number
}

let cache: Cached = { t: 0, x: 0, y: 0, z: 0, yaw: SPAWN_YAW, vx: 0, vy: 0, vz: 0, vyaw: 0 }

function integrate(to: number): Cached {
  // Rewind whenever the presenter scrubs backwards, so the result only ever
  // depends on t.
  if (to < cache.t - 1e-6) cache = { t: 0, x: 0, y: 0, z: 0, yaw: SPAWN_YAW, vx: 0, vy: 0, vz: 0, vyaw: 0 }
  // Whole fixed steps only. A partial step would make the result depend on
  // how often the clock happened to be sampled, so playing to t and scrubbing
  // to t would not land in quite the same place.
  let guard = 0
  while (cache.t + DT <= to + 1e-9 && guard++ < 40000) {
    const dt = DT
    const { sp } = setpointAt(cache.t)
    const step = (p: number, v: number, target: number, wn: number) => {
      const a = wn * wn * (target - p) - 2 * wn * v
      const nv = v + a * dt
      return [p + nv * dt, nv] as const
    }
    ;[cache.x, cache.vx] = step(cache.x, cache.vx, sp.x, WN_XY)
    ;[cache.y, cache.vy] = step(cache.y, cache.vy, sp.y, WN_XY)
    ;[cache.z, cache.vz] = step(cache.z, cache.vz, sp.z, WN_Z)
    const yawErr = wrapPi(sp.yaw - cache.yaw)
    const ayaw = WN_YAW * WN_YAW * yawErr - 2 * WN_YAW * cache.vyaw
    cache.vyaw += ayaw * dt
    cache.yaw += cache.vyaw * dt
    cache.t += dt
  }
  return cache
}

/**
 * The mission pose at show time `t`.
 *
 * `amb` is wall-clock time, and only the hover wander reads it. That split is
 * deliberate: the commanded motion has to stay a pure function of `t` so that
 * scrubbing is exact, but a drone holding station is never perfectly still, and
 * a held frame with a motionless airframe looks like a crashed renderer rather
 * than a hovering aircraft. So the mission freezes when the beat settles and
 * the wander carries on.
 */
/** Authored seconds the find mission hovers, waiting for a target name, before it searches. */
const HOVER_WAIT = 5

export function droneAt(t: number, amb = ambient()): DroneState {
  const { sp, phase, commanded, target } = setpointAt(t)
  const s = integrate(t)

  // Hover is never perfectly still: a small bounded wander while airborne.
  const air = clamp(s.z / 0.15)
  const jx = drift(amb, 1, 0.45) * 0.014 * air
  const jy = drift(amb, 2, 0.41) * 0.014 * air
  const jz = drift(amb, 3, 0.7) * 0.007 * air
  const jyaw = drift(amb, 4, 0.33) * 0.014 * air

  // Attitude from the acceleration the position loop is asking for, which is
  // how a multirotor actually banks. a = wn^2 * e - 2*wn*v.
  const ax = WN_XY * WN_XY * (sp.x - s.x) - 2 * WN_XY * s.vx
  const ay = WN_XY * WN_XY * (sp.y - s.y) - 2 * WN_XY * s.vy
  const yaw = s.yaw + jyaw
  // Hold scene: gusts sideways, and the lean back against them.
  const hd = holdDisturbance(t, amb)
  // Body axes: forward = heading, right = heading - 90 deg.
  const fwd = ax * Math.cos(yaw) + ay * Math.sin(yaw)
  const right = ax * Math.sin(yaw) - ay * Math.cos(yaw)
  const TILT_PER_G = 0.16
  const MAX_TILT = 0.17
  // The lean is in map axes; project it onto the body's pitch and roll.
  const leanFwd = hd.leanX * Math.cos(yaw) + hd.leanY * Math.sin(yaw)
  const leanRight = hd.leanX * Math.sin(yaw) - hd.leanY * Math.cos(yaw)
  const pitch = clamp(fwd * TILT_PER_G + leanFwd, -MAX_TILT, MAX_TILT) + drift(amb, 5, 0.9) * 0.007 * air
  const roll = clamp(right * TILT_PER_G + leanRight, -MAX_TILT, MAX_TILT) + drift(amb, 6, 0.85) * 0.007 * air

  const armed = phase !== 'idle' && phase !== 'disarmed'
  const spoolUp = ramp(t, sceneById('title').start + 6, sceneById('title').start + 13)
  const spoolDown = 1 - ramp(t, MISSION.landTo, MISSION.landTo + 2)
  const hoverRotor = 230
  const rotor =
    phase === 'idle'
      ? 0
      : (phase === 'warmup' ? 85 + 60 * smootherstep(spoolUp) : hoverRotor + s.vz * 420 + Math.abs(s.vyaw) * 40) *
        (phase === 'disarmed' ? 0 : spoolDown)

  const mode: DroneState['mode'] =
    phase === 'idle' || phase === 'warmup' || phase === 'disarmed'
      ? 'STANDBY'
      : phase === 'takeoff'
        ? 'AUTO.TAKEOFF'
        : phase === 'landing'
          ? 'AUTO.LAND'
          : 'OFFBOARD'

  return {
    sp,
    x: s.x + jx + hd.dx,
    y: s.y + jy + hd.dy,
    z: s.z + jz + hd.dz,
    yaw,
    roll,
    pitch,
    rotor: Math.max(0, rotor),
    armed,
    phase,
    mode,
    commanded,
    target,
  }
}

/** The mission pose with the wander removed - deterministic in `t` alone. */
export const dronePlanAt = (t: number): DroneState => droneAt(t, 0)

/* ------------------------------------------------------------------ *
 * Perception telemetry
 * ------------------------------------------------------------------ */

export interface Telemetry {
  /** Normalised image error of the active target, -1..1 (the detector's own units). */
  errorX: number
  errorY: number
  /** Fraction of the frame the box covers. */
  area: number
  /** Area relative to the area when the approach began. */
  growth: number
  /** Straight-line range, meters. Geometry of the scene, not a sensor reading. */
  range: number
  /** Degrees of bearing error between the nose and the target. */
  bearingError: number
}

export function telemetryAt(t: number, which: 'duckie' | 'stopSign'): Telemetry {
  const d = droneAt(t)
  const p = which === 'duckie' ? DUCKIE : STOP_SIGN
  const dx = p.x - d.x
  const dy = p.y - d.y
  const dz = p.z - d.z
  const range = Math.hypot(dx, dy, dz)
  const bearing = Math.atan2(dy, dx)
  const err = wrapPi(bearing - d.yaw)
  // Equidistant projection: r = f * theta, normalized by the half width.
  const errorX = clamp((-err * 311.2) / 240, -1.2, 1.2)
  const elev = Math.atan2(dz, Math.hypot(dx, dy))
  const errorY = clamp((-elev * 311.07) / 320, -1.2, 1.2)
  // Apparent area falls off with the square of range. The constants are
  // chosen so the sign crosses the repository's real stop gates - 2.5x
  // relative growth and 0.02 absolute area - at the standoff the mission
  // actually reaches, rather than at an arbitrary moment.
  const size = which === 'duckie' ? 0.085 : 0.27
  const apparent = (size / Math.max(range, 0.05)) ** 2 * 0.1
  const area = clamp(apparent, 0, 0.45)
  return { errorX, errorY, area, growth: 1, range, bearingError: (err * 180) / Math.PI }
}

/** Whether the detector would be reporting the stop sign at this moment. */
export function signVisible(t: number): boolean {
  const tm = telemetryAt(t, 'stopSign')
  return Math.abs(tm.errorX) < 0.95 && Math.abs(tm.errorY) < 1.0
}

/**
 * Confidence shown on screen. Stock YOLOv8n on these simulator props scores
 * low - that is why the floor is 0.08 and not the proposal's 0.70 - so the
 * trace stays in a believable band and is marked ILLUSTRATIVE wherever shown.
 */
export function confidenceAt(t: number, which: 'duckie' | 'stopSign'): number {
  const tm = telemetryAt(t, which)
  const centered = 1 - clamp(Math.abs(tm.errorX) / 1.0)
  const big = clamp(tm.area / 0.03)
  const base = 0.09 + 0.34 * centered * (0.45 + 0.55 * big)
  return clamp(base + drift(t, which === 'duckie' ? 7 : 8, 2.4) * 0.035, 0.04, 0.62)
}

/** Share of the ROI's middle painted in the expected color, 0-1. */
export function colorShareAt(t: number, which: 'duckie' | 'stopSign'): number {
  const tm = telemetryAt(t, which)
  const big = clamp(tm.area / 0.02)
  return clamp(0.22 + 0.6 * big + drift(t, 9, 1.7) * 0.05, 0, 0.96)
}

/** Detection rate: the detector runs on every 2nd camera frame. */
export function detectionFps(t: number): number {
  return clamp(CAMERA_FPS / CONTROL_EVERY_N + drift(t, 12, 1.1) * 1.1, 6, 15)
}
const CAMERA_FPS = 20
const CONTROL_EVERY_N = 2

/**
 * Apparent area of the stop sign at the instant the approach began. The
 * controller stores exactly this and measures growth against it, so the
 * growth figure on screen is computed the same way the code computes it.
 */
let _baseline: number | null = null
export function approachBaselineArea(): number {
  if (_baseline === null) {
    _baseline = telemetryAt(MISSION.approachFrom + 0.05, 'stopSign').area
  }
  return _baseline
}

/** Seconds into the approach, for the 30 s budget readout. */
export function approachElapsed(t: number): number {
  return clamp(t - MISSION.approachFrom, 0, CONTROL.approachTimeout)
}

/** Scene-6 sweep progress in degrees turned, for the search dial. */
export function sweepDegrees(t: number): number {
  const d = droneAt(t)
  let turned = ((SPAWN_YAW - d.yaw) * 180) / Math.PI
  if (turned < 0) turned += 360
  const l = local(t, 'search')
  if (l <= 0) return 0
  return turned
}

/* ------------------------------------------------------------------ *
 * Hold scene: drift, seen by optical flow, corrected by the velocity PID
 * ------------------------------------------------------------------ */

/** Where the push comes from in the hold scene, as a map direction. */
const HOLD_DIR = { x: 1, y: 0 }
/** Peak drift, meters; how fast a gust builds and is pulled back, seconds. */
const HOLD_PEAK = 0.06
const HOLD_TAU = 1.0
/** One cycle while the scene holds: a sideways gust, then a lift. */
const HOLD_PERIOD = 13
/** Seconds into the cycle at which the lift starts, and how long it lasts. */
const HOLD_LIFT_AT = 6.5
const HOLD_LIFT_FOR = 5
/** Peak height gained in the lift, meters; ILLUSTRATIVE. Upward on purpose,
 *  so the drone never dips toward the floor. */
const HOLD_LIFT = 0.04
/** Thrust change per meter of height error: the altitude PID's Kp as
 *  find_test flies it (altitude_test default), so the readout has its real scale. */
const ALT_KP = 0.15
/** Lean per m/s of drift, rad: the velocity PID's tilt command, exaggerated
 *  enough to read at this distance. ILLUSTRATIVE, like the gust itself. */
const HOLD_LEAN = 0.8

/**
 * Disturbances on the ambient clock, so the held frame stays alive while the
 * presenter talks. Each cycle is a sideways gust, d(u) = A (u/tau) e^(1 - u/tau),
 * which the flow + PID loop leans back against; then a smooth lift (a raised
 * cosine) that the altitude loop trims back with less thrust. Faded in as the
 * scene opens and out as the search begins, so nothing jumps.
 */
export function holdDisturbance(
  t: number,
  amb = ambient(),
): { dx: number; dy: number; dz: number; v: number; lean: number; leanX: number; leanY: number } {
  const h = sceneById('hold')
  const gain = ramp(t, h.start + 2, h.start + 5) * (1 - ramp(t, h.end, h.end + 2))
  if (gain <= 0) return { dx: 0, dy: 0, dz: 0, v: 0, lean: 0, leanX: 0, leanY: 0 }
  const c = amb % HOLD_PERIOD
  let d = 0
  let v = 0
  if (c < HOLD_LIFT_AT) {
    const u = c / HOLD_TAU
    const e = Math.exp(1 - u)
    d = gain * HOLD_PEAK * u * e
    v = (gain * HOLD_PEAK * e * (1 - u)) / HOLD_TAU
  }
  const w = clamp((c - HOLD_LIFT_AT) / HOLD_LIFT_FOR)
  const dz = gain * HOLD_LIFT * 0.5 * (1 - Math.cos(2 * Math.PI * w))
  const lean = -HOLD_LEAN * v
  return { dx: HOLD_DIR.x * d, dy: HOLD_DIR.y * d, dz, v, lean, leanX: HOLD_DIR.x * lean, leanY: HOLD_DIR.y * lean }
}

/** What the hold scene reads out: drift and lean back, height gained and the thrust cut. */
export function holdTelemetry(t: number): { drift: number; leanDeg: number; offset: number; heightErr: number; thrust: number } {
  const hd = holdDisturbance(t)
  return {
    drift: Math.abs(hd.v),
    leanDeg: Math.abs((hd.lean * 180) / Math.PI),
    offset: Math.hypot(hd.dx, hd.dy),
    heightErr: hd.dz,
    thrust: ALT_KP * hd.dz,
  }
}

export { SIGN_BEARING, SIGN_RANGE, APPROACH_TRAVEL }

// Exposed alongside the clock, so the mission can be inspected from the
// console and checked by the automated pass.
declare global {
  interface Window {
    __drone?: typeof droneAt
  }
}
if (typeof window !== 'undefined') window.__drone = droneAt
