/**
 * Duckiedrone DD24-B, built to the dimensions the operation manual gives.
 *
 *   27.2 cm square carbon-fibre sandwich plates, 2.5 mm
 *   LHI DX2205 2300 KV motors, one per corner
 *   Diatone 4040 three-bladed polycarbonate props, 4 in
 *   Mamba F405 MK2 V2 stack between the plates
 *   Raspberry Pi 4 Model B on nylon standoffs above the Duckiedrone HUT v1.2
 *   4S 1500 mAh LiPo, 76 x 35 x 33 mm
 *   RPi Camera (G) on a mount that tilts it to 60 degrees
 *   VL53L1X time-of-flight modules: down, front and the sides
 *
 * Geometry is built once with useMemo and shared across the two viewports.
 */

import { Suspense, useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import { useGLTF } from '@react-three/drei'
import * as THREE from 'three'
import { C } from '../ui/theme'

/**
 * The airframe is Duckietown's DD24-B CAD model (public/models/dd24.glb),
 * extracted from the interactive assembly guide in the DD24 operation manual
 * and reduced to ~55k triangles. `?drone=old` on the URL falls back to the
 * hand-built airframe below.
 */
const REAL_MODEL =
  typeof window === 'undefined' || new URLSearchParams(window.location.search).get('drone') !== 'old'
const MODEL_URL = '/models/dd24.glb'
const REAL_PROP_R = 0.0508

const PLATE = 0.272
const PLATE_T = 0.0025
const ARM_SPAN = 0.19 // motor centre from the frame centre
const PROP_R = 0.0508 // 4 in diameter
const PLATE_GAP = 0.036


/**
 * Carbon-fibre twill, generated once.
 *
 * Only roughness and normal: the albedo of a carbon sandwich plate is close to
 * flat black, and what actually tells the eye it is carbon is the way the
 * 2x2 twill catches a light and breaks it into diagonal bands. It is built at
 * a small tile and repeated hard, because the real weave on a 272 mm plate is
 * only a few millimetres across.
 */
let weaveCache: { roughnessMap: THREE.Texture; normalMap: THREE.Texture } | null = null

function carbonWeave() {
  if (weaveCache) return weaveCache
  const S = 256
  const cells = 16 // 2x2 twill repeats every 4 cells, so this is 4 repeats
  const u = S / cells

  const height = new Float32Array(S * S)
  for (let y = 0; y < S; y++) {
    for (let x = 0; x < S; x++) {
      const cx = Math.floor(x / u)
      const cy = Math.floor(y / u)
      // 2x2 twill: the float steps one cell along for every row.
      const over = ((cx - cy) % 4 + 4) % 4 < 2
      // Tow cross-section: a shallow bulge across the strand, flat along it.
      const fx = (x % u) / u - 0.5
      const fy = (y % u) / u - 0.5
      const across = over ? fy : fx
      const bulge = Math.cos(across * Math.PI) * 0.5 + 0.5
      // Individual filaments running along the tow.
      const along = over ? x : y
      const fil = 0.5 + 0.5 * Math.cos((along / u) * Math.PI * 14)
      height[y * S + x] = (over ? 0.62 : 0.3) * bulge + fil * 0.07
    }
  }

  const rough = document.createElement('canvas')
  rough.width = rough.height = S
  const rg = rough.getContext('2d')!
  const rimg = rg.createImageData(S, S)
  for (let i = 0; i < S * S; i++) {
    // Resin pools in the valleys and is glossier there; the tow crowns are
    // microscopically rougher where the weave has been sanded flat.
    const v = Math.round(255 * (0.2 + 0.34 * height[i]))
    rimg.data[i * 4] = rimg.data[i * 4 + 1] = rimg.data[i * 4 + 2] = v
    rimg.data[i * 4 + 3] = 255
  }
  rg.putImageData(rimg, 0, 0)

  const norm = document.createElement('canvas')
  norm.width = norm.height = S
  const ng = norm.getContext('2d')!
  const nimg = ng.createImageData(S, S)
  const at = (x: number, y: number) => height[(((y % S) + S) % S) * S + (((x % S) + S) % S)]
  const STRENGTH = 2.2
  for (let y = 0; y < S; y++) {
    for (let x = 0; x < S; x++) {
      const dx = (at(x + 1, y) - at(x - 1, y)) * STRENGTH
      const dy = (at(x, y + 1) - at(x, y - 1)) * STRENGTH
      const len = Math.hypot(dx, dy, 1)
      const i = (y * S + x) * 4
      nimg.data[i] = Math.round(((-dx / len) * 0.5 + 0.5) * 255)
      nimg.data[i + 1] = Math.round(((-dy / len) * 0.5 + 0.5) * 255)
      nimg.data[i + 2] = Math.round((1 / len) * 0.5 * 255 + 127.5)
      nimg.data[i + 3] = 255
    }
  }
  ng.putImageData(nimg, 0, 0)

  const tex = (cv: HTMLCanvasElement, repeat: number) => {
    const t = new THREE.CanvasTexture(cv)
    t.wrapS = t.wrapT = THREE.RepeatWrapping
    t.repeat.set(repeat, repeat)
    t.anisotropy = 8
    // Data maps, never colour: tagging these sRGB is the classic way to make a
    // surface look subtly wrong without being able to say why.
    return t
  }
  weaveCache = { roughnessMap: tex(rough, 9), normalMap: tex(norm, 9) }
  return weaveCache
}

/** Carbon-fibre look: dark, slightly glossy, with a real twill. */
function useMaterials() {
  return useMemo(() => {
    const weave = carbonWeave()
    const carbon = new THREE.MeshPhysicalMaterial({
      color: '#1E2832',
      roughness: 1, // the map carries the whole range
      metalness: 0.26,
      roughnessMap: weave.roughnessMap,
      normalMap: weave.normalMap,
      normalScale: new THREE.Vector2(0.45, 0.45),
      // The epoxy layer over the weave, which is what gives a carbon plate its
      // sharp secondary highlight.
      clearcoat: 0.38,
      clearcoatRoughness: 0.24,
    })
    const carbonEdge = new THREE.MeshStandardMaterial({
      color: '#4a515c',
      roughness: 0.3,
      metalness: 0.6,
    })
    const dark = new THREE.MeshStandardMaterial({ color: '#0B1319', roughness: 0.6, metalness: 0.2 })
    const motor = new THREE.MeshStandardMaterial({ color: '#273442', roughness: 0.3, metalness: 0.85 })
    const motorBell = new THREE.MeshStandardMaterial({ color: '#36495B', roughness: 0.22, metalness: 0.95 })
    const prop = new THREE.MeshStandardMaterial({
      color: '#111A21',
      roughness: 0.25,
      metalness: 0.1,
      transparent: true,
      opacity: 0.92,
      side: THREE.DoubleSide,
    })
    const pcbGreen = new THREE.MeshStandardMaterial({ color: '#15402f', roughness: 0.55, metalness: 0.25 })
    const pcbBlack = new THREE.MeshStandardMaterial({ color: '#111A21', roughness: 0.5, metalness: 0.3 })
    const nylon = new THREE.MeshStandardMaterial({ color: '#4A5E70', roughness: 0.8, metalness: 0.05 })
    const battery = new THREE.MeshStandardMaterial({ color: '#1A2630', roughness: 0.65, metalness: 0.1 })
    const yellow = new THREE.MeshStandardMaterial({
      color: C.yellow,
      roughness: 0.42,
      metalness: 0.1,
      emissive: new THREE.Color(C.yellow),
      emissiveIntensity: 0.18,
    })
    const blue = new THREE.MeshStandardMaterial({
      color: C.blue,
      roughness: 0.4,
      metalness: 0.15,
      emissive: new THREE.Color(C.blue),
      emissiveIntensity: 0.3,
    })
    const lensGlass = new THREE.MeshPhysicalMaterial({
      color: '#0B1319',
      roughness: 0.06,
      metalness: 0.1,
      clearcoat: 1,
      clearcoatRoughness: 0.03,
    })
    const red = new THREE.MeshStandardMaterial({ color: '#c0392b', roughness: 0.5, metalness: 0.2 })
    const white = new THREE.MeshStandardMaterial({ color: '#EEF2F3', roughness: 0.55, metalness: 0.05 })
    return { carbon, carbonEdge, dark, motor, motorBell, prop, pcbGreen, pcbBlack, nylon, battery, yellow, blue, lensGlass, red, white }
  }, [])
}

/** One three-bladed Diatone 4040. */
function Propeller({
  position,
  cw,
  matProp,
  matMotor,
  matBell,
  matNut,
  speedRef,
}: {
  position: [number, number, number]
  cw: boolean
  matProp: THREE.Material
  matMotor: THREE.Material
  matBell: THREE.Material
  matNut: THREE.Material
  speedRef: React.MutableRefObject<number>
}) {
  const hub = useRef<THREE.Group>(null)
  const blur = useRef<THREE.Mesh>(null)

  const bladeGeom = useMemo(() => {
    // A blade with pitch and taper, swept so it reads as a real propeller.
    const shape = new THREE.Shape()
    shape.moveTo(0.006, -0.004)
    shape.quadraticCurveTo(PROP_R * 0.45, -0.011, PROP_R * 0.92, -0.004)
    shape.quadraticCurveTo(PROP_R * 1.0, 0, PROP_R * 0.92, 0.0045)
    shape.quadraticCurveTo(PROP_R * 0.45, 0.013, 0.006, 0.004)
    shape.closePath()
    const g = new THREE.ExtrudeGeometry(shape, { depth: 0.0012, bevelEnabled: false })
    g.translate(0, 0, -0.0006)
    g.rotateX(Math.PI / 2)
    return g
  }, [])

  const diskGeom = useMemo(() => new THREE.RingGeometry(PROP_R * 0.18, PROP_R, 48), [])
  const diskMat = useMemo(
    () =>
      new THREE.MeshBasicMaterial({
        color: '#2a2f38',
        transparent: true,
        opacity: 0,
        side: THREE.DoubleSide,
        depthWrite: false,
      }),
    [],
  )

  useFrame((_, dt) => {
    const s = speedRef.current
    if (hub.current) hub.current.rotation.y += (cw ? -1 : 1) * s * Math.min(dt, 0.05)
    // Past a few hundred rad/s a real prop is a disc, not three blades.
    const t = Math.min(1, Math.max(0, (s - 60) / 170))
    diskMat.opacity = 0.3 * t
    if (blur.current) blur.current.visible = t > 0.01
    if (hub.current) hub.current.children.forEach((c) => ((c as THREE.Mesh).visible = t < 0.98))
  })

  return (
    <group position={position}>
      {/* motor can */}
      <mesh castShadow material={matMotor} position={[0, 0.009, 0]}>
        <cylinderGeometry args={[0.0138, 0.0138, 0.018, 20]} />
      </mesh>
      <mesh castShadow material={matBell} position={[0, 0.0195, 0]}>
        <cylinderGeometry args={[0.0142, 0.0138, 0.004, 20]} />
      </mesh>
      {/* top nut: black for CCW, red for CW, as the kit ships them */}
      <mesh material={matNut} position={[0, 0.0235, 0]}>
        <cylinderGeometry args={[0.0046, 0.005, 0.004, 6]} />
      </mesh>
      <group ref={hub} position={[0, 0.0265, 0]}>
        {[0, 1, 2].map((i) => (
          <group key={i} rotation={[0, (i * Math.PI * 2) / 3, 0]}>
            <mesh
              geometry={bladeGeom}
              material={matProp}
              castShadow
              rotation={[0, 0, cw ? 0.26 : -0.26]}
            />
          </group>
        ))}
      </group>
      <mesh ref={blur} geometry={diskGeom} material={diskMat} position={[0, 0.0268, 0]} rotation={[-Math.PI / 2, 0, 0]} />
    </group>
  )
}

/** A VL53L1X breakout: small black PCB with the module on it. */
function ToF({
  position,
  rotation,
  mats,
  active,
}: {
  position: [number, number, number]
  rotation?: [number, number, number]
  mats: ReturnType<typeof useMaterials>
  active?: boolean
}) {
  return (
    <group position={position} rotation={rotation}>
      <mesh material={mats.pcbBlack} castShadow>
        <boxGeometry args={[0.013, 0.021, 0.0016]} />
      </mesh>
      <mesh material={active ? mats.blue : mats.dark} position={[0, 0, 0.0017]}>
        <boxGeometry args={[0.0048, 0.0028, 0.001]} />
      </mesh>
    </group>
  )
}

/**
 * The DD24-B CAD model. It is baked to this file's body frame (camera side
 * +Z, Y up, bottom plate at y = 0, metres), so it drops in without a
 * transform. Its four propellers are separate nodes pivoted on their hubs.
 */
function RealDrone({ speedRef }: { speedRef: React.MutableRefObject<number> }) {
  const { scene } = useGLTF(MODEL_URL)

  const model = useMemo(() => {
    const root = scene.clone(true)
    const props: Array<{ obj: THREE.Object3D; cw: boolean }> = []
    root.traverse((o) => {
      const mesh = o as THREE.Mesh
      if (mesh.isMesh) {
        mesh.castShadow = true
        mesh.receiveShadow = true
        // The CAD's triangle winding is not consistent; draw both sides.
        const mat = (mesh.material as THREE.MeshStandardMaterial).clone()
        mat.side = THREE.DoubleSide
        mesh.material = mat
      }
      if (o.name.startsWith('prop_')) props.push({ obj: o, cw: o.name.startsWith('prop_cw') })
    })
    return { root, props }
  }, [scene])

  const diskGeom = useMemo(() => new THREE.RingGeometry(REAL_PROP_R * 0.18, REAL_PROP_R, 48), [])
  const diskMat = useMemo(
    () =>
      new THREE.MeshBasicMaterial({
        color: '#2a2f38',
        transparent: true,
        opacity: 0,
        side: THREE.DoubleSide,
        depthWrite: false,
      }),
    [],
  )
  const discs = useRef<THREE.Group>(null)

  useFrame((_, dt) => {
    const s = speedRef.current
    for (const p of model.props) p.obj.rotation.y += (p.cw ? -1 : 1) * s * Math.min(dt, 0.05)
    // Past a few hundred rad/s a real prop is a disc, not three blades.
    const t = Math.min(1, Math.max(0, (s - 60) / 170))
    diskMat.opacity = 0.3 * t
    if (discs.current) discs.current.visible = t > 0.01
    for (const p of model.props) p.obj.visible = t < 0.98
  })

  return (
    <group>
      <primitive object={model.root} />
      <group ref={discs}>
        {model.props.map((p, i) => (
          <mesh
            key={i}
            geometry={diskGeom}
            material={diskMat}
            position={[p.obj.position.x, p.obj.position.y, p.obj.position.z]}
            rotation={[-Math.PI / 2, 0, 0]}
          />
        ))}
      </group>
    </group>
  )
}

export function Duckiedrone({
  speedRef,
  highlight,
}: {
  speedRef: React.MutableRefObject<number>
  /** Which labelled subsystem is lit, during the anatomy scene. */
  highlight?: string | null
}) {
  const m = useMaterials()

  if (REAL_MODEL) {
    return (
      <Suspense fallback={null}>
        <RealDrone speedRef={speedRef} />
      </Suspense>
    )
  }

  // Corner positions in an X layout; the camera looks along +Y in body space.
  const corners: Array<{ p: [number, number, number]; cw: boolean }> = useMemo(
    () => [
      { p: [ARM_SPAN * 0.707, 0, ARM_SPAN * 0.707], cw: true },
      { p: [-ARM_SPAN * 0.707, 0, ARM_SPAN * 0.707], cw: false },
      { p: [-ARM_SPAN * 0.707, 0, -ARM_SPAN * 0.707], cw: true },
      { p: [ARM_SPAN * 0.707, 0, -ARM_SPAN * 0.707], cw: false },
    ],
    [],
  )

  const glow = (key: string) =>
    highlight === key ? 0.9 : highlight ? 0.06 : 0.0

  return (
    <group>
      {/* ---- bottom plate ---- */}
      <mesh castShadow receiveShadow material={m.carbon} position={[0, 0, 0]}>
        <boxGeometry args={[PLATE, PLATE_T, PLATE]} />
      </mesh>
      {/* ---- bottom-plate edge trim, so the silhouette reads from above ---- */}
      <mesh position={[0, PLATE_T / 2 + 0.0004, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <ringGeometry args={[PLATE * 0.49, PLATE * 0.5, 4, 1, Math.PI / 4]} />
        <meshBasicMaterial color={C.g500} transparent opacity={0.5} side={THREE.DoubleSide} />
      </mesh>

      {/* ---- centre plate: the top half of the sandwich, cut back so the
               stack, the battery and the camera mount stay visible ---- */}
      <mesh castShadow receiveShadow material={m.carbon} position={[0, PLATE_GAP, 0]}>
        <boxGeometry args={[0.128, PLATE_T, 0.128]} />
      </mesh>
      {/* standoffs that carry it */}
      {[-1, 1].map((sx) =>
        [-1, 1].map((sz) => (
          <mesh key={`sp${sx}${sz}`} material={m.nylon} position={[sx * 0.055, PLATE_GAP / 2, sz * 0.055]}>
            <cylinderGeometry args={[0.0028, 0.0028, PLATE_GAP, 8]} />
          </mesh>
        )),
      )}

      {/* ---- arms out to each motor ---- */}
      {corners.map((c, i) => {
        const a = Math.atan2(c.p[0], c.p[2])
        return (
          <group key={i} rotation={[0, a, 0]}>
            <mesh castShadow material={m.carbonEdge} position={[0, 0.0045, ARM_SPAN * 0.6]}>
              <boxGeometry args={[0.016, 0.005, ARM_SPAN * 0.8]} />
            </mesh>
            {/* motor plate under the can */}
            <mesh castShadow material={m.carbon} position={[0, 0.0035, ARM_SPAN]}>
              <cylinderGeometry args={[0.019, 0.019, 0.003, 12]} />
            </mesh>
            {/* landing leg under each motor */}
            <mesh castShadow material={m.nylon} position={[0, -0.023, ARM_SPAN]}>
              <cylinderGeometry args={[0.0034, 0.0044, 0.046, 10]} />
            </mesh>
            <mesh castShadow material={m.dark} position={[0, -0.0475, ARM_SPAN]}>
              <sphereGeometry args={[0.0072, 12, 8]} />
            </mesh>
          </group>
        )
      })}

      {/* ---- propulsion ---- */}
      {corners.map((c, i) => (
        <Propeller
          key={i}
          position={[c.p[0], 0.0075, c.p[2]]}
          cw={c.cw}
          matProp={m.prop}
          matMotor={m.motor}
          matBell={m.motorBell}
          matNut={c.cw ? m.red : m.dark}
          speedRef={speedRef}
        />
      ))}

      {/* ---- flight controller stack between the plates ---- */}
      <group position={[0, 0.013, -0.012]}>
        <mesh castShadow material={m.pcbBlack}>
          <boxGeometry args={[0.038, 0.007, 0.038]} />
        </mesh>
        <mesh material={m.pcbGreen} position={[0, 0.006, 0]}>
          <boxGeometry args={[0.038, 0.005, 0.038]} />
        </mesh>
        <mesh position={[0.012, 0.0095, 0.012]}>
          <boxGeometry args={[0.005, 0.002, 0.005]} />
          <meshStandardMaterial
            color={C.blue}
            emissive={C.blue}
            emissiveIntensity={0.6 + glow('fc') * 2}
          />
        </mesh>
      </group>

      {/* ---- battery, 4S 1500 mAh, under the frame ---- */}
      <group position={[0, -0.024, -0.02]}>
        <mesh castShadow material={m.battery}>
          <boxGeometry args={[0.035, 0.033, 0.076]} />
        </mesh>
        <mesh material={m.yellow} position={[0, 0.0, 0.0385]}>
          <boxGeometry args={[0.02, 0.009, 0.003]} />
        </mesh>
        {/* velcro strap */}
        <mesh material={m.dark} position={[0, 0.001, 0.01]}>
          <boxGeometry args={[0.038, 0.036, 0.012]} />
        </mesh>
      </group>

      {/* ---- Duckiedrone HUT v1.2 + Raspberry Pi 4 on standoffs ---- */}
      <group position={[0, PLATE_GAP + 0.0095, 0.004]}>
        <mesh castShadow material={m.pcbBlack}>
          <boxGeometry args={[0.086, 0.0016, 0.058]} />
        </mesh>
        {[-1, 1].map((sx) =>
          [-1, 1].map((sz) => (
            <mesh key={`${sx}${sz}`} material={m.nylon} position={[sx * 0.038, 0.009, sz * 0.024]}>
              <cylinderGeometry args={[0.0022, 0.0022, 0.017, 8]} />
            </mesh>
          )),
        )}
        {/* Raspberry Pi 4 Model B */}
        <group position={[0, 0.019, 0]}>
          <mesh castShadow material={m.pcbGreen}>
            <boxGeometry args={[0.085, 0.0016, 0.056]} />
          </mesh>
          {/* SoC + ethernet/usb blocks, enough to read as a Pi */}
          <mesh material={m.dark} position={[-0.004, 0.0035, 0.002]}>
            <boxGeometry args={[0.015, 0.0045, 0.015]} />
          </mesh>
          <mesh material={m.motor} position={[0.03, 0.0055, -0.016]}>
            <boxGeometry args={[0.021, 0.009, 0.016]} />
          </mesh>
          <mesh material={m.motor} position={[0.03, 0.0055, 0.014]}>
            <boxGeometry args={[0.021, 0.009, 0.016]} />
          </mesh>
          <mesh position={[-0.034, 0.0032, 0.022]}>
            <boxGeometry args={[0.004, 0.0015, 0.004]} />
            <meshStandardMaterial
              color={C.blue}
              emissive={new THREE.Color(C.blue)}
              emissiveIntensity={1.2 + glow('compute') * 2}
            />
          </mesh>
        </group>
      </group>

      {/* ---- camera mount on the bottom plate, tilted to 60 degrees ---- */}
      <group position={[0, -0.004, PLATE / 2 - 0.012]}>
        <mesh castShadow material={m.white} position={[0, -0.012, 0]}>
          <boxGeometry args={[0.03, 0.03, 0.006]} />
        </mesh>
        <group position={[0, -0.02, 0.008]} rotation={[-0.524, 0, 0]}>
          {/* 60 deg from vertical, i.e. 30 deg nose-down from level */}
          <mesh castShadow material={m.pcbGreen} rotation={[Math.PI / 2, 0, 0]}>
            <boxGeometry args={[0.025, 0.024, 0.0014]} />
          </mesh>
          <mesh material={m.dark} position={[0, 0, 0.004]} rotation={[Math.PI / 2, 0, 0]}>
            <cylinderGeometry args={[0.0075, 0.0075, 0.007, 16]} />
          </mesh>
          {/* fisheye lens */}
          <mesh material={m.lensGlass} position={[0, 0, 0.0085]}>
            <sphereGeometry args={[0.0062, 20, 14, 0, Math.PI * 2, 0, Math.PI / 2]} />
          </mesh>
          <mesh position={[0, 0, 0.0088]}>
            <circleGeometry args={[0.0036, 20]} />
            <meshStandardMaterial
              color="#0B1319"
              emissive={C.yellow}
              emissiveIntensity={0.25 + glow('camera') * 2.2}
            />
          </mesh>
        </group>
      </group>

      {/* ---- VL53L1X time-of-flight modules ---- */}
      {/* down, the one the altitude estimate uses */}
      <ToF position={[0.03, -0.004, -0.02]} rotation={[Math.PI / 2, 0, 0]} mats={m} active={highlight === 'tof'} />
      {/* front, on the camera mount */}
      <ToF position={[0.026, -0.012, PLATE / 2 - 0.009]} mats={m} active={highlight === 'tof'} />
      {/* sides, on vertical supports */}
      {[-1, 1].map((s) => (
        <group key={s} position={[s * (PLATE / 2 - 0.006), 0.016, -0.03]}>
          <mesh material={m.nylon}>
            <boxGeometry args={[0.003, 0.03, 0.01]} />
          </mesh>
          <ToF position={[s * 0.003, 0.006, 0]} rotation={[0, (s * Math.PI) / 2, 0]} mats={m} active={highlight === 'tof'} />
        </group>
      ))}

      {/* ---- status LED strip, reads as the armed state ---- */}
      <mesh position={[0, PLATE_T / 2 + 0.002, -PLATE * 0.4]}>
        <boxGeometry args={[0.032, 0.0022, 0.0035]} />
        <meshStandardMaterial
          color={C.yellow}
          emissive={C.yellow}
          emissiveIntensity={0.9}
          toneMapped={false}
        />
      </mesh>

      {/* orientation marker so the nose is readable from any angle */}
      <mesh position={[0, PLATE_T / 2 + 0.001, PLATE * 0.36]} rotation={[-Math.PI / 2, 0, 0]}>
        <circleGeometry args={[0.016, 3]} />
        <meshStandardMaterial color={C.yellow} emissive={C.yellow} emissiveIntensity={0.7} />
      </mesh>
    </group>
  )
}