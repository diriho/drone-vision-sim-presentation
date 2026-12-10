import { PLATFORM, TEAM } from '../../show/facts'
import { C } from '../../ui/theme'
import { reveal, revealStyle, useSceneTime } from '../hooks'
import { Kicker } from '../parts'

export function Title() {
  const l = useSceneTime('title')

  const kTitle = reveal(l, 0.4, 1.0)
  const kSub = reveal(l, 1.3, 0.8)
  const kTeam = reveal(l, 2.4, 0.8)
  const kPlat = reveal(l, 4.6, 0.8)

  return (
    <div className="stage-pad" style={{ alignItems: 'flex-start', justifyContent: 'space-between' }}>
      <div style={{ maxWidth: '62%' }}>
        <div style={revealStyle(kTitle, 18)}>
          <Kicker style={{ marginBottom: 14 }}>Brown University · CS1951R Introduction to Robotics Fall 2026</Kicker>
          <h1 className="display">
            SEEK<span style={{ color: C.yellow }}>-</span>AND<span style={{ color: C.yellow }}>-</span>FLY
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

    </div>
  )
}
