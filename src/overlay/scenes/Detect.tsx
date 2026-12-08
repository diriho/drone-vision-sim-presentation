/**
 * Scene 3 - detection.
 *
 * Two halves: the detector proposes a box, the colour check confirms it. The
 * honest point of the scene is that neither alone is the detector - a box is
 * only a target when the name and the colour both agree.
 */

import { C } from '../../ui/theme'
import { clamp, ramp } from '../../lib/math'
import { colorShareAt, confidenceAt } from '../../show/flightPlan'
import { reveal, revealStyle, useLive, useSceneTime } from '../hooks'
import { Chip, Kicker, Meter } from '../parts'

export function Detect() {
  const l = useSceneTime('detect')
  const t = useLive()

  const kHead = reveal(l, 0.3, 0.7)
  const kYolo = reveal(l, 4.0, 0.7)
  const kHsv = reveal(l, 15.0, 0.7)
  const kVerdict = reveal(l, 25.0, 0.7)

  const conf = confidenceAt(t, 'duckie')
  const share = colorShareAt(t, 'duckie')

  return (
    <>
      <div className="stage-pad" style={{ alignItems: 'flex-start' }}>
        <div className="scene-head" style={revealStyle(kHead, 12)}>
          <Kicker tone="perception">03 — Detection</Kicker>
          <h2 className="title">What counts as the target.</h2>
          <p className="lead">YOLO proposes. Colour decides.</p>
        </div>
      </div>

      {/* the detector */}
      <div
        className="panel"
        style={{
          ...revealStyle(kYolo, 14),
          position: 'absolute',
          left: 'clamp(34px,5vw,92px)',
          top: '38%',
          width: 'min(430px, 33vw)',
          padding: '22px 26px 24px',
          borderLeft: `3px solid ${C.yellow}`,
          borderTopLeftRadius: 0,
          borderBottomLeftRadius: 0,
        }}
      >
        <Kicker tone="perception">The detector</Kicker>
        <p style={{ fontSize: 'clamp(19px, 1.5vw, 24px)', lineHeight: 1.45, color: C.g700, margin: '14px 0 0' }}>
          It draws boxes and names them. These props are not what it was trained on, so its scores
          stay low.
        </p>

        <div style={{ marginTop: 20 }}>
          <div className="tiny" style={{ marginBottom: 8 }}>
            How sure it is
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 14 }}>
            <div style={{ flex: 1 }}>
              <Meter value={conf} max={0.8} threshold={0.08} />
            </div>
            <span className="mono" style={{ fontSize: 26, fontWeight: 700, color: C.amber, minWidth: 74, textAlign: 'right' }}>
              {conf.toFixed(2)}
            </span>
          </div>
          <p style={{ fontSize: 17.5, lineHeight: 1.45, color: C.g600, margin: '12px 0 0' }}>
            Low on its own is not a target. That is what the colour check is for.
          </p>
        </div>
      </div>

      {/* the colour check
      <div
        className="panel"
        style={{
          ...revealStyle(kHsv, 14),
          position: 'absolute',
          right: 'clamp(34px,5vw,92px)',
          top: '12%',
          width: 'min(440px, 34vw)',
          padding: '22px 26px 24px',
          borderLeft: `3px solid ${C.yellow}`,
          borderTopLeftRadius: 0,
          borderBottomLeftRadius: 0,
        }}
      >
        <Kicker tone="perception">The colour check</Kicker>
        <p style={{ fontSize: 'clamp(19px, 1.5vw, 24px)', lineHeight: 1.45, color: C.g700, margin: '14px 0 0' }}>
          Only the middle of the box is sampled, so the floor around a small prop cannot out-vote
          the prop.
        </p>

        <HueBand l={l} />

        <div style={{ marginTop: 20 }}>
          <div className="tiny" style={{ marginBottom: 8 }}>
            Expected colour inside the box
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 14 }}>
            <span style={{ width: 18, height: 18, background: C.yellow, flex: '0 0 auto' }} />
            <div style={{ flex: 1 }}>
              <Meter value={share} threshold={0.08} />
            </div>
            <span className="mono" style={{ fontSize: 26, fontWeight: 700, minWidth: 74, textAlign: 'right' }}>
              {share.toFixed(2)}
            </span>
          </div>
        </div>
      </div> */}

      {/* the verdict */}
      <div
        className="panel dark"
        style={{
          ...revealStyle(kVerdict, 12),
          position: 'absolute',
          right: 'clamp(34px,5vw,92px)',
          bottom: 'clamp(62px,7.8vh,96px)',
          width: 'min(440px, 34vw)',
          padding: '20px 26px 22px',
        }}
      >
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline' }}>
          <Kicker tone="perception" style={{ color: C.yellow }}>
            A target needs all four
          </Kicker>
          <Chip status="built" />
        </div>
        <div style={{ marginTop: 14, display: 'grid', gap: 10 }}>
          <Row ok={conf >= 0.08} label="confidence level" />
          <Row ok label="the name we asked for" />
          <Row ok={share >= 0.08} label="the color we expect" />
        </div>
      </div>
    </>
  )
}

function Row({ ok, label }: { ok: boolean; label: string }) {
  return (
    <div style={{ display: 'flex', gap: 12, alignItems: 'center' }}>
      <span style={{ color: ok ? C.yellow : C.g500, width: 18, fontSize: 20 }}>{ok ? '✓' : '·'}</span>
      <span style={{ fontSize: 'clamp(18px, 1.4vw, 22px)', color: ok ? C.white : C.g400 }}>{label}</span>
    </div>
  )
}

/** The colour wheel laid flat, with the two colours this project looks for. */
function HueBand({ l }: { l: number }) {
  const k = clamp(ramp(l, 17.5, 20))
  const stops = Array.from({ length: 24 }, (_, i) => {
    const h = (i / 23) * 179
    return `hsl(${(h / 179) * 360} 85% 52%) ${(i / 23) * 100}%`
  }).join(', ')
  const pos = (28 / 179) * 100

  return (
    <div style={{ marginTop: 20 }}>
      <div className="tiny" style={{ marginBottom: 8 }}>
        Yellow duckie · red stop sign
      </div>
      <div style={{ position: 'relative', height: 22, background: `linear-gradient(90deg, ${stops})` }}>
        <Band from={21} to={35} k={k} />
        <Band from={0} to={8} k={k} />
        <Band from={170} to={179} k={k} />
        <div style={{ position: 'absolute', left: `${pos}%`, top: -5, bottom: -5, opacity: k }}>
          <div className="pulse-line" style={{ width: 3, height: '100%', background: C.black }} />
        </div>
      </div>
    </div>
  )
}

function Band({ from, to, k }: { from: number; to: number; k: number }) {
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
    />
  )
}
