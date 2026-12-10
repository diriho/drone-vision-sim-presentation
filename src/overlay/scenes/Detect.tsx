/**
 * Scene 3 - detection, with the model the real drone flew (branch
 * control/flight-tests, yolo-dashboard/server.py).
 *
 * YOLOE is prompted with words ("rubber duck", "ball", "water bottle"); the
 * names become text embeddings and the model boxes whatever matches them,
 * with no training on our props. It runs on the laptop at about 2 fps against
 * an ~8 fps camera, so the target's box is held between detections. Frames are
 * undistorted and contrast-lifted (CLAHE) first; boxes need confidence >= 0.25.
 *
 * The 3D feed in this scene is the simulator, which ran stock YOLO on COCO
 * classes - that is why the duckie there reads as "sports_ball".
 */

import { C } from '../../ui/theme'
import { reveal, revealStyle, useSceneTime } from '../hooks'
import { Kicker } from '../parts'

const STEPS = [
  { head: 'Prompt with words', body: '"rubber duck", "ball", "water bottle" become text embeddings.' },
  { head: 'Clean up the frame', body: 'Straighten the fisheye and lift the contrast.' },
  { head: 'Detect', body: 'Box anything matching a name with confidence ≥ 0.25.' },
  { head: 'Hold the lock', body: 'The model runs at ~2 fps, so the target\'s box is held between detections.' },
]

export function Detect() {
  const l = useSceneTime('detect')

  const kHead = reveal(l, 0.3, 0.7)
  const kSteps = reveal(l, 4.0, 0.7)

  return (
    <>
      <div className="stage-pad" style={{ flexDirection: 'column', alignItems: 'flex-start' }}>
        <div className="scene-head" style={revealStyle(kHead, 12)}>
          <Kicker tone="perception">03 — Detection</Kicker>
          <h2 className="title">YOLOE: detection by name.</h2>
          <p className="lead">An open-vocabulary model. No training on our objects.</p>
        </div>

      </div>

      <div
        className="panel"
        style={{
          ...revealStyle(kSteps, 14),
          position: 'absolute',
          right: 'clamp(24px,3vw,56px)',
          bottom: '12.2vh', // level with the bottom of the onboard feed (Stage.tsx fullRect)
          width: 'min(380px, 26vw)',
          padding: '18px 22px 20px',
          borderLeft: `3px solid ${C.yellow}`,
          borderTopLeftRadius: 0,
          borderBottomLeftRadius: 0,
        }}
      >
        <Kicker tone="perception">How it works</Kicker>
        <div style={{ marginTop: 14, display: 'grid', gap: 14 }}>
          {STEPS.map((s, i) => (
            <div key={s.head} style={{ ...revealStyle(reveal(l, 4.6 + i * 2.4, 0.6), 6), display: 'flex', gap: 14 }}>
              <span className="mono" style={{ fontSize: 20, fontWeight: 700, color: C.amber, width: 18 }}>
                {i + 1}
              </span>
              <div>
                <div style={{ fontSize: 'clamp(18px, 1.4vw, 22px)', fontWeight: 700, color: C.black }}>{s.head}</div>
                <div style={{ fontSize: 'clamp(16px, 1.2vw, 19px)', lineHeight: 1.4, color: C.g600, marginTop: 3 }}>
                  {s.body}
                </div>
              </div>
            </div>
          ))}
        </div>
      </div>
    </>
  )
}
