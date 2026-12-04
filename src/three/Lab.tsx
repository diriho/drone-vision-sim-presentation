/**
 * The indoor test space: a netted flight cage over a marked floor, which is
 * how a Duckiedrone is flown indoors. The ground carpet carries the
 * AprilTag-style pattern the tag_sandbox map uses for the floor.
 */

import { useMemo } from 'react'
import * as THREE from 'three'
import { C } from '../ui/theme'

const ROOM = 6.0
const CAGE_H = 2.6

/** A procedural tag carpet, drawn once into a canvas texture. */
function useFloorTexture() {
  return useMemo(() => {
    const S = 1024
    const cv = document.createElement('canvas')
    cv.width = cv.height = S
    const g = cv.getContext('2d')!
    g.fillStyle = '#f2f3f5'
    g.fillRect(0, 0, S, S)

    // faint grid
    g.strokeStyle = '#dfe2e6'
    g.lineWidth = 2
    const cells = 12
    for (let i = 0; i <= cells; i++) {
      const p = (i * S) / cells
      g.beginPath()
      g.moveTo(p, 0)
      g.lineTo(p, S)
      g.stroke()
      g.beginPath()
      g.moveTo(0, p)
      g.lineTo(S, p)
      g.stroke()
    }

    // tag carpet: a deterministic pseudo-tag in every other cell
    const tag = (cx: number, cy: number, size: number, seed: number) => {
      const n = 6
      const u = size / n
      g.fillStyle = '#9aa0a9'
      g.fillRect(cx - size / 2, cy - size / 2, size, size)
      g.fillStyle = '#eceef1'
      for (let r = 0; r < n - 2; r++) {
        for (let c = 0; c < n - 2; c++) {
          const h = Math.sin((r * 12.9898 + c * 78.233 + seed * 3.17) * 43758.5453)
          if (h - Math.floor(h) > 0.52) {
            g.fillRect(cx - size / 2 + (c + 1) * u, cy - size / 2 + (r + 1) * u, u, u)
          }
        }
      }
    }
    let seed = 0
    for (let r = 0; r < cells; r++) {
      for (let c = 0; c < cells; c++) {
        if ((r + c) % 2) continue
        const s = S / cells
        tag(c * s + s / 2, r * s + s / 2, s * 0.3, seed++)
      }
    }

    const tex = new THREE.CanvasTexture(cv)
    tex.wrapS = tex.wrapT = THREE.RepeatWrapping
    tex.anisotropy = 8
    tex.colorSpace = THREE.SRGBColorSpace
    return tex
  }, [])
}

/** Netting as a cheap line grid rather than transparent geometry. */
function Net() {
  const geo = useMemo(() => {
    const pts: number[] = []
    const h = ROOM / 2
    const step = 0.25
    const push = (a: THREE.Vector3, b: THREE.Vector3) => pts.push(a.x, a.y, a.z, b.x, b.y, b.z)
    const walls: Array<[number, number, number, number]> = [
      [-h, -h, h, -h],
      [h, -h, h, h],
      [h, h, -h, h],
      [-h, h, -h, -h],
    ]
    for (const [x1, z1, x2, z2] of walls) {
      const len = Math.hypot(x2 - x1, z2 - z1)
      const n = Math.round(len / step)
      for (let i = 0; i <= n; i++) {
        const t = i / n
        const x = x1 + (x2 - x1) * t
        const z = z1 + (z2 - z1) * t
        push(new THREE.Vector3(x, 0, z), new THREE.Vector3(x, CAGE_H, z))
      }
      for (let j = 0; j <= Math.round(CAGE_H / step); j++) {
        const y = j * step
        push(new THREE.Vector3(x1, y, z1), new THREE.Vector3(x2, y, z2))
      }
    }
    const g = new THREE.BufferGeometry()
    g.setAttribute('position', new THREE.Float32BufferAttribute(pts, 3))
    return g
  }, [])

  return (
    <lineSegments geometry={geo}>
      <lineBasicMaterial color={C.g400} transparent opacity={0.16} />
    </lineSegments>
  )
}

/** The frame the net hangs from. */
function CageFrame() {
  const h = ROOM / 2
  const posts: [number, number][] = [
    [-h, -h],
    [h, -h],
    [h, h],
    [-h, h],
  ]
  return (
    <group>
      {posts.map(([x, z], i) => (
        <mesh key={i} position={[x, CAGE_H / 2, z]} castShadow>
          <boxGeometry args={[0.035, CAGE_H, 0.035]} />
          <meshStandardMaterial color={C.g500} roughness={0.5} metalness={0.5} />
        </mesh>
      ))}
      {posts.map(([x, z], i) => {
        const [x2, z2] = posts[(i + 1) % 4]
        const mx = (x + x2) / 2
        const mz = (z + z2) / 2
        const len = Math.hypot(x2 - x, z2 - z)
        const ang = Math.atan2(x2 - x, z2 - z)
        return (
          <mesh key={`b${i}`} position={[mx, CAGE_H, mz]} rotation={[0, ang, 0]} castShadow>
            <boxGeometry args={[0.03, 0.03, len]} />
            <meshStandardMaterial color={C.g500} roughness={0.5} metalness={0.5} />
          </mesh>
        )
      })}
    </group>
  )
}

export function Lab() {
  const floorTex = useFloorTexture()

  return (
    <group>
      {/* floor */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} receiveShadow position={[0, 0, 0]}>
        <planeGeometry args={[ROOM, ROOM]} />
        <meshStandardMaterial map={floorTex} roughness={0.92} metalness={0.0} />
      </mesh>
      {/* a wider pale ground so the room does not end in a hard edge */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.002, 0]} receiveShadow>
        <planeGeometry args={[40, 40]} />
        <meshStandardMaterial color="#e9ebee" roughness={1} />
      </mesh>

      {/* spawn pad: where the drone starts, marked like a real test pad */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.001, 0]}>
        <ringGeometry args={[0.2, 0.215, 64]} />
        <meshBasicMaterial color={C.blue} transparent opacity={0.3} />
      </mesh>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.001, 0]}>
        <ringGeometry args={[0.3, 0.305, 64]} />
        <meshBasicMaterial color={C.blue} transparent opacity={0.13} />
      </mesh>

      {/* A ceiling, so the onboard camera looks into a room rather than a void
          whenever the nose comes up above the horizon. */}
      <mesh rotation={[Math.PI / 2, 0, 0]} position={[0, 3.1, 0]}>
        <planeGeometry args={[14, 14]} />
        <meshStandardMaterial color="#f7f8fa" roughness={1} side={THREE.FrontSide} />
      </mesh>
      {/* far walls, kept pale so they read as depth rather than as objects */}
      {([[0, -7], [0, 7], [-7, 0], [7, 0]] as Array<[number, number]>).map(([x, z], i) => (
        <mesh key={i} position={[x, 1.5, z]} rotation={[0, x !== 0 ? Math.PI / 2 : 0, 0]}>
          <planeGeometry args={[14, 3.2]} />
          <meshStandardMaterial color="#eceef1" roughness={1} side={THREE.DoubleSide} />
        </mesh>
      ))}

      <CageFrame />
      <Net />
    </group>
  )
}

export const ROOM_SIZE = ROOM
