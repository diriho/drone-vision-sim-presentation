/**
 * The three props the tag_sandbox map puts in front of the drone.
 *
 *   duckie      (0.16, 0.38)  COCO 32 sports_ball, must read yellow
 *   stop sign   (-0.42, 0.90) COCO 11 stop_sign,   must read red
 *   duckiebot   (0.0,  1.15)  blue, deliberately not a flight target
 *
 * World axes here are three.js: x right, y up, z toward the viewer. The map's
 * (x, y) becomes (x, -y) in z so that the map's +Y, the drone's spawn
 * heading, points away from the default camera.
 */

import { useMemo } from 'react'
import * as THREE from 'three'
import { C } from '../ui/theme'
import { DUCKIE, DUCKIEBOT, STOP_SIGN } from '../show/flightPlan'

/** Map coordinates to three.js world. */
export const toWorld = (x: number, y: number, z = 0): [number, number, number] => [x, z, -y]

function Duckie() {
  const body = useMemo(
    () =>
      new THREE.MeshStandardMaterial({
        color: C.yellow,
        roughness: 0.38,
        metalness: 0.02,
      }),
    [],
  )
  const beak = useMemo(() => new THREE.MeshStandardMaterial({ color: '#E8700A', roughness: 0.45 }), [])
  const eye = useMemo(() => new THREE.MeshStandardMaterial({ color: '#0B1319', roughness: 0.3 }), [])
  return (
    <group position={toWorld(DUCKIE.x, DUCKIE.y, 0)} rotation={[0, -0.5, 0]}>
      {/* body */}
      <mesh castShadow material={body} position={[0, 0.032, 0]} scale={[1, 0.82, 1.18]}>
        <sphereGeometry args={[0.033, 24, 18]} />
      </mesh>
      {/* head */}
      <mesh castShadow material={body} position={[0, 0.066, 0.016]}>
        <sphereGeometry args={[0.021, 20, 16]} />
      </mesh>
      {/* beak */}
      <mesh castShadow material={beak} position={[0, 0.063, 0.036]} rotation={[Math.PI / 2, 0, 0]}>
        <coneGeometry args={[0.009, 0.018, 12]} />
      </mesh>
      {[-1, 1].map((s) => (
        <mesh key={s} material={eye} position={[s * 0.009, 0.072, 0.03]}>
          <sphereGeometry args={[0.003, 8, 6]} />
        </mesh>
      ))}
      {/* tail */}
      <mesh castShadow material={body} position={[0, 0.045, -0.034]} rotation={[0.6, 0, 0]}>
        <coneGeometry args={[0.013, 0.026, 10]} />
      </mesh>
    </group>
  )
}

function StopSign() {
  const red = useMemo(
    () => new THREE.MeshStandardMaterial({ color: '#C0211B', roughness: 0.42, metalness: 0.05 }),
    [],
  )
  const whiteM = useMemo(() => new THREE.MeshStandardMaterial({ color: '#EEF2F3', roughness: 0.5 }), [])
  const post = useMemo(() => new THREE.MeshStandardMaterial({ color: '#91A2AD', roughness: 0.5, metalness: 0.6 }), [])

  // The word STOP, drawn into a texture for the face.
  const faceTex = useMemo(() => {
    const S = 256
    const cv = document.createElement('canvas')
    cv.width = cv.height = S
    const g = cv.getContext('2d')!
    g.fillStyle = '#C0211B'
    g.fillRect(0, 0, S, S)
    g.strokeStyle = '#EEF2F3'
    g.lineWidth = 10
    g.beginPath()
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2 + Math.PI / 8
      const r = S * 0.42
      const x = S / 2 + Math.cos(a) * r
      const y = S / 2 + Math.sin(a) * r
      i ? g.lineTo(x, y) : g.moveTo(x, y)
    }
    g.closePath()
    g.stroke()
    g.fillStyle = '#EEF2F3'
    g.font = 'bold 74px Helvetica, Arial, sans-serif'
    g.textAlign = 'center'
    g.textBaseline = 'middle'
    g.fillText('STOP', S / 2, S / 2 + 4)
    const t = new THREE.CanvasTexture(cv)
    t.colorSpace = THREE.SRGBColorSpace
    t.anisotropy = 8
    return t
  }, [])

  const R = 0.062
  // An octagon extruded along +Z: the face normals come out right without
  // stacking rotations, so the plate and the printed face cannot disagree.
  const plate = useMemo(() => {
    const shape = new THREE.Shape()
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2 + Math.PI / 8
      const x = Math.cos(a) * R
      const y = Math.sin(a) * R
      i ? shape.lineTo(x, y) : shape.moveTo(x, y)
    }
    shape.closePath()
    const g = new THREE.ExtrudeGeometry(shape, { depth: 0.006, bevelEnabled: false })
    g.translate(0, 0, -0.003)
    return g
  }, [])

  const faceGeom = useMemo(() => new THREE.CircleGeometry(R * 0.995, 8, Math.PI / 8), [])

  return (
    <group position={toWorld(STOP_SIGN.x, STOP_SIGN.y, 0)} rotation={[0, Math.PI, 0]}>
      <mesh castShadow material={post} position={[0, 0.085, 0]}>
        <cylinderGeometry args={[0.006, 0.006, 0.17, 12]} />
      </mesh>
      <group position={[0, 0.195, 0]}>
        <mesh castShadow geometry={plate} material={red} />
        {[1, -1].map((side) => (
          <mesh key={side} geometry={faceGeom} position={[0, 0, side * 0.0032]} rotation={[0, side > 0 ? 0 : Math.PI, 0]}>
            <meshStandardMaterial map={faceTex} roughness={0.45} />
          </mesh>
        ))}
      </group>
      <mesh material={whiteM} position={[0, 0.004, 0]}>
        <cylinderGeometry args={[0.028, 0.032, 0.008, 16]} />
      </mesh>
    </group>
  )
}

/** The blue Duckiebot: present in the map, deliberately not a target. */
function Duckiebot() {
  const blue = useMemo(
    () => new THREE.MeshStandardMaterial({ color: '#7FA7C4', roughness: 0.45, metalness: 0.1 }),
    [],
  )
  const dark = useMemo(() => new THREE.MeshStandardMaterial({ color: '#111A21', roughness: 0.6 }), [])
  const plate = useMemo(() => new THREE.MeshStandardMaterial({ color: '#EEF2F3', roughness: 0.6 }), [])
  return (
    <group position={toWorld(DUCKIEBOT.x, DUCKIEBOT.y, 0)} rotation={[0, Math.PI, 0]}>
      <mesh castShadow material={blue} position={[0, 0.038, 0]}>
        <boxGeometry args={[0.09, 0.045, 0.12]} />
      </mesh>
      <mesh castShadow material={plate} position={[0, 0.064, -0.01]}>
        <boxGeometry args={[0.085, 0.008, 0.1]} />
      </mesh>
      <mesh castShadow material={dark} position={[0, 0.058, 0.055]}>
        <boxGeometry args={[0.02, 0.016, 0.014]} />
      </mesh>
      {[-1, 1].map((s) => (
        <mesh key={s} castShadow material={dark} position={[s * 0.048, 0.026, 0.028]} rotation={[0, 0, Math.PI / 2]}>
          <cylinderGeometry args={[0.026, 0.026, 0.012, 16]} />
        </mesh>
      ))}
      <mesh castShadow material={dark} position={[0, 0.014, -0.045]}>
        <sphereGeometry args={[0.013, 12, 10]} />
      </mesh>
    </group>
  )
}

export function Props3D() {
  return (
    <group>
      <Duckie />
      <StopSign />
      <Duckiebot />
    </group>
  )
}

export { Duckie, StopSign, Duckiebot }
