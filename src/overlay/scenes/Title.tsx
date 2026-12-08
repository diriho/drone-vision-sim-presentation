import { PLATFORM, TEAM } from '../../show/facts'
import { C } from '../../ui/theme'
import { reveal, revealStyle, useSceneTime } from '../hooks'
import { Kicker } from '../parts'

const BOOT = [
  { at: 7.0, text: 'CAMERA ONLINE', detail: '480×640 · 30 fps · equidistant fisheye' },
  { at: 8.3, text: 'VISION PIPELINE READY', detail: 'yolov8n.onnx · OpenCV DNN · CPU' },
  { at: 9.6, text: 'FLIGHT CONTROL READY', detail: 'MAVROS · PX4 · setpoints disabled' },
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
            style={{ fontSize: 'clamp(16.5px, 1.4vw, 20px)', color: C.g700, letterSpacing: '0.03em' }}
          >
            {TEAM.join('  ·  ')}
          </div>
        </div>

        <div style={{ ...revealStyle(kPlat, 10), marginTop: 30, maxWidth: 504 }}>
          <div className="tiny" style={{ marginBottom: 6 }}>
            Platform
          </div>
          <div style={{ fontSize: 18.5, color: C.g600, lineHeight: 1.5 }}>
            {PLATFORM.name} — {PLATFORM.frame}. {PLATFORM.fc}, {PLATFORM.compute}.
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
          minWidth: 348,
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
                <div className="mono" style={{ fontSize: 14.5, fontWeight: 600, letterSpacing: '0.1em' }}>
                  {b.text}
                </div>
                <div className="mono" style={{ fontSize: 12.5, color: C.g400, marginTop: 3 }}>
                  {b.detail}
                </div>
              </div>
            </div>
          )
        })}
        <div
          className="mono"
          style={{
            fontSize: 12.5,
            color: C.g400,
            marginTop: 12,
            paddingTop: 10,
            borderTop: '1px solid var(--g100)',
          }}
        >
          Flight stays disabled until the camera page requests one.
        </div>
      </div>
    </div>
  )
}
