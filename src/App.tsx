import { Suspense, useEffect, useRef, useState } from 'react'
import { Canvas } from '@react-three/fiber'
import * as THREE from 'three'
import { Stage } from './three/Stage'
import { HudCanvas } from './overlay/HudCanvas'
import { Overlay } from './overlay/Overlay'
import { Chrome, Help } from './ui/Chrome'
import { useKeyboard } from './ui/keyboard'
import { useShow } from './show/store'
import { stepAmbient } from './show/ambient'
import { gsapTimeline } from './show/gsapTimeline'

/** The one clock. Everything on screen is a function of its value. */
function Clock() {
  useEffect(() => {
    let raf = 0
    let last = performance.now()
    const tick = (now: number) => {
      raf = requestAnimationFrame(tick)
      const dt = Math.min(0.1, (now - last) / 1000)
      last = now
      // Ambient time always runs - it is what keeps a held frame breathing.
      stepAmbient(dt)
      // Show time advances only while a beat is playing.
      useShow.getState().advance(dt)
      // Keep the GSAP overlay timeline pinned to the master clock, so
      // scrubbing and replaying drive it the same way playback does.
      gsapTimeline().seek(useShow.getState().t, false)
    }
    raf = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(raf)
  }, [])
  return null
}

function Stats() {
  const on = useShow((s) => s.stats)
  const [fps, setFps] = useState(0)
  const frames = useRef(0)
  const since = useRef(performance.now())

  useEffect(() => {
    if (!on) return
    let raf = 0
    const tick = () => {
      raf = requestAnimationFrame(tick)
      frames.current++
      const now = performance.now()
      if (now - since.current >= 500) {
        setFps(Math.round((frames.current * 1000) / (now - since.current)))
        frames.current = 0
        since.current = now
      }
    }
    raf = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(raf)
  }, [on])

  if (!on) return null
  // Below 30 the chip flips to a solid yellow block, which reads at a glance
  // without bringing a fourth colour into the palette.
  const low = fps > 0 && fps < 30
  return (
    <div
      className="mono"
      style={{
        position: 'absolute',
        top: 10,
        right: 12,
        zIndex: 50,
        background: low ? 'var(--yellow)' : 'rgba(47,69,88,0.88)',
        color: low ? 'var(--black)' : fps >= 50 ? 'var(--blue)' : 'var(--yellow)',
        padding: '5px 10px',
        fontSize: 15,
        fontWeight: 600,
        borderRadius: 2,
      }}
    >
      {fps} FPS
    </div>
  )
}

function Boot() {
  const [gone, setGone] = useState(false)
  useEffect(() => {
    const id = setTimeout(() => setGone(true), 700)
    return () => clearTimeout(id)
  }, [])
  return (
    <div className={`boot ${gone ? 'gone' : ''}`}>
      <div className="boot-inner">
        <div className="kicker">Team Birdie</div>
        <div
          style={{
            fontSize: 36,
            fontWeight: 800,
            letterSpacing: '-0.035em',
            marginTop: 10,
          }}
        >
          SEEK-AND-FLY
        </div>
        <div className="boot-bar">
          <i />
        </div>
      </div>
    </div>
  )
}

export default function App() {
  useKeyboard()
  useEffect(() => {
    gsapTimeline()
    // Play the opening beat once the page is up, then hold. Nothing else runs
    // on its own: from here the presenter drives it.
    const id = setTimeout(() => useShow.getState().play(), 900)
    return () => clearTimeout(id)
  }, [])

  return (
    <div className="app">
      <Canvas
        className="r3f-canvas"
        shadows
        dpr={[1, 1.75]}
        gl={{ antialias: true, powerPreference: 'high-performance' }}
        camera={{ fov: 34, near: 0.02, far: 80, position: [1.2, 0.5, 1.4] }}
        onCreated={({ gl }) => {
          gl.toneMapping = THREE.ACESFilmicToneMapping
          gl.toneMappingExposure = 1.05
          gl.outputColorSpace = THREE.SRGBColorSpace
          gl.shadowMap.type = THREE.PCFSoftShadowMap
        }}
      >
        <Suspense fallback={null}>
          <Stage />
        </Suspense>
      </Canvas>

      <div id="stage-wash" />
      <HudCanvas />
      <div className="overlay">
        <Overlay />
      </div>

      <Clock />
      <Stats />
      <Chrome />
      <Help />
      <Boot />
    </div>
  )
}
