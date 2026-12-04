/**
 * Scene 9 — the stop.
 *
 * Here is the one place the presentation departs from the proposal's ending.
 * The proposal says "stop at a safe distance and hover". The flown mission
 * holds the pose while the stop cue is confirmed stable, then calls
 * AUTO.LAND. Both are shown, in that order, labelled for what they are.
 */

import { CONTROL } from '../../show/facts'
import { C } from '../../ui/theme'
import { clamp } from '../../lib/math'
import { approachBaselineArea, droneAt, telemetryAt } from '../../show/flightPlan'
import { reveal, revealStyle, useLive, useSceneTime } from '../hooks'
import { Chip, Kicker, Readout, Source } from '../parts'

export function Arrival() {
  const l = useSceneTime('arrival')
  const t = useLive()
  const d = droneAt(t)
  const tm = telemetryAt(t, 'stopSign')

  const kHead = reveal(l, 0.2, 0.6, 13, 0.8)
  const kCheck = reveal(l, 1.2, 0.6, 13, 0.8)
  const kLand = reveal(l, 5.4, 0.6, 13.2, 0.8)

  const centred = Math.abs(tm.errorX) <= CONTROL.approachTolerance
  const area0 = approachBaselineArea()
  const growth = clamp(tm.area / area0, 0, 6)
  const grown = growth >= CONTROL.growthGoal
  const bigEnough = tm.area >= CONTROL.arrivalArea

  return (
    <>
      <div className="stage-pad" style={{ alignItems: 'flex-start' }}>
        <div className="scene-head" style={{ ...revealStyle(kHead, 12), maxWidth: 330 }}>
          <Kicker tone="control">09 — Safe stop</Kicker>
          <h2 className="title" style={{ fontSize: 'clamp(22px,2.5vw,38px)' }}>
            Stop first. Confirm. Then land.
          </h2>
          <p className="lead" style={{ fontSize: 14 }}>
            Once the size cue is met the controller stops advancing — and holds. A single frame is
            not enough to end a flight.
          </p>
        </div>
      </div>

      {/* stop conditions */}
      <div
        className="panel dark"
        style={{
          ...revealStyle(kCheck, 14),
          position: 'absolute',
          left: 'clamp(34px,5vw,92px)',
          top: '36%',
          width: 328,
          padding: '18px 20px 18px',
        }}
      >
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline' }}>
          <Kicker style={{ color: C.yellow }}>Stop conditions</Kicker>
          <Chip status="built" />
        </div>

        <div style={{ marginTop: 14 }}>
          <Check ok={grown} label={`box growth ≥ ${CONTROL.growthGoal}×`} value={`${growth.toFixed(2)}×`} />
          <Check ok={bigEnough} label={`absolute area ≥ ${CONTROL.arrivalArea}`} value={tm.area.toFixed(4)} />
          <Check
            ok={centred}
            label={`|error_x| ≤ ${CONTROL.approachTolerance}`}
            value={`${Math.abs(tm.errorX).toFixed(3)}`}
          />
        </div>

        <div
          style={{
            marginTop: 13,
            paddingTop: 12,
            borderTop: '1px solid rgba(255,255,255,0.14)',
            fontSize: 11.5,
            lineHeight: 1.55,
            color: C.g300,
          }}
        >
          Any one of three other cues also ends the run: the target dropping below{' '}
          <span className="mono" style={{ color: C.white }}>
            error_y {CONTROL.arrivalErrorY}
          </span>
          , the {CONTROL.approachTimeout} s budget expiring, or a PX4 estimator fault.
        </div>
      </div>

      {/* hover then land */}
      <div
        className="panel"
        style={{
          ...revealStyle(kLand, 14),
          position: 'absolute',
          right: 'clamp(34px,5vw,92px)',
          top: '13%',
          width: 330,
          padding: '16px 20px 17px',
        }}
      >
        <Kicker tone="control">End of run</Kicker>

        <div style={{ marginTop: 14 }}>
          <Phase
            n={1}
            title="HOLD"
            body="Forward motion stops. The pose freezes and PX4 holds it while the cue is confirmed."
            active={d.phase === 'hold'}
            done={d.phase === 'landing' || d.phase === 'disarmed'}
          />
          <Phase
            n={2}
            title="AUTO.LAND"
            body="The node hands the descent back to PX4 and waits for ground contact."
            active={d.phase === 'landing'}
            done={d.phase === 'disarmed'}
          />
          <Phase
            n={3}
            title="DISARMED"
            body="armed: false, landed_state: 1. The node is one-shot — the workbench restarts before another run."
            active={d.phase === 'disarmed'}
            done={false}
          />
        </div>

        <div style={{ marginTop: 15 }}>
          <Readout
            rows={[
              ['Mode', d.mode, C.blue],
              ['Altitude', `${Math.max(0, d.z).toFixed(2)} m`],
              ['Separation', `${tm.range.toFixed(2)} m`],
              ['Armed', d.armed ? 'true' : 'false'],
            ]}
          />
        </div>

        <div
          style={{
            marginTop: 15,
            padding: '11px 13px',
            background: C.g100,
            borderRadius: 2,
            boxShadow: 'inset 0 0 0 1px var(--g200)',
          }}
        >
          <div style={{ display: 'flex', gap: 7, marginBottom: 7 }}>
            <Chip status="proposed">PROPOSED</Chip>
            <span className="mono" style={{ fontSize: 10, color: C.g600, alignSelf: 'center' }}>
              hover indefinitely at a standoff
            </span>
          </div>
          <div style={{ display: 'flex', gap: 7 }}>
            <Chip status="built">BUILT</Chip>
            <span className="mono" style={{ fontSize: 10, color: C.g600, alignSelf: 'center' }}>
              hold, confirm, then AUTO.LAND
            </span>
          </div>
        </div>

        <div style={{ marginTop: 12 }}>
          <Source>safe_hover._approach · _land</Source>
        </div>
      </div>

      {/* final banner */}
      <Banner l={l} />
    </>
  )
}

function Check({ ok, label, value }: { ok: boolean; label: string; value: string }) {
  return (
    <div
      style={{
        display: 'flex',
        alignItems: 'center',
        gap: 10,
        padding: '8px 0',
        borderTop: '1px solid rgba(255,255,255,0.1)',
      }}
    >
      <span
        style={{
          width: 15,
          height: 15,
          borderRadius: 2,
          display: 'grid',
          placeItems: 'center',
          fontSize: 10,
          flex: '0 0 auto',
          background: ok ? C.yellow : 'transparent',
          boxShadow: ok ? 'none' : 'inset 0 0 0 1px rgba(255,255,255,0.3)',
          color: C.black,
          fontWeight: 700,
        }}
      >
        {ok ? '✓' : ''}
      </span>
      <span className="mono" style={{ fontSize: 11, flex: 1, color: ok ? C.white : C.g400 }}>
        {label}
      </span>
      <span
        className="mono"
        style={{ fontSize: 11, fontWeight: 600, color: ok ? C.yellow : C.g400, fontVariantNumeric: 'tabular-nums' }}
      >
        {value}
      </span>
    </div>
  )
}

function Phase({
  n,
  title,
  body,
  active,
  done,
}: {
  n: number
  title: string
  body: string
  active: boolean
  done: boolean
}) {
  return (
    <div
      style={{
        display: 'flex',
        gap: 11,
        padding: '9px 0',
        borderTop: n > 1 ? '1px solid var(--g100)' : 'none',
        opacity: active || done ? 1 : 0.45,
        transition: 'opacity 0.4s',
      }}
    >
      <span
        className="mono"
        style={{
          width: 18,
          height: 18,
          borderRadius: 9,
          flex: '0 0 auto',
          display: 'grid',
          placeItems: 'center',
          fontSize: 9.5,
          fontWeight: 700,
          background: active ? C.blue : done ? C.g200 : 'transparent',
          color: active ? C.white : C.g600,
          boxShadow: active || done ? 'none' : 'inset 0 0 0 1px var(--g300)',
        }}
      >
        {done ? '✓' : n}
      </span>
      <div>
        <div className="mono" style={{ fontSize: 11, fontWeight: 700, letterSpacing: '0.06em' }}>
          {title}
        </div>
        <div style={{ fontSize: 11.5, lineHeight: 1.45, color: C.g600, marginTop: 3 }}>{body}</div>
      </div>
    </div>
  )
}

function Banner({ l }: { l: number }) {
  const lines = [
    { at: 1.0, text: 'POSITION ALIGNED' },
    { at: 2.4, text: 'SAFE DISTANCE REACHED' },
    { at: 3.8, text: 'HOVER STABLE' },
    { at: 9.0, text: 'MISSION COMPLETE' },
  ]
  return (
    <div
      style={{
        position: 'absolute',
        left: '50%',
        transform: 'translateX(-50%)',
        bottom: 'clamp(58px,7.4vh,84px)',
        display: 'flex',
        gap: 10,
      }}
    >
      {lines.map((x) => {
        const k = reveal(l, x.at, 0.45, 13.2, 0.6)
        if (k < 0.01) return null
        const final = x.text === 'MISSION COMPLETE'
        return (
          <span
            key={x.text}
            className="mono"
            style={{
              ...revealStyle(k, 8),
              fontSize: final ? 11 : 10,
              letterSpacing: '0.15em',
              fontWeight: 700,
              padding: '7px 14px',
              background: final ? C.blue : 'rgba(8,8,8,0.85)',
              color: final ? C.white : C.yellow,
              borderRadius: 2,
            }}
          >
            {x.text}
          </span>
        )
      })}
    </div>
  )
}
