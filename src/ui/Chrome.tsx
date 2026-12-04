/** The presenter's controls: scrubber, scene ticks, clock, buttons. */

import { useCallback, useRef } from 'react'
import { useShow } from '../show/store'
import { SCENES, SHOW_DURATION, TOTAL_DURATION } from '../show/timeline'
import { fmtClock } from '../lib/math'

export function Chrome() {
  const t = useShow((s) => Math.round(s.t * 4) / 4)
  const playing = useShow((s) => s.playing)
  const scene = useShow((s) => s.scene)
  const setT = useShow((s) => s.setT)
  const trackRef = useRef<HTMLDivElement>(null)

  const scrub = useCallback(
    (e: React.MouseEvent) => {
      const el = trackRef.current
      if (!el) return
      const r = el.getBoundingClientRect()
      const k = Math.min(1, Math.max(0, (e.clientX - r.left) / r.width))
      setT(k * TOTAL_DURATION)
    },
    [setT],
  )

  const inAppendix = t >= SHOW_DURATION
  const shownPct = (t / TOTAL_DURATION) * 100

  return (
    <div className="chrome">
      <div className="bar">
        <button onClick={() => useShow.getState().toggle()} title="Space">
          {playing ? '❚❚ Pause' : '▶ Play'}
        </button>
        <button onClick={() => useShow.getState().prev()} title="Left arrow">
          ←
        </button>
        <button onClick={() => useShow.getState().next()} title="Right arrow">
          →
        </button>
        <button onClick={() => useShow.getState().replay()} title="R">
          ⟲ Replay
        </button>

        <span className="scene-no">
          {String(scene.n).padStart(2, '0')} / {SCENES.length}
        </span>

        <div className="track" ref={trackRef} onClick={scrub} role="slider" aria-label="Timeline"
             aria-valuemin={0} aria-valuemax={TOTAL_DURATION} aria-valuenow={t} tabIndex={-1}>
          <div className="track-line" />
          <div className="track-fill" style={{ width: `${shownPct}%` }} />
          <div className="track-ticks">
            {SCENES.map((s) => (
              <div
                key={s.id}
                className={`tick ${s.id === scene.id ? 'active' : ''} ${s.appendix ? 'appendix' : ''}`}
                style={{ width: `${(s.duration / TOTAL_DURATION) * 100}%` }}
                title={`${s.n}. ${s.title} — ${s.subtitle}`}
              >
                <span className="tick-label">
                  {s.duration / TOTAL_DURATION > 0.055 || s.id === scene.id ? s.title : ''}
                </span>
              </div>
            ))}
          </div>
          {/* the 240 s boundary */}
          <div
            style={{
              position: 'absolute',
              left: `${(SHOW_DURATION / TOTAL_DURATION) * 100}%`,
              top: 0,
              bottom: 0,
              width: 2,
              background: 'var(--yellow)',
              pointerEvents: 'none',
            }}
            title="End of the 240 s automatic run"
          />
        </div>

        <span className="clock">
          {fmtClock(t)} / {fmtClock(inAppendix ? TOTAL_DURATION : SHOW_DURATION)}
          {inAppendix && <span style={{ color: 'var(--yellow)', marginLeft: 6 }}>APPX</span>}
        </span>

        <button onClick={() => useShow.getState().toggleHelp()} title="?">
          ?
        </button>
      </div>
    </div>
  )
}

export function Help() {
  const open = useShow((s) => s.help)
  if (!open) return null
  const keys: Array<[string, string]> = [
    ['→', 'Next scene'],
    ['←', 'Previous scene'],
    ['Space', 'Play / pause'],
    ['Enter', 'Next section'],
    ['Home', 'Restart from the top'],
    ['End', 'Jump to the final scene'],
    ['R', 'Replay the current scene'],
    ['F', 'Toggle fullscreen'],
    ['Esc', 'Exit fullscreen'],
    ['0 – 9', 'Jump to a scene'],
    ['?', 'Show or hide this card'],
    ['S', 'Toggle the frame-rate readout'],
  ]
  return (
    <div className="help" onClick={() => useShow.getState().toggleHelp()}>
      <div className="help-card" onClick={(e) => e.stopPropagation()}>
        <div className="kicker">Presenter controls</div>
        <h2 className="title" style={{ fontSize: 26, marginTop: 8 }}>
          Keyboard
        </h2>
        <div className="help-grid">
          {keys.map(([k, v]) => (
            <div key={k} style={{ display: 'contents' }}>
              <kbd>{k}</kbd>
              <span>{v}</span>
            </div>
          ))}
        </div>
        <hr className="rule" style={{ margin: '22px 0 14px' }} />
        <p style={{ fontSize: 12.5, color: 'var(--g600)', lineHeight: 1.55, margin: 0 }}>
          The automatic run is 240 seconds and stops at the yellow mark on the timeline. The two
          appendix scenes past that mark are for questions — step into them with <kbd>→</kbd>.
        </p>
        <p style={{ fontSize: 12.5, color: 'var(--g600)', lineHeight: 1.55, margin: '10px 0 0' }}>
          Click anywhere on the timeline to scrub. Everything on screen is a function of the clock,
          so scrubbing backwards and forwards is always safe.
        </p>
      </div>
    </div>
  )
}
