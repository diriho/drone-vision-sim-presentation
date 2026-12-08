/**
 * Scene 5 — turning a box into a steering signal.
 *
 * The camera is an equidistant fisheye, so pixels and angles are related by
 * r = f·θ, not by a tangent. That matters: the brief asked for the geometry
 * not to be glossed over, and the undistort the camera page applies
 * (balance 0.7) is what makes the straight frame usable at all.
 */

import { CAMERA } from '../../show/facts'
import { C } from '../../ui/theme'
import { clamp } from '../../lib/math'
import { telemetryAt } from '../../show/flightPlan'
import { reveal, revealStyle, useLive, useSceneTime } from '../hooks'
import { Chip, Kicker, Readout, Source } from '../parts'

export function Localize() {
  const l = useSceneTime('localize')
  const t = useLive()
  const tm = telemetryAt(t, 'duckie')

  const kHead = reveal(l, 0.3, 0.7)
  const kMath = reveal(l, 8.0, 0.7)
  const kGeom = reveal(l, 14.0, 0.7)

  // Pixel offset implied by the normalised error.
  const du = tm.errorX * ((CAMERA.width - 1) / 2)
  const dv = tm.errorY * ((CAMERA.height - 1) / 2)
  // Equidistant: theta = r / f.
  const thetaU = (du / CAMERA.fx) * (180 / Math.PI)
  const thetaV = (dv / CAMERA.fy) * (180 / Math.PI)

  return (
    <>
      <div className="stage-pad" style={{ alignItems: 'flex-start' }}>
        <div className="scene-head" style={{ ...revealStyle(kHead, 12), maxWidth: 384 }}>
          <Kicker tone="perception">05 — Localisation</Kicker>
          <h2 className="title" style={{ fontSize: 'clamp(28px, 2.829vw, 43px)' }}>
            Where is it, relative to where I am pointing?
          </h2>
          <p className="lead" style={{ fontSize: 19 }}>
            The detector never reports metres. It reports how far the box centre sits from the
            image centre, normalised so that the frame edge is 1.0.
          </p>
        </div>
      </div>

      {/* the arithmetic, left */}
      <div
        className="panel"
        style={{
          ...revealStyle(kMath, 14),
          position: 'absolute',
          left: 'clamp(34px,5vw,92px)',
          top: '40%',
          width: 440,
          padding: '18px 20px',
          borderLeft: `3px solid ${C.yellow}`,
          borderTopLeftRadius: 0,
          borderBottomLeftRadius: 0,
        }}
      >
        <Kicker tone="perception">Normalised image error</Kicker>
        <div
          className="mono"
          style={{
            marginTop: 13,
            fontSize: 15,
            lineHeight: 1.9,
            background: C.g100,
            padding: '11px 13px',
            borderRadius: 2,
            color: C.g800,
          }}
        >
          error_x = (u<sub>box</sub> − (W−1)/2) / ((W−1)/2)
          <br />
          error_y = (v<sub>box</sub> − (H−1)/2) / ((H−1)/2)
          <br />
          area&nbsp;&nbsp;&nbsp;&nbsp;= (w · h) / (W · H)
        </div>
        <div style={{ marginTop: 14 }}>
          <Readout
            rows={[
              ['W × H', `${CAMERA.width} × ${CAMERA.height}`],
              ['Δu', `${du >= 0 ? '+' : ''}${du.toFixed(1)} px`],
              ['Δv', `${dv >= 0 ? '+' : ''}${dv.toFixed(1)} px`],
              ['error_x', `${tm.errorX >= 0 ? '+' : ''}${tm.errorX.toFixed(3)}`, C.amber],
              ['error_y', `${tm.errorY >= 0 ? '+' : ''}${tm.errorY.toFixed(3)}`, C.amber],
            ]}
          />
        </div>
        <div style={{ marginTop: 12 }}>
          <Source>yolo_detector._row</Source>
        </div>
      </div>

      {/* fisheye geometry, right */}
      <div
        className="panel"
        style={{
          ...revealStyle(kGeom, 14),
          position: 'absolute',
          right: 'clamp(34px,5vw,92px)',
          top: '22%',
          width: 408,
          padding: '18px 20px',
          borderLeft: `3px solid ${C.blue}`,
          borderTopLeftRadius: 0,
          borderBottomLeftRadius: 0,
        }}
      >
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline' }}>
          <Kicker tone="control">Pixels are not degrees</Kicker>
          <Chip status="built" />
        </div>

        <p style={{ fontSize: 17, lineHeight: 1.55, color: C.g600, margin: '11px 0 0' }}>
          This lens is <strong>equidistant</strong>, not a pinhole. Radius on the sensor grows with
          the angle itself, so the usual <span className="mono">tan</span> relation does not hold.
        </p>

        <div
          className="mono"
          style={{
            marginTop: 12,
            fontSize: 15.5,
            lineHeight: 1.9,
            background: C.g100,
            padding: '11px 13px',
            borderRadius: 2,
          }}
        >
          equidistant&nbsp;&nbsp;r = f · θ<br />
          pinhole&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;r = f · tan θ
        </div>

        <FisheyeChart />

        <div style={{ marginTop: 13 }}>
          <Readout
            rows={[
              ['fx, fy', `${CAMERA.fx}, ${CAMERA.fy}`],
              ['cx, cy', `${CAMERA.cx}, ${CAMERA.cy}`],
              ['θ from Δu', `${thetaU >= 0 ? '+' : ''}${thetaU.toFixed(1)}°`, C.blue],
              ['θ from Δv', `${thetaV >= 0 ? '+' : ''}${thetaV.toFixed(1)}°`, C.blue],
              ['Undistort balance', `${CAMERA.undistortBalance}`],
            ]}
          />
        </div>

        <p style={{ fontSize: 15.5, lineHeight: 1.5, color: C.g600, margin: '12px 0 0' }}>
          The controller never converts error into degrees. It feeds the normalised error straight
          into a proportional yaw step — which is why the gain is in radians per unit error, and
          why the step is clamped.
        </p>
        <div style={{ marginTop: 11 }}>
          <Source>vision_lib · maps/tag_sandbox/cameras.yaml</Source>
        </div>
      </div>
    </>
  )
}

/** Angle against radius for both models, so the divergence is visible. */
function FisheyeChart() {
  const W = 296
  const H = 76
  const maxTheta = 1.22 // ~70 deg
  const f = 311.2
  const scale = H / (f * Math.tan(maxTheta) * 0.42)

  const pts = (fn: (th: number) => number) => {
    const out: string[] = []
    for (let i = 0; i <= 40; i++) {
      const th = (i / 40) * maxTheta
      const r = fn(th) * scale
      const x = (i / 40) * W
      const y = H - clamp(r / H) * H
      out.push(`${x.toFixed(1)},${y.toFixed(1)}`)
    }
    return out.join(' ')
  }

  return (
    <svg width="100%" viewBox={`0 -30 ${W} ${H + 44}`} style={{ marginTop: 12, display: 'block' }}>
      <line x1="0" y1={H} x2={W} y2={H} stroke={C.g200} strokeWidth="1" />
      <polyline points={pts((th) => f * Math.tan(th))} fill="none" stroke={C.g400} strokeWidth="1.5" strokeDasharray="4 3" />
      <polyline points={pts((th) => f * th)} fill="none" stroke={C.blue} strokeWidth="2" />
      <text x="4" y={H + 11} fontSize="11" fill={C.g400} fontFamily="var(--mono)">
        0°
      </text>
      <text x={W - 22} y={H + 11} fontSize="11" fill={C.g400} fontFamily="var(--mono)">
        70°
      </text>
      <text x="4" y="-18" fontSize="12" fill={C.g400} fontFamily="var(--mono)">
        ·  ·  pinhole r = f·tanθ
      </text>
      <text x="4" y="-4" fontSize="12" fill={C.blue} fontFamily="var(--mono)" fontWeight="600">
        —— equidistant r = f·θ
      </text>
    </svg>
  )
}
