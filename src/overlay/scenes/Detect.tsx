/**
 * Scene 4 — detection.
 *
 * Two halves: YOLOv8n inference on the left, the HSV colour gate on the
 * right. The honest point of the scene is that neither alone is the
 * detector: a box is only a flight target when the COCO class AND the
 * colour both agree.
 */

import { CAMERA, DETECTOR, HSV } from '../../show/facts'
import { C } from '../../ui/theme'
import { clamp, ramp } from '../../lib/math'
import { colorShareAt, confidenceAt, detectionFps } from '../../show/flightPlan'
import { reveal, revealStyle, useLive, useSceneTime } from '../hooks'
import { Chip, Kicker, Meter, Readout, Source } from '../parts'

export function Detect() {
  const l = useSceneTime('detect')
  const t = useLive()

  const kHead = reveal(l, 0.3, 0.7, 33, 1.2)
  const kYolo = reveal(l, 4.0, 0.7, 33, 1.0)
  const kHsv = reveal(l, 19.0, 0.7, 33, 1.0)
  const kVerdict = reveal(l, 27.0, 0.7, 33, 1.0)

  const conf = confidenceAt(t, 'duckie')
  const share = colorShareAt(t, 'duckie')
  const fps = detectionFps(t)

  const steps = [
    { at: 4.6, label: 'FRAME CAPTURE', detail: `${CAMERA.width}×${CAMERA.height} BGR` },
    { at: 6.6, label: 'LETTERBOX → 640×640', detail: 'aspect kept, pad 114' },
    { at: 8.8, label: 'FORWARD PASS', detail: DETECTOR.runtime },
    { at: 11.2, label: 'CLASS MASK + NMS', detail: `11 and 32 · IoU ${DETECTOR.nms}` },
    { at: 13.6, label: 'BOX → ORIGINAL FRAME', detail: 'undo the letterbox' },
  ]

  return (
    <>
      {/* heading, top left */}
      <div className="stage-pad" style={{ alignItems: 'flex-start' }}>
        <div className="scene-head" style={{ ...revealStyle(kHead, 12), maxWidth: 330 }}>
          <Kicker tone="perception">04 — Group 1 · Perception</Kicker>
          <h2 className="title" style={{ fontSize: 'clamp(22px,2.5vw,38px)' }}>
            What counts as a target.
          </h2>
          <p className="lead" style={{ fontSize: 13.5 }}>
            YOLO proposes. The colour gate disposes.
          </p>
        </div>
      </div>

      {/* YOLO column, left */}
      <div
        className="panel"
        style={{
          ...revealStyle(kYolo, 14),
          position: 'absolute',
          left: 'clamp(34px,5vw,92px)',
          top: '20%',
          width: 310,
          padding: '16px 20px 17px',
          borderLeft: `3px solid ${C.yellow}`,
          borderTopLeftRadius: 0,
          borderBottomLeftRadius: 0,
        }}
      >
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline' }}>
          <Kicker tone="perception">YOLOv8n inference</Kicker>
          <Chip status="built" />
        </div>

        <div style={{ marginTop: 13 }}>
          {steps.map((s, i) => {
            const k = reveal(l, s.at, 0.4)
            const done = l > s.at + 1.6
            const live = k > 0.5 && !done
            return (
              <div
                key={s.label}
                style={{
                  ...revealStyle(k, 5),
                  display: 'flex',
                  gap: 10,
                  padding: '5px 0',
                  borderTop: i ? '1px solid var(--g100)' : 'none',
                }}
              >
                <span
                  className="mono"
                  style={{ fontSize: 9, color: C.g400, width: 14, flex: '0 0 auto', paddingTop: 2 }}
                >
                  {i + 1}
                </span>
                <div style={{ flex: 1 }}>
                  <div
                    className="mono"
                    style={{
                      fontSize: 10,
                      fontWeight: 600,
                      letterSpacing: '0.06em',
                      color: live ? '#8a6400' : C.black,
                    }}
                  >
                    {s.label}
                  </div>
                  <div className="mono" style={{ fontSize: 9, color: C.g400, marginTop: 2 }}>
                    {s.detail}
                  </div>
                </div>
                <span
                  style={{
                    width: 5,
                    height: 5,
                    borderRadius: 3,
                    marginTop: 4,
                    background: done ? C.yellow : live ? C.yellow : C.g200,
                    opacity: live ? 0.4 + 0.6 * (0.5 + 0.5 * Math.sin(t * 7)) : 1,
                    flex: '0 0 auto',
                  }}
                />
              </div>
            )
          })}
        </div>

        <div style={{ marginTop: 13, paddingTop: 12, borderTop: '1px solid var(--g200)' }}>
          <Readout
            rows={[
              ['Model', DETECTOR.file.replace('assets/', '')],
              ['Weights', 'stock COCO'],
              ['Every', `${DETECTOR.everyNFrames} frames`],
              ['Detect rate', `${fps.toFixed(1)} fps`],
            ]}
          />
        </div>

        {/* confidence, where the pipeline ends up */}
        <div
          style={{
            ...revealStyle(reveal(l, 15.5, 0.6), 8),
            marginTop: 13,
            paddingTop: 12,
            borderTop: '1px solid var(--g200)',
          }}
        >
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline' }}>
            <span className="tiny">Confidence</span>
            <span className="mono" style={{ fontSize: 16, fontWeight: 600, color: '#8a6400' }}>
              {conf.toFixed(3)}
            </span>
          </div>
          <div style={{ marginTop: 7 }}>
            <Meter value={conf} max={0.8} threshold={DETECTOR.confidenceFloor} />
          </div>
          <div
            className="mono"
            style={{ display: 'flex', justifyContent: 'space-between', fontSize: 9, color: C.g400, marginTop: 4 }}
          >
            <span>floor {DETECTOR.confidenceFloor}</span>
            <span>0.80</span>
          </div>
          <p style={{ fontSize: 11, lineHeight: 1.45, color: C.g600, margin: '9px 0 0' }}>
            The proposal asked for a <strong>70 %</strong> gate. Stock YOLOv8n never scores these
            props near it, so the repository's floor is <strong>0.08</strong> and the colour check
            carries the rest.
          </p>
          <div style={{ display: 'flex', gap: 6, marginTop: 9, flexWrap: 'wrap' }}>
            <Chip status="proposed">PROPOSED &gt;0.70</Chip>
            <Chip status="built">BUILT 0.08 + COLOUR</Chip>
          </div>
        </div>

        <div style={{ marginTop: 10 }}>
          <Source>stock weights, not fine-tuned. Detect rate illustrative — none measured on-Pi.</Source>
        </div>
      </div>

      {/* HSV column, right */}
      <div
        className="panel"
        style={{
          ...revealStyle(kHsv, 14),
          position: 'absolute',
          right: 'clamp(34px,5vw,92px)',
          top: '16%',
          width: 318,
          padding: '18px 20px 18px',
          borderLeft: `3px solid ${C.yellow}`,
          borderTopLeftRadius: 0,
          borderBottomLeftRadius: 0,
        }}
      >
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline' }}>
          <Kicker tone="perception">HSV colour verification</Kicker>
          <Chip status="built" />
        </div>

        <div style={{ marginTop: 14 }}>
          <HsvBand l={l} t={t} />
        </div>

        <div style={{ marginTop: 15 }}>
          <Readout
            rows={[
              ['Space', 'OpenCV HSV'],
              ['Hue range', 'H 0 – 179'],
              ['Crop', 'middle 60 % of the box'],
              ['Min share', `${HSV.minShare}`],
            ]}
          />
        </div>

        <div style={{ marginTop: 14, paddingTop: 13, borderTop: '1px solid var(--g200)' }}>
          <div className="tiny" style={{ marginBottom: 7 }}>
            Colour share in ROI
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <span style={{ width: 13, height: 13, background: C.yellow, flex: '0 0 auto' }} />
            <div style={{ flex: 1 }}>
              <Meter value={share} threshold={HSV.minShare} />
            </div>
            <span className="mono" style={{ fontSize: 12, fontWeight: 600, minWidth: 34, textAlign: 'right' }}>
              {share.toFixed(2)}
            </span>
          </div>
          <p style={{ fontSize: 11.5, lineHeight: 1.5, color: C.g600, margin: '11px 0 0' }}>
            Only the middle of the box is sampled, so grass around a small prop cannot out-vote the
            prop itself.
          </p>
          <div style={{ marginTop: 10 }}>
            <Source>vision_lib.color_inside · COLOR_RANGES</Source>
          </div>
        </div>
      </div>

      {/* the verdict */}
      <div
        className="panel dark"
        style={{
          ...revealStyle(kVerdict, 12),
          position: 'absolute',
          right: 'clamp(34px,5vw,92px)',
          bottom: 'clamp(70px,9vh,104px)',
          width: 318,
          padding: '15px 20px 16px',
        }}
      >
        <Kicker tone="perception" style={{ color: C.yellow }}>
          Gate
        </Kicker>
        <div className="mono" style={{ fontSize: 11.5, lineHeight: 1.8, marginTop: 10 }}>
          <Row ok={conf >= DETECTOR.confidenceFloor} label={`confidence ≥ ${DETECTOR.confidenceFloor}`} />
          <Row ok label="class_id == requested" />
          <Row ok={share >= HSV.minShare} label="colour == expected" />
          <Row ok label={`box area ≤ ${DETECTOR.flightMaxArea}`} />
        </div>
        <div
          style={{
            marginTop: 13,
            paddingTop: 12,
            borderTop: '1px solid rgba(255,255,255,0.14)',
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
          }}
        >
          <span className="mono" style={{ fontSize: 10, letterSpacing: '0.1em', color: C.g400 }}>
            PUBLISHED TO
          </span>
          <span className="mono" style={{ fontSize: 10, color: C.yellow }}>
            /drone_vision/yolo_detection
          </span>
        </div>
      </div>
    </>
  )
}

function Row({ ok, label }: { ok: boolean; label: string }) {
  return (
    <div style={{ display: 'flex', gap: 9, alignItems: 'center' }}>
      <span style={{ color: ok ? C.yellow : C.g500, width: 11 }}>{ok ? '✓' : '·'}</span>
      <span style={{ color: ok ? C.white : C.g400 }}>{label}</span>
    </div>
  )
}

/** The hue axis with the two ranges the project actually uses marked on it. */
function HsvBand({ l, t }: { l: number; t: number }) {
  const k = clamp(ramp(l, 20.5, 23))
  const stops = Array.from({ length: 24 }, (_, i) => {
    const h = (i / 23) * 179
    return `hsl(${(h / 179) * 360} 85% 52%) ${(i / 23) * 100}%`
  }).join(', ')

  // The sweep head that shows which hue the ROI is landing on.
  const duckieHue = 28
  const pos = (duckieHue / 179) * 100

  return (
    <div>
      <div className="tiny" style={{ marginBottom: 6 }}>
        Hue
      </div>
      <div style={{ position: 'relative', height: 16, background: `linear-gradient(90deg, ${stops})` }}>
        {/* yellow band, 21-35 */}
        <Band from={21} to={35} label="yellow" k={k} />
        {/* red wraps around zero: 0-8 and 170-179 */}
        <Band from={0} to={8} label="" k={k} />
        <Band from={170} to={179} label="red" k={k} align="right" />
        <div
          style={{
            position: 'absolute',
            left: `${pos}%`,
            top: -4,
            bottom: -4,
            width: 2,
            background: C.black,
            opacity: k * (0.6 + 0.4 * (0.5 + 0.5 * Math.sin(t * 5))),
          }}
        />
      </div>
      <div
        className="mono"
        style={{ display: 'flex', justifyContent: 'space-between', fontSize: 9, color: C.g400, marginTop: 4 }}
      >
        <span>0</span>
        <span>90</span>
        <span>179</span>
      </div>

      <div style={{ display: 'flex', gap: 14, marginTop: 11 }}>
        <SV label="S" from={140} to={255} />
        <SV label="V" from={70} to={255} />
      </div>
    </div>
  )
}

function Band({
  from,
  to,
  label,
  k,
  align = 'left',
}: {
  from: number
  to: number
  label: string
  k: number
  align?: 'left' | 'right'
}) {
  return (
    <div
      style={{
        position: 'absolute',
        left: `${(from / 179) * 100}%`,
        width: `${((to - from) / 179) * 100}%`,
        top: -3,
        bottom: -3,
        boxShadow: `inset 0 0 0 2px ${C.black}`,
        opacity: k,
      }}
    >
      {label && (
        <span
          className="mono"
          style={{
            position: 'absolute',
            top: -13,
            [align]: 0,
            fontSize: 8.5,
            fontWeight: 600,
            letterSpacing: '0.06em',
            whiteSpace: 'nowrap',
          }}
        >
          {label}
        </span>
      )}
    </div>
  )
}

function SV({ label, from, to }: { label: string; from: number; to: number }) {
  return (
    <div style={{ flex: 1 }}>
      <div className="mono" style={{ fontSize: 9, color: C.g500, marginBottom: 4 }}>
        {label} {from}–{to}
      </div>
      <div style={{ position: 'relative', height: 5, background: C.g100 }}>
        <div
          style={{
            position: 'absolute',
            left: `${(from / 255) * 100}%`,
            width: `${((to - from) / 255) * 100}%`,
            top: 0,
            bottom: 0,
            background: C.g700,
          }}
        />
      </div>
    </div>
  )
}
