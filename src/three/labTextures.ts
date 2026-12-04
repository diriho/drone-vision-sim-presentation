/**
 * Procedural PBR textures for the indoor flight cage.
 *
 * Every map is drawn once into a 2D canvas, lazily, on first use, and cached in
 * a module-level map. The stage renders the same scene graph twice per frame
 * through two scissored viewports, so nothing here may be rebuilt at runtime -
 * the cost has to be paid once, before the first frame the user sees.
 *
 * All variation comes from a seeded PRNG rather than Math.random(). A room
 * whose scuffs and stains reshuffle on every reload reads as a render; a room
 * that is identical every time reads as a place. It also makes the composition
 * reviewable: a mark that lands badly in one load lands badly in all of them.
 *
 * Colour space matters more than anything else in this file. Albedo and
 * emissive maps carry gamma-encoded colour and must be tagged SRGBColorSpace;
 * roughness, normal and alpha maps carry numbers, not colour, and must stay in
 * the default NoColorSpace. Tagging a roughness map as sRGB is the single most
 * common reason a physically-lit scene looks subtly wrong.
 *
 * Palette discipline: every albedo written here stays on a neutral grey ramp
 * (~#101216 to #FFFFFF). The only hues in the file are the safety yellow
 * (#FFC83D) on hazard tape and cone bands, and the pad blue (#1769AA) on the
 * spawn markings. Realism is carried by wear, gloss variation and geometry.
 */

import * as THREE from 'three'

/** The subset of MeshStandardMaterial maps any one lab surface needs. */
export interface LabMaps {
  map?: THREE.Texture
  roughnessMap?: THREE.Texture
  normalMap?: THREE.Texture
  aoMap?: THREE.Texture
  alphaMap?: THREE.Texture
  emissiveMap?: THREE.Texture
}

const cache = new Map<string, LabMaps>()

function memo(key: string, build: () => LabMaps): LabMaps {
  const hit = cache.get(key)
  if (hit) return hit
  const made = build()
  cache.set(key, made)
  return made
}

/** Frees every cached texture. Call on teardown of the whole 3D stage. */
export function disposeLabTextures(): void {
  for (const maps of cache.values()) {
    // A map and an emissiveMap may be the same object; dispose() is idempotent.
    for (const t of Object.values(maps)) t?.dispose()
  }
  cache.clear()
}

// ---------------------------------------------------------------------------
// seeded noise
// ---------------------------------------------------------------------------

/** mulberry32. Small, fast, and good enough for texture-grade variation. */
export function seededRandom(seed: number): () => number {
  let a = (seed * 0x9e3779b1) >>> 0
  return () => {
    a = (a + 0x6d2b79f5) >>> 0
    let t = a
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

/** Quintic fade: flatter at the lattice points, so the grid does not show. */
const fade = (t: number) => t * t * t * (t * (t * 6 - 15) + 10)

/**
 * Tileable value noise. The lattice is sampled modulo `cells`, which is what
 * makes the result wrap - essential, because almost every surface in the room
 * repeats its texture several times across itself.
 */
function noiseField(size: number, cells: number, seed: number): Float32Array {
  const rnd = seededRandom(seed)
  const lat = new Float32Array(cells * cells)
  for (let i = 0; i < lat.length; i++) lat[i] = rnd()

  const out = new Float32Array(size * size)
  const scale = cells / size
  for (let y = 0; y < size; y++) {
    const fy = y * scale
    const y0 = Math.floor(fy)
    const ty = fade(fy - y0)
    const ra = (y0 % cells) * cells
    const rb = ((y0 + 1) % cells) * cells
    for (let x = 0; x < size; x++) {
      const fx = x * scale
      const x0 = Math.floor(fx)
      const tx = fade(fx - x0)
      const ca = x0 % cells
      const cb = (x0 + 1) % cells
      const top = lat[ra + ca] + (lat[ra + cb] - lat[ra + ca]) * tx
      const bot = lat[rb + ca] + (lat[rb + cb] - lat[rb + ca]) * tx
      out[y * size + x] = top + (bot - top) * ty
    }
  }
  return out
}

/** Fractal sum of tileable value noise, normalised to 0..1. */
function fbm(size: number, baseCells: number, octaves: number, seed: number): Float32Array {
  const out = new Float32Array(size * size)
  let amp = 1
  let norm = 0
  let cells = baseCells
  for (let o = 0; o < octaves && cells <= size; o++) {
    const f = noiseField(size, cells, seed + o * 1013)
    for (let i = 0; i < out.length; i++) out[i] += f[i] * amp
    norm += amp
    amp *= 0.5
    cells *= 2
  }
  for (let i = 0; i < out.length; i++) out[i] /= norm
  return out
}

// ---------------------------------------------------------------------------
// canvas plumbing
// ---------------------------------------------------------------------------

/** Writes r,g,b,a into `out` (0..1) for one pixel. */
type PixelFn = (x: number, y: number, i: number, out: Float32Array) => void

/**
 * Paints a square canvas: first a per-pixel pass (for noise fields, which are
 * far cheaper to write straight into an ImageData), then an optional 2D-context
 * pass (for anything with an edge - joints, strands, lettering, block courses).
 */
function paint(
  size: number,
  pixels: PixelFn | null,
  draw?: (g: CanvasRenderingContext2D, size: number) => void,
): HTMLCanvasElement {
  const cv = document.createElement('canvas')
  cv.width = cv.height = size
  const g = cv.getContext('2d')!
  if (pixels) {
    const img = g.createImageData(size, size)
    const d = img.data
    const out = new Float32Array(4)
    for (let y = 0, i = 0; y < size; y++) {
      for (let x = 0; x < size; x++, i++) {
        out[0] = out[1] = out[2] = 0
        out[3] = 1
        pixels(x, y, i, out)
        const o = i * 4
        d[o] = out[0] * 255
        d[o + 1] = out[1] * 255
        d[o + 2] = out[2] * 255
        d[o + 3] = out[3] * 255
      }
    }
    g.putImageData(img, 0, 0)
  }
  if (draw) draw(g, size)
  return cv
}

/** Pulls a canvas back as a height field so drawn edges reach the normal map. */
function readHeight(cv: HTMLCanvasElement): Float32Array {
  const size = cv.width
  const d = cv.getContext('2d')!.getImageData(0, 0, size, size).data
  const out = new Float32Array(size * size)
  for (let i = 0; i < out.length; i++) out[i] = d[i * 4] / 255
  return out
}

/**
 * Sobel-derived tangent-space normal map. Sampling wraps, so the normal map
 * tiles exactly as the height field does. The green channel is flipped so the
 * result matches three.js' OpenGL-style convention after the v axis of the
 * canvas (which runs downward) is taken into account.
 */
function normalCanvas(h: Float32Array, size: number, strength: number): HTMLCanvasElement {
  const at = (x: number, y: number) => h[(((y % size) + size) % size) * size + (((x % size) + size) % size)]
  return paint(size, (x, y, _i, out) => {
    const gx =
      at(x + 1, y - 1) + 2 * at(x + 1, y) + at(x + 1, y + 1) -
      (at(x - 1, y - 1) + 2 * at(x - 1, y) + at(x - 1, y + 1))
    const gy =
      at(x - 1, y + 1) + 2 * at(x, y + 1) + at(x + 1, y + 1) -
      (at(x - 1, y - 1) + 2 * at(x, y - 1) + at(x + 1, y - 1))
    const nx = -gx * strength
    const ny = gy * strength
    const len = Math.sqrt(nx * nx + ny * ny + 1)
    out[0] = (nx / len) * 0.5 + 0.5
    out[1] = (ny / len) * 0.5 + 0.5
    out[2] = (1 / len) * 0.5 + 0.5
  })
}

interface TexOpts {
  repeat?: [number, number]
  offset?: [number, number]
  clamp?: boolean
}

function configure(t: THREE.Texture, o: TexOpts): THREE.Texture {
  const wrap = o.clamp ? THREE.ClampToEdgeWrapping : THREE.RepeatWrapping
  t.wrapS = t.wrapT = wrap
  if (o.repeat) t.repeat.set(o.repeat[0], o.repeat[1])
  if (o.offset) t.offset.set(o.offset[0], o.offset[1])
  // The drone's own camera looks at the floor at a hard slant with a 100 deg
  // field of view; without anisotropic filtering the tags and joints smear.
  t.anisotropy = 8
  t.needsUpdate = true
  return t
}

/** Albedo / emissive: gamma-encoded colour. */
function colourTex(cv: HTMLCanvasElement, o: TexOpts = {}): THREE.Texture {
  const t = new THREE.CanvasTexture(cv)
  t.colorSpace = THREE.SRGBColorSpace
  return configure(t, o)
}

/** Roughness / normal / alpha: data, so it stays in NoColorSpace. */
function dataTex(cv: HTMLCanvasElement, o: TexOpts = {}): THREE.Texture {
  const t = new THREE.CanvasTexture(cv)
  return configure(t, o)
}

const clamp01 = (v: number) => (v < 0 ? 0 : v > 1 ? 1 : v)

/** Writes a single grey value, for roughness and height canvases. */
function grey(out: Float32Array, v: number): void {
  const c = clamp01(v)
  out[0] = out[1] = out[2] = c
}

// ---------------------------------------------------------------------------
// floor: sealed concrete
// ---------------------------------------------------------------------------

/** How many metres one tile of the concrete texture covers. */
export const CONCRETE_TILE_M = 2.4

/**
 * Polished sealed concrete. Two saw-cut expansion joints per axis per tile put
 * the joint grid on 1.2 m centres, which is what the floor of a lab bay looks
 * like. The joints sit at u = 0.25 / 0.75 rather than on the texture seam so
 * that mip filtering never smears half a joint across the wrap.
 *
 * The roughness map does most of the work: sealed concrete is a gloss story,
 * not a colour story, and the ceiling troffers have to streak across it.
 */
export function getConcrete(): LabMaps {
  return memo('concrete', () => {
    const S = 1024
    const broad = fbm(S, 3, 4, 11) // pour mottling, metres across
    const patch = fbm(S, 9, 3, 23) // sealer blotching
    const grain = noiseField(S, 320, 37) // aggregate speckle
    const swirl = fbm(S, 5, 2, 53) // phase field for the trowel arcs

    /** Saw cuts, drawn identically into every map so they stay registered. */
    const joints = (g: CanvasRenderingContext2D, size: number, mode: 'colour' | 'rough' | 'height') => {
      const w = size * 0.0045
      const lines = [size * 0.25, size * 0.75]
      g.lineCap = 'butt'
      for (const p of lines) {
        // the cut itself
        g.strokeStyle = mode === 'colour' ? '#3c4046' : mode === 'rough' ? '#c8c8c8' : '#101010'
        g.lineWidth = w
        g.beginPath(); g.moveTo(p, 0); g.lineTo(p, size); g.stroke()
        g.beginPath(); g.moveTo(0, p); g.lineTo(size, p); g.stroke()
        // the pale dust halo a saw leaves either side of the kerf
        if (mode !== 'height') {
          g.strokeStyle = mode === 'colour' ? 'rgba(236,238,241,0.16)' : 'rgba(210,210,210,0.35)'
          g.lineWidth = w * 4
          g.beginPath(); g.moveTo(p, 0); g.lineTo(p, size); g.stroke()
          g.beginPath(); g.moveTo(0, p); g.lineTo(size, p); g.stroke()
        }
      }
    }

    /** Scuffs and tyre marks. Same seed per mode, so they land in register. */
    const wear = (g: CanvasRenderingContext2D, size: number, mode: 'colour' | 'rough') => {
      const r = seededRandom(907)
      // abrasion scuffs: polishing cuts through the sealer, so they go lighter
      // in albedo and rougher in the roughness map
      for (let i = 0; i < 90; i++) {
        const x = r() * size
        const y = r() * size
        const len = size * (0.02 + r() * 0.1)
        const a = r() * Math.PI * 2
        g.strokeStyle =
          mode === 'colour'
            ? 'rgba(226,229,233,' + (0.05 + r() * 0.1).toFixed(3) + ')'
            : 'rgba(255,255,255,' + (0.06 + r() * 0.12).toFixed(3) + ')'
        g.lineWidth = size * (0.002 + r() * 0.006)
        g.beginPath()
        g.moveTo(x, y)
        g.quadraticCurveTo(
          x + Math.cos(a + 0.6) * len * 0.5,
          y + Math.sin(a + 0.6) * len * 0.5,
          x + Math.cos(a) * len,
          y + Math.sin(a) * len,
        )
        g.stroke()
      }
      // tyre and castor marks: rubber transfer, dark and matte
      for (let i = 0; i < 7; i++) {
        const y = r() * size
        const x = r() * size
        const sweep = size * (0.3 + r() * 0.7)
        const bow = (r() - 0.5) * size * 0.35
        g.strokeStyle =
          mode === 'colour'
            ? 'rgba(26,29,35,' + (0.07 + r() * 0.09).toFixed(3) + ')'
            : 'rgba(240,240,240,' + (0.1 + r() * 0.12).toFixed(3) + ')'
        g.lineWidth = size * (0.004 + r() * 0.012)
        g.beginPath()
        g.moveTo(x, y)
        g.quadraticCurveTo(x + sweep * 0.5, y + bow, x + sweep, y + bow * 0.2)
        g.stroke()
      }
    }

    const colour = paint(
      S,
      (x, y, i, out) => {
        const arc = Math.sin(swirl[i] * 26 + (x + y) * 0.012)
        const v =
          0.46 +
          (broad[i] - 0.5) * 0.15 +
          (patch[i] - 0.5) * 0.07 +
          (grain[i] - 0.5) * 0.05 +
          arc * 0.015
        const c = clamp01(v)
        // a whisper of cool in the grey, matching the theme neutrals
        out[0] = c * 0.985
        out[1] = c * 0.995
        out[2] = c
      },
      (g, size) => {
        joints(g, size, 'colour')
        wear(g, size, 'colour')
      },
    )

    const rough = paint(
      S,
      (_x, _y, i, out) => {
        // sealed and burnished: glossy where the sealer pooled, duller where the
        // traffic has taken it back. This spread is what makes it read as
        // concrete rather than as grey plastic.
        grey(out, 0.3 + broad[i] * 0.26 + (patch[i] - 0.5) * 0.17 + (grain[i] - 0.5) * 0.04)
      },
      (g, size) => {
        joints(g, size, 'rough')
        wear(g, size, 'rough')
      },
    )

    // Height is almost flat on purpose. A trowelled, sealed floor has no relief
    // worth speaking of outside the saw cuts: the per-pixel aggregate speckle
    // that was here before turned into a dense normal field, and under a
    // grazing key plus an image-based light that reads as hammered metal
    // rather than concrete. What varies on a real floor is gloss, so the
    // variation belongs in the roughness map, which is where it now lives.
    const height = paint(
      S,
      (_x, _y, i, out) => {
        grey(out, 0.5 + (broad[i] - 0.5) * 0.34 + (patch[i] - 0.5) * 0.16 + (grain[i] - 0.5) * 0.05)
      },
      (g, size) => joints(g, size, 'height'),
    )

    // Floor plane is 7.2 x 6.0 m: 3 x 2.5 tiles of 2.4 m. The offset shifts the
    // joint grid off the origin so no saw cut runs under the spawn pad.
    const o: TexOpts = { repeat: [3, 2.5], offset: [0.1, 0.3] }
    return {
      map: colourTex(colour, o),
      roughnessMap: dataTex(rough, o),
      // Gentle: the saw cuts still read, nothing else pretends to have relief.
      normalMap: dataTex(normalCanvas(readHeight(height), S, 0.38), o),
    }
  })
}

// ---------------------------------------------------------------------------
// AprilTag mats
// ---------------------------------------------------------------------------

/** The tag atlas is a 4x4 grid of distinct tags; mats index into it by UV. */
export const TAG_ATLAS_CELLS = 4

/**
 * Printed AprilTag mats. One 1024 px atlas of sixteen distinct 36h11-style
 * tags, so twelve mats can share one texture and one draw call while each
 * carries a different code.
 *
 * The tags are deliberately quiet - mid grey on off white rather than black on
 * white. A real tag carpet at full contrast would be the loudest thing in every
 * frame and would fight the drone for attention; at this contrast it reads as
 * a technical floor and still resolves crisply in the onboard camera.
 */
export function getTagMat(): LabMaps {
  return memo('tagmat', () => {
    const S = 1024
    const cell = S / TAG_ATLAS_CELLS
    const fibre = fbm(S, 64, 3, 71)
    const soil = fbm(S, 6, 3, 83)

    const colour = paint(
      S,
      (_x, _y, i, out) => {
        // vinyl print face: off white with a faint fibre tooth and floor soiling
        const v = 0.935 - (soil[i] - 0.5) * 0.09 + (fibre[i] - 0.5) * 0.035
        grey(out, v)
      },
      (g, size) => {
        const r = seededRandom(4441)
        for (let cy = 0; cy < TAG_ATLAS_CELLS; cy++) {
          for (let cx = 0; cx < TAG_ATLAS_CELLS; cx++) {
            const ox = cx * cell
            const oy = cy * cell
            // 10 x 10 tag units: white quiet ring, dark border ring, 6x6 payload
            const span = cell * 0.68
            const u = span / 10
            const tx = ox + (cell - span) / 2
            const ty = oy + (cell - span) / 2
            g.fillStyle = '#6f747b'
            g.fillRect(tx + u, ty + u, span - 2 * u, span - 2 * u)
            g.fillStyle = '#edeff2'
            for (let by = 0; by < 6; by++) {
              for (let bx = 0; bx < 6; bx++) {
                if (r() > 0.5) g.fillRect(tx + (bx + 2) * u, ty + (by + 2) * u, u, u)
              }
            }
            // a printed ident in the quiet zone: the kind of label a lab adds so
            // it can say which mat a detection came from
            g.fillStyle = '#9ba1a9'
            g.font = 'bold ' + Math.round(cell * 0.05) + 'px Helvetica, Arial, sans-serif'
            g.textAlign = 'center'
            g.textBaseline = 'alphabetic'
            g.fillText('36H11 ' + String(cy * TAG_ATLAS_CELLS + cx + 101), ox + cell / 2, oy + cell - cell * 0.045)
          }
        }
        // scuffing, concentrated toward the mat edges where feet land
        for (let i = 0; i < 180; i++) {
          const x = r() * size
          const y = r() * size
          g.strokeStyle = 'rgba(150,156,164,' + (0.03 + r() * 0.07).toFixed(3) + ')'
          g.lineWidth = size * (0.0015 + r() * 0.004)
          g.beginPath()
          g.moveTo(x, y)
          g.lineTo(x + (r() - 0.5) * size * 0.05, y + (r() - 0.5) * size * 0.05)
          g.stroke()
        }
      },
    )

    const rough = paint(S, (_x, _y, i, out) => {
      // matte print, slightly glossier where it has been polished by traffic
      grey(out, 0.8 - (soil[i] - 0.5) * 0.12 + (fibre[i] - 0.5) * 0.06)
    })

    // Atlas cells must not bleed into one another, so no wrapping. Every cell
    // has the same off-white quiet zone at its border, which hides what mip
    // filtering does leak across the cell edges.
    const o: TexOpts = { clamp: true }
    return { map: colourTex(colour, o), roughnessMap: dataTex(rough, o) }
  })
}

// ---------------------------------------------------------------------------
// floor graphics: spawn pad, hazard tape
// ---------------------------------------------------------------------------

/**
 * The spawn pad, painted as one decal rather than a stack of ring meshes: the
 * concentric rings and the four registration ticks are a single quad, and the
 * paint can be worn at the edges the way a real pad is.
 *
 * Blue (#1769AA) is reserved by the presentation palette for control, and the
 * pad is the only place it touches the floor.
 */
export function getSpawnPad(): LabMaps {
  return memo('spawnpad', () => {
    const S = 512
    const h = S / 2
    const noise = fbm(S, 24, 3, 131)

    // Muted toward the floor: line paint on concrete is never the saturated
    // swatch, and a pad that reads at full strength pulls the eye off the
    // airframe standing on it.
    const colour = paint(S, (_x, _y, _i, out) => {
      out[0] = 0x3d / 255
      out[1] = 0x6d / 255
      out[2] = 0x95 / 255
    })

    // Coverage, not colour: where there is paint and how worn it is.
    const alpha = paint(
      S,
      (_x, _y, _i, out) => grey(out, 0),
      (g, size) => {
        g.strokeStyle = '#ffffff'
        g.lineCap = 'butt'
        // two concentric rings, the outer one thinner
        for (const [rad, w, a] of [
          [0.2, 0.014, 0.62],
          [0.33, 0.009, 0.44],
          [0.44, 0.006, 0.28],
        ] as Array<[number, number, number]>) {
          g.globalAlpha = a
          g.lineWidth = size * w
          g.beginPath()
          g.arc(h, h, size * rad, 0, Math.PI * 2)
          g.stroke()
        }
        // four registration ticks on the cardinals
        g.globalAlpha = 0.6
        g.lineWidth = size * 0.009
        for (let k = 0; k < 4; k++) {
          const a = (k * Math.PI) / 2
          const c = Math.cos(a)
          const s = Math.sin(a)
          g.beginPath()
          g.moveTo(h + c * size * 0.08, h + s * size * 0.08)
          g.lineTo(h + c * size * 0.165, h + s * size * 0.165)
          g.stroke()
        }
        g.globalAlpha = 1
        // chew the paint back: a pad that has been landed on a hundred times
        const r = seededRandom(515)
        g.globalCompositeOperation = 'destination-out'
        for (let i = 0; i < 420; i++) {
          const x = r() * size
          const y = r() * size
          const rad = size * (0.002 + r() * 0.012)
          g.fillStyle = 'rgba(0,0,0,' + (0.25 + r() * 0.6).toFixed(3) + ')'
          g.beginPath()
          g.arc(x, y, rad, 0, Math.PI * 2)
          g.fill()
        }
        g.globalCompositeOperation = 'source-over'
      },
    )

    const rough = paint(S, (_x, _y, i, out) => grey(out, 0.44 + (noise[i] - 0.5) * 0.2))

    const o: TexOpts = { clamp: true }
    return { map: colourTex(colour, o), alphaMap: dataTex(alpha, o), roughnessMap: dataTex(rough, o) }
  })
}

/** How many metres one tile of the hazard-tape texture covers along its run. */
export const TAPE_TILE_M = 0.3

/**
 * Yellow-and-grey hazard tape. Drawn at 45 degrees across the tile so the
 * stripes come out as chevrons along a strip that is 75 mm wide, and worn
 * through to the concrete in places, with the alpha nibbled at the tile ends so
 * a run can be made to look peeled.
 */
export function getHazardTape(): LabMaps {
  return memo('tape', () => {
    const S = 512
    const dirt = fbm(S, 18, 3, 211)

    const colour = paint(
      S,
      (_x, _y, _i, out) => grey(out, 0.22),
      (g, size) => {
        // chevrons: 45 deg bands, four yellow per tile
        g.save()
        g.translate(size / 2, size / 2)
        g.rotate(Math.PI / 4)
        const band = (size * 1.6) / 8
        for (let i = -6; i < 6; i++) {
          g.fillStyle = i % 2 === 0 ? '#FFC83D' : '#2f333a'
          g.fillRect(-size, i * band, size * 2, band)
        }
        g.restore()
        // grime and tread wear over the top
        const r = seededRandom(733)
        for (let i = 0; i < 220; i++) {
          const x = r() * size
          const y = r() * size
          g.fillStyle = 'rgba(32,35,41,' + (0.05 + r() * 0.14).toFixed(3) + ')'
          g.beginPath()
          g.ellipse(x, y, size * (0.004 + r() * 0.03), size * (0.003 + r() * 0.012), r() * 3.14, 0, Math.PI * 2)
          g.fill()
        }
        for (let i = 0; i < 60; i++) {
          const x = r() * size
          const y = r() * size
          g.strokeStyle = 'rgba(214,218,223,' + (0.08 + r() * 0.18).toFixed(3) + ')'
          g.lineWidth = size * (0.002 + r() * 0.005)
          g.beginPath()
          g.moveTo(x, y)
          g.lineTo(x + (r() - 0.5) * size * 0.2, y + (r() - 0.5) * size * 0.06)
          g.stroke()
        }
      },
    )

    const alpha = paint(
      S,
      (_x, _y, _i, out) => grey(out, 1),
      (g, size) => {
        const r = seededRandom(881)
        g.globalCompositeOperation = 'destination-out'
        // lifted edges along the long sides, and bites taken out of the surface
        for (let i = 0; i < 70; i++) {
          const x = r() * size
          const edge = r() < 0.5 ? 0 : size
          g.fillStyle = 'rgba(0,0,0,' + (0.4 + r() * 0.6).toFixed(3) + ')'
          g.beginPath()
          g.ellipse(x, edge, size * (0.01 + r() * 0.05), size * (0.01 + r() * 0.07), 0, 0, Math.PI * 2)
          g.fill()
        }
        for (let i = 0; i < 90; i++) {
          g.fillStyle = 'rgba(0,0,0,' + (0.2 + r() * 0.5).toFixed(3) + ')'
          g.beginPath()
          g.arc(r() * size, r() * size, size * (0.002 + r() * 0.01), 0, Math.PI * 2)
          g.fill()
        }
        g.globalCompositeOperation = 'source-over'
      },
    )

    const rough = paint(S, (_x, _y, i, out) => grey(out, 0.52 + (dirt[i] - 0.5) * 0.26))

    // UVs for the tape runs are authored in metres / TAPE_TILE_M, so repeat is 1.
    return { map: colourTex(colour), alphaMap: dataTex(alpha), roughnessMap: dataTex(rough) }
  })
}

// ---------------------------------------------------------------------------
// cage: netting and aluminium
// ---------------------------------------------------------------------------

/** How many metres one tile of the net texture covers. 20 mm strand pitch. */
export const NET_TILE_M = 0.24

/**
 * Knotted safety net. Real geometry with an alpha map rather than a line grid:
 * the knots thicken at the intersections and the strands are not perfectly
 * straight, which is what makes a net read as a net at a glance.
 */
export function getNet(): LabMaps {
  return memo('net', () => {
    const S = 512
    const cells = 12

    const strands = (g: CanvasRenderingContext2D, size: number, light: string, knot: string) => {
      const step = size / cells
      g.lineCap = 'round'
      g.strokeStyle = light
      // Thin. A 2 mm strand at this tile is about this wide, and anything more
      // mids the panel out into a grey hatch once it is more than a metre away.
      g.lineWidth = size * 0.0055
      for (let i = 0; i <= cells; i++) {
        const p = i * step
        // a shallow wobble: a tensioned net is never dead straight
        g.beginPath()
        for (let t = 0; t <= cells; t++) {
          const q = t * step
          const off = Math.sin((t / cells) * Math.PI * 2 + i) * size * 0.004
          t === 0 ? g.moveTo(p + off, q) : g.lineTo(p + off, q)
        }
        g.stroke()
        g.beginPath()
        for (let t = 0; t <= cells; t++) {
          const q = t * step
          const off = Math.sin((t / cells) * Math.PI * 2 + i * 1.7) * size * 0.004
          t === 0 ? g.moveTo(q, p + off) : g.lineTo(q, p + off)
        }
        g.stroke()
      }
      g.fillStyle = knot
      for (let i = 0; i <= cells; i++) {
        for (let j = 0; j <= cells; j++) {
          g.beginPath()
          g.arc(i * step, j * step, size * 0.0092, 0, Math.PI * 2)
          g.fill()
        }
      }
    }

    // Albedo: not pure black. A strand catches a sliver of the troffers, and a
    // net that is truly black just punches holes in the image.
    const colour = paint(S, (_x, _y, _i, out) => grey(out, 0.05), (g, size) =>
      strands(g, size, '#2a2d33', '#3a3f49'),
    )
    const alpha = paint(S, (_x, _y, _i, out) => grey(out, 0), (g, size) =>
      strands(g, size, '#ffffff', '#ffffff'),
    )
    const rough = paint(S, (_x, _y, _i, out) => grey(out, 0.62), (g, size) =>
      strands(g, size, '#7a7a7a', '#6a6a6a'),
    )

    // Net panel UVs are authored in metres / NET_TILE_M, so repeat is 1.
    return { map: colourTex(colour), alphaMap: dataTex(alpha), roughnessMap: dataTex(rough) }
  })
}

/**
 * Brushed aluminium for the extrusion. The grain runs along u, which for an
 * ExtrudeGeometry means along the length of the beam - the direction a mill
 * actually leaves it. The slots in the profile are geometry, not texture; the
 * texture only has to make the flats catch light unevenly.
 */
export function getAluminium(): LabMaps {
  return memo('aluminium', () => {
    const S = 512
    const streak = noiseField(S, 256, 311)
    const fine = noiseField(S, 512, 313)
    const blotch = fbm(S, 6, 3, 317)

    // Row-constant noise gives the directional grain; `fine` breaks it up.
    const grain = (x: number, y: number) => {
      const row = streak[y * S + ((x * 0.07) | 0) % S]
      return row * 0.75 + fine[y * S + x] * 0.25
    }

    const colour = paint(S, (x, y, i, out) => {
      const v = 0.6 + (grain(x, y) - 0.5) * 0.1 + (blotch[i] - 0.5) * 0.07
      const c = clamp01(v)
      out[0] = c
      out[1] = c * 0.998
      out[2] = c * 0.99
    })

    const rough = paint(S, (x, y, i, out) => {
      // anisotropic-ish: the grain modulates roughness much harder than albedo,
      // which is what sells brushed metal under a moving highlight
      grey(out, 0.3 + (grain(x, y) - 0.5) * 0.3 + (blotch[i] - 0.5) * 0.08)
    })

    const height = paint(S, (x, y, _i, out) => grey(out, 0.5 + (grain(x, y) - 0.5) * 0.6))

    // ExtrudeGeometry's default UV generator works in object units, i.e. metres,
    // so a repeat of 2.5 makes one texture tile cover 0.4 m of beam.
    const o: TexOpts = { repeat: [2.5, 2.5] }
    return {
      map: colourTex(colour, o),
      roughnessMap: dataTex(rough, o),
      normalMap: dataTex(normalCanvas(readHeight(height), S, 0.6), o),
    }
  })
}

// ---------------------------------------------------------------------------
// ceiling
// ---------------------------------------------------------------------------

/** One acoustic tile: 0.6 m, mapped 0..1 over a single instance. */
export function getCeilingTile(): LabMaps {
  return memo('ceilingtile', () => {
    const S = 512
    const base = fbm(S, 10, 3, 409)
    const tooth = noiseField(S, 300, 411)

    const fissures = (g: CanvasRenderingContext2D, size: number, dark: string) => {
      const r = seededRandom(1201)
      // mineral-fibre tile: short random fissures plus pinholes
      g.strokeStyle = dark
      g.lineCap = 'round'
      for (let i = 0; i < 260; i++) {
        const x = r() * size
        const y = r() * size
        const len = size * (0.01 + r() * 0.06)
        const a = r() * Math.PI * 2
        g.globalAlpha = 0.1 + r() * 0.3
        g.lineWidth = size * (0.002 + r() * 0.005)
        g.beginPath()
        g.moveTo(x, y)
        g.quadraticCurveTo(
          x + Math.cos(a + 0.9) * len * 0.6,
          y + Math.sin(a + 0.9) * len * 0.6,
          x + Math.cos(a) * len,
          y + Math.sin(a) * len,
        )
        g.stroke()
      }
      g.fillStyle = dark
      for (let i = 0; i < 900; i++) {
        g.globalAlpha = 0.08 + r() * 0.22
        g.beginPath()
        g.arc(r() * size, r() * size, size * (0.0015 + r() * 0.0035), 0, Math.PI * 2)
        g.fill()
      }
      g.globalAlpha = 1
    }

    const colour = paint(
      S,
      (_x, _y, i, out) => grey(out, 0.9 + (base[i] - 0.5) * 0.05 + (tooth[i] - 0.5) * 0.03),
      (g, size) => fissures(g, size, '#9fa5ad'),
    )
    const rough = paint(
      S,
      (_x, _y, i, out) => grey(out, 0.92 + (tooth[i] - 0.5) * 0.06),
      (g, size) => fissures(g, size, '#ffffff'),
    )
    const height = paint(
      S,
      (_x, _y, i, out) => grey(out, 0.6 + (tooth[i] - 0.5) * 0.4 + (base[i] - 0.5) * 0.2),
      (g, size) => fissures(g, size, '#303030'),
    )

    const o: TexOpts = { clamp: true }
    return {
      map: colourTex(colour, o),
      roughnessMap: dataTex(rough, o),
      normalMap: dataTex(normalCanvas(readHeight(height), S, 0.9), o),
    }
  })
}

/**
 * LED troffer diffuser. Fine prismatic ribs plus a gentle lamp-bar hot spot:
 * the ribs are what tell the eye this is a fixture and not a white rectangle,
 * and they survive the bloom pass because they modulate the emissive map.
 */
export function getDiffuser(): LabMaps {
  return memo('diffuser', () => {
    const S = 512
    const mottle = fbm(S, 8, 2, 503)

    const colour = paint(S, (x, _y, i, out) => {
      const rib = 0.9 + 0.1 * Math.cos((x / S) * Math.PI * 2 * 48)
      // two lamp bars behind the diffuser, so the panel is not flat
      const bars = 0.86 + 0.14 * Math.abs(Math.sin((x / S) * Math.PI * 2))
      grey(out, clamp01(rib * bars * (0.95 + (mottle[i] - 0.5) * 0.08)))
    })
    const rough = paint(S, (x, _y, _i, out) => grey(out, 0.34 + 0.08 * Math.cos((x / S) * Math.PI * 2 * 48)))

    // One tile per 0.6 m of a 1.2 x 0.6 m fixture keeps the ribs square.
    const o: TexOpts = { repeat: [2, 1] }
    const panel = colourTex(colour, o)
    return { map: panel, emissiveMap: panel, roughnessMap: dataTex(rough, o) }
  })
}

// ---------------------------------------------------------------------------
// walls
// ---------------------------------------------------------------------------

/** One tile of block wall covers 1.6 m across by 0.8 m up: 4 blocks, 4 courses. */
export const BLOCK_TILE: [number, number] = [1.6, 0.8]

/**
 * Painted cinder block. Running bond, 400 x 200 mm blocks, 10 mm joints, under
 * enough coats of white that the block texture is softened but the courses are
 * still unmistakable. The roller stipple is the detail that stops a white wall
 * from looking like a clipped highlight.
 */
export function getBlockWall(): LabMaps {
  return memo('blockwall', () => {
    const S = 512
    const stipple = noiseField(S, 220, 601)
    const broad = fbm(S, 4, 3, 607)
    const aggregate = fbm(S, 40, 2, 611)

    const courses = (g: CanvasRenderingContext2D, size: number, mode: 'colour' | 'rough' | 'height') => {
      const rows = 4
      const cols = 4
      const ch = size / rows
      const cw = size / cols
      const joint = size * 0.0075 // 10 mm at 1.6 m per 512 px, near enough
      const r = seededRandom(1777)
      g.strokeStyle = mode === 'colour' ? '#cfd3d9' : mode === 'rough' ? '#e8e8e8' : '#2a2a2a'
      g.lineWidth = joint
      for (let row = 0; row < rows; row++) {
        const y = row * ch
        // bed joint
        g.beginPath()
        g.moveTo(0, y)
        g.lineTo(size, y)
        g.stroke()
        // head joints, offset half a block on alternate courses
        const shift = (row % 2) * (cw / 2)
        for (let c = -1; c <= cols; c++) {
          const x = c * cw + shift
          g.beginPath()
          g.moveTo(x, y)
          g.lineTo(x, y + ch)
          g.stroke()
          // every block takes paint slightly differently
          if (mode !== 'height') {
            const t = r()
            g.fillStyle =
              mode === 'colour'
                ? 'rgba(255,255,255,' + (t * 0.09).toFixed(3) + ')'
                : 'rgba(255,255,255,' + (t * 0.12).toFixed(3) + ')'
            g.fillRect(x + joint, y + joint, cw - joint * 2, ch - joint * 2)
          }
        }
      }
    }

    const colour = paint(
      S,
      (_x, _y, i, out) => {
        // white paint, but a warm-free neutral white, not a blown one
        const v = 0.9 + (broad[i] - 0.5) * 0.05 + (stipple[i] - 0.5) * 0.05 + (aggregate[i] - 0.5) * 0.02
        grey(out, v)
      },
      (g, size) => courses(g, size, 'colour'),
    )
    const rough = paint(
      S,
      (_x, _y, i, out) => grey(out, 0.68 + (stipple[i] - 0.5) * 0.14 + (broad[i] - 0.5) * 0.08),
      (g, size) => courses(g, size, 'rough'),
    )
    const height = paint(
      S,
      (_x, _y, i, out) => grey(out, 0.62 + (aggregate[i] - 0.5) * 0.35 + (stipple[i] - 0.5) * 0.18),
      (g, size) => courses(g, size, 'height'),
    )

    // Wall UVs are authored in metres / BLOCK_TILE, so repeat is 1.
    return {
      map: colourTex(colour),
      roughnessMap: dataTex(rough),
      normalMap: dataTex(normalCanvas(readHeight(height), S, 1.1)),
    }
  })
}

/**
 * The grey smear every lab wall carries at knee height, where cases, trolleys
 * and boots have been dragged along it. Applied as a separate alpha-mapped band
 * because it is a feature of a wall's height, not of a tiling texture.
 */
export function getScuffBand(): LabMaps {
  return memo('scuffband', () => {
    const S = 256
    const colour = paint(S, (_x, _y, _i, out) => grey(out, 0.26))
    const alpha = paint(
      S,
      (_x, _y, _i, out) => grey(out, 0),
      (g, size) => {
        const r = seededRandom(2203)
        for (let i = 0; i < 150; i++) {
          const y = size * (0.25 + r() * 0.5)
          const x = r() * size
          const len = size * (0.05 + r() * 0.45)
          g.strokeStyle = 'rgba(255,255,255,' + (0.05 + r() * 0.2).toFixed(3) + ')'
          g.lineWidth = size * (0.004 + r() * 0.02)
          g.beginPath()
          g.moveTo(x, y)
          g.lineTo(x + len, y + (r() - 0.5) * size * 0.06)
          g.stroke()
        }
      },
    )
    return { map: colourTex(colour), alphaMap: dataTex(alpha) }
  })
}

/**
 * Whiteboard surface. The ghosting - what a board looks like after a year of
 * being wiped rather than cleaned - is the whole point; the marks are
 * deliberately illegible so nothing in the frame invites reading.
 */
export function getWhiteboard(): LabMaps {
  return memo('whiteboard', () => {
    const S = 512
    const wipe = fbm(S, 5, 3, 1301)

    const colour = paint(
      S,
      (_x, _y, i, out) => grey(out, 0.965 + (wipe[i] - 0.5) * 0.03),
      (g, size) => {
        const r = seededRandom(1409)
        // ghosted strokes: arcs, boxes and connector lines, all very faint
        for (let i = 0; i < 26; i++) {
          const x = size * (0.06 + r() * 0.86)
          const y = size * (0.1 + r() * 0.78)
          g.strokeStyle = 'rgba(120,127,137,' + (0.04 + r() * 0.07).toFixed(3) + ')'
          g.lineWidth = size * (0.004 + r() * 0.006)
          if (r() < 0.45) {
            const w = size * (0.06 + r() * 0.18)
            const h = size * (0.04 + r() * 0.1)
            g.strokeRect(x, y, w, h)
          } else {
            g.beginPath()
            g.moveTo(x, y)
            g.quadraticCurveTo(
              x + (r() - 0.5) * size * 0.3,
              y + (r() - 0.5) * size * 0.2,
              x + (r() - 0.3) * size * 0.4,
              y + (r() - 0.3) * size * 0.3,
            )
            g.stroke()
          }
        }
        // the horizontal smear of a dry eraser pushed across the board
        for (let i = 0; i < 40; i++) {
          const y = r() * size
          g.strokeStyle = 'rgba(150,157,166,' + (0.02 + r() * 0.045).toFixed(3) + ')'
          g.lineWidth = size * (0.01 + r() * 0.04)
          g.beginPath()
          g.moveTo(0, y)
          g.bezierCurveTo(size * 0.3, y + (r() - 0.5) * 20, size * 0.7, y + (r() - 0.5) * 20, size, y)
          g.stroke()
        }
      },
    )
    const rough = paint(S, (_x, _y, i, out) => grey(out, 0.1 + (wipe[i] - 0.5) * 0.12))
    const o: TexOpts = { clamp: true }
    return { map: colourTex(colour, o), roughnessMap: dataTex(rough, o) }
  })
}

// ---------------------------------------------------------------------------
// equipment
// ---------------------------------------------------------------------------

/** Grey laminate bench top, 0.8 m per tile. */
export function getBenchTop(): LabMaps {
  return memo('benchtop', () => {
    const S = 512
    const speck = noiseField(S, 400, 1601)
    const broad = fbm(S, 7, 3, 1607)

    const colour = paint(
      S,
      (_x, _y, i, out) => grey(out, 0.63 + (speck[i] - 0.5) * 0.09 + (broad[i] - 0.5) * 0.05),
      (g, size) => {
        const r = seededRandom(1663)
        for (let i = 0; i < 200; i++) {
          const x = r() * size
          const y = r() * size
          g.strokeStyle = 'rgba(220,224,229,' + (0.05 + r() * 0.14).toFixed(3) + ')'
          g.lineWidth = size * (0.0015 + r() * 0.0025)
          g.beginPath()
          g.moveTo(x, y)
          g.lineTo(x + (r() - 0.5) * size * 0.3, y + (r() - 0.5) * size * 0.04)
          g.stroke()
        }
        for (let i = 0; i < 24; i++) {
          g.fillStyle = 'rgba(40,44,51,' + (0.04 + r() * 0.08).toFixed(3) + ')'
          g.beginPath()
          g.ellipse(r() * size, r() * size, size * (0.01 + r() * 0.04), size * (0.01 + r() * 0.035), r() * 3, 0, 6.3)
          g.fill()
        }
      },
    )
    const rough = paint(S, (_x, _y, i, out) => grey(out, 0.4 + (broad[i] - 0.5) * 0.18 + (speck[i] - 0.5) * 0.06))
    // The bench top is 0.66 m deep by 2.4 m long and a BoxGeometry maps u to x
    // and v to z on its top face, so the length axis is the one that repeats.
    const o: TexOpts = { repeat: [1, 3] }
    return { map: colourTex(colour, o), roughnessMap: dataTex(rough, o) }
  })
}

/** Textured black ABS flight-case shell, with the pebble grain moulded in. */
export function getCaseShell(): LabMaps {
  return memo('caseshell', () => {
    const S = 512
    const pebble = noiseField(S, 170, 1901)
    const fine = noiseField(S, 420, 1907)
    const colour = paint(S, (_x, _y, i, out) => grey(out, 0.1 + (pebble[i] - 0.5) * 0.05 + (fine[i] - 0.5) * 0.03))
    const rough = paint(S, (_x, _y, i, out) => grey(out, 0.55 + (pebble[i] - 0.5) * 0.22 + (fine[i] - 0.5) * 0.08))
    const height = paint(S, (_x, _y, i, out) => grey(out, 0.5 + (pebble[i] - 0.5) * 0.7 + (fine[i] - 0.5) * 0.3))
    const o: TexOpts = { repeat: [2, 2] }
    return {
      map: colourTex(colour, o),
      roughnessMap: dataTex(rough, o),
      normalMap: dataTex(normalCanvas(readHeight(height), S, 1.3), o),
    }
  })
}

/**
 * The ground-station laptop screen. Dim grey UI furniture at a size that can
 * never resolve into words, and bright enough in the emissive channel to be
 * one of the few things in the room that the bloom pass is allowed to catch.
 */
export function getScreen(): LabMaps {
  return memo('screen', () => {
    const S = 256
    const colour = paint(
      S,
      (_x, _y, _i, out) => grey(out, 0.06),
      (g, size) => {
        const r = seededRandom(2609)
        // header bar
        g.fillStyle = '#3d434d'
        g.fillRect(0, 0, size, size * 0.07)
        // a left rail and a stack of rows: layout, not content
        g.fillStyle = '#23272e'
        g.fillRect(0, size * 0.07, size * 0.22, size)
        for (let i = 0; i < 26; i++) {
          const y = size * (0.1 + i * 0.034)
          g.fillStyle = 'rgba(150,157,166,' + (0.1 + r() * 0.5).toFixed(2) + ')'
          g.fillRect(size * 0.25, y, size * (0.1 + r() * 0.6), size * 0.012)
          if (r() < 0.4) g.fillRect(size * 0.03, y, size * (0.04 + r() * 0.12), size * 0.012)
        }
        // a plot panel, drawn as a faint polyline
        g.strokeStyle = 'rgba(200,206,214,0.55)'
        g.lineWidth = size * 0.006
        g.beginPath()
        for (let i = 0; i <= 40; i++) {
          const x = size * 0.26 + (i / 40) * size * 0.68
          const y = size * 0.78 + Math.sin(i * 0.7 + r() * 0.2) * size * 0.05
          i === 0 ? g.moveTo(x, y) : g.lineTo(x, y)
        }
        g.stroke()
      },
    )
    const panel = colourTex(colour, { clamp: true })
    return { map: panel, emissiveMap: panel }
  })
}
