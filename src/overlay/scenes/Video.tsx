/**
 * The footage scenes the show ends on.
 *
 * The scene's beat is only the fade-in. The footage runs on its own clock, as
 * footage should: it starts when the scene opens, loops for as long as the
 * presenter talks over it, and restarts on R like any other scene's
 * animation. P pauses it, M toggles its sound, and a click on it pauses too.
 *
 * A slide carries one clip, or two side by side that must stay in step - the
 * onboard dashboard next to the room, say, so the audience can see both are
 * the same moment. With two, neither starts until both can play; the longer
 * one keeps the time and the other is held to it every frame, by easing its
 * playback rate for small drift and seeking for large. [ and ] shift the
 * second clip by a tenth of a second while presenting.
 *
 * The footage is made as large as the page allows without covering any text:
 *
 *   landscape, or a pair - the heading is a compact band across the top,
 *     level with the scene badge, and the footage fills everything below it
 *     down to the presenter bar.
 *   portrait - the heading keeps its usual left-hand column, and the video
 *     runs the full height between that column and the scene badge.
 *
 * Each frame is sized from its video's own shape after cropping, so nothing is
 * letterboxed.
 */

import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { useShow } from '../../show/store'
import { videoFor, type Clip, type Crop } from '../../show/videos'
import { sceneById, type SceneId } from '../../show/timeline'
import { C } from '../../ui/theme'
import { reveal, revealStyle, useSceneTime } from '../hooks'
import { Kicker } from '../parts'
import { activeVideo, videoPrefs } from '../videoControl'

/** The same top margin and side margin the scene badge uses. */
const TOP = 'clamp(20px, 2.6vh, 34px)'
const SIDE = 'clamp(34px, 5vw, 92px)'
/** Height of the scene badge, so landscape footage can start below it. */
const BADGE_H = 100
/** Width kept clear for the scene badge beside the heading or a portrait video. */
const BADGE_W = 290
/** Clearance above the presenter bar (46px) at the bottom of the window. */
const BOTTOM = 58

const cropOf = (c: Clip): Required<Crop> => ({
  top: c.crop?.top ?? 0,
  bottom: c.crop?.bottom ?? 0,
  left: c.crop?.left ?? 0,
  right: c.crop?.right ?? 0,
})

/** Width over height of what is shown of a frame, after the crop. */
const shownAspect = (w: number, h: number, c: Required<Crop>) =>
  (w * (1 - c.left - c.right)) / (h * (1 - c.top - c.bottom))

export function Video({ scene }: { scene: SceneId }) {
  const slide = videoFor(scene)!
  const clips = slide.clips
  const l = useSceneTime(scene)
  const kWash = reveal(l, 0, 1.2)
  const kHead = reveal(l, 0.3, 0.7)
  const kVideo = reveal(l, 1.0, 0.8)

  // Until each file has told us its shape, guess from its hint.
  const [aspects, setAspects] = useState(() =>
    clips.map((c) => (c.hint === 'portrait' ? shownAspect(9, 16, cropOf(c)) : shownAspect(16, 9, cropOf(c)))),
  )
  const setAspect = (i: number, a: number) =>
    setAspects((prev) => (Math.abs(prev[i] - a) < 1e-3 ? prev : prev.map((x, j) => (j === i ? a : x))))

  const portrait = clips.length === 1 && aspects[0] < 1.1

  const kicker = (
    <Kicker tone={slide.tone}>
      {String(sceneById(scene).n).padStart(2, '0')} — {slide.kicker}
    </Kicker>
  )
  const footage = <Footage clips={clips} aspects={aspects} onAspect={setAspect} k={kVideo} />

  return (
    <div
      style={{
        position: 'absolute',
        inset: 0,
        background: `rgba(238,242,243,${0.86 * kWash})`,
        backdropFilter: `blur(${12 * kWash}px)`,
        WebkitBackdropFilter: `blur(${12 * kWash}px)`,
      }}
    >
      {portrait ? (
        <div
          style={{
            position: 'absolute',
            inset: 0,
            padding: `${TOP} calc(${SIDE} + ${BADGE_W}px) ${BOTTOM}px ${SIDE}`,
            display: 'grid',
            gridTemplateColumns: 'minmax(0, min(30vw, 440px)) minmax(0, 1fr)',
            gap: 'clamp(24px, 3vw, 56px)',
          }}
        >
          <div className="scene-head" style={{ ...revealStyle(kHead, 12), alignSelf: 'start' }}>
            {kicker}
            <h2 className="title">{slide.title}</h2>
            <p className="lead" style={{ margin: 0 }}>
              {slide.lead}
            </p>
          </div>
          {footage}
        </div>
      ) : (
        <div
          style={{
            position: 'absolute',
            inset: 0,
            padding: `${TOP} ${SIDE} ${BOTTOM}px`,
            display: 'flex',
            flexDirection: 'column',
            gap: 'clamp(8px, 1.4vh, 16px)',
          }}
        >
          {/* A compact heading band, beside the badge rather than above it. */}
          <div
            style={{
              ...revealStyle(kHead, 12),
              minHeight: BADGE_H,
              paddingRight: BADGE_W,
              display: 'flex',
              flexDirection: 'column',
              justifyContent: 'center',
              gap: 4,
            }}
          >
            {kicker}
            <div style={{ display: 'flex', alignItems: 'baseline', gap: 'clamp(14px, 1.6vw, 28px)', flexWrap: 'wrap' }}>
              <h2 className="title" style={{ fontSize: 'clamp(28px, min(2.5vw, 4.4vh), 44px)' }}>
                {slide.title}
              </h2>
              <p className="lead" style={{ margin: 0, fontSize: 'clamp(17px, min(1.25vw, 2.3vh), 22px)', color: C.g600 }}>
                {slide.lead}
              </p>
            </div>
          </div>
          {footage}
        </div>
      )}
    </div>
  )
}

function Footage({
  clips,
  aspects,
  onAspect,
  k,
}: {
  clips: Clip[]
  aspects: number[]
  onAspect: (i: number, a: number) => void
  k: number
}) {
  const n = clips.length
  const cell = useRef<HTMLDivElement>(null)
  const vids = useRef<(HTMLVideoElement | null)[]>([])
  const durs = useRef<number[]>(clips.map(() => 0))
  const starts = useRef<number[]>(clips.map((c) => c.start ?? 0))
  const [size, setSize] = useState({ w: 0, h: 0 })
  const [missing, setMissing] = useState<boolean[]>(() => clips.map(() => false))
  const [paused, setPaused] = useState(false)
  const [muted, setMuted] = useState(videoPrefs.muted)
  const [time, setTime] = useState({ now: 0, len: 0 })
  const [shift, setShift] = useState<number | null>(null)

  const audioIdx = Math.max(0, clips.findIndex((c) => c.audio))
  const LABEL_H = n > 1 ? 26 : 0
  const CONTROLS_H = 36
  const GAP = n > 1 ? 18 : 0

  useLayoutEffect(() => {
    const el = cell.current
    if (!el) return
    const measure = () => setSize({ w: el.clientWidth, h: el.clientHeight })
    measure()
    const ro = new ResizeObserver(measure)
    ro.observe(el)
    return () => ro.disconnect()
  }, [])

  // All clips share one height, so a pair reads as one strip.
  const availH = Math.max(0, size.h - LABEL_H - CONTROLS_H)
  const sumA = aspects.reduce((a, b) => a + b, 0)
  const h = Math.floor(Math.max(0, Math.min(availH, (size.w - GAP * (n - 1)) / sumA)))
  const boxes = aspects.map((a) => ({ w: Math.floor(a * h), h }))
  const totalW = boxes.reduce((s, b) => s + b.w, 0) + GAP * (n - 1)

  const masterIdx = () => leaderOf(vids.current, starts.current, durs.current, audioIdx)

  const applyMute = () =>
    vids.current.forEach((v, i) => {
      if (v) v.muted = i === audioIdx ? videoPrefs.muted : true
    })

  // Start together, keep together, and register with the presenter keys.
  useEffect(() => {
    let started = false
    let raf = 0
    const vs = () => vids.current.filter((v): v is HTMLVideoElement => !!v)
    applyMute()

    const start = (force = false) => {
      if (started) return
      const live = vs().filter((v) => !v.error)
      if (live.length === 0) return
      if (!force && live.some((v) => v.readyState < 2)) return
      started = true
      live.forEach((v) => {
        v.currentTime = 0
      })
      const m = vids.current[masterIdx()]
      if (m) void m.play().catch(() => setPaused(true))
    }

    const onReady = () => start()
    // A clip that fails must not hold the other one back.
    vs().forEach((v) => {
      v.addEventListener('canplay', onReady)
      v.addEventListener('loadeddata', onReady)
      v.addEventListener('error', onReady)
    })
    start()

    // If the browser has fetched nothing usable after a moment (seen when
    // jumping straight to this scene while the 3D stage is busy), ask again;
    // and never wait forever on a clip that will not come.
    const retry = window.setTimeout(() => {
      vs().forEach((v) => {
        if (v.readyState === 0 && !v.error) v.load()
      })
    }, 2500)
    const giveUp = window.setTimeout(() => start(true), 6000)

    const sync = () => {
      raf = requestAnimationFrame(sync)
      if (!started) return
      const mi = masterIdx()
      const M = vids.current[mi]
      if (!M) return
      vids.current.forEach((v, i) => {
        if (v) v.loop = i === mi
      })
      const T = M.currentTime + starts.current[mi]
      vids.current.forEach((v, i) => {
        if (!v || i === mi || v.error || v.readyState < 1) return
        const target = T - starts.current[i]
        const end = Number.isFinite(v.duration) ? v.duration : Infinity
        if (target < 0 || target >= end - 0.04) {
          // Before this clip begins, or after it ends: hold its first or last frame.
          if (!v.paused) v.pause()
          v.playbackRate = 1
          const hold = target < 0 ? 0 : end - 0.04
          if (Math.abs(v.currentTime - hold) > 0.1 && !v.seeking) v.currentTime = hold
          return
        }
        const drift = target - v.currentTime
        if (M.paused) {
          if (!v.paused) v.pause()
          if (Math.abs(drift) > 0.05 && !v.seeking) v.currentTime = target
          return
        }
        if (v.paused) void v.play().catch(() => {})
        if (Math.abs(drift) > 0.3) {
          if (!v.seeking) v.currentTime = target
          v.playbackRate = 1
        } else {
          // Small drift: run a touch fast or slow until it is gone. Within a
          // frame or so it is left alone - that is below what anyone can see,
          // and chasing it would keep the clip off its natural speed.
          v.playbackRate = Math.abs(drift) < 0.06 ? 1 : 1 + Math.max(-0.08, Math.min(0.08, drift * 0.8))
        }
      })
    }
    raf = requestAnimationFrame(sync)

    activeVideo.ctl = {
      toggle() {
        const M = vids.current[masterIdx()]
        if (!M) return
        if (!started) start(true)
        if (M.paused) void M.play().catch(() => {})
        else vs().forEach((v) => v.pause())
      },
      toggleMute() {
        videoPrefs.muted = !videoPrefs.muted
        applyMute()
        setMuted(videoPrefs.muted)
        // Unmuting is a user gesture, so a play the browser refused earlier can go now.
        const M = vids.current[masterIdx()]
        if (M && M.paused) void M.play().catch(() => {})
      },
      nudge:
        n > 1
          ? (d: number) => {
              // Always shift the clip that follows, never the one keeping time.
              const mi = masterIdx()
              const f = mi === 0 ? 1 : 0
              starts.current[f] = Math.round((starts.current[f] + d) * 10) / 10
              setShift(starts.current[f])
            }
          : undefined,
    }

    return () => {
      cancelAnimationFrame(raf)
      window.clearTimeout(retry)
      window.clearTimeout(giveUp)
      vs().forEach((v) => {
        v.removeEventListener('canplay', onReady)
        v.removeEventListener('loadeddata', onReady)
        v.removeEventListener('error', onReady)
        v.pause()
      })
      activeVideo.ctl = null
    }
    // Mounted once per scene; the clips do not change underneath it.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  // R replays the scene: that restarts the footage too.
  const restarted = useShow((s) => s.playing && s.p < 0.02)
  const first = useRef(true)
  useEffect(() => {
    if (first.current) {
      first.current = false
      return
    }
    const M = vids.current[masterIdx()]
    if (restarted && M) {
      M.currentTime = 0
      void M.play().catch(() => {})
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [restarted])

  const fmt = (s: number) => {
    if (!Number.isFinite(s)) return '0:00'
    const m = Math.floor(s / 60)
    return `${m}:${String(Math.floor(s % 60)).padStart(2, '0')}`
  }
  const allMissing = missing.every(Boolean)
  const followerLabel = n > 1 ? (clips[masterIdx() === 0 ? 1 : 0].label ?? 'second clip') : ''

  return (
    <div
      ref={cell}
      style={{
        ...revealStyle(k, 16),
        flex: 1,
        minHeight: 0,
        minWidth: 0,
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
      }}
    >
      <div style={{ width: totalW }}>
        <div style={{ display: 'flex', gap: GAP }}>
          {clips.map((clip, i) => {
            const box = boxes[i]
            const c = cropOf(clip)
            const vw = box.w / (1 - c.left - c.right)
            const vh = box.h / (1 - c.top - c.bottom)
            const frame = Math.min(22, box.w * 0.08)
            return (
              <div key={clip.file} style={{ width: box.w }}>
                {n > 1 && (
                  <div
                    className="mono"
                    style={{
                      height: LABEL_H,
                      display: 'flex',
                      alignItems: 'center',
                      fontSize: 14,
                      fontWeight: 600,
                      letterSpacing: '0.14em',
                      textTransform: 'uppercase',
                      color: C.g600,
                    }}
                  >
                    {clip.label}
                  </div>
                )}
                <div
                  style={{
                    position: 'relative',
                    width: box.w,
                    height: box.h,
                    overflow: 'hidden',
                    background: C.g900,
                    boxShadow: `inset 0 0 0 1px ${C.g600}, 0 22px 50px -26px rgba(47,69,88,0.55)`,
                    cursor: missing[i] ? 'default' : 'pointer',
                    pointerEvents: 'auto',
                  }}
                  onClick={() => {
                    if (!missing[i]) activeVideo.toggle()
                  }}
                >
                  <video
                    ref={(el) => {
                      vids.current[i] = el
                    }}
                    src={`/videos/${clip.file}`}
                    playsInline
                    muted
                    preload="auto"
                    style={{
                      display: missing[i] ? 'none' : 'block',
                      position: 'absolute',
                      // Sized so the crop falls outside the frame exactly.
                      width: vw,
                      height: vh,
                      left: -c.left * vw,
                      top: -c.top * vh,
                      maxWidth: 'none',
                      objectFit: 'fill',
                    }}
                    onLoadedMetadata={(e) => {
                      const v = e.currentTarget
                      durs.current[i] = v.duration
                      if (v.videoWidth && v.videoHeight) onAspect(i, shownAspect(v.videoWidth, v.videoHeight, c))
                    }}
                    onTimeUpdate={(e) => {
                      if (i !== masterIdx()) return
                      const v = e.currentTarget
                      setTime({ now: v.currentTime, len: v.duration })
                    }}
                    onPlay={() => {
                      if (i === masterIdx()) setPaused(false)
                    }}
                    onPause={() => {
                      if (i === masterIdx()) setPaused(true)
                    }}
                    onError={() => setMissing((m) => m.map((x, j) => (j === i ? true : x)))}
                  />

                  {missing[i] && (
                    <div
                      style={{
                        position: 'absolute',
                        inset: 0,
                        display: 'grid',
                        placeItems: 'center',
                        padding: 24,
                        textAlign: 'center',
                      }}
                    >
                      <div className="mono" style={{ color: C.g300, fontSize: 15, lineHeight: 1.6, letterSpacing: '0.04em' }}>
                        <div style={{ color: C.yellow, fontWeight: 700, letterSpacing: '0.16em', marginBottom: 10 }}>
                          VIDEO GOES HERE
                        </div>
                        add <span style={{ color: C.white }}>public/videos/{clip.file}</span>
                        <div style={{ marginTop: 8, color: C.g400, fontSize: 13 }}>
                          (or the file is in a format this browser cannot play)
                        </div>
                      </div>
                    </div>
                  )}

                  {/* corner brackets, as on the onboard feed */}
                  {(['tl', 'tr', 'bl', 'br'] as const).map((cn) => (
                    <span
                      key={cn}
                      style={{
                        position: 'absolute',
                        width: frame,
                        height: frame,
                        top: cn[0] === 't' ? 0 : undefined,
                        bottom: cn[0] === 'b' ? 0 : undefined,
                        left: cn[1] === 'l' ? 0 : undefined,
                        right: cn[1] === 'r' ? 0 : undefined,
                        borderTop: cn[0] === 't' ? `2px solid ${C.yellow}` : undefined,
                        borderBottom: cn[0] === 'b' ? `2px solid ${C.yellow}` : undefined,
                        borderLeft: cn[1] === 'l' ? `2px solid ${C.yellow}` : undefined,
                        borderRight: cn[1] === 'r' ? `2px solid ${C.yellow}` : undefined,
                        opacity: 0.9,
                        pointerEvents: 'none',
                      }}
                    />
                  ))}
                </div>
              </div>
            )
          })}
        </div>

        {/* progress and controls, shared by every clip on the slide */}
        <div style={{ height: 3, background: C.g200, marginTop: 6 }}>
          <div
            style={{
              height: '100%',
              width: `${time.len && Number.isFinite(time.len) ? (time.now / time.len) * 100 : 0}%`,
              background: C.yellow,
            }}
          />
        </div>
        <div
          className="mono"
          style={{
            display: 'flex',
            gap: 10,
            alignItems: 'center',
            whiteSpace: 'nowrap',
            marginTop: 5,
            fontSize: 14,
            letterSpacing: '0.1em',
            color: C.g500,
            height: 22,
          }}
        >
          <span
            className={paused || allMissing ? '' : 'pulse-dot'}
            style={{
              width: 7,
              height: 7,
              borderRadius: 4,
              flex: '0 0 auto',
              background: paused || allMissing ? C.g400 : C.yellow,
            }}
          />
          <button className="video-btn" disabled={allMissing} onClick={() => activeVideo.toggle()} title="P">
            {paused ? '▶ PLAY' : '❚❚ PAUSE'}
          </button>
          <button className="video-btn" disabled={allMissing} onClick={() => activeVideo.toggleMute()} title="M">
            {muted ? 'SOUND OFF' : 'SOUND ON'}
          </button>
          {/* Only after a nudge: the number to copy back into videos.ts. */}
          {n > 1 && shift !== null && (
            <span style={{ color: C.amber }}>
              {followerLabel} start {shift >= 0 ? '+' : ''}
              {shift.toFixed(1)} s
            </span>
          )}
          <span style={{ marginLeft: 'auto', color: C.g400 }}>
            {fmt(time.now)} / {fmt(time.len)}
          </span>
        </div>
      </div>
    </div>
  )
}

/**
 * The clip that keeps the time: the one that runs longest on the shared
 * timeline, among those that can play. Ties, and the moments before anything
 * has loaded, go to the clip that carries the sound.
 */
function leaderOf(vs: (HTMLVideoElement | null)[], starts: number[], durs: number[], audioIdx: number) {
  let best = audioIdx
  let bestEnd = -Infinity
  vs.forEach((v, i) => {
    if (!v || v.error) return
    const end = starts[i] + (Number.isFinite(durs[i]) ? durs[i] : 0)
    if (end > bestEnd + 1e-3 || (Math.abs(end - bestEnd) <= 1e-3 && i === audioIdx)) {
      best = i
      bestEnd = end
    }
  })
  return best
}
