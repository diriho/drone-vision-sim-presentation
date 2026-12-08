/**
 * The close. One card, nothing else: the line the talk ends on, the team, and
 * a cue that the demo comes next. The milestone and challenge board that used
 * to play before it is gone - the appendix board carries that content for
 * questions.
 *
 * It is written as a lead-in rather than a full stop: the last thing to appear
 * is the pointer to the demo scene that follows.
 */

import { TEAM } from '../../show/facts'
import { C } from '../../ui/theme'
import { reveal, revealStyle, useSceneTime } from '../hooks'

export function Closing() {
  const l = useSceneTime('closing')

  const kClose = reveal(l, 0.2, 0.9)
  const kWords = reveal(l, 1.8, 0.7)
  const kRule = reveal(l, 2.6, 0.6)
  const kTeam = reveal(l, 3.2, 0.7)
  const kNext = reveal(l, 5.2, 0.8)

  return (
    <div
      style={{
        position: 'absolute',
        inset: 0,
        display: 'grid',
        placeItems: 'center',
        background: `rgba(244,245,247,${0.8 * kClose})`,
        backdropFilter: `blur(${11 * kClose}px)`,
        WebkitBackdropFilter: `blur(${11 * kClose}px)`,
      }}
    >
      <div style={{ textAlign: 'center', ...revealStyle(kClose, 18) }}>
        <div
          style={{
            fontSize: 'clamp(42px, 4.8vw, 74px)',
            fontWeight: 800,
            letterSpacing: '-0.035em',
            lineHeight: 1.04,
          }}
        >
          FROM PERCEPTION
          <br />
          TO AUTONOMY.
        </div>

        <div
          style={{
            ...revealStyle(kWords, 10),
            marginTop: 28,
            display: 'flex',
            gap: 'clamp(14px,2vw,30px)',
            justifyContent: 'center',
          }}
        >
          {['SEEK', 'IDENTIFY', 'TRACK', 'APPROACH'].map((w, i) => (
            <span
              key={w}
              className="mono"
              style={{
                fontSize: 'clamp(18px, 1.65vw, 23px)',
                letterSpacing: '0.24em',
                fontWeight: 600,
                color: i < 2 ? C.amber : C.blue,
              }}
            >
              {w}
            </span>
          ))}
        </div>

        <div
          style={{
            width: 76,
            height: 3,
            background: `linear-gradient(90deg, ${C.yellow} 0 50%, ${C.blue} 50% 100%)`,
            margin: '30px auto 0',
            ...revealStyle(kRule, 0),
          }}
        />

        <div style={{ ...revealStyle(kTeam, 10), marginTop: 26 }}>
          <div className="mono" style={{ fontSize: 23, fontWeight: 700, letterSpacing: '0.22em' }}>
            TEAM BIRDIE
          </div>
          <div
            className="mono"
            style={{
              fontSize: 'clamp(22px, 1.85vw, 30px)',
              fontWeight: 500,
              color: C.g600,
              letterSpacing: '0.07em',
              marginTop: 14,
            }}
          >
            {TEAM.join('  ·  ')}
          </div>

          {/* Where the code lives. */}
          <div
            className="mono"
            style={{
              fontSize: 'clamp(17px, 1.35vw, 21px)',
              color: C.g500,
              letterSpacing: '0.05em',
              marginTop: 18,
            }}
          >
            github.com/kenichi-maeda/drone-vision-sim
          </div>
        </div>

        {/* The hand-off. The demo scene follows this one. */}
        <div
          style={{
            ...revealStyle(kNext, 12),
            marginTop: 'clamp(34px,5vh,58px)',
            display: 'inline-flex',
            alignItems: 'center',
            gap: 14,
            padding: '12px 22px',
            background: 'rgba(127,167,196,0.14)',
            boxShadow: 'inset 0 0 0 1px rgba(127,167,196,0.45)',
            borderRadius: 2,
          }}
        >
          <span className="mono" style={{ fontSize: 17, letterSpacing: '0.2em', color: C.g500 }}>
            UP NEXT
          </span>
          <span
            className="mono"
            style={{ fontSize: 'clamp(19px, 1.5vw, 24px)', fontWeight: 700, letterSpacing: '0.1em', color: C.blue }}
          >
            THE DEMO
          </span>
          <span style={{ fontSize: 22, color: C.blue, lineHeight: 1 }}>→</span>
        </div>
      </div>
    </div>
  )
}
