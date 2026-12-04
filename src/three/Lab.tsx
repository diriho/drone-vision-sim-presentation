/**
 * The indoor test space: a netted flight cage standing on sealed concrete in a
 * block-walled lab bay, which is how a Duckiedrone is actually flown indoors.
 *
 * Everything here is procedural and static. The show now holds on a scene's
 * final frame for as long as the presenter talks, so the room is stared at
 * close up, motionless, for minutes at a time - all the movement comes from the
 * drone's hover wander and the camera's float. That changes the brief from
 * "suggest a room" to "withstand being looked at", which is why the detail
 * budget goes into the floor's roughness variation, the extrusion profile and
 * the troffers rather than into more objects.
 *
 * Constraints the geometry here is built around:
 *   - the drone spawns at the origin, climbs to 0.6 m and flies ~0.76 m toward
 *     bearing 115 deg, so the floor within 1.8 m of the origin carries markings
 *     but never an object
 *   - the cinematic camera orbits the origin at r = 1.0..2.3 m and y = 0.25..1.2
 *     m, i.e. from inside the cage, so the cage reads from the inside out
 *   - the drone's own camera renders the same scene at 0.6 m with a 100 deg
 *     field of view tilted 43 deg down, so the floor and the lower walls are on
 *     camera constantly and there must never be a void in frame
 *   - nothing beyond 1.8 m may stand taller than 1.0 m except the cage, the
 *     net, the walls, the ceiling and the one wall-mounted whiteboard, because
 *     a vertical object behind the drone destroys its silhouette
 *
 * Palette: sea-glass whites, slate structure, warm stone surfaces, coastal
 * yellow safety tape and the ocean-blue spawn pad.
 */

import { useLayoutEffect, useMemo, useRef } from 'react'
import * as THREE from 'three'
import { C } from '../ui/theme'
import {
  BLOCK_TILE,
  NET_TILE_M,
  TAPE_TILE_M,
  getAluminium,
  getBenchTop,
  getBlockWall,
  getCaseShell,
  getCeilingTile,
  getConcrete,
  getDiffuser,
  getHazardTape,
  getNet,
  getScreen,
  getScuffBand,
  getSpawnPad,
  getTagMat,
  seededRandom,
} from './labTextures'

// --- room and cage ---------------------------------------------------------

const ROOM_W = 7.2 // x
const ROOM_D = 6.0 // z
const CAGE_HX = 2.75
const CAGE_HZ = 2.55
const CAGE_H = 2.45
const EXT = 0.04 // 40 mm aluminium extrusion

/** The cage's inner span in metres (x; the cage is 5.5 x 5.1). */
export const ROOM_SIZE = CAGE_HX * 2

/** Height of the suspended ceiling - the underside of the acoustic tiles. */
export const CEILING_H = 3.15

/**
 * World positions of the six recessed LED troffers, so the lighting rig in
 * Stage.tsx can put its Lightformer panels exactly where the fixtures are.
 * Each is a 1.2 x 0.6 m fixture dropped into two cells of the 0.6 m tile grid;
 * y is the diffuser face, not the housing.
 */
export const CEILING_LIGHTS: Array<[number, number, number]> = [
  [-2.4, 3.13, -1.5],
  [0, 3.13, -1.5],
  [2.4, 3.13, -1.5],
  [-2.4, 3.13, 1.5],
  [0, 3.13, 1.5],
  [2.4, 3.13, 1.5],
]

// --- small geometry utilities ---------------------------------------------

type V3 = [number, number, number]

interface Quad {
  /** Corners, counter-clockwise seen from the side that should face the room. */
  a: V3
  b: V3
  c: V3
  d: V3
  /** (u0, v0, u1, v1); a -> (u0,v0), b -> (u1,v0), c -> (u1,v1), d -> (u0,v1). */
  uv: [number, number, number, number]
}

/**
 * Merges a list of world-space quads into one geometry. The walls, the net
 * panels, the tape runs and the tag faces are all authored this way so that a
 * whole run costs a single draw call and so that UVs can be written directly in
 * metres - which is the only sane way to keep a tiling block or net texture at
 * one scale across surfaces of different sizes.
 */
function quadsGeometry(quads: Quad[]): THREE.BufferGeometry {
  const pos = new Float32Array(quads.length * 12)
  const nor = new Float32Array(quads.length * 12)
  const uvs = new Float32Array(quads.length * 8)
  const idx: number[] = []
  quads.forEach((q, k) => {
    const [ax, ay, az] = q.a
    const [bx, by, bz] = q.b
    const [dx, dy, dz] = q.d
    const e1x = bx - ax, e1y = by - ay, e1z = bz - az
    const e2x = dx - ax, e2y = dy - ay, e2z = dz - az
    let nx = e1y * e2z - e1z * e2y
    let ny = e1z * e2x - e1x * e2z
    let nz = e1x * e2y - e1y * e2x
    const len = Math.hypot(nx, ny, nz) || 1
    nx /= len; ny /= len; nz /= len

    const p = k * 12
    const corners = [q.a, q.b, q.c, q.d]
    for (let i = 0; i < 4; i++) {
      pos[p + i * 3] = corners[i][0]
      pos[p + i * 3 + 1] = corners[i][1]
      pos[p + i * 3 + 2] = corners[i][2]
      nor[p + i * 3] = nx
      nor[p + i * 3 + 1] = ny
      nor[p + i * 3 + 2] = nz
    }
    const [u0, v0, u1, v1] = q.uv
    const t = k * 8
    uvs[t] = u0; uvs[t + 1] = v0
    uvs[t + 2] = u1; uvs[t + 3] = v0
    uvs[t + 4] = u1; uvs[t + 5] = v1
    uvs[t + 6] = u0; uvs[t + 7] = v1

    const o = k * 4
    idx.push(o, o + 1, o + 2, o, o + 2, o + 3)
  })
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3))
  g.setAttribute('normal', new THREE.BufferAttribute(nor, 3))
  g.setAttribute('uv', new THREE.BufferAttribute(uvs, 2))
  g.setIndex(idx)
  g.computeBoundingSphere()
  return g
}

const AXIS_X = new THREE.Vector3(1, 0, 0)
const AXIS_Y = new THREE.Vector3(0, 1, 0)

/** Position + Y-rotation + scale, for instance matrices. */
function place(p: V3, ry = 0, s: V3 = [1, 1, 1]): THREE.Matrix4 {
  return new THREE.Matrix4().compose(
    new THREE.Vector3(p[0], p[1], p[2]),
    new THREE.Quaternion().setFromEuler(new THREE.Euler(0, ry, 0)),
    new THREE.Vector3(s[0], s[1], s[2]),
  )
}

/**
 * A unit-length beam, stretched and oriented to run from a to b. The extrusion
 * profile is four-fold symmetric, so the roll about the beam axis that
 * setFromUnitVectors picks arbitrarily does not matter.
 */
function beam(a: V3, b: V3): THREE.Matrix4 {
  const from = new THREE.Vector3(a[0], a[1], a[2])
  const dir = new THREE.Vector3(b[0] - a[0], b[1] - a[1], b[2] - a[2])
  const len = dir.length()
  const q = new THREE.Quaternion().setFromUnitVectors(AXIS_X, dir.clone().divideScalar(len))
  return new THREE.Matrix4().compose(
    from.addScaledVector(dir, 0.5),
    q,
    new THREE.Vector3(len, 1, 1),
  )
}

/** A part whose own axis is +Y, aimed along `n`. */
function aimed(p: V3, n: V3, s: V3 = [1, 1, 1]): THREE.Matrix4 {
  const q = new THREE.Quaternion().setFromUnitVectors(
    AXIS_Y,
    new THREE.Vector3(n[0], n[1], n[2]).normalize(),
  )
  return new THREE.Matrix4().compose(
    new THREE.Vector3(p[0], p[1], p[2]),
    q,
    new THREE.Vector3(s[0], s[1], s[2]),
  )
}

/**
 * One InstancedMesh with its matrices written once. Nothing in the room moves,
 * so the matrices are set in a layout effect and never touched again.
 */
function Instanced({
  geometry,
  material,
  matrices,
  castShadow = false,
  receiveShadow = false,
  renderOrder = 0,
}: {
  geometry: THREE.BufferGeometry
  material: THREE.Material
  matrices: THREE.Matrix4[]
  castShadow?: boolean
  receiveShadow?: boolean
  renderOrder?: number
}) {
  const ref = useRef<THREE.InstancedMesh>(null)
  useLayoutEffect(() => {
    const m = ref.current
    if (!m) return
    for (let i = 0; i < matrices.length; i++) m.setMatrixAt(i, matrices[i])
    m.instanceMatrix.needsUpdate = true
    m.computeBoundingSphere()
  }, [matrices])
  return (
    <instancedMesh
      ref={ref}
      args={[geometry, material, matrices.length]}
      castShadow={castShadow}
      receiveShadow={receiveShadow}
      renderOrder={renderOrder}
    />
  )
}

const BOX = new THREE.BoxGeometry(1, 1, 1)

// --- floor ----------------------------------------------------------------

function Floor() {
  const mats = useMemo(() => {
    // Physical rather than Standard here: the clearcoat is the floor sealer, and
    // it is what makes the troffers streak across the concrete instead of
    // merely brightening it. On a held frame that streak is most of the realism.
    const slab = new THREE.MeshPhysicalMaterial({
      ...getConcrete(),
      color: '#ffffff',
      roughness: 1, // the map carries the whole 0.26..0.5 spread
      metalness: 0,
      clearcoat: 0.3,
      clearcoatRoughness: 0.42,
      normalScale: new THREE.Vector2(0.55, 0.55),
    })
    // A wider, flatter ground underneath, so that if a camera ever clears a
    // wall the room does not end in a hard edge against the clear colour.
    const ground = new THREE.MeshStandardMaterial({ color: '#3B2A22', roughness: 0.96, metalness: 0 })
    return { slab, ground }
  }, [])

  return (
    <>
      <mesh rotation={[-Math.PI / 2, 0, 0]} receiveShadow material={mats.slab}>
        <planeGeometry args={[ROOM_W, ROOM_D]} />
      </mesh>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.014, 0]} material={mats.ground}>
        <planeGeometry args={[26, 26]} />
      </mesh>
    </>
  )
}

// --- AprilTag mats --------------------------------------------------------

const MAT_SIZE = 0.9
const MAT_T = 0.006
const MAT_PITCH = 1.12
const MAT_OFF: [number, number] = [0.06, -0.1]
const TAG_CELLS = 4

/**
 * Twelve mats on a 4 x 4 lattice with the inner 2 x 2 left out. The bare square
 * in the middle is deliberate: the drone, the duckie, the stop sign and the
 * Duckiebot all sit on the concrete at heights of a few millimetres, and a 6 mm
 * mat under them would swallow their feet. It also reads correctly - a cage with
 * a tag carpet laid around a bare launch pad is exactly how one gets used.
 */
function matLayout() {
  const r = seededRandom(3301)
  const out: Array<{ x: number; z: number; yaw: number; cell: number }> = []
  for (let i = 0; i < 4; i++) {
    for (let j = 0; j < 4; j++) {
      if (i >= 1 && i <= 2 && j >= 1 && j <= 2) continue
      out.push({
        // a few millimetres of placement slop: nobody lays mats on a grid
        x: MAT_OFF[0] + (i - 1.5) * MAT_PITCH + (r() - 0.5) * 0.018,
        z: MAT_OFF[1] + (j - 1.5) * MAT_PITCH + (r() - 0.5) * 0.018,
        yaw: (r() - 0.5) * 0.05,
        cell: i * 4 + j,
      })
    }
  }
  return out
}

function TagMats() {
  const built = useMemo(() => {
    const layout = matLayout()

    // A bevelled slab: the bevel is 4 mm of rubber that catches the ceiling
    // light along every mat edge, which is what stops the array reading as
    // decals painted on the floor.
    const half = MAT_SIZE / 2 - 0.004
    const shape = new THREE.Shape()
    shape.moveTo(-half, -half)
    shape.lineTo(half, -half)
    shape.lineTo(half, half)
    shape.lineTo(-half, half)
    shape.closePath()
    const body = new THREE.ExtrudeGeometry(shape, {
      depth: MAT_T - 0.002,
      bevelEnabled: true,
      bevelSize: 0.004,
      bevelThickness: 0.001,
      bevelSegments: 2,
      steps: 1,
      curveSegments: 1,
    })
    body.rotateX(-Math.PI / 2)
    body.translate(0, 0.001, 0)

    // The printed faces, one quad each, all indexing into one 4 x 4 tag atlas:
    // twelve different tags for one texture and one draw call.
    const fh = MAT_SIZE * 0.43
    const eps = 0.5 / 1024 // half a texel, so mip filtering cannot pull a neighbour in
    const quads: Quad[] = layout.map((m) => {
      const c = Math.cos(m.yaw)
      const s = Math.sin(m.yaw)
      const rot = (px: number, pz: number): V3 => [
        m.x + px * c - pz * s,
        MAT_T + 0.0004,
        m.z + px * s + pz * c,
      ]
      const cx = m.cell % TAG_CELLS
      const cy = Math.floor(m.cell / TAG_CELLS)
      return {
        a: rot(-fh, fh),
        b: rot(fh, fh),
        c: rot(fh, -fh),
        d: rot(-fh, -fh),
        uv: [
          cx / TAG_CELLS + eps,
          cy / TAG_CELLS + eps,
          (cx + 1) / TAG_CELLS - eps,
          (cy + 1) / TAG_CELLS - eps,
        ],
      }
    })

    const rubber = new THREE.MeshStandardMaterial({ color: '#43474f', roughness: 0.88, metalness: 0 })
    const print = new THREE.MeshStandardMaterial({
      ...getTagMat(),
      color: '#ffffff',
      roughness: 1,
      metalness: 0,
    })
    return {
      body,
      faces: quadsGeometry(quads),
      rubber,
      print,
      matrices: layout.map((m) => place([m.x, 0, m.z], m.yaw)),
    }
  }, [])

  return (
    <>
      <Instanced geometry={built.body} material={built.rubber} matrices={built.matrices} receiveShadow />
      <mesh geometry={built.faces} material={built.print} receiveShadow />
    </>
  )
}

// --- painted floor graphics ----------------------------------------------

const TAPE_X = 2.55
const TAPE_Z = 2.35
const TAPE_W = 0.075

/**
 * The spawn pad and the hazard perimeter, both painted on the slab as decal
 * quads lifted a couple of millimetres and biased in the depth buffer. A hair
 * of height plus polygonOffset is more robust than either alone: the offset
 * handles the grazing angles the drone's own camera looks at the floor from,
 * and the lift handles the mats.
 */
function FloorGraphics() {
  const built = useMemo(() => {
    const pad = new THREE.MeshStandardMaterial({
      ...getSpawnPad(),
      color: '#ffffff',
      roughness: 1,
      metalness: 0,
      transparent: true,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -2,
    })

    const r = seededRandom(6101)
    const quads: Quad[] = []
    const strip = (x1: number, z1: number, x2: number, z2: number) => {
      const dx = x2 - x1
      const dz = z2 - z1
      const len = Math.hypot(dx, dz)
      // Perpendicular in the floor plane, signed so that a -> b -> c -> d winds
      // counter-clockwise seen from above and the quad normal comes out +Y.
      const px = (dz / len) * (TAPE_W / 2)
      const pz = (-dx / len) * (TAPE_W / 2)
      const y = 0.0026
      quads.push({
        a: [x1 - px, y, z1 - pz],
        b: [x2 - px, y, z2 - pz],
        c: [x2 + px, y, z2 + pz],
        d: [x1 + px, y, z1 + pz],
        uv: [0, 0, len / TAPE_TILE_M, 1],
      })
    }
    // Four runs that stop short of the corners by a varying amount: tape laid by
    // hand never closes a corner neatly, and the gaps give the "peeling" read
    // without needing torn geometry.
    const gap = () => 0.05 + r() * 0.1
    strip(-TAPE_X + gap(), -TAPE_Z, TAPE_X - gap(), -TAPE_Z)
    strip(-TAPE_X + gap(), TAPE_Z, TAPE_X - gap(), TAPE_Z)
    strip(-TAPE_X, -TAPE_Z + gap(), -TAPE_X, TAPE_Z - gap())
    strip(TAPE_X, -TAPE_Z + gap(), TAPE_X, TAPE_Z - gap())

    const tape = new THREE.MeshStandardMaterial({
      ...getHazardTape(),
      color: '#ffffff',
      roughness: 1,
      metalness: 0,
      transparent: true,
      alphaTest: 0.35,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -2,
    })
    return { pad, tape, tapeGeo: quadsGeometry(quads) }
  }, [])

  return (
    <>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.0032, 0]} material={built.pad} renderOrder={1}>
        <planeGeometry args={[0.98, 0.98]} />
      </mesh>
      <mesh geometry={built.tapeGeo} material={built.tape} renderOrder={1} />
    </>
  )
}

// --- cage frame -----------------------------------------------------------

/**
 * A rough 40 mm T-slot profile: a square section with a slot cut into each
 * face. The slots are the whole reason to model the profile at all - they catch
 * a highlight along their lips and a shadow in their throats, and that is what
 * makes a grey stick read as aluminium extrusion rather than as a grey stick.
 */
function extrusionShape(): THREE.Shape {
  const h = EXT / 2
  const ow = EXT * 0.22 // slot opening
  const iw = EXT * 0.36 // slot interior
  const lip = EXT * 0.055
  const d = EXT * 0.17 // slot depth
  const face: Array<[number, number]> = [
    [h, -h],
    [h, -ow / 2],
    [h - lip, -ow / 2],
    [h - lip, -iw / 2],
    [h - d, -iw / 2],
    [h - d, iw / 2],
    [h - lip, iw / 2],
    [h - lip, ow / 2],
    [h, ow / 2],
  ]
  const pts: THREE.Vector2[] = []
  for (let f = 0; f < 4; f++) {
    const a = (f * Math.PI) / 2
    const cs = Math.cos(a)
    const sn = Math.sin(a)
    // the last point of one face is the first point of the next, rotated
    for (const [x, y] of face) pts.push(new THREE.Vector2(x * cs - y * sn, x * sn + y * cs))
  }
  return new THREE.Shape(pts)
}

function Cage() {
  const built = useMemo(() => {
    const beamGeo = new THREE.ExtrudeGeometry(extrusionShape(), {
      depth: 1,
      bevelEnabled: false,
      steps: 1,
      curveSegments: 1,
    })
    beamGeo.translate(0, 0, -0.5)
    beamGeo.rotateY(Math.PI / 2) // length now runs along +X, ready to be scaled

    const hx = CAGE_HX
    const hz = CAGE_HZ
    const corners: Array<[number, number]> = [
      [-hx, -hz],
      [hx, -hz],
      [hx, hz],
      [-hx, hz],
    ]
    const beams: THREE.Matrix4[] = []

    // posts: four corners plus a mid post on each long side, because a 5.5 m
    // net span without one would visibly sag
    for (const [x, z] of corners) beams.push(beam([x, 0, z], [x, CAGE_H, z]))
    beams.push(beam([0, 0, -hz], [0, CAGE_H, -hz]))
    beams.push(beam([0, 0, hz], [0, CAGE_H, hz]))

    // top, mid and base rails on all four sides
    for (const y of [CAGE_H, 1.22, 0.022]) {
      beams.push(beam([-hx, y, -hz], [hx, y, -hz]))
      beams.push(beam([-hx, y, hz], [hx, y, hz]))
      beams.push(beam([-hx, y, -hz], [-hx, y, hz]))
      beams.push(beam([hx, y, -hz], [hx, y, hz]))
    }

    // diagonal braces in the top plane at each corner
    const br = 0.46
    for (const [x, z] of corners) {
      const sx = Math.sign(x)
      const sz = Math.sign(z)
      beams.push(beam([x - sx * br, CAGE_H, z], [x, CAGE_H, z - sz * br]))
    }

    // corner gussets, top and bottom, turned to face into the cage
    const gusset = new THREE.Shape()
    gusset.moveTo(0, 0)
    gusset.lineTo(0.085, 0)
    gusset.lineTo(0, 0.085)
    gusset.closePath()
    const gussetGeo = new THREE.ExtrudeGeometry(gusset, { depth: 0.005, bevelEnabled: false, steps: 1, curveSegments: 1 })
    const gussets: THREE.Matrix4[] = []
    corners.forEach(([x, z], i) => {
      const ry = (i * Math.PI) / 2
      gussets.push(place([x - Math.sign(x) * EXT * 0.5, CAGE_H - 0.1, z], ry))
      gussets.push(place([x - Math.sign(x) * EXT * 0.5, 0.1, z], ry, [1, -1, 1]))
    })

    // bolt heads: along the underside of the top rails, and on the inward face
    // of every post. Fasteners at a believable pitch are a disproportionately
    // strong cue that a frame was assembled rather than modelled.
    const bolts: THREE.Matrix4[] = []
    const pitch = 0.55
    for (const z of [-hz, hz]) {
      for (let x = -hx + 0.3; x <= hx - 0.3; x += pitch) bolts.push(place([x, CAGE_H - EXT / 2 - 0.002, z]))
    }
    for (const x of [-hx, hx]) {
      for (let z = -hz + 0.3; z <= hz - 0.3; z += pitch) bolts.push(place([x, CAGE_H - EXT / 2 - 0.002, z]))
    }
    for (const [x, z] of [...corners, [0, -hz] as [number, number], [0, hz] as [number, number]]) {
      const nx = x === 0 ? 0 : -Math.sign(x)
      const nz = x === 0 ? -Math.sign(z) : 0
      for (const y of [0.42, 1.05, 1.9]) {
        bolts.push(aimed([x + nx * (EXT / 2 + 0.002), y, z + nz * (EXT / 2 + 0.002)], [nx, 0, nz]))
      }
    }

    const alu = new THREE.MeshStandardMaterial({
      ...getAluminium(),
      color: '#ffffff',
      metalness: 0.86,
      roughness: 1, // the brushed grain in the map does the whole job
      normalScale: new THREE.Vector2(0.7, 0.7),
    })
    const steel = new THREE.MeshStandardMaterial({ color: C.g700, metalness: 0.8, roughness: 0.46 })
    const boltGeo = new THREE.CylinderGeometry(0.0058, 0.0058, 0.0045, 6)

    return { beamGeo, beams, gussetGeo, gussets, boltGeo, bolts, alu, steel }
  }, [])

  return (
    <>
      <Instanced geometry={built.beamGeo} material={built.alu} matrices={built.beams} castShadow />
      <Instanced geometry={built.gussetGeo} material={built.alu} matrices={built.gussets} />
      <Instanced geometry={built.boltGeo} material={built.steel} matrices={built.bolts} />
    </>
  )
}

// --- netting --------------------------------------------------------------

/**
 * The net is real geometry with an alpha-mapped knotted texture, not a line
 * grid.
 *
 * The alpha test is deliberately low. A high cutout keeps the strands crisp at
 * arm's length, but it also keeps them at full strength all the way to the far
 * wall, where twenty metres of 20 mm mesh alias into a solid grey hatch - the
 * busiest thing in the frame, and quite wrong. Letting the mip chain average
 * the strands away instead makes the net recede the way a real one does: a
 * texture close up, a veil at distance.
 */
function Netting() {
  const built = useMemo(() => {
    const hx = CAGE_HX
    const hz = CAGE_HZ
    const y0 = 0.02
    const y1 = CAGE_H
    const vh = (y1 - y0) / NET_TILE_M
    const run = (x1: number, z1: number, x2: number, z2: number): Quad => {
      const len = Math.hypot(x2 - x1, z2 - z1)
      return {
        a: [x1, y0, z1],
        b: [x2, y0, z2],
        c: [x2, y1, z2],
        d: [x1, y1, z1],
        uv: [0, 0, len / NET_TILE_M, vh],
      }
    }
    // wound so the normals face into the cage, which is the only side ever lit
    const quads: Quad[] = [
      run(-hx, -hz, hx, -hz),
      run(hx, hz, -hx, hz),
      run(-hx, hz, -hx, -hz),
      run(hx, -hz, hx, hz),
    ]
    const mat = new THREE.MeshStandardMaterial({
      ...getNet(),
      color: '#ffffff',
      roughness: 1,
      metalness: 0,
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.82,
      alphaTest: 0.06,
      depthWrite: false,
    })
    return { geo: quadsGeometry(quads), mat }
  }, [])

  // Drawn after the opaque room so the strands blend over what is behind them.
  return <mesh geometry={built.geo} material={built.mat} renderOrder={2} />
}

// --- walls ----------------------------------------------------------------

function Walls() {
  const built = useMemo(() => {
    const hx = ROOM_W / 2
    const hz = ROOM_D / 2
    const h = CEILING_H
    const [tu, tv] = BLOCK_TILE

    const wall = (x1: number, z1: number, x2: number, z2: number): Quad => {
      const len = Math.hypot(x2 - x1, z2 - z1)
      return {
        a: [x1, 0, z1],
        b: [x2, 0, z2],
        c: [x2, h, z2],
        d: [x1, h, z1],
        uv: [0, 0, len / tu, h / tv],
      }
    }
    const quads: Quad[] = [
      wall(-hx, -hz, hx, -hz),
      wall(hx, hz, -hx, hz),
      wall(-hx, hz, -hx, -hz),
      wall(hx, -hz, hx, hz),
    ]

    // The knee-height smear every lab wall carries, as its own alpha-mapped
    // band: it is a feature of a wall's height, which a tiling texture cannot
    // express.
    const band = (x1: number, z1: number, x2: number, z2: number): Quad => {
      const len = Math.hypot(x2 - x1, z2 - z1)
      // The wall quads are wound to face the room, so the inward offset for the
      // band is the same side: rotate the run direction the other way.
      const nx = -(z2 - z1) / len
      const nz = (x2 - x1) / len
      const o = 0.013
      return {
        a: [x1 + nx * o, 0.4, z1 + nz * o],
        b: [x2 + nx * o, 0.4, z2 + nz * o],
        c: [x2 + nx * o, 0.66, z2 + nz * o],
        d: [x1 + nx * o, 0.66, z1 + nz * o],
        uv: [0, 0, len / 1.1, 1],
      }
    }
    const bandQuads: Quad[] = [
      band(-hx, -hz, hx, -hz),
      band(hx, hz, -hx, hz),
      band(-hx, hz, -hx, -hz),
      band(hx, -hz, hx, hz),
    ]

    const paint = new THREE.MeshStandardMaterial({
      ...getBlockWall(),
      color: '#ffffff',
      roughness: 1,
      metalness: 0,
      normalScale: new THREE.Vector2(0.75, 0.75),
    })
    const scuff = new THREE.MeshStandardMaterial({
      ...getScuffBand(),
      color: '#ffffff',
      roughness: 0.8,
      metalness: 0,
      transparent: true,
      depthWrite: false,
    })
    const rubber = new THREE.MeshStandardMaterial({ color: '#2d3138', roughness: 0.72, metalness: 0 })

    // grey rubber baseboard, 100 mm
    const bb: THREE.Matrix4[] = [
      place([0, 0.05, -hz + 0.009], 0, [ROOM_W, 0.1, 0.018]),
      place([0, 0.05, hz - 0.009], 0, [ROOM_W, 0.1, 0.018]),
      place([-hx + 0.009, 0.05, 0], 0, [0.018, 0.1, ROOM_D]),
      place([hx - 0.009, 0.05, 0], 0, [0.018, 0.1, ROOM_D]),
    ]

    return {
      geo: quadsGeometry(quads),
      bandGeo: quadsGeometry(bandQuads),
      paint,
      scuff,
      rubber,
      bb,
    }
  }, [])

  return (
    <>
      <mesh geometry={built.geo} material={built.paint} />
      <mesh geometry={built.bandGeo} material={built.scuff} renderOrder={1} />
      <Instanced geometry={BOX} material={built.rubber} matrices={built.bb} />
    </>
  )
}

/** A new glazed lab backdrop, using the daylight window wall in the reference. */
function WindowWall() {
  const mats = useMemo(() => ({
    glass: new THREE.MeshPhysicalMaterial({
      color: '#7FA7C4',
      emissive: new THREE.Color('#7FA7C4'),
      emissiveIntensity: 0.22,
      roughness: 0.24,
      metalness: 0.08,
      clearcoat: 0.9,
      clearcoatRoughness: 0.08,
    }),
    horizon: new THREE.MeshBasicMaterial({ color: '#EEF2F3' }),
    frame: new THREE.MeshStandardMaterial({ color: C.slate, metalness: 0.62, roughness: 0.35 }),
    skyline: new THREE.MeshStandardMaterial({ color: '#2F4558', roughness: 0.9 }),
  }), [])
  const z = -ROOM_D / 2 + 0.035

  return (
    <group position={[0, 0, z]}>
      {[-1.9, 0, 1.9].map((x) => (
        <group key={x} position={[x, 1.72, 0]}>
          <mesh material={mats.glass}>
            <boxGeometry args={[1.78, 1.66, 0.028]} />
          </mesh>
          <mesh material={mats.horizon} position={[0, -0.39, 0.018]}>
            <boxGeometry args={[1.76, 0.42, 0.008]} />
          </mesh>
        </group>
      ))}
      {/* A quiet distant roofline makes the windows read as an exterior view. */}
      {[
        [-2.62, 1.28, 0.22, 0.42], [-2.22, 1.42, 0.35, 0.7], [-1.78, 1.31, 0.24, 0.48],
        [-0.82, 1.34, 0.26, 0.52], [-0.35, 1.48, 0.3, 0.8], [0.18, 1.32, 0.22, 0.46],
        [1.08, 1.38, 0.28, 0.58], [1.56, 1.52, 0.34, 0.86], [2.1, 1.34, 0.28, 0.5],
      ].map(([x, y, w, h], i) => (
        <mesh key={i} material={mats.skyline} position={[x, y, 0.026]}>
          <boxGeometry args={[w, h, 0.008]} />
        </mesh>
      ))}
      {/* Continuous sill and head rails with slim mullions between panes. */}
      {[0.86, 2.58].map((y) => (
        <mesh key={y} material={mats.frame} position={[0, y, 0.045]}>
          <boxGeometry args={[5.82, 0.045, 0.07]} />
        </mesh>
      ))}
      {[-2.85, -0.95, 0.95, 2.85].map((x) => (
        <mesh key={x} material={mats.frame} position={[x, 1.72, 0.045]}>
          <boxGeometry args={[0.045, 1.76, 0.07]} />
        </mesh>
      ))}
    </group>
  )
}

/** Surface-run conduit and a cable tray: building services, kept high and flat. */
function ConduitRun() {
  const built = useMemo(() => {
    const steel = new THREE.MeshStandardMaterial({ color: C.g400, metalness: 0.7, roughness: 0.44 })
    const dark = new THREE.MeshStandardMaterial({ color: C.g700, roughness: 0.6, metalness: 0.3 })
    const pipeGeo = new THREE.CylinderGeometry(0.0155, 0.0155, 1, 12)
    const z = ROOM_D / 2 - 0.045
    const pipes: THREE.Matrix4[] = [
      aimed([0, 2.56, z], [1, 0, 0], [1, 5.6, 1]),
      aimed([0, 2.625, z], [1, 0, 0], [1, 5.6, 1]),
    ]
    const straps: THREE.Matrix4[] = []
    for (let x = -2.4; x <= 2.4; x += 0.8) straps.push(place([x, 2.592, z + 0.012], 0, [0.014, 0.12, 0.05]))
    return { steel, dark, pipeGeo, pipes, straps }
  }, [])

  const z = ROOM_D / 2 - 0.09
  return (
    <>
      <Instanced geometry={built.pipeGeo} material={built.steel} matrices={built.pipes} />
      <Instanced geometry={BOX} material={built.steel} matrices={built.straps} />
      {/* cable tray, with the bundle it carries */}
      <mesh position={[0.3, 2.86, z]} material={built.steel}>
        <boxGeometry args={[4.8, 0.07, 0.18]} />
      </mesh>
      <mesh position={[0.3, 2.885, z]} material={built.dark}>
        <boxGeometry args={[4.7, 0.045, 0.13]} />
      </mesh>
      {/* a junction box where the conduit leaves the tray */}
      <mesh position={[-2.4, 2.72, z + 0.02]} material={built.steel}>
        <boxGeometry args={[0.17, 0.17, 0.07]} />
      </mesh>
    </>
  )
}

// --- ceiling --------------------------------------------------------------

function Ceiling() {
  const built = useMemo(() => {
    const cols = Math.round(ROOM_W / 0.6)
    const rows = Math.round(ROOM_D / 0.6)
    const tileGeo = new THREE.BoxGeometry(0.59, 0.014, 0.59)

    const troffer = new Set<string>()
    for (const [lx, , lz] of CEILING_LIGHTS) {
      troffer.add((lx - 0.3).toFixed(2) + ':' + lz.toFixed(2))
      troffer.add((lx + 0.3).toFixed(2) + ':' + lz.toFixed(2))
    }

    const jit = seededRandom(7703)
    const tiles: THREE.Matrix4[] = []
    for (let i = 0; i < cols; i++) {
      for (let j = 0; j < rows; j++) {
        const x = -ROOM_W / 2 + 0.3 + i * 0.6
        const z = -ROOM_D / 2 + 0.3 + j * 0.6
        if (troffer.has(x.toFixed(2) + ':' + z.toFixed(2))) continue
        // a sub-millimetre sag, different per tile: a dead-flat grid of tiles is
        // the fastest way to make a ceiling look like a texture
        tiles.push(place([x, CEILING_H + 0.007 - jit() * 0.004, z], (jit() - 0.5) * 0.01))
      }
    }

    // the T-bar grid the tiles drop into
    const bars: THREE.Matrix4[] = []
    for (let j = 0; j <= rows; j++) {
      bars.push(place([0, CEILING_H - 0.009, -ROOM_D / 2 + j * 0.6], 0, [ROOM_W, 0.03, 0.024]))
    }
    for (let i = 0; i <= cols; i++) {
      bars.push(place([-ROOM_W / 2 + i * 0.6, CEILING_H - 0.009, 0], 0, [0.024, 0.03, ROOM_D]))
    }

    const housings = CEILING_LIGHTS.map(([x, , z]) => place([x, CEILING_H + 0.048, z], 0, [1.3, 0.1, 0.7]))
    const diffusers = CEILING_LIGHTS.map(([x, y, z]) => place([x, y, z], 0, [1.18, 1, 0.58]))

    const tileMat = new THREE.MeshStandardMaterial({
      ...getCeilingTile(),
      color: '#ffffff',
      roughness: 1,
      metalness: 0,
      normalScale: new THREE.Vector2(0.6, 0.6),
    })
    const barMat = new THREE.MeshStandardMaterial({ color: '#dfe2e6', roughness: 0.55, metalness: 0.2 })
    const housingMat = new THREE.MeshStandardMaterial({ color: C.g300, roughness: 0.5, metalness: 0.4 })
    // The one surface in the room that is meant to be above 1.0 and bloom. The
    // diffuser texture modulates the emissive, so the ribs survive the glow
    // instead of being flattened by it.
    const lightMat = new THREE.MeshStandardMaterial({
      ...getDiffuser(),
      color: '#f7f9fb',
      emissive: new THREE.Color('#ffffff'),
      emissiveIntensity: 2.9,
      roughness: 1,
      metalness: 0,
    })
    // A flat plane above the tiles so the 10 mm gaps between them read as dark
    // joints rather than as holes into nothing.
    const plenumMat = new THREE.MeshStandardMaterial({ color: '#15181d', roughness: 1, metalness: 0 })
    const diffuserGeo = new THREE.PlaneGeometry(1, 1)
    diffuserGeo.rotateX(Math.PI / 2) // faces down

    return { tileGeo, tiles, bars, housings, diffusers, tileMat, barMat, housingMat, lightMat, plenumMat, diffuserGeo }
  }, [])

  return (
    <>
      <mesh rotation={[Math.PI / 2, 0, 0]} position={[0, CEILING_H + 0.1, 0]} material={built.plenumMat}>
        <planeGeometry args={[ROOM_W, ROOM_D]} />
      </mesh>
      <Instanced geometry={built.tileGeo} material={built.tileMat} matrices={built.tiles} />
      <Instanced geometry={BOX} material={built.barMat} matrices={built.bars} />
      <Instanced geometry={BOX} material={built.housingMat} matrices={built.housings} />
      <Instanced geometry={built.diffuserGeo} material={built.lightMat} matrices={built.diffusers} />
      {/* Two dim point lights only, so the two central fixtures have real
          falloff on the floor beneath them. The rig in Stage.tsx owns the
          actual lighting; these are shaping, not illumination. */}
      <pointLight position={[0, 2.95, -1.5]} intensity={0.55} distance={3.6} decay={2} color="#ffffff" />
      <pointLight position={[0, 2.95, 1.5]} intensity={0.55} distance={3.6} decay={2} color="#ffffff" />
    </>
  )
}

// --- equipment ------------------------------------------------------------

/**
 * The used-room layer: a bench with a ground station, two flight cases, cones,
 * a stool, a cable coil and a power strip. Everything is beyond 1.8 m from the
 * origin and under 1.0 m tall.
 *
 * Placement follows the sightlines rather than the camera positions. Nearly
 * every shot stands in +X/+Z and looks back through the origin, so -X/-Z is
 * the *background* of the show, not a safe place to put things: the stacked
 * flight cases sat there and read as a dark mass directly behind the airframe
 * in every wide frame. They now sit at +X/+Z, past the furthest camera, where
 * the only thing that ever sees them is the drone's own camera during the 360
 * degree sweep - which is exactly when a corner full of kit is worth seeing.
 */
function Equipment() {
  const built = useMemo(() => {
    const top = new THREE.MeshStandardMaterial({ ...getBenchTop(), color: '#ffffff', roughness: 1, metalness: 0.05 })
    const frame = new THREE.MeshStandardMaterial({ color: C.g500, roughness: 0.5, metalness: 0.5 })
    const shell = new THREE.MeshStandardMaterial({
      ...getCaseShell(),
      color: '#ffffff',
      roughness: 1,
      metalness: 0.1,
      normalScale: new THREE.Vector2(0.8, 0.8),
    })
    const hw = new THREE.MeshStandardMaterial({ color: C.g400, roughness: 0.42, metalness: 0.7 })
    const plastic = new THREE.MeshStandardMaterial({ color: '#2b2f36', roughness: 0.56, metalness: 0 })
    const yellow = new THREE.MeshStandardMaterial({ color: C.yellow, roughness: 0.52, metalness: 0 })
    const lid = new THREE.MeshStandardMaterial({ color: C.g200, roughness: 0.4, metalness: 0.55 })
    const screen = new THREE.MeshPhysicalMaterial({
      ...getScreen(),
      color: '#ffffff',
      emissive: new THREE.Color('#ffffff'),
      emissiveIntensity: 1.35,
      roughness: 0.22,
      metalness: 0,
      clearcoat: 1,
      clearcoatRoughness: 0.05,
    })

    // bench legs
    const legs: THREE.Matrix4[] = []
    for (const dz of [-1.1, 1.1]) {
      for (const dx of [-0.26, 0.26]) legs.push(place([-3.25 + dx, 0.355, dz], 0, [0.04, 0.71, 0.04]))
    }

    // flight cases: one on the floor, one stacked slightly askew on it
    const cases: THREE.Matrix4[] = [
      place([2.45, 0.15, 2.18], 0.18, [0.56, 0.3, 0.4]),
      place([2.4, 0.42, 2.24], 0.34, [0.48, 0.24, 0.34]),
    ]
    const latches: THREE.Matrix4[] = []
    for (const [cx, cy, cz, ry, w] of [
      [2.45, 0.15, 2.18, 0.18, 0.56],
      [2.4, 0.42, 2.24, 0.34, 0.48],
    ] as Array<[number, number, number, number, number]>) {
      for (const o of [-0.3, 0.3]) {
        const px = cx + Math.cos(ry) * w * o
        const pz = cz + Math.sin(ry) * w * o
        latches.push(place([px + Math.sin(ry) * 0.2, cy, pz - Math.cos(ry) * 0.2], ry, [0.05, 0.035, 0.016]))
      }
    }
    const handles: THREE.Matrix4[] = [
      place([2.45 + Math.sin(0.18) * 0.21, 0.15, 2.18 - Math.cos(0.18) * 0.21], 0.18, [0.16, 0.022, 0.02]),
      place([2.4 + Math.sin(0.34) * 0.18, 0.42, 2.24 - Math.cos(0.34) * 0.18], 0.34, [0.14, 0.02, 0.018]),
    ]

    // cones
    const conePos: Array<[number, number, number]> = [
      [-2.25, 2.15, 0.3],
      [1.35, -2.3, -0.5],
    ]
    const coneGeo = new THREE.CylinderGeometry(0.014, 0.086, 0.4, 16, 1, false)
    const bodies = conePos.map(([x, z, ry]) => place([x, 0.21, z], ry))
    const bases = conePos.map(([x, z, ry]) => place([x, 0.009, z], ry, [0.2, 0.018, 0.2]))
    const bandLow = new THREE.CylinderGeometry(0.0545, 0.065, 0.062, 16, 1, true)
    const bandHigh = new THREE.CylinderGeometry(0.0335, 0.0445, 0.062, 16, 1, true)
    const low = conePos.map(([x, z, ry]) => place([x, 0.161, z], ry, [1.015, 1, 1.015]))
    const high = conePos.map(([x, z, ry]) => place([x, 0.281, z], ry, [1.015, 1, 1.015]))

    // stool
    const stool: [number, number] = [-3.1, 1.72]
    const stoolLegs: THREE.Matrix4[] = []
    const casters: THREE.Matrix4[] = []
    for (let i = 0; i < 5; i++) {
      const a = (i / 5) * Math.PI * 2 + 0.4
      stoolLegs.push(place([stool[0] + Math.cos(a) * 0.1, 0.04, stool[1] + Math.sin(a) * 0.1], -a, [0.2, 0.018, 0.028]))
      casters.push(
        aimed([stool[0] + Math.cos(a) * 0.2, 0.018, stool[1] + Math.sin(a) * 0.2], [Math.cos(a + 1.57), 0, Math.sin(a + 1.57)], [1, 1, 1]),
      )
    }
    const casterGeo = new THREE.CylinderGeometry(0.018, 0.018, 0.012, 12)

    // cable coil: three loops, each a little smaller and a little offset
    const coil: [number, number] = [-1.7, 2.2]
    const coilGeo = new THREE.TorusGeometry(0.17, 0.0105, 7, 36)
    coilGeo.rotateX(Math.PI / 2)
    const loops: THREE.Matrix4[] = [0, 1, 2].map((i) =>
      place([coil[0] + i * 0.012, 0.0105 + i * 0.019, coil[1] - i * 0.009], i * 0.5, [1 - i * 0.09, 1, 1 - i * 0.09]),
    )
    // the lead that leaves the coil and runs off toward the bench
    const lead = new THREE.TubeGeometry(
      new THREE.CatmullRomCurve3([
        new THREE.Vector3(coil[0] - 0.16, 0.011, coil[1]),
        new THREE.Vector3(-2.3, 0.011, 2.0),
        new THREE.Vector3(-2.95, 0.011, 1.35),
        new THREE.Vector3(-3.3, 0.011, 0.5),
        new THREE.Vector3(-3.44, 0.03, -0.35),
      ]),
      28,
      0.0095,
      6,
      false,
    )
    // and the strip it ends at, with its own trailing lead to the wall
    const stripLead = new THREE.TubeGeometry(
      new THREE.CatmullRomCurve3([
        new THREE.Vector3(-3.44, 0.03, -0.78),
        new THREE.Vector3(-3.5, 0.011, -1.2),
        new THREE.Vector3(-3.57, 0.011, -1.9),
      ]),
      16,
      0.0085,
      6,
      false,
    )

    return {
      top, frame, shell, hw, plastic, yellow, lid, screen,
      legs, cases, latches, handles,
      coneGeo, bodies, bases, bandLow, bandHigh, low, high,
      stoolLegs, casters, casterGeo, stool,
      coilGeo, loops, lead, stripLead,
    }
  }, [])

  return (
    <>
      {/* bench along the -X wall, outside the cage: you see it through the net,
          which is itself one of the better realism cues in the room */}
      <mesh position={[-3.25, 0.73, 0]} material={built.top} castShadow>
        <boxGeometry args={[0.66, 0.04, 2.4]} />
      </mesh>
      <mesh position={[-3.25, 0.18, 0]} material={built.frame} castShadow>
        <boxGeometry args={[0.58, 0.026, 2.26]} />
      </mesh>
      <Instanced geometry={BOX} material={built.frame} matrices={built.legs} castShadow />

      {/* ground-station laptop, screen turned to face the cage */}
      <group position={[-3.2, 0.75, 0.34]} rotation={[0, Math.PI / 2, 0]}>
        <mesh position={[0, 0.008, 0]} material={built.lid}>
          <boxGeometry args={[0.33, 0.016, 0.235]} />
        </mesh>
        <mesh position={[0, 0.0165, -0.01]} material={built.plastic}>
          <boxGeometry args={[0.3, 0.002, 0.2]} />
        </mesh>
        <group position={[0, 0.016, -0.1175]} rotation={[-0.34, 0, 0]}>
          <mesh position={[0, 0.105, 0]} material={built.lid}>
            <boxGeometry args={[0.33, 0.21, 0.011]} />
          </mesh>
          <mesh position={[0, 0.105, 0.0065]} material={built.screen}>
            <planeGeometry args={[0.3, 0.182]} />
          </mesh>
        </group>
      </group>

      {/* two flight cases */}
      <Instanced geometry={BOX} material={built.shell} matrices={built.cases} castShadow />
      <Instanced geometry={BOX} material={built.hw} matrices={built.latches} />
      <Instanced geometry={BOX} material={built.hw} matrices={built.handles} />

      {/* cones: grey bodies with the only other yellow in the room */}
      <Instanced geometry={built.coneGeo} material={built.plastic} matrices={built.bodies} />
      <Instanced geometry={BOX} material={built.plastic} matrices={built.bases} />
      <Instanced geometry={built.bandLow} material={built.yellow} matrices={built.low} />
      <Instanced geometry={built.bandHigh} material={built.yellow} matrices={built.high} />

      {/* rolling stool */}
      <mesh position={[built.stool[0], 0.6, built.stool[1]]} material={built.plastic}>
        <cylinderGeometry args={[0.16, 0.16, 0.05, 24]} />
      </mesh>
      <mesh position={[built.stool[0], 0.31, built.stool[1]]} material={built.frame}>
        <cylinderGeometry args={[0.022, 0.03, 0.55, 12]} />
      </mesh>
      <Instanced geometry={BOX} material={built.frame} matrices={built.stoolLegs} />
      <Instanced geometry={built.casterGeo} material={built.plastic} matrices={built.casters} />

      {/* coiled extension lead, running to a power strip under the bench */}
      <Instanced geometry={built.coilGeo} material={built.plastic} matrices={built.loops} />
      <mesh geometry={built.lead} material={built.plastic} />
      <mesh position={[-3.44, 0.022, -0.56]} rotation={[0, 0.12, 0]} material={built.plastic}>
        <boxGeometry args={[0.062, 0.04, 0.3]} />
      </mesh>
      <mesh geometry={built.stripLead} material={built.plastic} />
    </>
  )
}

// --- the room -------------------------------------------------------------

export function Lab() {
  return (
    <group>
      <Floor />
      <TagMats />
      <FloorGraphics />
      <Cage />
      <Netting />
      <Walls />
      <WindowWall />
      <ConduitRun />
      <Ceiling />
      <Equipment />
    </group>
  )
}
