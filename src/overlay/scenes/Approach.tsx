/**
 * Scene 8 — the approach.
 *
 * The forward step is bounded by object_approach_speed_m_s and scaled twice:
 * once by how large the box has grown, once by how well centred it is. If the
 * target drifts past object_approach_max_error_x the alignment factor reaches
 * zero and the drone stops advancing and only turns. The budget is 30 s.
 */

import { CONTROL, DETECTOR, RECORDED_RUN } from '../../show/facts'
import { C } from '../../ui/theme'
import { clamp } from '../../lib/math'
import { approachBaselineArea, approachElapsed, droneAt, telemetryAt } from '../../show/flightPlan'
import { reveal, revealStyle, useLive, useSceneTime } from '../hooks'
import { Chip, Kicker, Meter, Source, Stat } from '../parts'

export function Approach() {
  const l = useSceneTime('approach')
  const t = useLive()
  const d = droneAt(t)
  const tm = telemetryAt(t, 'stopSign')

  const kHead = reveal(l, 0.3, 0.7)
  const kTel = reveal(l, 3.0, 0.7)
  const kDepth = reveal(l, 12.0, 0.7)
  const kRun = reveal(l, 26.0, 0.7)

  const elapsed = approachElapsed(t)
  const area0 = approachBaselineArea()
  const growth = clamp(tm.area / area0, 0, 6)
  const arrivalArea = Math.max(area0 * CONTROL.growthGoal, CONTROL.arrivalArea)

  const centred = Math.abs(tm.errorX) <= CONTROL.approachTolerance
  const alignment =
    CONTROL.approachMaxErrorX <= CONTROL.approachTolerance
      ? 0
      : clamp(
          (CONTROL.approachMaxErrorX - Math.abs(tm.errorX)) /
            (CONTROL.approachMaxErrorX - CONTROL.approachTolerance),
        )
  const sizeFactor = 1 - 0.8 * clamp(tm.area / arrivalArea)
  const speed = d.phase === 'approach' ? CONTROL.approachSpeed * sizeFactor * alignment : 0

  return (
    <>
      <div className="stage-pad" style={{ alignItems: 'flex-start' }}>
        <div className="scene-head" style={{ ...revealStyle(kHead, 12), maxWidth: 384 }}>
          <Kicker tone="control">08 — Autonomous approach</Kicker>
          <h2 className="title" style={{ fontSize: 'clamp(28px, 2.829vw, 43px)' }}>
            Closing on something it can only see.
          </h2>
          <p className="lead" style={{ fontSize: 18.5 }}>
            The target pose steps forward along the current heading while the yaw keeps
            correcting. Nothing in this loop knows the distance to the sign.
          </p>
          <div style={{ display: 'flex', gap: 8, marginTop: 2, flexWrap: 'wrap' }}>
            <Chip status="built" />
            <Chip status="illustrative">Live values</Chip>
          </div>
        </div>
      </div>

      {/* live telemetry */}
      <div
        className="panel dark"
        style={{
          ...revealStyle(kTel, 14),
          position: 'absolute',
          left: 'clamp(34px,5vw,92px)',
          top: '41%',
          width: 384,
          padding: '18px 20px 18px',
        }}
      >
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline' }}>
          <Kicker style={{ color: C.yellow }}>Approach telemetry</Kicker>
          <span className="mono" style={{ fontSize: 13, color: C.g400 }}>
            {elapsed.toFixed(1)} / {CONTROL.approachTimeout} s
          </span>
        </div>

        <div style={{ marginTop: 11 }}>
          <Meter value={elapsed} max={CONTROL.approachTimeout} tone="control" />
        </div>

        <div style={{ display: 'flex', gap: 22, marginTop: 17 }}>
          <Stat value={speed.toFixed(3)} unit="m/s" label="commanded speed" tone="control" />
          <Stat value={d.commanded.toFixed(2)} unit="m" label="commanded travel" tone="control" />
        </div>

        <div style={{ marginTop: 17, paddingTop: 14, borderTop: '1px solid rgba(255,255,255,0.14)' }}>
          <div className="tiny" style={{ marginBottom: 9 }}>
            Speed is scaled twice
          </div>
          <Factor label="size factor" sub="slows as the box grows" value={sizeFactor} />
          <Factor label="alignment" sub={`zero past |error_x| ${CONTROL.approachMaxErrorX}`} value={alignment} />
          <div
            className="mono"
            style={{
              marginTop: 11,
              fontSize: 14.5,
              color: C.g300,
              display: 'flex',
              justifyContent: 'space-between',
            }}
          >
            <span>
              v = {CONTROL.approachSpeed} × {sizeFactor.toFixed(2)} × {alignment.toFixed(2)}
            </span>
            <span style={{ color: C.yellow, fontWeight: 600 }}>{speed.toFixed(3)} m/s</span>
          </div>
        </div>

        <div
          style={{
            marginTop: 13,
            paddingTop: 12,
            borderTop: '1px solid rgba(255,255,255,0.14)',
            fontSize: 15.5,
            lineHeight: 1.5,
            color: C.g300,
          }}
        >
          Off-centre, the drone stops advancing and only turns. It never moves forward blind.
        </div>
      </div>

      {/* the depth cue */}
      <div
        className="panel"
        style={{
          ...revealStyle(kDepth, 14),
          position: 'absolute',
          right: 'clamp(34px,5vw,92px)',
          top: '15%',
          width: 404,
          padding: '18px 20px',
          borderLeft: `3px solid ${C.yellow}`,
          borderTopLeftRadius: 0,
          borderBottomLeftRadius: 0,
        }}
      >
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline' }}>
          <Kicker tone="perception">The only depth cue</Kicker>
          <Chip status="built" />
        </div>

        <div style={{ display: 'flex', gap: 18, marginTop: 15, alignItems: 'flex-end' }}>
          <Stat value={`${growth.toFixed(2)}×`} label="box growth" tone="perception" />
          <Stat value={tm.area.toFixed(4)} label="frame area" tone="perception" />
        </div>

        <div style={{ marginTop: 15 }}>
          <div className="tiny" style={{ marginBottom: 6 }}>
            Growth toward the {CONTROL.growthGoal}× goal
          </div>
          <Meter value={growth} max={CONTROL.growthGoal * 1.25} threshold={CONTROL.growthGoal} />
          <div className="tiny" style={{ margin: '12px 0 6px' }}>
            Absolute area toward {CONTROL.arrivalArea}
          </div>
          <Meter value={tm.area} max={DETECTOR.flightMaxArea * 0.3} threshold={CONTROL.arrivalArea} />
        </div>

        <div
          style={{
            marginTop: 15,
            padding: '11px 13px',
            background: 'rgba(255,200,61,0.14)',
            boxShadow: 'inset 0 0 0 1px rgba(176,125,11,0.3)',
            borderRadius: 2,
          }}
        >
          <div className="mono" style={{ fontSize: 14, fontWeight: 700, letterSpacing: '0.1em', color: C.amber }}>
            NO RANGE SENSOR IN THIS LOOP
          </div>
          <p style={{ fontSize: 15.5, lineHeight: 1.5, color: C.g700, margin: '7px 0 0' }}>
            The proposal planned to use the front VL53L1X at about 4 m. The flown mission does not
            read it. Stopping is decided entirely from how big the box has become.
          </p>
        </div>

        <div style={{ marginTop: 12 }}>
          <Source>safe_hover._approach · operations_notes.md</Source>
        </div>
      </div>

      {/* The one run we can quote. It sits along the bottom as a footnote
          rather than in the right-hand column, which belongs to the onboard
          feed for the whole of this scene. */}
      <div
        className="panel"
        style={{
          opacity: kRun,
          position: 'absolute',
          left: '50%',
          bottom: 'clamp(96px,12vh,132px)',
          transform: `translateX(-50%) translateY(${(1 - kRun) * 12}px)`,
          width: 'min(740px, 54vw)',
          padding: '13px 20px 14px',
          display: 'flex',
          alignItems: 'flex-start',
          gap: 22,
        }}
      >
        <div style={{ flex: '0 0 auto' }}>
          <Kicker>Recorded run</Kicker>
          <div className="mono" style={{ fontSize: 14, color: C.g500, marginTop: 5 }}>
            {RECORDED_RUN.date}
          </div>
          <div style={{ marginTop: 7 }}>
            <Chip status="built">LOGGED</Chip>
          </div>
        </div>
        <div style={{ display: 'flex', gap: 20, flex: '0 0 auto' }}>
          <Stat value={`${RECORDED_RUN.approachCommanded}`} unit="m" label="commanded approach" />
          <Stat value={`${RECORDED_RUN.boxGrowth}×`} label="box growth reached" tone="perception" />
        </div>
        <div style={{ flex: 1, minWidth: 0 }}>
          <p style={{ fontSize: 15.5, lineHeight: 1.5, color: C.g600, margin: 0 }}>
            The stop-sign run {RECORDED_RUN.ending}. Commanded travel exceeds the real separation
            because the pose runs ahead of the airframe — the blue ring in the scene is that gap.
          </p>
          <div style={{ marginTop: 8 }}>
            <Source>{RECORDED_RUN.video}</Source>
          </div>
        </div>
      </div>

      {/* centred / not centred pill */}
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
        <Pill on label={`TRACKING · ${d.phase.toUpperCase()}`} />
        <Pill on={centred} label={centred ? 'CENTRED' : 'CORRECTING YAW'} />
        <Pill on={speed > 0.001} label={speed > 0.001 ? 'ADVANCING' : 'HOLDING'} />
      </div>
    </>
  )
}

function Pill({ on, label }: { on: boolean; label: string }) {
  return (
    <span
      className="mono"
      style={{
        fontSize: 12.5,
        letterSpacing: '0.12em',
        padding: '5px 12px',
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

function Factor({ label, sub, value }: { label: string; sub: string; value: number }) {
  return (
    <div style={{ marginBottom: 9 }}>
      <div
        className="mono"
        style={{ display: 'flex', justifyContent: 'space-between', fontSize: 14, marginBottom: 4 }}
      >
        <span style={{ color: C.g300 }}>{label}</span>
        <span style={{ fontWeight: 600, color: C.white }}>{value.toFixed(2)}</span>
      </div>
      <Meter value={value} tone="control" />
      <div className="mono" style={{ fontSize: 12, color: C.g500, marginTop: 3 }}>
        {sub}
      </div>
    </div>
  )
}

