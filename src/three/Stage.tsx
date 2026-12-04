/**
 * The 3D stage.
 *
 * One WebGL context renders the same scene twice per frame through two
 * scissored viewports: the external cinematic camera and the drone's onboard
 * camera. Because both draw the same scene graph on the same frame, the two
 * perspectives cannot drift apart - when the drone yaws, the onboard view
 * yaws with it, by construction rather than by bookkeeping.
 *
 * The viewport rectangles are published to the store so the DOM overlay can
 * draw the HUD exactly over the onboard feed, and so bounding boxes can be
 * projected with the very camera that rendered the pixels.
 */

import { useEffect, useMemo, useRef } from 'react'
import { useFrame, useThree } from '@react-three/fiber'
import * as THREE from 'three'
import { Duckiedrone } from './Duckiedrone'
import { Lab } from './Lab'
import { Props3D, toWorld } from './Props'
import { cameraAt, layoutAt, onboardPose } from './cameraPlan'
import { DUCKIE, droneAt, SIGN_BEARING, STOP_SIGN } from '../show/flightPlan'
import { useShow } from '../show/store'
import { sceneById } from '../show/timeline'
import { C } from '../ui/theme'
import { lerp, ramp, smootherstep } from '../lib/math'
import { viewState } from './viewState'

const ONBOARD_ASPECT = 480 / 640

/** Which part of the airframe the anatomy scene is pointing at. */
function highlightAt(t: number): string | null {
  const s = sceneById('platform')
  const l = t - s.start
  if (l < 0 || l > s.duration) return null
  if (l < 4.5) return null
  if (l < 9.5) return 'camera'
  if (l < 14.5) return 'compute'
  if (l < 19) return 'tof'
  return null
}

/** The commanded pose, drawn as a ghost so the lag is visible. */
function SetpointGhost() {
  const ref = useRef<THREE.Group>(null)
  const mat = useRef<THREE.LineBasicMaterial>(null)
  const geo = useMemo(() => {
    const pts: THREE.Vector3[] = []
    const r = 0.1
    for (let i = 0; i <= 32; i++) {
      const a = (i / 32) * Math.PI * 2
      pts.push(new THREE.Vector3(Math.cos(a) * r, 0, Math.sin(a) * r))
    }
    const g = new THREE.BufferGeometry().setFromPoints(pts)
    return g
  }, [])
  useFrame(() => {
    const t = useShow.getState().t
    const d = droneAt(t)
    const show = d.phase === 'approach' || d.phase === 'hold'
    if (ref.current) {
      ref.current.visible = show
      ref.current.position.set(d.sp.x, d.sp.z, -d.sp.y)
      ref.current.rotation.y = -d.sp.yaw + Math.PI / 2
    }
    if (mat.current) mat.current.opacity = show ? 0.75 : 0
  })
  return (
    <group ref={ref}>
      <line>
        <primitive object={geo} attach="geometry" />
        <lineBasicMaterial ref={mat} color={C.blue} transparent opacity={0.7} />
      </line>
      <mesh rotation={[-Math.PI / 2, 0, 0]}>
        <ringGeometry args={[0.012, 0.02, 16]} />
        <meshBasicMaterial color={C.blue} transparent opacity={0.9} />
      </mesh>
    </group>
  )
}

/** The planned approach corridor and the standoff ring at the target. */
function ApproachPath() {
  const matPath = useRef<THREE.LineDashedMaterial>(null)
  const ringRef = useRef<THREE.Mesh>(null)

  const geo = useMemo(() => {
    const pts: THREE.Vector3[] = []
    const n = 48
    const reach = 0.9
    for (let i = 0; i <= n; i++) {
      const s = (i / n) * reach
      pts.push(new THREE.Vector3(Math.cos(SIGN_BEARING) * s, 0.6, -Math.sin(SIGN_BEARING) * s))
    }
    const g = new THREE.BufferGeometry().setFromPoints(pts)
    return g
  }, [])

  const lineRef = useRef<THREE.Line>(null)
  useEffect(() => {
    lineRef.current?.computeLineDistances()
  }, [])

  useFrame(() => {
    const t = useShow.getState().t
    const on =
      ramp(t, sceneById('control').start + 18, sceneById('control').start + 21) *
      (1 - ramp(t, sceneById('arrival').start + 4, sceneById('arrival').start + 7))
    if (matPath.current) matPath.current.opacity = 0.55 * on
    if (ringRef.current) {
      const m = ringRef.current.material as THREE.MeshBasicMaterial
      m.opacity = 0.4 * on
    }
  })

  return (
    <group>
      {/* eslint-disable-next-line react/no-unknown-property */}
      <line ref={lineRef as never}>
        <primitive object={geo} attach="geometry" />
        <lineDashedMaterial
          ref={matPath}
          color={C.blue}
          dashSize={0.035}
          gapSize={0.028}
          transparent
          opacity={0}
        />
      </line>
      <mesh
        ref={ringRef}
        rotation={[-Math.PI / 2, 0, 0]}
        position={[...toWorld(STOP_SIGN.x, STOP_SIGN.y, 0.003)]}
      >
        <ringGeometry args={[0.26, 0.275, 64]} />
        <meshBasicMaterial color={C.yellow} transparent opacity={0} />
      </mesh>
    </group>
  )
}

/** A yellow halo under whichever prop perception is currently reporting. */
function TargetHalo() {
  const ref = useRef<THREE.Mesh>(null)
  useFrame(() => {
    const t = useShow.getState().t
    const d = droneAt(t)
    const m = ref.current
    if (!m) return
    const p = d.target === 'duckie' ? DUCKIE : STOP_SIGN
    const on = d.target ? 1 : 0
    m.position.set(...toWorld(p.x, p.y, 0.004))
    const mat = m.material as THREE.MeshBasicMaterial
    const pulse = 0.28 + 0.12 * Math.sin(t * 2.6)
    mat.opacity = on * pulse
    const s = 1 + 0.04 * Math.sin(t * 2.6)
    m.scale.setScalar(s)
  })
  return (
    <mesh ref={ref} rotation={[-Math.PI / 2, 0, 0]}>
      <ringGeometry args={[0.07, 0.095, 48]} />
      <meshBasicMaterial color={C.yellow} transparent opacity={0} depthWrite={false} />
    </mesh>
  )
}

/** The camera's field of view, drawn as a translucent wedge in world space. */
function ViewCone() {
  const ref = useRef<THREE.Mesh>(null)
  const matRef = useRef<THREE.MeshBasicMaterial>(null)
  const geo = useMemo(() => {
    // A flattened cone standing in for the 160 deg fisheye's usable frustum.
    const g = new THREE.ConeGeometry(1, 1, 4, 1, true)
    g.rotateX(Math.PI / 2)
    g.translate(0, 0, -0.5)
    return g
  }, [])
  useFrame(() => {
    const t = useShow.getState().t
    const { pos, forward } = onboardPose(t)
    const m = ref.current
    if (!m || !matRef.current) return
    const on =
      Math.max(
        ramp(t, sceneById('detect').start, sceneById('detect').start + 2) *
          (1 - ramp(t, sceneById('detect').start + 10, sceneById('detect').start + 12)),
        ramp(t, sceneById('search').start, sceneById('search').start + 2) *
          (1 - ramp(t, sceneById('control').start + 14, sceneById('control').start + 17)),
      ) * 0.1
    matRef.current.opacity = on
    m.visible = on > 0.002
    m.position.copy(pos)
    m.lookAt(pos.clone().add(forward))
    const L = 1.5
    m.scale.set(L * 0.92, L * 1.2, L)
  })
  return (
    <mesh ref={ref} geometry={geo}>
      <meshBasicMaterial
        ref={matRef}
        color={C.yellow}
        transparent
        opacity={0}
        side={THREE.DoubleSide}
        depthWrite={false}
      />
    </mesh>
  )
}

/** The 360 deg scan dial that sweeps with the drone during the search. */
function SearchDial() {
  const ref = useRef<THREE.Group>(null)
  const sweepRef = useRef<THREE.Mesh>(null)
  const ringRef = useRef<THREE.Mesh>(null)

  useFrame(() => {
    const t = useShow.getState().t
    const g = ref.current
    if (!g || !sweepRef.current || !ringRef.current) return
    const s = sceneById('search')
    const on =
      ramp(t, s.start, s.start + 1.5) * (1 - ramp(t, sceneById('control').start + 2, sceneById('control').start + 5))
    g.visible = on > 0.01
    const d = droneAt(t)
    g.position.set(d.x, d.z - 0.001, -d.y)
    g.rotation.y = -d.yaw + Math.PI / 2
    ;(sweepRef.current.material as THREE.MeshBasicMaterial).opacity = 0.5 * on
    ;(ringRef.current.material as THREE.MeshBasicMaterial).opacity = 0.35 * on
  })

  return (
    <group ref={ref} visible={false}>
      <mesh ref={ringRef} rotation={[-Math.PI / 2, 0, 0]}>
        <ringGeometry args={[0.42, 0.432, 72]} />
        <meshBasicMaterial color={C.blue} transparent opacity={0} depthWrite={false} />
      </mesh>
      {/* the wedge that points where the nose points */}
      <mesh ref={sweepRef} rotation={[-Math.PI / 2, 0, 0]}>
        <ringGeometry args={[0.1, 0.42, 48, 1, -0.62, 1.24]} />
        <meshBasicMaterial color={C.yellow} transparent opacity={0} depthWrite={false} side={THREE.DoubleSide} />
      </mesh>
    </group>
  )
}

/** Moves the airframe and feeds the propeller speed. */
function DroneRig() {
  const group = useRef<THREE.Group>(null)
  const speed = useRef(0)

  useFrame(() => {
    const t = useShow.getState().t
    const d = droneAt(t)
    speed.current = d.rotor
    const g = group.current
    if (!g) return
    g.position.set(d.x, d.z, -d.y)
    // Yaw: map heading to three.js Y rotation. Map +Y (yaw = pi/2) is world -Z.
    g.rotation.set(0, -d.yaw + Math.PI / 2, 0, 'YXZ')
    g.rotateX(d.pitch)
    g.rotateZ(d.roll)
  })

  // The anatomy highlight changes a handful of times in one scene, so it is
  // the one thing here that goes through React rather than the frame loop.
  const highlight = useShow((s) =>
    s.scene.id === 'platform' ? highlightAt(Math.floor(s.t * 2) / 2) : null,
  )

  return (
    <group ref={group}>
      <Duckiedrone speedRef={speed} highlight={highlight} />
    </group>
  )
}

/** Lighting: bright, neutral, studio-like, with one warm key. */
function Lights() {
  return (
    <>
      <hemisphereLight args={['#ffffff', '#c9ccd2', 1.0]} />
      <directionalLight
        position={[2.4, 4.0, 2.2]}
        intensity={2.3}
        castShadow
        shadow-mapSize={[2048, 2048]}
        shadow-camera-left={-2}
        shadow-camera-right={2}
        shadow-camera-top={2}
        shadow-camera-bottom={-2}
        shadow-camera-near={0.5}
        shadow-camera-far={12}
        shadow-bias={-0.0004}
        color="#fff6e6"
      />
      <directionalLight position={[-2.6, 2.0, -1.8]} intensity={0.75} color="#dfe8f5" />
      <pointLight position={[0, 1.6, 0]} intensity={0.5} distance={6} color="#ffffff" />
    </>
  )
}

/** Renders the two viewports and keeps viewState in step with them. */
function DualViewport() {
  const { gl, scene, size, camera } = useThree()
  const onboard = useMemo(() => new THREE.PerspectiveCamera(100, ONBOARD_ASPECT, 0.02, 60), [])
  const external = camera as THREE.PerspectiveCamera

  useEffect(() => {
    gl.autoClear = false
  }, [gl])

  useFrame(() => {
    const t = useShow.getState().t
    const L = layoutAt(t)

    // --- external camera ---
    const shot = cameraAt(t)
    external.position.copy(shot.pos)
    external.lookAt(shot.look)
    if (external.fov !== shot.fov) {
      external.fov = shot.fov
      external.updateProjectionMatrix()
    }

    // --- onboard camera ---
    const { pos, forward, roll } = onboardPose(t)
    onboard.position.copy(pos)
    onboard.up.set(0, 1, 0)
    onboard.lookAt(pos.clone().add(forward))
    onboard.rotateZ(roll)

    // --- viewport rectangles, in CSS pixels from the top left ---
    const W = size.width
    const H = size.height
    const pad = Math.round(Math.min(W, H) * 0.035)

    // Onboard, as an inset: a portrait panel on the right.
    const insetH = Math.min(H * 0.3, 300)
    const insetW = insetH * ONBOARD_ASPECT
    const insetRect = { x: W - insetW - pad, y: H - insetH - pad - Math.round(H * 0.055), w: insetW, h: insetH }

    // Onboard, full stage: a centred portrait panel.
    const fullH = H * 0.78
    const fullW = fullH * ONBOARD_ASPECT
    const fullRect = { x: (W - fullW) / 2, y: (H - fullH) / 2 - H * 0.012, w: fullW, h: fullH }

    const k = smootherstep(L.onboardWeight)
    const onb = {
      x: lerp(insetRect.x, fullRect.x, k),
      y: lerp(insetRect.y, fullRect.y, k),
      w: lerp(insetRect.w, fullRect.w, k),
      h: lerp(insetRect.h, fullRect.h, k),
    }

    // External: full stage, shrinking to a small inset when onboard takes over.
    const extInsetH = Math.min(H * 0.175, 168)
    const extInsetW = extInsetH * (16 / 9)
    const extInset = { x: pad, y: H - extInsetH - Math.round(H * 0.075), w: extInsetW, h: extInsetH }
    const extFull = { x: 0, y: 0, w: W, h: H }
    const ext = {
      x: lerp(extFull.x, extInset.x, k),
      y: lerp(extFull.y, extInset.y, k),
      w: lerp(extFull.w, extInset.w, k),
      h: lerp(extFull.h, extInset.h, k),
    }

    const extAspect = ext.w / ext.h
    if (Math.abs(external.aspect - extAspect) > 1e-4) {
      external.aspect = extAspect
      external.updateProjectionMatrix()
    }

    viewState.external = ext
    viewState.onboard = onb
    viewState.onboardWeight = L.onboardWeight
    viewState.onboardShown = L.onboardShown
    viewState.externalShown = L.externalShown
    viewState.onboardCamera = onboard
    viewState.externalCamera = external
    viewState.dpr = gl.getPixelRatio()

    // --- draw ---
    const dpr = gl.getPixelRatio()
    const px = (r: { x: number; y: number; w: number; h: number }) => ({
      x: Math.round(r.x * dpr),
      // WebGL's origin is bottom-left.
      y: Math.round((H - r.y - r.h) * dpr),
      w: Math.round(r.w * dpr),
      h: Math.round(r.h * dpr),
    })

    gl.setScissorTest(false)
    gl.setViewport(0, 0, W * dpr, H * dpr)
    gl.setClearColor('#f4f5f7', 1)
    gl.clear(true, true, true)

    const big = L.onboardWeight > 0.5 ? 'onboard' : 'external'
    const draw = (which: 'onboard' | 'external') => {
      const r = px(which === 'onboard' ? onb : ext)
      if (r.w < 2 || r.h < 2) return
      if (which === 'onboard' && L.onboardShown < 0.02) return
      if (which === 'external' && L.externalShown < 0.02) return
      gl.setViewport(r.x, r.y, r.w, r.h)
      gl.setScissor(r.x, r.y, r.w, r.h)
      gl.setScissorTest(true)
      gl.setClearColor(which === 'onboard' ? '#0e1116' : '#f4f5f7', 1)
      gl.clear(true, true, false)
      gl.render(scene, which === 'onboard' ? onboard : external)
    }

    // The panel that is small draws last, so it sits on top.
    draw(big)
    draw(big === 'onboard' ? 'external' : 'onboard')
    gl.setScissorTest(false)
  }, 1)

  return null
}

export function Stage() {
  return (
    <>
      <Lights />
      <fog attach="fog" args={['#f4f5f7', 7, 26]} />
      <Lab />
      <Props3D />
      <DroneRig />
      <SetpointGhost />
      <ApproachPath />
      <TargetHalo />
      <ViewCone />
      <SearchDial />
      <DualViewport />
    </>
  )
}

export { ONBOARD_ASPECT }
