/**
 * The interactive technical architecture: the ten stages of the pipeline,
 * lit one at a time with their real input and output, split into the
 * perception half (yellow) and the control half (blue).
 */

import { C } from '../../ui/theme'
import { clamp, ramp } from '../../lib/math'
import { reveal, revealStyle, useSceneTime } from '../hooks'
import { Chip, Flow, Kicker, Node, Source } from '../parts'

interface Stage {
  n: number
  label: string
  sub: string
  tone: 'perception' | 'control'
  at: number
  io: [string, string]
  where: string
}

const STAGES: Stage[] = [
  {
    n: 1,
    label: 'CAMERA INPUT',
    sub: '480×640 @ 30 fps',
    tone: 'perception',
    at: 4.2,
    io: ['Duckiematrix front_center', 'CompressedImage'],
    where: 'camera_probe.py',
  },
  {
    n: 2,
    label: 'YOLOv8n',
    sub: 'ONNX · OpenCV DNN',
    tone: 'perception',
    at: 5.6,
    io: ['640×640 letterbox', '8400 candidate rows'],
    where: 'yolo_detector.py',
  },
  {
    n: 3,
    label: 'CLASS GATE + NMS',
    sub: 'conf ≥ 0.08 · IoU 0.45',
    tone: 'perception',
    at: 7.0,
    io: ['candidates', 'boxes for class 11 / 32'],
    where: 'yolo_detector._infer',
  },
  {
    n: 4,
    label: 'HSV COLOUR CHECK',
    sub: 'middle 60 % of the box',
    tone: 'perception',
    at: 8.4,
    io: ['BGR ROI', 'colour name + share'],
    where: 'vision_lib.color_inside',
  },
  {
    n: 5,
    label: 'IMAGE ERROR',
    sub: 'error_x, error_y, area',
    tone: 'perception',
    at: 9.8,
    io: ['box in pixels', 'normalised −1 … +1'],
    where: 'yolo_detector._row',
  },
  {
    n: 6,
    label: 'PHASE MACHINE',
    sub: 'search · centre · approach',
    tone: 'control',
    at: 11.4,
    io: ['/drone_vision/yolo_detection', 'phase + intent'],
    where: 'safe_hover.py',
  },
  {
    n: 7,
    label: 'YAW CORRECTION',
    sub: 'Δψ = −Kp · error_x',
    tone: 'control',
    at: 12.8,
    io: ['error_x', 'Δψ, clamped to 0.20 rad'],
    where: 'safe_hover._steer',
  },
  {
    n: 8,
    label: 'TARGET POSE',
    sub: 'x, y, z + yaw quaternion',
    tone: 'control',
    at: 14.2,
    io: ['Δψ, forward step', 'PoseStamped'],
    where: 'safe_hover._approach',
  },
  {
    n: 9,
    label: 'PX4 / MAVROS',
    sub: 'setpoint_position/local @ 20 Hz',
    tone: 'control',
    at: 15.6,
    io: ['PoseStamped', 'position → attitude → motors'],
    where: 'PX4 firmware',
  },
  {
    n: 10,
    label: 'AIRFRAME',
    sub: 'and the next camera frame',
    tone: 'control',
    at: 17.0,
    io: ['motor commands', 'a new view of the world'],
    where: 'Duckiedrone DD24',
  },
]

export function Architecture() {
  const l = useSceneTime('architecture')
  const kHead = reveal(l, 0.2, 0.7)
  const kLoop = reveal(l, 17.6, 0.8)

  const stateOf = (s: Stage): 0 | 1 | 2 => {
    if (l < s.at) return 0
    if (l < s.at + 1.5) return 1
    return 2
  }
  const active = [...STAGES].reverse().find((s) => l >= s.at && l < s.at + 1.6)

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
      <div style={{ ...revealStyle(kHead, 12), display: 'flex', justifyContent: 'space-between', alignItems: 'flex-end' }}>
        <div className="scene-head">
          <Kicker>03 — System architecture</Kicker>
          <h2 className="title">One closed loop, two halves.</h2>
        </div>
        <div style={{ display: 'flex', gap: 22, alignItems: 'center' }}>
          <Legend color={C.yellow} label="Group 1 · Perception" sub="find the object" />
          <Legend color={C.blue} label="Group 2 · Control & Navigation" sub="fly to the object" />
        </div>
      </div>

      {/* the pipeline: row one is perception, row two is control */}
      <div style={{ marginTop: 'clamp(20px,3.2vh,42px)', display: 'grid', gap: 'clamp(14px,2vh,26px)' }}>
        {[STAGES.slice(0, 5), STAGES.slice(5)].map((row, rowIndex) => (
          <div key={rowIndex}>
            <div
              className="kicker"
              style={{
                color: rowIndex === 0 ? C.amber : C.blue,
                marginBottom: 9,
                opacity: reveal(l, rowIndex === 0 ? 3.4 : 10.6, 0.5),
              }}
            >
              {rowIndex === 0 ? 'Group 1 · Perception' : 'Group 2 · Control & Navigation'}
            </div>
            <div style={{ display: 'flex', alignItems: 'stretch' }}>
              {row.map((stage, i) => (
                <div key={stage.n} style={{ display: 'flex', alignItems: 'stretch', flex: 1 }}>
                  <div style={{ ...revealStyle(reveal(l, stage.at - 0.6, 0.5), 8), flex: 1 }}>
                    <div
                      className="mono"
                      style={{ fontSize: 12.5, color: C.g400, marginBottom: 5, letterSpacing: '0.1em' }}
                    >
                      {String(stage.n).padStart(2, '0')}
                    </div>
                    <Node label={stage.label} sub={stage.sub} tone={stage.tone} state={stateOf(stage)} />
                  </div>
                  {i < row.length - 1 && (
                    <div style={{ display: 'flex', alignItems: 'center', paddingTop: 14, width: 32 }}>
                      <Flow
                        progress={clamp(ramp(l, stage.at + 0.9, stage.at + 1.5))}
                        tone={row[i + 1].tone}
                        length={26}
                      />
                    </div>
                  )}
                </div>
              ))}
            </div>
          </div>
        ))}
      </div>

      {/* what the lit stage is doing */}
      <div style={{ marginTop: 'clamp(18px,2.6vh,34px)', display: 'flex', gap: 26, alignItems: 'flex-start' }}>
        <div
          className="panel"
          style={{
            padding: '15px 20px 16px',
            minWidth: 456,
            minHeight: 96,
            borderLeft: `3px solid ${active ? (active.tone === 'perception' ? C.yellow : C.blue) : C.g200}`,
            borderTopLeftRadius: 0,
            borderBottomLeftRadius: 0,
          }}
        >
          {active ? (
            <>
              <Kicker tone={active.tone}>
                Stage {String(active.n).padStart(2, '0')} — {active.label}
              </Kicker>
              <div style={{ display: 'flex', gap: 28, marginTop: 11 }}>
                <IO label="in" value={active.io[0]} />
                <IO label="out" value={active.io[1]} />
              </div>
              <div style={{ marginTop: 11 }}>
                <Source>{active.where}</Source>
              </div>
            </>
          ) : (
            <Kicker>Pipeline</Kicker>
          )}
        </div>

        <div style={{ ...revealStyle(kLoop, 10), flex: 1, maxWidth: 528 }}>
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: 10,
              padding: '10px 14px',
              background: 'rgba(23,105,170,0.07)',
              boxShadow: 'inset 0 0 0 1px rgba(23,105,170,0.22)',
              borderRadius: 2,
            }}
          >
            <span className="mono" style={{ fontSize: 20, color: C.blue }}>
              ↻
            </span>
            <div>
              <div className="mono" style={{ fontSize: 14.5, fontWeight: 600, letterSpacing: '0.08em', color: C.blue }}>
                CLOSED LOOP
              </div>
              <div style={{ fontSize: 16.5, color: C.g600, marginTop: 3, lineHeight: 1.45 }}>
                Stage 10 changes what stage 01 sees. Perception and control are not two features
                bolted together — they are the same loop, measured in image space.
              </div>
            </div>
          </div>
          <div style={{ display: 'flex', gap: 8, marginTop: 12, flexWrap: 'wrap' }}>
            <Chip status="built" />
            <span className="mono" style={{ fontSize: 13, color: C.g400, alignSelf: 'center' }}>
              every stage above exists in the repository
            </span>
          </div>
        </div>
      </div>
    </div>
    </>
  )
}

function IO({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <div className="tiny" style={{ marginBottom: 4 }}>
        {label}
      </div>
      <div className="mono" style={{ fontSize: 15.5, fontWeight: 500 }}>
        {value}
      </div>
    </div>
  )
}

function Legend({ color, label, sub }: { color: string; label: string; sub: string }) {
  return (
    <div style={{ display: 'flex', gap: 9, alignItems: 'flex-start' }}>
      <span style={{ width: 11, height: 11, background: color, marginTop: 2, flex: '0 0 auto' }} />
      <div>
        <div className="mono" style={{ fontSize: 14, fontWeight: 600, letterSpacing: '0.07em' }}>
          {label}
        </div>
        <div className="mono" style={{ fontSize: 12.5, color: C.g400, marginTop: 2 }}>
          {sub}
        </div>
      </div>
    </div>
  )
}
