/**
 * Scene 4 - stabilization on the real drone, as find_test flies it (branch
 * control/flight-tests, velocity_hold/; find_test -> duck_test -> hold_test ->
 * altitude_test, whose parser defaults nothing later overrides):
 *
 *   altitude  bottom ToF height -> PID around a hover thrust (altitude_test:
 *             K 0.49 at 14.7 V, scaled by pack voltage; Kp 0.15, Ki 0.08,
 *             Kd 0.05) -> thrust
 *   position  optical flow from the camera -> velocity -> PID
 *             (hold_test: Kp 0.15, Ki 0.10, Kd 0; tilt capped 0.05 rad) -> pitch, roll
 *   trim      a fixed lean measured in flight (altitude_test TRIM_MEASURED:
 *             pitch 0.014, roll 0.011 rad) added under the PID
 *
 * Yaw is not part of this loop: the heading is held and set by the mission.
 * The 3D drone is pushed sideways, then lifted, and each loop corrects it
 * (flightPlan holdDisturbance); the live readouts are that ILLUSTRATIVE motion.
 */

import { holdTelemetry } from '../../show/flightPlan'
import { C } from '../../ui/theme'
import { reveal, revealStyle, useLive, useSceneTime, useTick } from '../hooks'
import { Kicker } from '../parts'

const LOOPS = [
  { name: 'Altitude', flow: 'ToF height → hover thrust + PID', gains: 'Kp 0.15 · Ki 0.08 · Kd 0.05' },
  { name: 'Position', flow: 'optical flow → PID → pitch + roll', gains: 'Kp 0.15 · Ki 0.10 · Kd 0' },
  { name: 'Trim', flow: 'fixed lean that cancels the frame’s bias', gains: 'pitch 0.014 · roll 0.011 rad' },
]

export function Hold() {
  const l = useSceneTime('hold')
  const t = useLive()
  useTick(15) // the gusts run on the wall clock, so keep reading them on a hold
  const tm = holdTelemetry(t)
  const drifting = tm.drift > 0.01
  const lifted = tm.heightErr > 0.002

  const kHead = reveal(l, 0.3, 0.7)
  const kPanel = reveal(l, 2.0, 0.7)

  return (
    <div className="stage-pad" style={{ flexDirection: 'column', alignItems: 'flex-start' }}>
      <div className="scene-head" style={revealStyle(kHead, 12)}>
        <Kicker tone="control">04 — Stabilization</Kicker>
        <h2 className="title">Holding a steady hover.</h2>
        <p className="lead">Two PID loops and a trim, all on the Pi.</p>
      </div>

      <div
        className="panel"
        style={{
          ...revealStyle(kPanel, 14),
          marginTop: 'clamp(6px, 1.2vh, 14px)',
          width: 'min(500px, 37vw)',
          padding: '18px 24px 20px',
          borderLeft: `3px solid ${C.blue}`,
          borderTopLeftRadius: 0,
          borderBottomLeftRadius: 0,
        }}
      >
        {LOOPS.map((loop, i) => (
          <div
            key={loop.name}
            style={{
              ...revealStyle(reveal(l, 2.6 + i * 1.8, 0.6), 6),
              padding: '12px 0',
              borderTop: i ? `1px solid ${C.g200}` : 'none',
            }}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', gap: 12 }}>
              <Kicker tone="control">{loop.name}</Kicker>
              <span className="mono" style={{ fontSize: 15, color: C.g500 }}>
                {loop.gains}
              </span>
            </div>
            <div style={{ fontSize: 'clamp(18px, 1.45vw, 23px)', color: C.black, marginTop: 6 }}>{loop.flow}</div>
            {loop.name === 'Altitude' && (
              <div className="mono" style={{ fontSize: 16, color: C.g600, marginTop: 6 }}>
                high by <span style={{ color: lifted ? C.amber : C.g500 }}>{(tm.heightErr * 100).toFixed(1)} cm</span>
                {'  →  '}thrust <span style={{ color: lifted ? C.blue : C.g500 }}>−{(tm.thrust * 100).toFixed(2)}%</span>
              </div>
            )}
            {loop.name === 'Position' && (
              <div className="mono" style={{ fontSize: 16, color: C.g600, marginTop: 6 }}>
                drift <span style={{ color: drifting ? C.amber : C.g500 }}>{(tm.drift * 100).toFixed(1)} cm/s</span>
                {'  →  '}lean back <span style={{ color: drifting ? C.blue : C.g500 }}>{tm.leanDeg.toFixed(1)}°</span>
              </div>
            )}
          </div>
        ))}
      </div>
    </div>
  )
}
