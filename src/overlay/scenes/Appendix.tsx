/**
 * Appendix scenes 11 and 12. These sit past the 240 s automatic run: the
 * presenter steps into them with the arrow keys, typically for questions.
 */

import { Fragment } from 'react'

import { CHALLENGES, DELTAS, FLIGHT_TESTS, MILESTONES, RECORDED_RUN } from '../../show/facts'
import { C } from '../../ui/theme'
import { reveal, revealStyle, useSceneTime } from '../hooks'
import { Chip, Kicker, Source } from '../parts'

/* ---------------- 11 · milestones ---------------- */

export function Milestones() {
  const l = useSceneTime('milestones')
  const kHead = reveal(l, 0.2, 0.6)

  return (
    <>
    <div className="scrim" style={{ opacity: kHead }} />
    <div className="stage-pad" style={{ flexDirection: 'column', justifyContent: 'center' }}>
      <div style={revealStyle(kHead, 12)}>
        <Kicker>Appendix A — Project milestones</Kicker>
        <h2 className="title" style={{ marginTop: 10 }}>What we said we would build, and where it stands.</h2>
      </div>

      <div style={{ marginTop: 'clamp(26px,4vh,52px)', position: 'relative' }}>
        {/* the spine */}
        <div
          style={{
            position: 'absolute',
            left: '5%',
            right: '5%',
            top: 17,
            height: 2,
            background: C.g200,
          }}
        />
        <div
          style={{
            position: 'absolute',
            left: '5%',
            top: 17,
            height: 2,
            width: `${reveal(l, 0.8, 2.4) * 90}%`,
            background: `linear-gradient(90deg, ${C.blue}, ${C.yellow})`,
          }}
        />

        <div style={{ display: 'flex', gap: 'clamp(16px,2.4vw,40px)', paddingLeft: '5%', paddingRight: '5%' }}>
          {MILESTONES.map((m, i) => {
            const k = reveal(l, 1.0 + i * 0.8, 0.6)
            return (
              <div key={m.n} style={{ ...revealStyle(k, 14), flex: 1 }}>
                <span
                  className="mono"
                  style={{
                    width: 36,
                    height: 36,
                    borderRadius: 18,
                    display: 'grid',
                    placeItems: 'center',
                    fontSize: 19,
                    fontWeight: 700,
                    background: m.status === 'built' ? C.blue : C.yellow,
                    color: m.status === 'built' ? C.white : C.black,
                    boxShadow: '0 0 0 6px var(--g050)',
                  }}
                >
                  {m.n}
                </span>
                <div style={{ marginTop: 18 }}>
                  <Chip status={m.status} />
                </div>
                <div
                  style={{
                    fontSize: 'clamp(19px, 1.632vw, 23.5px)',
                    fontWeight: 700,
                    letterSpacing: '-0.018em',
                    marginTop: 11,
                    lineHeight: 1.25,
                  }}
                >
                  {m.title}
                </div>
                <p style={{ fontSize: 17, lineHeight: 1.55, color: C.g600, margin: '9px 0 0' }}>{m.detail}</p>
              </div>
            )
          })}
        </div>
      </div>

      <div
        style={{
          ...revealStyle(reveal(l, 4.6, 0.7), 12),
          marginTop: 'clamp(26px,4vh,52px)',
          display: 'flex',
          gap: 26,
          alignItems: 'flex-start',
        }}
      >
        <div
          className="panel"
          style={{
            padding: '16px 20px',
            flex: '0 0 auto',
            maxWidth: 504,
            borderLeft: `3px solid ${C.blue}`,
            borderTopLeftRadius: 0,
            borderBottomLeftRadius: 0,
          }}
        >
          <Kicker tone="control">Evidence</Kicker>
          <p style={{ fontSize: 17, lineHeight: 1.55, color: C.g600, margin: '9px 0 0' }}>
            The {RECORDED_RUN.date} {RECORDED_RUN.target} run is recorded in{' '}
            <span className="mono">{RECORDED_RUN.video}</span>: the left pane is the Matrix view,
            the right is the drone camera with the detector box. A duckie run from the same page
            centred, approached and landed with the duckie under the camera.
          </p>
        </div>

        <div style={{ flex: '0 1 auto', maxWidth: '44ch' }}>
          <Kicker>A note on milestone 4</Kicker>
          <p style={{ fontSize: 17.5, lineHeight: 1.55, color: C.g600, margin: '9px 0 0' }}>
            It is complete <strong>in simulation</strong>. On the physical DD24-B the same
            flight is being flown one piece at a time — altitude, then optical-flow velocity
            hold, then a slow turn, then the duck — on the flight-test branch. The thresholds
            that end the approach now come from those runs.
          </p>
        </div>

        {/* The ladder of real-drone tests. Each is the one above it plus a
            single new behaviour, which is the whole method. */}
        <div style={{ flex: 1, minWidth: 0 }}>
          <Kicker tone="control">Flown on birdie, one piece at a time</Kicker>
          <div style={{ marginTop: 11, display: 'grid', gridTemplateColumns: 'auto 1fr', gap: '7px 14px' }}>
            {FLIGHT_TESTS.map((t) => (
              <Fragment key={t.name}>
                <span
                  className="mono"
                  style={{ fontSize: 15, fontWeight: 600, color: C.blue, whiteSpace: 'nowrap' }}
                >
                  {t.name}
                </span>
                <span style={{ fontSize: 16, lineHeight: 1.4, color: C.g600 }}>{t.adds}</span>
              </Fragment>
            ))}
          </div>
        </div>
      </div>
    </div>
    </>
  )
}

/* ---------------- 12 · challenges ---------------- */

export function Challenges() {
  const l = useSceneTime('challenges')
  const kHead = reveal(l, 0.2, 0.6)
  const kDelta = reveal(l, 7.0, 0.7)

  return (
    <>
    <div className="scrim" style={{ opacity: kHead }} />
    <div className="stage-pad" style={{ flexDirection: 'column', justifyContent: 'center' }}>
      <div style={revealStyle(kHead, 12)}>
        <Kicker>Appendix B — Engineering challenges</Kicker>
        <h2 className="title" style={{ marginTop: 10 }}>What was hard, and what we did about it.</h2>
      </div>

      <div
        style={{
          marginTop: 'clamp(20px,3vh,38px)',
          display: 'grid',
          gridTemplateColumns: 'repeat(5, minmax(0, 1fr))',
          gap: 'clamp(10px,1.1vw,18px)',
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
                padding: 'clamp(11px,1.5vh,16px) clamp(12px,1.1vw,18px)',
                borderLeft: `3px solid ${accent}`,
                borderTopLeftRadius: 0,
                borderBottomLeftRadius: 0,
              }}
            >
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', gap: 8 }}>
                <span className="mono" style={{ fontSize: 12.5, color: C.g400, letterSpacing: '0.12em' }}>
                  0{i + 1}
                </span>
                <Chip status={c.status} />
              </div>
              <div
                style={{
                  fontSize: 'clamp(17.5px, 1.4vw, 20px)',
                  fontWeight: 700,
                  letterSpacing: '-0.015em',
                  marginTop: 8,
                  lineHeight: 1.25,
                }}
              >
                {c.title}
              </div>
              <div style={{ marginTop: 'clamp(8px,1.2vh,12px)' }}>
                <div className="tiny" style={{ marginBottom: 4 }}>
                  Proposal
                </div>
                <p style={{ fontSize: 17, lineHeight: 1.45, color: C.g500, margin: 0 }}>{c.proposal}</p>
              </div>
              <div
                style={{
                  marginTop: 'clamp(7px,1vh,10px)',
                  paddingTop: 'clamp(7px,1vh,10px)',
                  borderTop: '1px solid var(--g100)',
                }}
              >
                <div className="tiny" style={{ marginBottom: 4 }}>
                  In the sim mission
                </div>
                <p style={{ fontSize: 17, lineHeight: 1.45, color: C.g600, margin: 0 }}>{c.sim}</p>
              </div>
              {/* What the physical DD24-B did about it. This is the half of the
                  project that only exists on the flight-test branch, so it gets
                  the accent and the strongest text on the card. */}
              <div
                style={{
                  marginTop: 'clamp(7px,1vh,10px)',
                  paddingTop: 'clamp(7px,1vh,10px)',
                  borderTop: `1px solid ${accent}`,
                }}
              >
                <div className="tiny" style={{ marginBottom: 7, color: accent === C.blue ? C.blue : C.amber }}>
                  On birdie · the real DD24-B
                </div>
                {/* Bullets, not prose: this card is read from the back of a room
                    by someone who has never seen the project. */}
                <ul style={{ margin: 0, padding: 0, listStyle: 'none', display: 'grid', gap: 7 }}>
                  {c.hardware.map((point) => (
                    <li key={point} style={{ display: 'flex', gap: 9, alignItems: 'flex-start' }}>
                      <span
                        style={{
                          width: 5,
                          height: 5,
                          marginTop: 9,
                          background: accent,
                          flex: '0 0 auto',
                        }}
                      />
                      <span style={{ fontSize: 17, lineHeight: 1.45, color: C.g800 }}>{point}</span>
                    </li>
                  ))}
                </ul>
              </div>
              <div style={{ marginTop: 9 }}>
                <Source>{c.where}</Source>
              </div>
              {!c.measured && (
                <div style={{ marginTop: 8 }}>
                  <Source>no measured figure has been published for this</Source>
                </div>
              )}
            </div>
          )
        })}
      </div>

      {/* proposal vs built */}
      <div style={{ ...revealStyle(kDelta, 12), marginTop: 'clamp(14px,2.4vh,32px)' }}>
        <Kicker>Where the proposal and the built system differ</Kicker>
        <div
          style={{
            marginTop: 12,
            display: 'grid',
            gridTemplateColumns: 'minmax(104px,0.62fr) 1fr 1.08fr',
            gap: '0 clamp(14px,2vw,34px)',
            fontSize: 16.5,
          }}
        >
          <HeadCell>Topic</HeadCell>
          <HeadCell>
            <Chip status="proposed">PROPOSED</Chip>
          </HeadCell>
          <HeadCell>
            <Chip status="built">BUILT</Chip>
          </HeadCell>
          {DELTAS.map((d, i) => (
            <Row key={d.topic} first={i === 0} topic={d.topic} proposed={d.proposed} built={d.built} />
          ))}
        </div>
        <div style={{ marginTop: 10 }}>
          <Source>
            None of these are failures. Each is a decision the implementation forced, and each is
            documented in the repository's README and operations notes.
          </Source>
        </div>
      </div>
    </div>
    </>
  )
}

function HeadCell({ children }: { children: React.ReactNode }) {
  return (
    <div className="tiny" style={{ paddingBottom: 9, borderBottom: `1px solid ${C.g300}` }}>
      {children}
    </div>
  )
}

function Row({
  topic,
  proposed,
  built,
  first,
}: {
  topic: string
  proposed: string
  built: string
  first: boolean
}) {
  const cell: React.CSSProperties = {
    padding: 'clamp(6px,1vh,10px) 0',
    borderTop: first ? 'none' : '1px solid var(--g100)',
    lineHeight: 1.4,
  }
  return (
    <>
      <div className="mono" style={{ ...cell, fontSize: 15, fontWeight: 600 }}>
        {topic}
      </div>
      <div style={{ ...cell, color: C.g500, fontSize: 16.5 }}>{proposed}</div>
      <div style={{ ...cell, color: C.g800, fontSize: 16.5 }}>{built}</div>
    </>
  )
}

