/**
 * The presenter's controls.
 *
 * There is no clock and no countdown, because the show is not on one. The rail
 * is a row of scenes, each the same width - what matters is which scene is on
 * and whether its beat is still playing, not how many seconds anything takes.
 */

import { useShow } from '../show/store'
import { APPENDIX_NUMBERS, SCENES } from '../show/timeline'

export function Chrome() {
  const index = useShow((s) => s.index)
  const playing = useShow((s) => s.playing)
  const held = useShow((s) => s.held)
  // Quantised: the fill only needs to move about twenty times a second.
  const p = useShow((s) => Math.round(s.p * 60) / 60)
  const scene = useShow((s) => s.scene)

  const state = playing ? 'Playing' : held ? 'Hold' : 'Paused'

  return (
    <div className="chrome">
      <div className="bar">
        <button onClick={() => useShow.getState().toggle()} title="Space — play, or move on from a hold">
          {playing ? '❚❚ Pause' : held ? '▶ Next' : '▶ Play'}
        </button>
        <button onClick={() => useShow.getState().prev()} title="Left arrow">
          ←
        </button>
        <button onClick={() => useShow.getState().next()} title="Right arrow">
          →
        </button>
        <button onClick={() => useShow.getState().replay()} title="R — replay this scene's animation">
          ⟲ Replay
        </button>

        <div className="rail" role="tablist" aria-label="Scenes">
          {SCENES.map((s, i) => {
            const fill = i < index ? 1 : i > index ? 0 : p
            return (
              <button
                key={s.id}
                role="tab"
                aria-selected={i === index}
                className={`seg ${i === index ? 'active' : ''} ${s.appendix ? 'appendix' : ''}`}
                onClick={() => useShow.getState().goto(i)}
                title={`${s.n}. ${s.title} — ${s.subtitle}`}
              >
                <span className="seg-fill" style={{ transform: `scaleX(${fill})` }} />
                <span className="seg-n">{String(s.n).padStart(2, '0')}</span>
                <span className="seg-label">{s.title}</span>
              </button>
            )
          })}
        </div>

        <span className="scene-no">
          {String(scene.n).padStart(2, '0')} / {SCENES.length}
          {scene.appendix && <span style={{ color: 'var(--yellow)', marginLeft: 6 }}>APPX</span>}
        </span>
        <span className={`state ${state.toLowerCase()}`}>{state}</span>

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
    ['Space', 'Play the beat — or, on a hold, move on'],
    ['→', 'Next scene, and play its beat'],
    ['←', 'Previous scene, already resolved'],
    ['R', "Replay this scene's animation"],
    ['.', 'Skip to the end of this beat'],
    ['Enter', 'Next scene'],
    ['Home', 'Back to the opening'],
    ['End', 'The final scene'],
    ['F', 'Toggle fullscreen'],
    ['Esc', 'Exit fullscreen'],
    ['1 – 9, 0', 'Jump to a scene (0 is scene 10)'],
    ['P', 'Video scenes: pause or play the video'],
    ['M', 'Video scenes: sound on or off'],
    ['[  ]', 'Side-by-side videos: shift one by 0.1 s'],
    ['?', 'Show or hide this card'],
    ['S', 'Toggle the frame-rate readout'],
  ]
  
  return (
    <div className="help" onClick={() => useShow.getState().toggleHelp()}>
      <div className="help-card" onClick={(e) => e.stopPropagation()}>
        <div className="kicker">Presenter controls</div>
        <h2 className="title" style={{ fontSize: 32.5, marginTop: 8 }}>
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
        <p style={{ fontSize: 17, color: 'var(--g600)', lineHeight: 1.55, margin: 0 }}>
          Each scene plays a few seconds of animation and then holds, for as long as you like. There
          is no clock: nothing advances until you press on. <kbd>Space</kbd> does the whole show on
          its own — it plays the beat, and on a hold it moves to the next scene.
        </p>
        <p style={{ fontSize: 17, color: 'var(--g600)', lineHeight: 1.55, margin: '10px 0 0' }}>
          {APPENDIX_NUMBERS.length > 0 &&
            `Scene ${APPENDIX_NUMBERS.join(' and ')} is an appendix for questions. `}
          The videos close the show: each starts on its own, muted, and loops until you move on. Everything else on screen is a function of the clock, so stepping backwards and
          forwards is always safe.
        </p>
      </div>
    </div>
  )
}
