/**
 * How the whole thing works, in eight boxes: the perception row (yellow)
 * finds the object in the picture, the control row (blue) flies to it.
 *
 * Deliberately plain. Each box is one short label, and the panel underneath
 * says in one sentence what the lit box is doing. The three mission phases -
 * search, center, approach - are boxes of their own rather than being hidden
 * inside a "phase machine".
 */

import { C } from '../../ui/theme'
import { clamp, ramp } from '../../lib/math'
import { reveal, revealStyle, useSceneTime } from '../hooks'
import { Flow, Kicker, Node } from '../parts'

interface Stage {
  n: number
  label: string
  sub: string
  tone: 'perception' | 'control'
  at: number
  /** One plain sentence, shown while this box is lit. */
  says: string
}

const STAGES: Stage[] = [
  {
    n: 1,
    label: 'CAMERA',
    sub: 'one, pointing forward',
    tone: 'perception',
    at: 3.6,
    says: 'One camera. No GPS, no map, no coordinates given to it.',
  },
  {
    n: 2,
    label: 'YOLO',
    sub: 'what is in the picture',
    tone: 'perception',
    at: 5.0,
    says: 'A detector draws boxes around things it recognises.',
  },
  {
    n: 3,
    label: 'IS IT THE ONE?',
    sub: 'right name, right colour',
    tone: 'perception',
    at: 6.4,
    says: 'A box counts only if the name and the colour both match.',
  },
  {
    n: 4,
    label: 'HOW FAR OFF?',
    sub: 'left or right of centre',
    tone: 'perception',
    at: 7.8,
    says: 'The one number the rest of the flight runs on: how far off-centre it looks.',
  },
  {
    n: 5,
    label: 'SEARCH',
    sub: 'turn until it is seen',
    tone: 'control',
    at: 9.6,
    says: 'Nothing in frame yet, so it turns on the spot and looks.',
  },
  {
    n: 6,
    label: 'CENTER',
    sub: 'turn to face it',
    tone: 'control',
    at: 11.0,
    says: 'Seen. Turn until it sits in the middle of the picture.',
  },
  {
    n: 7,
    label: 'APPROACH',
    sub: 'creep in, keep turning',
    tone: 'control',
    at: 12.4,
    says: 'Move forward slowly, still correcting the turn as it goes.',
  },
  {
    n: 8,
    label: 'FLY IT',
    sub: 'and look again',
    tone: 'control',
    at: 13.8,
    says: 'The drone moves, the picture changes, and the loop starts over.',
  },
]

export function Architecture() {
  const l = useSceneTime('architecture')
  const kHead = reveal(l, 0.2, 0.7)

  const stateOf = (s: Stage): 0 | 1 | 2 => {
    if (l < s.at) return 0
    if (l < s.at + 1.5) return 1
    return 2
  }
  const active = [...STAGES].reverse().find((s) => l >= s.at && l < s.at + 1.6)

  return (
    <>
      <div
        className="scrim"
        style={{
          opacity: kHead * 0.94,
          background:
            'linear-gradient(180deg, rgba(244,245,247,0.98) 0%, rgba(244,245,247,0.95) 72%, rgba(244,245,247,0.55) 100%)',
        }}
      />
      <div className="stage-pad" style={{ flexDirection: 'column', justifyContent: 'flex-start' }}>
        <div style={{ ...revealStyle(kHead, 12), maxWidth: '62ch' }}>
          <Kicker>02 — How it works</Kicker>
          <h2 className="title" style={{ marginTop: 8 }}>See it, then fly to it.</h2>
        </div>

        {/* row one finds the object, row two flies to it */}
        <div style={{ marginTop: 'clamp(24px,4vh,52px)', display: 'grid', gap: 'clamp(18px,3vh,36px)' }}>
          {[STAGES.slice(0, 4), STAGES.slice(4)].map((row, rowIndex) => (
            <div key={rowIndex}>
              <div
                className="kicker"
                style={{
                  color: rowIndex === 0 ? C.amber : C.blue,
                  marginBottom: 11,
                  opacity: reveal(l, rowIndex === 0 ? 2.8 : 8.8, 0.5),
                }}
              >
                {rowIndex === 0 ? 'Perception — find it' : 'Control — fly to it'}
              </div>
              <div style={{ display: 'flex', alignItems: 'stretch' }}>
                {row.map((stage, i) => (
                  <div key={stage.n} style={{ display: 'flex', alignItems: 'stretch', flex: 1 }}>
                    <div style={{ ...revealStyle(reveal(l, stage.at - 0.6, 0.5), 8), flex: 1 }}>
                      <Node label={stage.label} sub={stage.sub} tone={stage.tone} state={stateOf(stage)} />
                    </div>
                    {i < row.length - 1 && (
                      <div style={{ display: 'flex', alignItems: 'center', width: 40 }}>
                        <Flow
                          progress={clamp(ramp(l, stage.at + 0.9, stage.at + 1.5))}
                          tone={row[i + 1].tone}
                          length={34}
                        />
                      </div>
                    )}
                  </div>
                ))}
              </div>
            </div>
          ))}
        </div>

        {/* what the lit box is doing, in one line */}
        <div
          className="panel"
          style={{
            marginTop: 'clamp(22px,3.4vh,44px)',
            padding: '18px 24px 20px',
            maxWidth: 820,
            minHeight: 104,
            borderLeft: `3px solid ${active ? (active.tone === 'perception' ? C.yellow : C.blue) : C.g200}`,
            borderTopLeftRadius: 0,
            borderBottomLeftRadius: 0,
          }}
        >
          {active ? (
            <>
              <Kicker tone={active.tone}>{active.label}</Kicker>
              <p style={{ fontSize: 'clamp(20px, 1.65vw, 27px)', lineHeight: 1.4, color: C.g700, margin: '10px 0 0' }}>
                {active.says}
              </p>
            </>
          ) : (
            <Kicker>Eight steps, one loop</Kicker>
          )}
        </div>
      </div>
    </>
  )
}
