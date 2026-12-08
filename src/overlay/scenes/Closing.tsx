/**
 * The debrief and the close. It is the last scene: the two appendix boards
 * (milestones and challenges) sit before it, so the show always ends on the
 * conclusion whether or not the presenter stepped through them.
 */

import { CHALLENGES, MILESTONES, TEAM } from '../../show/facts'
import { C } from '../../ui/theme'
import { sceneById } from '../../show/timeline'
import { reveal, revealStyle, useSceneTime } from '../hooks'
import { Kicker } from '../parts'

export function Closing() {
  const l = useSceneTime('closing')
  const n = sceneById('closing').n

  const kBoard = reveal(l, 0.2, 0.6, 5.0, 0.7)
  const kClose = reveal(l, 5.4, 0.8)

  return (
    <>
      {/* rapid debrief board */}
      {kBoard > 0.01 && (
        <div className="stage-pad" style={{ alignItems: 'center' }}>
          <div style={{ ...revealStyle(kBoard, 14), width: '100%', display: 'flex', gap: 'clamp(28px,4vw,64px)' }}>
            <div style={{ flex: '0 0 auto', maxWidth: 344 }}>
              <Kicker>{n} — Debrief</Kicker>
              <h2 className="title" style={{ fontSize: 'clamp(32px, 3.1vw, 44px)', marginTop: 10 }}>
                Four milestones.
                <br />
                Five hard parts.
              </h2>
              <p className="lead" style={{ fontSize: 20, marginTop: 12 }}>
                Full boards are the two scenes before this — press ← twice.
              </p>
            </div>

            <div style={{ flex: 1 }}>
              <div className="tiny" style={{ marginBottom: 10 }}>
                Milestones
              </div>
              <div style={{ display: 'flex', alignItems: 'flex-start' }}>
                {MILESTONES.map((m, i) => {
                  const k = reveal(l, 0.6 + i * 0.28, 0.4)
                  return (
                    <div key={m.n} style={{ ...revealStyle(k, 8), flex: 1, display: 'flex', alignItems: 'flex-start' }}>
                      <div style={{ flex: 1 }}>
                        <div style={{ display: 'flex', alignItems: 'center' }}>
                          <span
                            className="mono"
                            style={{
                              width: 25,
                              height: 25,
                              borderRadius: 13,
                              display: 'grid',
                              placeItems: 'center',
                              fontSize: 17,
                              fontWeight: 700,
                              background: m.status === 'built' ? C.blue : C.yellow,
                              color: m.status === 'built' ? C.white : C.black,
                              flex: '0 0 auto',
                            }}
                          >
                            {m.n}
                          </span>
                          {i < MILESTONES.length - 1 && (
                            <span style={{ flex: 1, height: 2, background: C.g200, marginLeft: 2 }} />
                          )}
                        </div>
                        <div
                          className="mono"
                          style={{ fontSize: 17, fontWeight: 600, marginTop: 10, paddingRight: 14, lineHeight: 1.35 }}
                        >
                          {m.title}
                        </div>
                      </div>
                    </div>
                  )
                })}
              </div>

              <div className="tiny" style={{ margin: '24px 0 10px' }}>
                Engineering challenges
              </div>
              <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
                {CHALLENGES.map((c, i) => {
                  const k = reveal(l, 2.0 + i * 0.22, 0.4)
                  return (
                    <div
                      key={c.key}
                      style={{
                        ...revealStyle(k, 8),
                        padding: '10px 15px',
                        background: 'rgba(255,255,255,0.9)',
                        boxShadow: `inset 0 0 0 1px ${c.status === 'built' ? 'rgba(23,105,170,0.3)' : 'rgba(176,125,11,0.4)'}`,
                        borderRadius: 2,
                        borderLeft: `3px solid ${c.status === 'built' ? C.blue : C.yellow}`,
                      }}
                    >
                      <div className="mono" style={{ fontSize: 17.5, fontWeight: 600 }}>
                        {c.title}
                      </div>
                    </div>
                  )
                })}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* the close */}
      {kClose > 0.01 && (
        <div
          style={{
            position: 'absolute',
            inset: 0,
            display: 'grid',
            placeItems: 'center',
            background: `rgba(244,245,247,${0.78 * kClose})`,
            backdropFilter: `blur(${10 * kClose}px)`,
            WebkitBackdropFilter: `blur(${10 * kClose}px)`,
          }}
        >
          <div style={{ textAlign: 'center', ...revealStyle(kClose, 18) }}>
            <div
              style={{
                fontSize: 'clamp(38px, 4.4vw, 68px)',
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
                ...revealStyle(reveal(l, 6.6, 0.7), 10),
                marginTop: 26,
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
                    fontSize: 'clamp(17px, 1.55vw, 21px)',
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
                width: 72,
                height: 3,
                background: `linear-gradient(90deg, ${C.yellow} 0 50%, ${C.blue} 50% 100%)`,
                margin: '30px auto 0',
                ...revealStyle(reveal(l, 7.2, 0.6), 0),
              }}
            />

            <div style={{ ...revealStyle(reveal(l, 7.6, 0.7), 10), marginTop: 26 }}>
              <div
                className="mono"
                style={{ fontSize: 21, fontWeight: 700, letterSpacing: '0.22em' }}
              >
                TEAM BIRDIE
              </div>
              <div
                className="mono"
                style={{ fontSize: 17.5, color: C.g500, letterSpacing: '0.07em', marginTop: 10 }}
              >
                {TEAM.join('  ·  ')}
              </div>
              <div
                className="mono"
                style={{ fontSize: 15, color: C.g400, letterSpacing: '0.06em', marginTop: 20 }}
              >
                github.com/kenichi-maeda/drone-vision-sim
              </div>
            </div>
          </div>
        </div>
      )}
    </>
  )
}
