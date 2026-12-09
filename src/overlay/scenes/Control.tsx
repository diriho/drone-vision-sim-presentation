/**
 * Scene 6 - how a picture becomes motion.
 *
 * Off-centre to the right, turn right - a little at a time, so a narrow sign
 * is never yawed out of frame before the next picture arrives. The right-hand
 * slot carries one panel at a time: who flies what in the simulator, then
 * what the physical drone has to do instead.
 */

import { CONTROL } from '../../show/facts'
import { C } from '../../ui/theme'
import { clamp } from '../../lib/math'
import { droneAt, telemetryAt } from '../../show/flightPlan'
import { reveal, revealStyle, useLive, useSceneTime } from '../hooks'
import { Kicker, Readout } from '../parts'

export function Control() {
  const l = useSceneTime('control')
  const t = useLive()
  const d = droneAt(t)
  const tm = telemetryAt(t, 'stopSign')

  const kHead = reveal(l, 0.3, 0.7)
  const kLaw = reveal(l, 3.0, 0.7)
  const kSplit = reveal(l, 9.0, 0.7, 17.4, 0.7)
  const kReal = reveal(l, 18.4, 0.7)

  const raw = -CONTROL.centeringKp * tm.errorX
  const inDeadband = Math.abs(tm.errorX) <= CONTROL.centeringDeadband
  const step = inDeadband ? 0 : clamp(raw, -CONTROL.centeringStepLimit, CONTROL.centeringStepLimit)

  return (
    <>
      {/* The turn panel sits in the heading's column, so it opens below the text. */}
      <div className="stage-pad" style={{ flexDirection: 'column', alignItems: 'flex-start' }}>
        <div className="scene-head" style={revealStyle(kHead, 12)}>
          <Kicker tone="control">06 — Control</Kicker>
          <h2 className="title">Off to the right? Turn right.</h2>
          <p className="lead">A little step at a time.</p>
        </div>

        {/* the turn */}
        <div
          className="panel"
          style={{
            ...revealStyle(kLaw, 14),
            marginTop: 'clamp(14px, 2.6vh, 30px)',
            width: 'min(500px, 38vw)',
            padding: '22px 26px 24px',
            borderLeft: `3px solid ${C.blue}`,
            borderTopLeftRadius: 0,
            borderBottomLeftRadius: 0,
          }}
        >
          <Kicker tone="control">The turn it commands</Kicker>
          <StepBar errorX={tm.errorX} step={step} inDeadband={inDeadband} />
          <p style={{ fontSize: 'clamp(19px, 1.5vw, 24px)', lineHeight: 1.45, color: C.g700, margin: '20px 0 0' }}>
            Small steps on purpose. One big turn would swing a narrow sign out of frame before the
            next picture arrives.
          </p>
        </div>
      </div>

      {/* in the simulator */}
      <div
        className="panel"
        style={{
          ...revealStyle(kSplit, 14),
          position: 'absolute',
          right: 'clamp(34px,5vw,92px)',
          top: 'max(15%, 122px)',
          width: 'min(460px, 35vw)',
          padding: '22px 26px 24px',
        }}
      >
        <Kicker tone="control">In the simulator</Kicker>
        <div style={{ marginTop: 16 }}>
          <Side owner="Us" items={['where to be', 'where to look']} tone="outer" />
          <Arrow />
          <Side owner="PX4" items={['keeps it in the air', 'flies to the spot']} tone="inner" />
        </div>
        <div style={{ marginTop: 18 }}>
          <Readout
            rows={[
              ['Doing', d.phase, C.blue],
              ['Height', `${Math.max(0, d.sp.z).toFixed(2)} m`],
            ]}
          />
        </div>
      </div>

      {/* on the real drone */}
      <div
        className="panel"
        style={{
          ...revealStyle(kReal, 14),
          position: 'absolute',
          right: 'clamp(34px,5vw,92px)',
          top: 'max(15%, 122px)',
          width: 'min(460px, 35vw)',
          padding: 'clamp(16px, 2.6vh, 22px) 26px clamp(18px, 2.8vh, 24px)',
          borderLeft: `3px solid ${C.yellow}`,
          borderTopLeftRadius: 0,
          borderBottomLeftRadius: 0,
        }}
      >
        <Kicker tone="perception">On the real drone, birdie</Kicker>
        <p style={{ fontSize: 'clamp(17px, min(1.5vw, 2.9vh), 24px)', lineHeight: 1.4, color: C.g700, margin: '10px 0 0' }}>
          No GPS, so nothing knows where it is. It has to fly itself.
        </p>
        <ul style={{ margin: 'clamp(10px, 1.6vh, 16px) 0 0', padding: 0, listStyle: 'none', display: 'grid', gap: 'clamp(8px, 1.2vh, 13px)' }}>
          {[
            'It watches the floor to see itself drift.',
            'Height comes from a sensor pointing down.',
            'A person arms it. The code never does.',
          ].map((line) => (
            <li key={line} style={{ display: 'flex', gap: 12, alignItems: 'flex-start' }}>
              <span style={{ width: 7, height: 7, marginTop: 11, background: C.yellow, flex: '0 0 auto' }} />
              <span style={{ fontSize: 'clamp(17px, min(1.45vw, 2.8vh), 23px)', lineHeight: 1.35, color: C.g800 }}>{line}</span>
            </li>
          ))}
        </ul>
      </div>
    </>
  )
}

/** Where the target is, and the turn that comes out of it. */
function StepBar({
  errorX,
  step,
  inDeadband,
}: {
  errorX: number
  step: number
  inDeadband: boolean
}) {
  const span = 0.6
  const pos = (v: number) => 50 + (clamp(v, -span, span) / span) * 50
  return (
    <div style={{ marginTop: 18 }}>
      <div style={{ position: 'relative', height: 30 }}>
        <div style={{ position: 'absolute', left: 0, right: 0, top: 14, height: 3, background: C.g200 }} />
        <div
          style={{
            position: 'absolute',
            left: `${pos(step)}%`,
            top: 0,
            bottom: 0,
            width: 4,
            background: inDeadband ? C.g300 : C.blue,
            transform: 'translateX(-2px)',
          }}
        />
        <div style={{ position: 'absolute', left: '50%', top: 4, bottom: 4, width: 2, background: C.g300 }} />
      </div>
      <div
        className="mono"
        style={{ display: 'flex', justifyContent: 'space-between', fontSize: 18, marginTop: 6 }}
      >
        <span style={{ color: C.g500 }}>
          off-centre {errorX >= 0 ? '+' : ''}
          {errorX.toFixed(2)}
        </span>
        <span style={{ color: inDeadband ? C.g400 : C.blue, fontWeight: 700 }}>
          {inDeadband ? 'centred — no turn' : step > 0 ? 'turning left' : 'turning right'}
        </span>
      </div>
    </div>
  )
}

function Side({ owner, items, tone }: { owner: string; items: string[]; tone: 'outer' | 'inner' }) {
  const accent = tone === 'outer' ? C.blue : C.g600
  return (
    <div
      style={{
        padding: '14px 16px',
        background: tone === 'outer' ? 'rgba(127,167,196,0.12)' : C.g100,
        boxShadow: `inset 0 0 0 1px ${tone === 'outer' ? 'rgba(127,167,196,0.4)' : 'var(--g200)'}`,
        borderRadius: 2,
      }}
    >
      <div className="mono" style={{ fontSize: 20, fontWeight: 700, color: accent }}>
        {owner}
      </div>
      <div style={{ marginTop: 8, display: 'flex', flexWrap: 'wrap', gap: '4px 18px' }}>
        {items.map((i) => (
          <span key={i} className="mono" style={{ fontSize: 17, color: C.g600 }}>
            · {i}
          </span>
        ))}
      </div>
    </div>
  )
}

function Arrow() {
  return (
    <div style={{ display: 'flex', alignItems: 'center', padding: '8px 0 8px 16px' }}>
      <span style={{ color: C.blue, fontSize: 22, lineHeight: 1 }}>↓</span>
    </div>
  )
}
