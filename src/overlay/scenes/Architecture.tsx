/**
 * The real-drone pipeline (branch control/flight-tests), in eight boxes. The
 * perception row runs on the laptop (yolo-dashboard/server.py, YOLOE), the
 * control row on the Pi (velocity_hold/find_test.py + duck_test.py, flight.py).
 * Sub-labels stay plain on purpose; the numbers behind them (yaw 0.15 rad/s,
 * TURN_GAIN 0.5, approach 0.08 m/s, stop at a box 18% of the picture tall,
 * attitude setpoints at 20 Hz) are for questions.
 */

import { C } from '../../ui/theme'
import { clamp, ramp } from '../../lib/math'
import { reveal, revealStyle, useSceneTime } from '../hooks'
import { Flow, Kicker, Node } from '../parts'

interface Stage {
  n: number
  label: string
  sub: string
  tone: 'perception' | 'control'
  at: number
}

const STAGES: Stage[] = [
  { n: 1, label: 'CAMERA', sub: 'onboard fisheye, streamed to the laptop', tone: 'perception', at: 3.6 },
  { n: 2, label: 'YOLOE', sub: 'vision model detects objects by name', tone: 'perception', at: 5.0 },
  { n: 3, label: 'COLOR DETECTION', sub: 'HSV tags each detection with its color', tone: 'perception', at: 6.4 },
  { n: 4, label: 'TARGET BOX', sub: 'target position in frame', tone: 'perception', at: 7.8 },
  { n: 5, label: 'SEARCH', sub: 'turn until target is seen', tone: 'control', at: 9.6 },
  { n: 6, label: 'CENTER', sub: 'turn to center the target', tone: 'control', at: 11.0 },
  { n: 7, label: 'APPROACH', sub: 'creep until target box ≥ set\u00a0% of frame height', tone: 'control', at: 12.4 },
  { n: 8, label: 'HOLD + FLY', sub: 'optical flow, ToF → PX4', tone: 'control', at: 13.8 },
]

export function Architecture() {
  const l = useSceneTime('architecture')
  const kHead = reveal(l, 0.2, 0.7)

  const stateOf = (s: Stage): 0 | 1 | 2 => {
    if (l < s.at) return 0
    if (l < s.at + 1.5) return 1
    return 2
  }

  return (
    <>
      <div
        className="scrim"
        style={{
          opacity: kHead * 0.94,
          background:
            'linear-gradient(180deg, rgba(244,245,247,0.98) 0%, rgba(244,245,247,0.95) 72%, rgba(244,245,247,0.55) 100%)',
        }}
      />
      <div className="stage-pad" style={{ flexDirection: 'column', justifyContent: 'flex-start' }}>
        <div style={{ ...revealStyle(kHead, 12), maxWidth: '78ch' }}>
          <Kicker>02 — Pipeline</Kicker>
          <h2 className="title" style={{ marginTop: 8 }}>From camera frame to flight command.</h2>
          <p className="lead" style={{ marginTop: 14 }}>
            <strong>Goal:</strong> spot an object we name with the onboard camera, fly toward it, and
            stop before it.
          </p>
        </div>

        {/* row one finds the object, row two flies to it */}
        <div style={{ marginTop: 'clamp(24px,4vh,52px)', display: 'grid', gap: 'clamp(18px,3vh,36px)' }}>
          {[STAGES.slice(0, 4), STAGES.slice(4)].map((row, rowIndex) => (
            <div key={rowIndex}>
              <div
                className="kicker"
                style={{
                  color: rowIndex === 0 ? C.amber : C.blue,
                  marginBottom: 11,
                  opacity: reveal(l, rowIndex === 0 ? 2.8 : 8.8, 0.5),
                }}
              >
                {rowIndex === 0 ? 'Perception · on the laptop' : 'Control · on the drone'}
              </div>
              <div style={{ display: 'flex', alignItems: 'stretch' }}>
                {row.map((stage, i) => (
                  <div key={stage.n} style={{ display: 'flex', alignItems: 'stretch', flex: '1 1 0', minWidth: 0 }}>
                    <div style={{ ...revealStyle(reveal(l, stage.at - 0.6, 0.5), 8), flex: '1 1 0', minWidth: 0 }}>
                      <Node label={stage.label} sub={stage.sub} tone={stage.tone} state={stateOf(stage)} />
                    </div>
                    {i < row.length - 1 && (
                      <div style={{ display: 'flex', alignItems: 'center', width: 40 }}>
                        <Flow
                          progress={clamp(ramp(l, stage.at + 0.9, stage.at + 1.5))}
                          tone={row[i + 1].tone}
                          length={34}
                        />
                      </div>
                    )}
                  </div>
                ))}
              </div>
            </div>
          ))}
        </div>

      </div>
    </>
  )
}
