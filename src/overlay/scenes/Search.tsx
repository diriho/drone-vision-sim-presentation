/**
 * Scene 5 - the find mission (velocity_hold/find_test.py), one slide.
 *
 * A chain of the mission's steps stays on screen the whole time; each lights
 * up while the 3D drone is doing it, and stays marked done after. The mission
 * starts hovering and waiting for a target name (the Find button on the YOLO
 * page); that name starts the search. Centering starts CENTER_OFFSET seconds
 * in, the approach APPROACH_OFFSET seconds in (show/timeline.ts).
 */

import { C } from '../../ui/theme'
import { clamp } from '../../lib/math'
import { approachBaselineArea, droneAt, sweepDegrees, telemetryAt } from '../../show/flightPlan'
import { MISSION } from '../../show/timeline'
import { reveal, revealStyle, useLive, useSceneTime } from '../hooks'
import { Kicker, Node } from '../parts'

const NBSP = ' '

const STEPS: { label: string; sub: string; phases: string[] }[] = [
  { label: 'HOVER', sub: 'wait for a target name', phases: ['hover'] },
  { label: 'SEARCH', sub: 'turn until the target is seen', phases: ['search'] },
  { label: 'CENTER', sub: 'turn until error_x ≈ 0', phases: ['center'] },
  { label: 'APPROACH', sub: 'creep forward, stay centered', phases: ['approach'] },
  { label: 'STOP + LAND', sub: `box ≥ set${NBSP}% of frame, land`, phases: ['hold', 'landing', 'disarmed'] },
]

export function Search() {
  const l = useSceneTime('search')
  const t = useLive()
  const d = droneAt(t)
  const active = Math.max(0, STEPS.findIndex((s) => s.phases.includes(d.phase)))
  const tm = telemetryAt(t, 'stopSign')
  // A live number for the steps that have one, shown once the step has begun.
  const readout = [
    null,
    `${sweepDegrees(t).toFixed(0)}°`,
    `${tm.errorX >= 0 ? '+' : ''}${tm.errorX.toFixed(2)}`,
    // growth stops counting once the stop rule is met
    `${clamp(telemetryAt(Math.min(t, MISSION.stopAt), 'stopSign').area / approachBaselineArea(), 0, 6).toFixed(1)}×`,
    null,
  ]

  const kHead = reveal(l, 0.3, 0.7)

  return (
    <div className="stage-pad" style={{ flexDirection: 'column', alignItems: 'flex-start' }}>
      <div className="scene-head" style={revealStyle(kHead, 12)}>
        <Kicker tone="control">05 — Find mission</Kicker>
        <h2 className="title">From a target name to a landing.</h2>
      </div>

      <div style={{ marginTop: 'clamp(10px, 2vh, 24px)', width: 'min(420px, 31vw)' }}>
        {STEPS.map((s, i) => {
          const state: 0 | 1 | 2 = i < active ? 2 : i === active ? 1 : 0
          return (
            <div key={s.label} style={revealStyle(reveal(l, 0.8 + i * 0.3, 0.5), 8)}>
              {i > 0 && (
                <div
                  style={{
                    width: 2,
                    height: 'clamp(5px, 1vh, 10px)',
                    marginLeft: 18,
                    background: i <= active ? C.blue : C.g300,
                    transition: 'background 0.4s',
                  }}
                />
              )}
              <div style={{ position: 'relative' }}>
                <Node label={s.label} sub={s.sub} tone="control" state={state} subLines={1} />
                {readout[i] && i <= active && (
                  <span
                    className="mono"
                    style={{
                      position: 'absolute',
                      right: 14,
                      top: '50%',
                      transform: 'translateY(-50%)',
                      fontSize: 'clamp(20px, 1.7vw, 28px)',
                      fontWeight: 700,
                      color: i === active ? C.blue : C.g400,
                    }}
                  >
                    {readout[i]}
                  </span>
                )}
              </div>
            </div>
          )
        })}
      </div>
    </div>
  )
}
