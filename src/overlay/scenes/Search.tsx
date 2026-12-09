/**
 * Scene 5 - the search.
 *
 * It holds its position and only turns. The duckie passing through frame is
 * turned down because it is not what was asked for, which is the gate doing
 * its job rather than a failure.
 */

import { C } from '../../ui/theme'
import { clamp } from '../../lib/math'
import { confidenceAt, droneAt, signVisible, sweepDegrees } from '../../show/flightPlan'
import { reveal, revealStyle, useLive, useSceneTime } from '../hooks'
import { Kicker, Readout } from '../parts'

export function Search() {
  const l = useSceneTime('search')
  const t = useLive()
  const d = droneAt(t)
  const swept = sweepDegrees(t)
  const visible = signVisible(t)
  const conf = confidenceAt(t, 'stopSign')

  const kHead = reveal(l, 0.3, 0.7)
  const kDial = reveal(l, 1.6, 0.7)
  const kReject = reveal(l, 5.0, 0.5, 11.0, 0.6)
  const acquired = l > 22.6
  const kAcq = reveal(l, 22.6, 0.55)

  return (
    <>
      {/* The dial sits in the heading's column, so it opens below the text. */}
      <div className="stage-pad" style={{ flexDirection: 'column', alignItems: 'flex-start' }}>
        <div className="scene-head" style={revealStyle(kHead, 12)}>
          <Kicker tone="control">05 — Search</Kicker>
          <h2 className="title">Nobody tells it where to look.</h2>
          <p className="lead">
            It stays put and turns on the spot until the thing it was asked for comes into view.
          </p>
        </div>

        {/* scan dial */}
        <div
          className="panel dark"
          style={{
            ...revealStyle(kDial, 14),
            marginTop: 'clamp(14px, 2.6vh, 30px)',
            width: 360,
            padding: '18px 20px 18px',
          }}
        >
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline' }}>
            <Kicker style={{ color: C.yellow }}>Turning</Kicker>
            <span className="mono" style={{ fontSize: 16, color: C.g400 }}>
              {acquired ? 'STOPPED' : 'LOOKING'}
            </span>
          </div>

          <div style={{ display: 'flex', gap: 18, alignItems: 'center', marginTop: 14 }}>
            <Dial degrees={swept} acquired={acquired} targetAt={335} />
            <div style={{ flex: 1 }}>
              <Readout
                rows={[
                  ['Turned so far', `${swept.toFixed(0)}°`, C.yellow],
                  ['Position', 'held'],
                ]}
              />
            </div>
          </div>

          <div
            style={{
              marginTop: 16,
              paddingTop: 14,
              borderTop: '1px solid rgba(255,255,255,0.14)',
              fontSize: 'clamp(18px, 1.4vw, 22px)',
              lineHeight: 1.45,
              color: C.g300,
            }}
          >
            One full turn, no more. If nothing is found, it lands.
          </div>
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
          width: 360,
          padding: '16px 20px',
          borderLeft: `3px solid ${C.g400}`,
          borderTopLeftRadius: 0,
          borderBottomLeftRadius: 0,
        }}
      >
        <Kicker>Seen, but turned down</Kicker>
        <div style={{ fontSize: 'clamp(22px, 1.8vw, 29px)', fontWeight: 700, marginTop: 10 }}>
          the duckie
        </div>
        <p style={{ fontSize: 'clamp(18px, 1.45vw, 23px)', lineHeight: 1.45, color: C.g600, margin: '12px 0 0' }}>
          A perfectly good detection — just not the one this flight was asked for. It keeps turning.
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
            width: 384,
            padding: '20px 22px 20px',
            borderLeft: `3px solid ${C.yellow}`,
            borderTopLeftRadius: 0,
            borderBottomLeftRadius: 0,
          }}
        >
          <Kicker style={{ color: C.yellow }}>Found it</Kicker>
          <div
            style={{
              fontSize: 'clamp(30px, 2.5vw, 40px)',
              fontWeight: 700,
              letterSpacing: '-0.025em',
              marginTop: 8,
              color: C.white,
            }}
          >
            stop sign
          </div>
          <div style={{ marginTop: 16 }}>
            <Readout
              rows={[
                ['How sure', conf.toFixed(2), C.yellow],
                ['Colour', 'red ✓', C.yellow],
                ['In frame', visible ? 'yes' : 'no'],
              ]}
            />
          </div>
          <div
            style={{
              marginTop: 16,
              paddingTop: 14,
              borderTop: '1px solid rgba(255,255,255,0.14)',
              fontSize: 'clamp(18px, 1.4vw, 22px)',
              lineHeight: 1.45,
              color: C.g300,
            }}
          >
            Two frames in a row stop the turn. One lucky frame is not enough.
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
    <svg width={S} height={S + 18} style={{ flex: '0 0 auto' }}>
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
        fontSize="13"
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
  const phases = ['search', 'center', 'approach']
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
        background: 'rgba(47,69,88,0.9)',
        padding: 3,
        borderRadius: 2,
      }}
    >
      {phases.map((p, i) => (
        <span
          key={p}
          className="mono"
          style={{
            fontSize: 16,
            letterSpacing: '0.12em',
            textTransform: 'uppercase',
            padding: '7px 16px',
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

