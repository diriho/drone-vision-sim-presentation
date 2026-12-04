/**
 * The external shot composites the supplied artwork. The onboard feed uses
 * the simulation geometry and the same flight pose, so its detector boxes
 * stay anchored to the targets as the drone moves.
 */
import { useEffect, useMemo } from 'react'
import { createPortal, useFrame, useThree } from '@react-three/fiber'
import { Environment, Lightformer } from '@react-three/drei'
import * as THREE from 'three'
import { Lab, CEILING_LIGHTS } from './Lab'
import { Props3D } from './Props'
import { layoutAt, onboardPose } from './cameraPlan'
import { REFERENCE_ASPECT, ReferenceShot } from './ReferenceShot'
import { ambient } from '../show/ambient'
import { useShow } from '../show/store'
import { C } from '../ui/theme'
import { lerp, smootherstep } from '../lib/math'
import { viewState, type Rect } from './viewState'

const ONBOARD_ASPECT = 480 / 640

function OnboardLights() {
  return (
    <>
      <Environment resolution={128} frames={1} background={false}>
        <color attach="background" args={[C.slate]} />
        {CEILING_LIGHTS.map(([x, y, z], i) => (
          <Lightformer
            key={i}
            form="rect"
            intensity={3.4}
            color="#fffaf0"
            position={[x, y, z]}
            rotation={[Math.PI / 2, 0, 0]}
            scale={[1.2, 0.6, 1]}
          />
        ))}
      </Environment>
      <hemisphereLight args={[C.white, C.slate, 0.75]} />
      <directionalLight
        position={[2.0, 3.2, 1.7]}
        intensity={2}
        color="#fff4e2"
        castShadow
        shadow-mapSize={[1024, 1024]}
        shadow-camera-left={-2.2}
        shadow-camera-right={2.2}
        shadow-camera-top={2.2}
        shadow-camera-bottom={-2.2}
        shadow-normalBias={0.012}
      />
      <directionalLight position={[2.6, 2.4, -2.0]} intensity={0.65} color={C.blue} />
    </>
  )
}

function interpolateRect(a: Rect, b: Rect, k: number): Rect {
  return { x: lerp(a.x, b.x, k), y: lerp(a.y, b.y, k), w: lerp(a.w, b.w, k), h: lerp(a.h, b.h, k) }
}

function DualViewport() {
  const { gl, scene, size } = useThree()
  const onboard = useMemo(() => new THREE.PerspectiveCamera(100, ONBOARD_ASPECT, 0.02, 60), [])
  const reference = useMemo(() => {
    const camera = new THREE.OrthographicCamera(-1, 1, 0.5, -0.5, 0.01, 20)
    camera.position.z = 5
    return { scene: new THREE.Scene(), camera }
  }, [])

  useEffect(() => {
    const previous = gl.autoClear
    gl.autoClear = false
    return () => { gl.autoClear = previous }
  }, [gl])

  useFrame(() => {
    const t = useShow.getState().t
    const layout = layoutAt(t)
    const { pos, forward, roll } = onboardPose(t, ambient())
    onboard.position.copy(pos)
    onboard.up.set(0, 1, 0)
    onboard.lookAt(pos.clone().add(forward))
    onboard.rotateZ(roll)

    const W = size.width
    const H = size.height
    if (!W || !H) return
    const pad = Math.round(Math.min(W, H) * 0.035)
    const insetH = Math.min(H * 0.30, W * 0.40, 300)
    const insetW = insetH * ONBOARD_ASPECT
    const fullH = Math.min(H * 0.78, W * 0.85 / ONBOARD_ASPECT)
    const fullW = fullH * ONBOARD_ASPECT
    const k = smootherstep(layout.onboardWeight)
    const onb = interpolateRect(
      { x: W - insetW - pad, y: H - insetH - pad - H * 0.055, w: insetW, h: insetH },
      { x: (W - fullW) / 2, y: (H - fullH) / 2 - H * 0.012, w: fullW, h: fullH },
      k,
    )
    const extInsetH = Math.min(H * 0.175, W * 0.48 / REFERENCE_ASPECT, 168)
    const ext = interpolateRect(
      { x: 0, y: 0, w: W, h: H },
      { x: pad, y: H - extInsetH - H * 0.075, w: extInsetH * REFERENCE_ASPECT, h: extInsetH },
      k,
    )

    // Fit the full lab image at any viewport aspect. Its color and perspective
    // stay the same whether the reference fills the stage or appears in a panel.
    const aspect = ext.w / ext.h
    const cameraHeight = Math.max(1, REFERENCE_ASPECT / aspect)
    const cameraWidth = cameraHeight * aspect
    reference.camera.left = -cameraWidth / 2
    reference.camera.right = cameraWidth / 2
    reference.camera.top = cameraHeight / 2
    reference.camera.bottom = -cameraHeight / 2
    reference.camera.updateProjectionMatrix()

    viewState.external = ext
    viewState.onboard = onb
    viewState.onboardWeight = layout.onboardWeight
    viewState.onboardShown = layout.onboardShown
    viewState.onboardCamera = onboard
    viewState.dpr = gl.getPixelRatio()

    gl.setScissorTest(false)
    gl.setViewport(0, 0, W, H)
    gl.setClearColor(C.g100, 1)
    gl.clear(true, true, true)

    const draw = (r: Rect, shot: THREE.Scene, camera: THREE.Camera) => {
      const x = Math.round(r.x)
      const y = Math.round(H - r.y - r.h)
      const w = Math.round(r.w)
      const h = Math.round(r.h)
      gl.setViewport(x, y, w, h)
      gl.setScissor(x, y, w, h)
      gl.setScissorTest(true)
      gl.setClearColor(C.slate, 1)
      gl.clear(true, true, false)
      gl.render(shot, camera)
    }

    draw(ext, reference.scene, reference.camera)
    if (layout.onboardShown > 0.02) draw(onb, scene, onboard)
    gl.setScissorTest(false)
  }, 1)

  return createPortal(<ReferenceShot />, reference.scene)
}

export function Stage() {
  return (
    <>
      <OnboardLights />
      <Lab />
      <Props3D />
      <DualViewport />
    </>
  )
}
