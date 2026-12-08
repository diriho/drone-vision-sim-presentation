import { PLATFORM, TEAM } from '../../show/facts'
import { C } from '../../ui/theme'
import { reveal, revealStyle, useSceneTime } from '../hooks'
import { Kicker } from '../parts'

const BOOT = [
  { at: 7.0, text: 'CAMERA READY', detail: 'the drone\u2019s own view, pointing forward' },
  { at: 8.3, text: 'DETECTOR READY', detail: 'looking for the object we name' },
  { at: 9.6, text: 'FLIGHT READY', detail: 'waiting for a person to arm it' },
]

export function Title() {
  const l = useSceneTime('title')

  const kTitle = reveal(l, 0.4, 1.0)
  const kSub = reveal(l, 1.3, 0.8)
  const kTeam = reveal(l, 2.4, 0.8)
  const kBoot = reveal(l, 6.3, 0.6)
  const kPlat = reveal(l, 4.6, 0.8)

  return (
    <div className="stage-pad" style={{ alignItems: 'flex-start', justifyContent: 'space-between' }}>
      <div style={{ maxWidth: '62%' }}>
        <div style={revealStyle(kTitle, 18)}>
          <Kicker style={{ marginBottom: 14 }}>Brown University · CS1951R Introduction to Robotics Fall 2026</Kicker>
          <h1 className="display">
            SEEK<span style={{ color: C.yellow }}>-</span>AND<span style={{ color: C.blue }}>-</span>FLY
          </h1>
        </div>

        <div style={{ ...revealStyle(kSub, 14), marginTop: 18 }}>
          <h3 className="sub" style={{ fontSize: 'clamp(21.5px, 2.125vw, 32.5px)', color: C.g700 }}>
            YOLO-Guided Autonomous Approach
          </h3>
          <div
            style={{
              width: 64,
              height: 3,
              background: `linear-gradient(90deg, ${C.yellow} 0 50%, ${C.blue} 50% 100%)`,
              marginTop: 18,
            }}
          />
        </div>

        <div style={{ ...revealStyle(kTeam, 12), marginTop: 26 }}>
          <Kicker tone="control" style={{ marginBottom: 7 }}>
            Team Birdie
          </Kicker>
          <div
            className="mono"
            style={{ fontSize: 'clamp(18px, 1.5vw, 23px)', color: C.g700, letterSpacing: '0.03em' }}
          >
            {TEAM.join('  ·  ')}
          </div>
        </div>

        <div style={{ ...revealStyle(kPlat, 10), marginTop: 30, maxWidth: 504 }}>
          <div className="tiny" style={{ marginBottom: 6 }}>
            Platform
          </div>
          <div style={{ fontSize: 'clamp(19px, 1.5vw, 24px)', color: C.g600, lineHeight: 1.45 }}>
            {PLATFORM.name} · Raspberry Pi 4 · PX4
          </div>
        </div>
      </div>

      {/* initialisation column */}
      <div
        className="panel"
        style={{
          ...revealStyle(kBoot, 14),
          alignSelf: 'flex-end',
          padding: '18px 22px 20px',
          minWidth: 392,
          marginBottom: 72,
        }}
      >
        <Kicker style={{ marginBottom: 14 }}>System initialisation</Kicker>
        {BOOT.map((b) => {
          const on = reveal(l, b.at, 0.45)
          return (
            <div
              key={b.text}
              style={{
                ...revealStyle(on, 6),
                display: 'flex',
                gap: 10,
                alignItems: 'flex-start',
                padding: '7px 0',
                borderTop: '1px solid var(--g100)',
              }}
            >
              <span
                style={{
                  width: 6,
                  height: 6,
                  borderRadius: 3,
                  background: C.blue,
                  marginTop: 5,
                  flex: '0 0 auto',
                  boxShadow: `0 0 0 3px rgba(23,105,170,0.14)`,
                }}
              />
              <div>
                <div className="mono" style={{ fontSize: 17, fontWeight: 700, letterSpacing: '0.09em' }}>
                  {b.text}
                </div>
                <div className="mono" style={{ fontSize: 15, color: C.g400, marginTop: 4 }}>
                  {b.detail}
                </div>
              </div>
            </div>
          )
        })}
        <div
          className="mono"
          style={{
            fontSize: 15,
            color: C.g400,
            marginTop: 14,
            paddingTop: 12,
            borderTop: '1px solid var(--g100)',
          }}
        >
          It does not fly until someone asks it to.
        </div>
      </div>
    </div>
  )
}
