/**
 * Scene 6 — the bounded in-place yaw scan.
 *
 * safe_hover.py holds x, y and z and only yaws. The branch shown here is the
 * unguided one, taken when the requested object was never sighted: an open
 * sweep at object_search_yaw_rate_rad_s = -0.31 rad/s, bounded at 40 s. The
 * duckie passing through frame is rejected on class, which is the gate doing
 * its job rather than a failure.
 */

import { CONTROL } from '../../show/facts'
import { C } from '../../ui/theme'
import { clamp } from '../../lib/math'
import { confidenceAt, droneAt, signVisible, sweepDegrees, telemetryAt } from '../../show/flightPlan'
import { reveal, revealStyle, useLive, useSceneTime } from '../hooks'
import { Chip, Kicker, Readout } from '../parts'

export function Search() {
  const l = useSceneTime('search')
  const t = useLive()
  const d = droneAt(t)
  const swept = sweepDegrees(t)
  const tm = telemetryAt(t, 'stopSign')
  const visible = signVisible(t)
  const conf = confidenceAt(t, 'stopSign')

  const kHead = reveal(l, 0.3, 0.7, 28, 1.0)
  const kDial = reveal(l, 1.6, 0.7, 28.5, 1.0)
  const kReject = reveal(l, 5.0, 0.5, 11.0, 0.6)
  const acquired = l > 22.6
  const kAcq = reveal(l, 22.6, 0.55)

  return (
    <>
      <div className="stage-pad" style={{ alignItems: 'flex-start' }}>
        <div className="scene-head" style={{ ...revealStyle(kHead, 12), maxWidth: 330 }}>
          <Kicker tone="control">06 — Autonomous search</Kicker>
          <h2 className="title" style={{ fontSize: 'clamp(22px,2.5vw,38px)' }}>
            Nobody tells it where to look.
          </h2>
          <p className="lead" style={{ fontSize: 14 }}>
            The target may not be in frame at spawn. The drone holds its position and turns on the
            spot, running the detector on every second frame, until the class it was asked for
            appears.
          </p>
          <div style={{ display: 'flex', gap: 8, marginTop: 4, flexWrap: 'wrap' }}>
            <Chip status="built" />
            <span className="mono" style={{ fontSize: 9.5, color: C.g400, alignSelf: 'center' }}>
              safe_hover._search
            </span>
          </div>
        </div>
      </div>

      {/* scan dial */}
      <div
        className="panel dark"
        style={{
          ...revealStyle(kDial, 14),
          position: 'absolute',
          left: 'clamp(34px,5vw,92px)',
          bottom: 'clamp(70px,9vh,104px)',
          width: 300,
          padding: '18px 20px 18px',
        }}
      >
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline' }}>
          <Kicker style={{ color: C.yellow }}>360° yaw scan</Kicker>
          <span className="mono" style={{ fontSize: 9.5, color: C.g400 }}>
            {acquired ? 'STOPPED' : 'ACTIVE'}
          </span>
        </div>

        <div style={{ display: 'flex', gap: 18, alignItems: 'center', marginTop: 14 }}>
          <Dial degrees={swept} acquired={acquired} targetAt={335} />
          <div style={{ flex: 1 }}>
            <Readout
              rows={[
                ['Turned', `${swept.toFixed(0)}°`, C.yellow],
                ['Rate', `${CONTROL.searchYawRate} rad/s`],
                ['Budget', `${CONTROL.searchSeconds} s`],
                ['Confirmations', `${CONTROL.confirmations}`],
                ['Position', 'held'],
              ]}
            />
          </div>
        </div>

        <div
          style={{
            marginTop: 14,
            paddingTop: 12,
            borderTop: '1px solid rgba(255,255,255,0.14)',
            fontSize: 11.5,
            lineHeight: 1.5,
            color: C.g300,
          }}
        >
          A negative rate sweeps clockwise. The rate and the budget together allow a little over
          one full turn — enough to see everything once.
        </div>
      </div>

      {/* rejected candidate */}
      <div
        className="panel"
        style={{
          ...revealStyle(kReject, 12),
          position: 'absolute',
          right: 'clamp(34px,5vw,92px)',
          top: '24%',
          width: 300,
          padding: '16px 20px',
          borderLeft: `3px solid ${C.g400}`,
          borderTopLeftRadius: 0,
          borderBottomLeftRadius: 0,
        }}
      >
        <Kicker>Candidate rejected</Kicker>
        <div className="mono" style={{ fontSize: 13, fontWeight: 600, marginTop: 9 }}>
          sports_ball · #32
        </div>
        <div className="mono" style={{ fontSize: 11, lineHeight: 1.8, marginTop: 10, color: C.g600 }}>
          <div>colour&nbsp;&nbsp;&nbsp;&nbsp;yellow ✓</div>
          <div>detected&nbsp;&nbsp;yes ✓</div>
          <div style={{ color: C.black, fontWeight: 600 }}>requested&nbsp;stop_sign ✗</div>
        </div>
        <p style={{ fontSize: 11.5, lineHeight: 1.5, color: C.g600, margin: '11px 0 0' }}>
          The duckie is a perfectly good detection. It is not the class this flight asked for, so
          the sweep carries on past it.
        </p>
      </div>

      {/* acquisition */}
      {kAcq > 0.01 && (
        <div
          className="panel dark"
          style={{
            ...revealStyle(kAcq, 16),
            position: 'absolute',
            right: 'clamp(34px,5vw,92px)',
            top: '22%',
            width: 320,
            padding: '20px 22px 20px',
            borderLeft: `3px solid ${C.yellow}`,
            borderTopLeftRadius: 0,
            borderBottomLeftRadius: 0,
          }}
        >
          <Kicker style={{ color: C.yellow }}>Target acquired</Kicker>
          <div
            style={{
              fontSize: 25,
              fontWeight: 700,
              letterSpacing: '-0.025em',
              marginTop: 8,
              color: C.white,
            }}
          >
            stop sign
          </div>
          <div style={{ marginTop: 14 }}>
            <Readout
              rows={[
                ['COCO class', '11 · stop_sign', C.yellow],
                ['Confidence', conf.toFixed(3), C.yellow],
                ['Colour', 'red ✓', C.yellow],
                ['error_x', `${tm.errorX >= 0 ? '+' : ''}${tm.errorX.toFixed(3)}`],
                ['Gate', `|error_x| ≤ 0.80`],
                ['In frame', visible ? 'yes' : 'no'],
              ]}
            />
          </div>
          <div
            style={{
              marginTop: 14,
              paddingTop: 12,
              borderTop: '1px solid rgba(255,255,255,0.14)',
              fontSize: 11.5,
              lineHeight: 1.5,
              color: C.g300,
            }}
          >
            Two consecutive confirmed frames stop the sweep. The phase changes to centring and the
            yaw setpoint freezes at the current heading.
          </div>
        </div>
      )}

      {/* phase strip along the bottom */}
      <PhaseStrip phase={d.phase} l={l} />
    </>
  )
}

/** A compass dial that fills as the sweep proceeds. */
function Dial({ degrees, acquired, targetAt }: { degrees: number; acquired: boolean; targetAt: number }) {
  const R = 34
  const S = 84
  const c = S / 2
  const a = (deg: number) => ((deg - 90) * Math.PI) / 180
  const arc = (from: number, to: number, r: number) => {
    const large = Math.abs(to - from) > 180 ? 1 : 0
    const x1 = c + Math.cos(a(from)) * r
    const y1 = c + Math.sin(a(from)) * r
    const x2 = c + Math.cos(a(to)) * r
    const y2 = c + Math.sin(a(to)) * r
    return `M ${x1} ${y1} A ${r} ${r} 0 ${large} 1 ${x2} ${y2}`
  }
  const swept = clamp(degrees, 0, 359.9)
  return (
    <svg width={S} height={S} style={{ flex: '0 0 auto' }}>
      <circle cx={c} cy={c} r={R} fill="none" stroke="rgba(255,255,255,0.16)" strokeWidth="2" />
      {swept > 0.5 && (
        <path d={arc(0, swept, R)} fill="none" stroke={C.yellow} strokeWidth="3" strokeLinecap="round" />
      )}
      {/* where the sign sits */}
      <line
        x1={c + Math.cos(a(targetAt)) * (R - 7)}
        y1={c + Math.sin(a(targetAt)) * (R - 7)}
        x2={c + Math.cos(a(targetAt)) * (R + 7)}
        y2={c + Math.sin(a(targetAt)) * (R + 7)}
        stroke={acquired ? C.yellow : 'rgba(255,255,255,0.4)'}
        strokeWidth="2"
      />
      {/* nose */}
      <line
        x1={c}
        y1={c}
        x2={c + Math.cos(a(swept)) * (R - 4)}
        y2={c + Math.sin(a(swept)) * (R - 4)}
        stroke={C.white}
        strokeWidth="1.5"
      />
      <circle cx={c} cy={c} r="2.5" fill={C.white} />
      <text
        x={c}
        y={c + R + 13}
        fontSize="8"
        fill={C.g400}
        fontFamily="var(--mono)"
        textAnchor="middle"
      >
        SPAWN 0°
      </text>
    </svg>
  )
}

function PhaseStrip({ phase, l }: { phase: string; l: number }) {
  const k = reveal(l, 1.0, 0.6)
  const phases = ['search', 'center', 'approach', 'hold', 'landing']
  const idx = phases.indexOf(phase)
  return (
    <div
      style={{
        ...revealStyle(k, 8),
        position: 'absolute',
        left: '50%',
        transform: `translateX(-50%) translateY(${(1 - k) * 8}px)`,
        bottom: 'clamp(58px,7.4vh,84px)',
        display: 'flex',
        gap: 1,
        background: 'rgba(8,8,8,0.82)',
        padding: 3,
        borderRadius: 2,
      }}
    >
      {phases.map((p, i) => (
        <span
          key={p}
          className="mono"
          style={{
            fontSize: 9,
            letterSpacing: '0.12em',
            textTransform: 'uppercase',
            padding: '5px 11px',
            color: i === idx ? C.black : i < idx ? C.g300 : C.g500,
            background: i === idx ? C.yellow : 'transparent',
            fontWeight: i === idx ? 700 : 500,
            transition: 'all 0.4s cubic-bezier(0.22,1,0.36,1)',
          }}
        >
          {p}
        </span>
      ))}
    </div>
  )
}

