/**
 * The appendix board. It sits past the presentation proper: the presenter
 * steps into it with the arrow keys, typically for questions.
 */

import { CHALLENGES } from '../../show/facts'
import { C } from '../../ui/theme'
import { reveal, revealStyle, useSceneTime } from '../hooks'
import { Chip, Kicker } from '../parts'

/* ---------------- the challenge board ---------------- */

export function Challenges() {
  const l = useSceneTime('challenges')
  const kHead = reveal(l, 0.2, 0.6)

  return (
    <>
      <div className="scrim" style={{ opacity: kHead }} />
      <div className="stage-pad" style={{ flexDirection: 'column', justifyContent: 'center' }}>
        <div style={revealStyle(kHead, 12)}>
          <Kicker>Appendix — Engineering challenges</Kicker>
          <h2 className="title" style={{ marginTop: 10 }}>What was hard, and what we did.</h2>
        </div>

        <div
          style={{
            marginTop: 'clamp(26px,4vh,52px)',
            display: 'grid',
            gridTemplateColumns: 'repeat(5, minmax(0, 1fr))',
            gap: 'clamp(12px,1.3vw,22px)',
          }}
        >
          {CHALLENGES.map((c, i) => {
            const k = reveal(l, 0.8 + i * 0.45, 0.5)
            const accent = c.status === 'built' ? C.blue : C.yellow
            return (
              <div
                key={c.key}
                className="panel"
                style={{
                  ...revealStyle(k, 12),
                  padding: 'clamp(16px,2vh,22px) clamp(16px,1.3vw,22px)',
                  borderLeft: `3px solid ${accent}`,
                  borderTopLeftRadius: 0,
                  borderBottomLeftRadius: 0,
                }}
              >
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', gap: 8 }}>
                  <span className="mono" style={{ fontSize: 15, color: C.g400, letterSpacing: '0.12em' }}>
                    0{i + 1}
                  </span>
                  <Chip status={c.status} />
                </div>
                <div
                  style={{
                    fontSize: 'clamp(19px, 1.55vw, 25px)',
                    fontWeight: 700,
                    letterSpacing: '-0.015em',
                    marginTop: 12,
                    lineHeight: 1.2,
                  }}
                >
                  {c.title}
                </div>
                <ul
                  style={{
                    margin: 'clamp(12px,1.6vh,18px) 0 0',
                    padding: 0,
                    listStyle: 'none',
                    display: 'grid',
                    gap: 11,
                  }}
                >
                  {c.hardware.map((point) => (
                    <li key={point} style={{ display: 'flex', gap: 10, alignItems: 'flex-start' }}>
                      <span style={{ width: 6, height: 6, marginTop: 10, background: accent, flex: '0 0 auto' }} />
                      <span style={{ fontSize: 'clamp(17px, 1.3vw, 21px)', lineHeight: 1.4, color: C.g800 }}>
                        {point}
                      </span>
                    </li>
                  ))}
                </ul>
              </div>
            )
          })}
        </div>
      </div>
    </>
  )
}

