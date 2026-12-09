/**
 * Scene 4 - what "image error" means.
 *
 * The whole flight is steered by one number, and this is the slide that says
 * what it is: how far off-centre the target looks, with the edge of the
 * picture as 1. No pixels, no focal lengths, no fisheye algebra - the
 * geometry is in the repository and in the FAQ for anyone who asks.
 */

import { C } from '../../ui/theme'
import { clamp } from '../../lib/math'
import { telemetryAt } from '../../show/flightPlan'
import { reveal, revealStyle, useLive, useSceneTime } from '../hooks'
import { Kicker } from '../parts'

export function Localize() {
  const l = useSceneTime('localize')
  const t = useLive()
  const tm = telemetryAt(t, 'duckie')

  const kHead = reveal(l, 0.3, 0.7)
  const kScale = reveal(l, 6.0, 0.7)
  const kWhy = reveal(l, 14.0, 0.7)

  return (
    <>
      {/* The scale sits in the heading's column, so it opens below the text. */}
      <div className="stage-pad" style={{ flexDirection: 'column', alignItems: 'flex-start' }}>
        <div className="scene-head" style={revealStyle(kHead, 12)}>
          <Kicker tone="perception">04 — Aiming</Kicker>
          <h2 className="title">One number steers the whole flight.</h2>
          <p className="lead">
            Not metres. How far off-centre the target <em>looks</em>.
          </p>
        </div>

        {/* the scale */}
        <div
          className="panel"
          style={{
            ...revealStyle(kScale, 14),
            marginTop: 'clamp(14px, 2.6vh, 30px)',
            width: 'min(560px, 42vw)',
            padding: '24px 26px 26px',
            borderLeft: `3px solid ${C.yellow}`,
            borderTopLeftRadius: 0,
            borderBottomLeftRadius: 0,
          }}
        >
          <Kicker tone="perception">Off-centre, right now</Kicker>
          <div
            className="mono"
            style={{ fontSize: 56, fontWeight: 700, letterSpacing: '-0.03em', color: C.amber, marginTop: 10 }}
          >
            {tm.errorX >= 0 ? '+' : ''}
            {tm.errorX.toFixed(2)}
          </div>
          <Scale value={tm.errorX} />
          <p style={{ fontSize: 'clamp(19px, 1.5vw, 24px)', lineHeight: 1.45, color: C.g700, margin: '20px 0 0' }}>
            Middle of the picture is <strong>0</strong>. The left edge is <strong>−1</strong>, the right
            edge is <strong>+1</strong>.
          </p>
        </div>
      </div>

      {/* why it is enough */}
      <div
        className="panel"
        style={{
          ...revealStyle(kWhy, 14),
          position: 'absolute',
          right: 'clamp(34px,5vw,92px)',
          top: '20%',
          width: 'min(470px, 36vw)',
          padding: '22px 26px 24px',
          borderLeft: `3px solid ${C.blue}`,
          borderTopLeftRadius: 0,
          borderBottomLeftRadius: 0,
        }}
      >
        <Kicker tone="control">Why that is enough</Kicker>
        <ul style={{ margin: '16px 0 0', padding: 0, listStyle: 'none', display: 'grid', gap: 14 }}>
          {[
            'Positive means it is to the right, so turn right.',
            'Zero means the nose is already on it.',
            'Bigger box means it is getting closer.',
          ].map((line) => (
            <li key={line} style={{ display: 'flex', gap: 12, alignItems: 'flex-start' }}>
              <span style={{ width: 7, height: 7, marginTop: 11, background: C.blue, flex: '0 0 auto' }} />
              <span style={{ fontSize: 'clamp(19px, 1.5vw, 24px)', lineHeight: 1.4, color: C.g800 }}>{line}</span>
            </li>
          ))}
        </ul>
      </div>
    </>
  )
}

/** The -1 … 0 … +1 ruler, with a marker where the target currently sits. */
function Scale({ value }: { value: number }) {
  const pos = 50 + clamp(value, -1, 1) * 50
  return (
    <div style={{ marginTop: 22 }}>
      <div style={{ position: 'relative', height: 34 }}>
        <div style={{ position: 'absolute', left: 0, right: 0, top: 16, height: 3, background: C.g200 }} />
        <div style={{ position: 'absolute', left: '50%', top: 4, bottom: 4, width: 2, background: C.g300 }} />
        <div
          style={{
            position: 'absolute',
            left: `${pos}%`,
            top: 0,
            bottom: 0,
            width: 4,
            background: C.amber,
            transform: 'translateX(-2px)',
            transition: 'left 0.2s linear',
          }}
        />
      </div>
      <div
        className="mono"
        style={{ display: 'flex', justifyContent: 'space-between', fontSize: 17, color: C.g500, marginTop: 2 }}
      >
        <span>−1 left edge</span>
        <span>0 middle</span>
        <span>+1 right edge</span>
      </div>
    </div>
  )
}
