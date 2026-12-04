import { PLATFORM } from '../../show/facts'
import { C } from '../../ui/theme'
import { reveal, revealStyle, useSceneTime } from '../hooks'
import { Chip, Kicker, Source } from '../parts'

const CALLOUTS = [
  {
    at: 4.5,
    until: 9.2,
    kicker: 'Perception hardware',
    tone: 'perception' as const,
    title: 'Onboard camera',
    body: PLATFORM.camera,
    rows: [
      ['Sensor', 'OV5647, 5 MP'],
      ['Mount', 'bottom plate, tilted 60°'],
      ['In the sim', '480 × 640 · 30 fps'],
      ['Model', 'equidistant (fisheye)'],
    ],
    note: 'A 160° lens pointed partly down sees the floor ahead and the ground beneath at the same time.',
  },
  {
    at: 9.5,
    until: 14.2,
    kicker: 'Compute',
    tone: 'perception' as const,
    title: 'Raspberry Pi 4 Model B',
    body: PLATFORM.compute,
    rows: [
      ['RAM', '4 GB'],
      ['Detector', 'YOLOv8n ONNX, OpenCV DNN'],
      ['Threads', '2 — the rest go to physics'],
      ['Link to FC', 'MAVLink, no RC transmitter'],
    ],
    note: 'Everything perception does runs here, on CPU. That constraint is the reason inference skips every other frame.',
  },
  {
    at: 14.5,
    until: 19.4,
    kicker: 'Flight hardware',
    tone: 'control' as const,
    title: 'Mamba F405 MK2 V2 · PX4',
    body: PLATFORM.fc,
    rows: [
      ['Motors', 'LHI DX2205 2300 KV × 4'],
      ['Props', 'Diatone 4040, three-bladed'],
      ['Battery', '4S 1500 mAh LiPo'],
      ['Range finders', '5 × VL53L1X'],
    ],
    note: 'PX4 owns attitude, rate and position control. Our node never touches those loops — it only moves the pose PX4 is flying to.',
  },
]

export function Platform() {
  const l = useSceneTime('platform')
  const kHead = reveal(l, 0.2, 0.7, 19.6, 0.6)

  return (
    <div className="stage-pad" style={{ alignItems: 'flex-start', justifyContent: 'space-between' }}>
      <div className="scene-head" style={revealStyle(kHead, 14)}>
        <Kicker>02 — The platform</Kicker>
        <h2 className="title">
          A 272 mm carbon quadrotor
          <br />
          that has to find its own target.
        </h2>
        <p className="lead" style={{ marginTop: 6 }}>
          The drone receives no coordinates. It is given a class to look for, and everything after
          that comes from one forward-and-down camera.
        </p>
        <div style={{ display: 'flex', gap: 8, marginTop: 10, flexWrap: 'wrap' }}>
          <Chip status="built">Flown in sim</Chip>
          <Chip status="partial">Not yet on hardware</Chip>
        </div>
      </div>

      <div style={{ position: 'relative', width: 330, alignSelf: 'center' }}>
        {CALLOUTS.map((c) => {
          const k = reveal(l, c.at, 0.55, c.until, 0.45)
          if (k < 0.01) return null
          const accent = c.tone === 'perception' ? C.yellow : C.blue
          return (
            <div
              key={c.title}
              className="panel"
              style={{
                ...revealStyle(k, 16),
                position: 'absolute',
                right: 0,
                top: 0,
                width: 330,
                padding: '18px 22px 18px',
                borderLeft: `3px solid ${accent}`,
                borderTopLeftRadius: 0,
                borderBottomLeftRadius: 0,
              }}
            >
              <Kicker tone={c.tone}>{c.kicker}</Kicker>
              <div style={{ fontSize: 19, fontWeight: 700, letterSpacing: '-0.02em', marginTop: 8 }}>
                {c.title}
              </div>
              <div style={{ marginTop: 14, display: 'grid', gap: 5 }}>
                {c.rows.map(([a, b]) => (
                  <div
                    key={a}
                    className="mono"
                    style={{
                      display: 'flex',
                      justifyContent: 'space-between',
                      gap: 14,
                      fontSize: 10.5,
                      paddingBottom: 5,
                      borderBottom: '1px solid var(--g100)',
                    }}
                  >
                    <span style={{ color: C.g500 }}>{a}</span>
                    <span style={{ fontWeight: 600, textAlign: 'right' }}>{b}</span>
                  </div>
                ))}
              </div>
              <p style={{ fontSize: 12, lineHeight: 1.5, color: C.g600, margin: '13px 0 0' }}>{c.note}</p>
              <div style={{ marginTop: 11 }}>
                <Source>docs.duckietown.com/ente/opmanual-dd24</Source>
              </div>
            </div>
          )
        })}
      </div>
    </div>
  )
}
