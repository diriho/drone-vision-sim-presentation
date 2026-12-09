/**
 * Scene 7 - the approach, and the end of the flight.
 *
 * It creeps forward along the heading it is already on, keeps correcting the
 * turn as it goes, slows as the target fills more of the picture, and stops.
 * The stop, the hold and the landing used to be a scene of their own; they now
 * close out this one, so the flight ends on screen before the debrief.
 */

import { CONTROL } from '../../show/facts'
import { C } from '../../ui/theme'
import { clamp } from '../../lib/math'
import { approachBaselineArea, droneAt, telemetryAt } from '../../show/flightPlan'
import { reveal, revealStyle, useLive, useSceneTime } from '../hooks'
import { Kicker, Meter, Stat } from '../parts'

export function Approach() {
  const l = useSceneTime('approach')
  const t = useLive()
  const d = droneAt(t)
  const tm = telemetryAt(t, 'stopSign')

  const kHead = reveal(l, 0.3, 0.7)
  const kTel = reveal(l, 3.0, 0.7, 29.4, 0.6)
  const kDepth = reveal(l, 10.0, 0.7)
  const kEnd = reveal(l, 30.0, 0.7)

  const area0 = approachBaselineArea()
  const growth = clamp(tm.area / area0, 0, 6)
  const centred = Math.abs(tm.errorX) <= CONTROL.approachTolerance
  const speed = d.phase === 'approach' ? CONTROL.approachSpeed * (1 - 0.7 * clamp(growth / CONTROL.growthGoal)) : 0

  return (
    <>
      {/* The live readout sits in the heading's column, so it opens below the
          text. It steps aside when the ending panel arrives: by then the drone
          has stopped, and the two would otherwise overlap. */}
      <div className="stage-pad" style={{ flexDirection: 'column', alignItems: 'flex-start' }}>
        <div className="scene-head" style={revealStyle(kHead, 12)}>
          <Kicker tone="control">07 — Approach</Kicker>
          <h2 className="title">Closing in on something it can only see.</h2>
          <p className="lead">It creeps forward and keeps turning to stay on target.</p>
        </div>

        {/* what it is doing */}
        <div
          className="panel dark"
          style={{
            ...revealStyle(kTel, 14),
            marginTop: 'clamp(14px, 2.6vh, 30px)',
            width: 'min(430px, 33vw)',
            padding: '22px 26px 24px',
          }}
        >
          <Kicker style={{ color: C.yellow }}>Right now</Kicker>
          <div style={{ display: 'flex', gap: 28, marginTop: 18 }}>
            <Stat value={speed.toFixed(2)} unit="m/s" label="creeping at" tone="control" />
            <Stat value={d.commanded.toFixed(2)} unit="m" label="moved so far" tone="control" />
          </div>
          <div
            style={{
              marginTop: 20,
              paddingTop: 16,
              borderTop: '1px solid rgba(255,255,255,0.14)',
              fontSize: 'clamp(18px, 1.4vw, 22px)',
              lineHeight: 1.45,
              color: C.g300,
            }}
          >
            Off-centre, it stops moving and only turns. It never goes forward blind.
          </div>
        </div>
      </div>

      {/* the only distance cue */}
      <div
        className="panel"
        style={{
          ...revealStyle(kDepth, 14),
          position: 'absolute',
          right: 'clamp(34px,5vw,92px)',
          top: 'max(14%, 122px)',
          width: 'min(450px, 34vw)',
          padding: '22px 26px 24px',
          borderLeft: `3px solid ${C.yellow}`,
          borderTopLeftRadius: 0,
          borderBottomLeftRadius: 0,
        }}
      >
        <Kicker tone="perception">How it knows it is close</Kicker>
        <div style={{ marginTop: 16 }}>
          <Stat value={`${growth.toFixed(1)}×`} label="bigger than when it started" tone="perception" />
        </div>
        <div style={{ marginTop: 18 }}>
          <Meter value={growth} max={CONTROL.growthGoal * 1.25} threshold={CONTROL.growthGoal} />
        </div>
        <p style={{ fontSize: 'clamp(19px, 1.5vw, 24px)', lineHeight: 1.45, color: C.g700, margin: '18px 0 0' }}>
          Nothing measures distance. The target simply looks bigger as it gets nearer — that is the
          only cue there is.
        </p>
      </div>

      {/* The end of the flight. It runs along the bottom rather than down the
          right-hand column, which belongs to the onboard feed in this scene. */}
      <div
        className="panel"
        style={{
          opacity: kEnd,
          position: 'absolute',
          left: '50%',
          bottom: 'clamp(100px,12.5vh,142px)',
          transform: `translateX(-50%) translateY(${(1 - kEnd) * 12}px)`,
          width: 'min(820px, 60vw)',
          padding: '18px 26px 20px',
          borderLeft: `3px solid ${C.blue}`,
          borderTopLeftRadius: 0,
          borderBottomLeftRadius: 0,
        }}
      >
        <Kicker tone="control">Then it ends itself</Kicker>
        <div style={{ display: 'flex', gap: 'clamp(16px,2.4vw,40px)', marginTop: 14 }}>
          <End
            n={1}
            title="STOP"
            body="Big enough, and centred."
            active={d.phase === 'hold'}
            done={d.phase === 'landing' || d.phase === 'disarmed'}
          />
          <End
            n={2}
            title="LAND"
            body="It comes down on its own."
            active={d.phase === 'landing'}
            done={d.phase === 'disarmed'}
          />
          <End
            n={3}
            title="MOTORS OFF"
            body="Every ending is this one."
            active={d.phase === 'disarmed'}
            done={false}
          />
        </div>
      </div>

      {/* state pills */}
      <div
        style={{
          ...revealStyle(reveal(l, 4, 0.6), 8),
          position: 'absolute',
          left: '50%',
          transform: 'translateX(-50%)',
          bottom: 'clamp(58px,7.4vh,84px)',
          display: 'flex',
          gap: 1,
          background: 'rgba(47,69,88,0.9)',
          padding: 3,
          borderRadius: 2,
        }}
      >
        <Pill on label={d.phase.toUpperCase()} />
        <Pill on={centred} label={centred ? 'ON TARGET' : 'TURNING'} />
        <Pill on={speed > 0.001} label={speed > 0.001 ? 'MOVING IN' : 'HOLDING'} />
      </div>
    </>
  )
}

function Pill({ on, label }: { on: boolean; label: string }) {
  return (
    <span
      className="mono"
      style={{
        fontSize: 16,
        letterSpacing: '0.12em',
        padding: '7px 16px',
        color: on ? C.black : C.g400,
        background: on ? C.yellow : 'transparent',
        fontWeight: on ? 700 : 500,
        transition: 'all 0.35s cubic-bezier(0.22,1,0.36,1)',
      }}
    >
      {label}
    </span>
  )
}

function End({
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
        gap: 13,
        flex: 1,
        minWidth: 0,
        opacity: active || done ? 1 : 0.45,
        transition: 'opacity 0.4s',
      }}
    >
      <span
        className="mono"
        style={{
          width: 24,
          height: 24,
          borderRadius: 12,
          flex: '0 0 auto',
          display: 'grid',
          placeItems: 'center',
          fontSize: 15,
          fontWeight: 700,
          background: active ? C.blue : done ? C.g200 : 'transparent',
          color: active ? C.white : C.g600,
          boxShadow: active || done ? 'none' : 'inset 0 0 0 1px var(--g300)',
        }}
      >
        {done ? '✓' : n}
      </span>
      <div>
        <div className="mono" style={{ fontSize: 19, fontWeight: 700, letterSpacing: '0.05em' }}>
          {title}
        </div>
        <div style={{ fontSize: 'clamp(17px, 1.35vw, 21px)', lineHeight: 1.4, color: C.g600, marginTop: 3 }}>
          {body}
        </div>
      </div>
    </div>
  )
}
