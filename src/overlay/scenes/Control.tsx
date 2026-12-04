/**
 * Scene 7 — how an image error becomes motion.
 *
 * The honest content of this scene: the outer loop is proportional, not a
 * full PID, and it commands a *pose*, not a velocity. PX4 owns position,
 * attitude and rate control. The project does contain a real PID — the
 * optical-flow velocity hold for the physical drone — and it is shown as
 * what it is: a separate, untuned track.
 */

import { CONTROL, PID } from '../../show/facts'
import { C } from '../../ui/theme'
import { clamp } from '../../lib/math'
import { droneAt, telemetryAt } from '../../show/flightPlan'
import { reveal, revealStyle, useLive, useSceneTime } from '../hooks'
import { Chip, Kicker, Readout, Source } from '../parts'

export function Control() {
  const l = useSceneTime('control')
  const t = useLive()
  const d = droneAt(t)
  const tm = telemetryAt(t, 'stopSign')

  const kHead = reveal(l, 0.3, 0.7, 28, 1.0)
  const kLaw = reveal(l, 3.0, 0.7, 28, 1.0)
  // The right-hand slot carries one panel at a time: who owns which loop,
  // then where the project's real PID lives. Sharing the slot keeps both
  // clear of the onboard feed in the corner.
  const kSplit = reveal(l, 10.0, 0.7, 18.4, 0.7)
  const kPid = reveal(l, 19.4, 0.7, 28, 1.0)

  // The step the law would command right now.
  const raw = -CONTROL.centeringKp * tm.errorX
  const inDeadband = Math.abs(tm.errorX) <= CONTROL.centeringDeadband
  const step = inDeadband
    ? 0
    : clamp(raw, -CONTROL.centeringStepLimit, CONTROL.centeringStepLimit)
  const clipped = !inDeadband && Math.abs(raw) > CONTROL.centeringStepLimit

  return (
    <>
      <div className="stage-pad" style={{ alignItems: 'flex-start' }}>
        <div className="scene-head" style={{ ...revealStyle(kHead, 12), maxWidth: 330 }}>
          <Kicker tone="control">07 — Group 2 · Control & Navigation</Kicker>
          <h2 className="title" style={{ fontSize: 'clamp(22px,2.5vw,38px)' }}>
            Perception moves a pose. PX4 flies to it.
          </h2>
          <p className="lead" style={{ fontSize: 14 }}>
            Our node publishes one <span className="mono">PoseStamped</span> at 20 Hz. Every
            manoeuvre in this flight — the turn, the approach, the stop — is a change to that
            single pose.
          </p>
        </div>
      </div>

      {/* the control law */}
      <div
        className="panel"
        style={{
          ...revealStyle(kLaw, 14),
          position: 'absolute',
          left: 'clamp(34px,5vw,92px)',
          top: '38%',
          width: 334,
          padding: '18px 20px',
          borderLeft: `3px solid ${C.blue}`,
          borderTopLeftRadius: 0,
          borderBottomLeftRadius: 0,
        }}
      >
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline' }}>
          <Kicker tone="control">Yaw centring law</Kicker>
          <Chip status="built" />
        </div>

        <div
          className="mono"
          style={{
            marginTop: 12,
            fontSize: 12,
            background: C.g100,
            padding: '12px 13px',
            borderRadius: 2,
            lineHeight: 1.75,
          }}
        >
          Δψ = clamp( −K<sub>p</sub> · error_x , ±{CONTROL.centeringStepLimit} )
          <br />
          <span style={{ color: C.g500, fontSize: 10.5 }}>
            applied only when |error_x| &gt; {CONTROL.centeringDeadband}
          </span>
        </div>

        <div style={{ marginTop: 14 }}>
          <Readout
            rows={[
              ['Kp', `${CONTROL.centeringKp} rad / unit`],
              ['Deadband', `${CONTROL.centeringDeadband}`],
              ['Step limit', `±${CONTROL.centeringStepLimit} rad`],
              ['Offset limit', `±${CONTROL.centeringMaxOffset} rad`],
              ['Hold to pass', `${CONTROL.centeringHold} s centred`],
            ]}
          />
        </div>

        <div style={{ marginTop: 14, paddingTop: 13, borderTop: '1px solid var(--g200)' }}>
          <div className="tiny" style={{ marginBottom: 8 }}>
            Live
          </div>
          <StepBar errorX={tm.errorX} raw={raw} step={step} clipped={clipped} inDeadband={inDeadband} />
        </div>

        <p style={{ fontSize: 11.5, lineHeight: 1.5, color: C.g600, margin: '13px 0 0' }}>
          Proportional only. No integral, no derivative — a half-radian step would yaw a narrow
          sign out of frame before the next detection could correct it.
        </p>
        <div style={{ marginTop: 10 }}>
          <Source>safe_hover._steer</Source>
        </div>
      </div>

      {/* who owns which loop */}
      <div
        className="panel"
        style={{
          ...revealStyle(kSplit, 14),
          position: 'absolute',
          right: 'clamp(34px,5vw,92px)',
          top: '14%',
          width: 348,
          padding: '17px 20px 18px',
        }}
      >
        <Kicker tone="control">Who owns which loop</Kicker>

        <div style={{ marginTop: 14 }}>
          <LoopRow
            owner="safe_hover.py"
            rate="20 Hz"
            items={['target pose x, y, z', 'yaw from image error', 'phase and timeouts']}
            tone="outer"
          />
          <Arrow label="/mavros/setpoint_position/local" />
          <LoopRow
            owner="PX4"
            rate="inner loops"
            items={['position controller', 'attitude controller', 'rate controller + mixer']}
            tone="inner"
          />
        </div>

        <div
          style={{
            marginTop: 14,
            padding: '11px 13px',
            background: 'rgba(23,105,170,0.07)',
            boxShadow: 'inset 0 0 0 1px rgba(23,105,170,0.22)',
            borderRadius: 2,
            fontSize: 11.5,
            lineHeight: 1.5,
            color: C.g700,
          }}
        >
          Our controller does not replace PX4's stabilisation. It sits outside it and only decides
          where the vehicle should be.
        </div>

        <div style={{ marginTop: 13 }}>
          <Readout
            rows={[
              ['Mode now', d.mode, C.blue],
              ['Phase', d.phase, C.blue],
              ['Setpoint z', `${d.sp.z.toFixed(2)} m`],
              ['Modes used', CONTROL.modes.join(' · ')],
            ]}
          />
        </div>
      </div>

      {/* the PID that does exist */}
      <div
        className="panel"
        style={{
          ...revealStyle(kPid, 14),
          position: 'absolute',
          right: 'clamp(34px,5vw,92px)',
          top: '14%',
          width: 348,
          padding: '17px 20px 18px',
          borderLeft: `3px solid ${C.yellow}`,
          borderTopLeftRadius: 0,
          borderBottomLeftRadius: 0,
        }}
      >
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline' }}>
          <Kicker>Where the PID actually lives</Kicker>
          <Chip status="partial" />
        </div>
        <p style={{ fontSize: 12, lineHeight: 1.5, color: C.g600, margin: '10px 0 0' }}>
          {PID.purpose}. The approach mission above does not use it.
        </p>
        <div
          className="mono"
          style={{
            marginTop: 11,
            fontSize: 11,
            background: C.g100,
            padding: '9px 12px',
            borderRadius: 2,
          }}
        >
          {PID.law}
        </div>
        <div style={{ display: 'flex', gap: 18, marginTop: 13 }}>
          <PidTerm label="P" value={PID.velocity.Kp} active />
          <PidTerm label="I" value={PID.velocity.Ki} active={false} />
          <PidTerm label="D" value={PID.velocity.Kd} active={false} />
          <div style={{ flex: 1 }}>
            <div className="tiny" style={{ marginBottom: 5 }}>
              Output
            </div>
            <div className="mono" style={{ fontSize: 11, fontWeight: 600 }}>
              {PID.velocity.out}
            </div>
          </div>
        </div>
        <div style={{ marginTop: 12 }}>
          <Source>
            {PID.where} — gains are starting guesses, not tuned. P-only leaves about 0.03 m/s of
            creep in the sim.
          </Source>
        </div>
      </div>
    </>
  )
}

function StepBar({
  errorX,
  raw,
  step,
  clipped,
  inDeadband,
}: {
  errorX: number
  raw: number
  step: number
  clipped: boolean
  inDeadband: boolean
}) {
  const span = 0.6
  const pos = (v: number) => 50 + (clamp(v, -span, span) / span) * 50
  return (
    <div>
      <div style={{ position: 'relative', height: 22 }}>
        <div style={{ position: 'absolute', left: 0, right: 0, top: 10, height: 2, background: C.g200 }} />
        {/* step limit band */}
        <div
          style={{
            position: 'absolute',
            left: `${pos(-CONTROL.centeringStepLimit)}%`,
            width: `${pos(CONTROL.centeringStepLimit) - pos(-CONTROL.centeringStepLimit)}%`,
            top: 6,
            height: 10,
            background: 'rgba(23,105,170,0.12)',
          }}
        />
        {/* raw proportional demand */}
        <div
          style={{
            position: 'absolute',
            left: `${pos(raw)}%`,
            top: 3,
            bottom: 3,
            width: 1.5,
            background: C.g400,
          }}
        />
        {/* what is actually commanded */}
        <div
          style={{
            position: 'absolute',
            left: `${pos(step)}%`,
            top: 0,
            bottom: 0,
            width: 3,
            background: inDeadband ? C.g300 : C.blue,
            transform: 'translateX(-1.5px)',
          }}
        />
        <div style={{ position: 'absolute', left: '50%', top: 4, bottom: 4, width: 1, background: C.g300 }} />
      </div>
      <div
        className="mono"
        style={{ display: 'flex', justifyContent: 'space-between', fontSize: 9.5, marginTop: 4 }}
      >
        <span style={{ color: C.g500 }}>
          error_x {errorX >= 0 ? '+' : ''}
          {errorX.toFixed(3)}
        </span>
        <span style={{ color: inDeadband ? C.g400 : C.blue, fontWeight: 600 }}>
          Δψ {step >= 0 ? '+' : ''}
          {step.toFixed(3)} rad
          {clipped ? ' · clipped' : inDeadband ? ' · deadband' : ''}
        </span>
      </div>
    </div>
  )
}

function PidTerm({ label, value, active }: { label: string; value: number; active: boolean }) {
  return (
    <div style={{ opacity: active ? 1 : 0.42 }}>
      <div className="tiny" style={{ marginBottom: 5 }}>
        {label}
      </div>
      <div className="mono" style={{ fontSize: 15, fontWeight: 600, color: active ? C.blue : C.g500 }}>
        {value.toFixed(2)}
      </div>
    </div>
  )
}

function LoopRow({
  owner,
  rate,
  items,
  tone,
}: {
  owner: string
  rate: string
  items: string[]
  tone: 'outer' | 'inner'
}) {
  const accent = tone === 'outer' ? C.blue : C.g600
  return (
    <div
      style={{
        padding: '11px 13px',
        background: tone === 'outer' ? 'rgba(23,105,170,0.06)' : C.g100,
        boxShadow: `inset 0 0 0 1px ${tone === 'outer' ? 'rgba(23,105,170,0.25)' : 'var(--g200)'}`,
        borderRadius: 2,
      }}
    >
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline' }}>
        <span className="mono" style={{ fontSize: 11.5, fontWeight: 700, color: accent, letterSpacing: '0.02em' }}>
          {owner}
        </span>
        <span className="mono" style={{ fontSize: 9, color: C.g500, letterSpacing: '0.08em' }}>
          {rate}
        </span>
      </div>
      <div style={{ marginTop: 7, display: 'flex', flexWrap: 'wrap', gap: '4px 14px' }}>
        {items.map((i) => (
          <span key={i} className="mono" style={{ fontSize: 10, color: C.g600 }}>
            · {i}
          </span>
        ))}
      </div>
    </div>
  )
}

function Arrow({ label }: { label: string }) {
  return (
    <div style={{ display: 'flex', alignItems: 'center', gap: 9, padding: '7px 0 7px 13px' }}>
      <span style={{ color: C.blue, fontSize: 13, lineHeight: 1 }}>↓</span>
      <span className="mono" style={{ fontSize: 9.5, color: C.blue, letterSpacing: '0.03em' }}>
        {label}
      </span>
    </div>
  )
}

