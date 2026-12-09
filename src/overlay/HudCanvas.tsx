/**
 * Everything drawn over the two viewports: the camera-feed furniture, the
 * YOLO boxes, the crosshair and the pixel-offset construction.
 *
 * It is one 2D canvas repainted each animation frame rather than React
 * elements, so the overlay can track the 3D at full rate without a single
 * component re-render.
 */

import { useEffect, useRef } from 'react'
import * as THREE from 'three'
import { ambient } from '../show/ambient'
import { useShow } from '../show/store'
import { viewState, type Rect } from '../three/viewState'
import { projectBox, projectPoint, type Box2 } from './projection'
import { DUCKIE, STOP_SIGN, colorShareAt, confidenceAt, droneAt } from '../show/flightPlan'
import { toWorld } from '../three/Props'
import { MISSION, sceneById } from '../show/timeline'
import { C } from '../ui/theme'
import { lerp, ramp, smootherstep } from '../lib/math'
import { CONTROL, DETECTOR } from '../show/facts'

const FONT = '"IBM Plex Mono", ui-monospace, SFMono-Regular, Menlo, monospace'

interface PropDef {
  key: 'duckie' | 'stopSign'
  center: THREE.Vector3
  half: THREE.Vector3
  coco: string
  cocoId: number
  label: string
  color: string
  swatch: string
}

const PROPS: PropDef[] = [
  {
    key: 'duckie',
    center: new THREE.Vector3(...toWorld(DUCKIE.x, DUCKIE.y, 0.042)),
    half: new THREE.Vector3(0.035, 0.042, 0.04),
    coco: 'sports_ball',
    cocoId: 32,
    label: 'duckie',
    color: 'yellow',
    swatch: C.yellow,
  },
  {
    key: 'stopSign',
    center: new THREE.Vector3(...toWorld(STOP_SIGN.x, STOP_SIGN.y, 0.188)),
    half: new THREE.Vector3(0.062, 0.07, 0.03),
    coco: 'stop_sign',
    cocoId: 11,
    label: 'stop sign',
    color: 'red',
    swatch: '#C0211B',
  },
]

/* ------------------------------------------------------------------ */

function roundRect(g: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  const rr = Math.min(r, w / 2, h / 2)
  g.beginPath()
  g.moveTo(x + rr, y)
  g.arcTo(x + w, y, x + w, y + h, rr)
  g.arcTo(x + w, y + h, x, y + h, rr)
  g.arcTo(x, y + h, x, y, rr)
  g.arcTo(x, y, x + w, y, rr)
  g.closePath()
}

function clipRect(g: CanvasRenderingContext2D, r: Rect) {
  g.beginPath()
  g.rect(r.x, r.y, r.w, r.h)
  g.clip()
}

/** Corner ticks, the way a capture frame is marked. */
function frameCorners(g: CanvasRenderingContext2D, r: Rect, color: string, len = 16, alpha = 1) {
  g.save()
  g.globalAlpha = alpha
  g.strokeStyle = color
  g.lineWidth = 2
  const pts: Array<[number, number, number, number]> = [
    [r.x, r.y, 1, 1],
    [r.x + r.w, r.y, -1, 1],
    [r.x, r.y + r.h, 1, -1],
    [r.x + r.w, r.y + r.h, -1, -1],
  ]
  for (const [x, y, sx, sy] of pts) {
    g.beginPath()
    g.moveTo(x + sx * len, y)
    g.lineTo(x, y)
    g.lineTo(x, y + sy * len)
    g.stroke()
  }
  g.restore()
}

function label(
  g: CanvasRenderingContext2D,
  x: number,
  y: number,
  text: string,
  bg: string,
  fg: string,
  size = 14,
  /** Keeps the chip inside a viewport instead of letting it run off the edge. */
  bounds?: Rect,
) {
  g.font = `600 ${size}px ${FONT}`
  const w = g.measureText(text).width + 12
  const h = size + 9
  if (bounds) x = Math.min(Math.max(x, bounds.x + 2), bounds.x + bounds.w - w - 2)
  g.fillStyle = bg
  roundRect(g, x, y - h, w, h, 3)
  g.fill()
  g.fillStyle = fg
  g.textBaseline = 'middle'
  g.textAlign = 'left'
  g.fillText(text, x + 6, y - h / 2 + 0.5)
  return { w, x }
}

/** The scanline wash that marks a live camera feed. */
function feedTexture(g: CanvasRenderingContext2D, r: Rect, t: number, alpha: number) {
  if (alpha <= 0.01) return
  g.save()
  clipRect(g, r)
  g.globalAlpha = alpha * 0.055
  g.fillStyle = '#ffffff'
  for (let y = r.y + ((t * 26) % 4); y < r.y + r.h; y += 4) {
    g.fillRect(r.x, y, r.w, 1)
  }
  // a slow sweep bar
  g.globalAlpha = alpha * 0.05
  const sweep = r.y + ((t * 0.18) % 1) * r.h
  const grd = g.createLinearGradient(0, sweep - 40, 0, sweep + 40)
  grd.addColorStop(0, 'rgba(255,255,255,0)')
  grd.addColorStop(0.5, 'rgba(255,255,255,1)')
  grd.addColorStop(1, 'rgba(255,255,255,0)')
  g.fillStyle = grd
  g.fillRect(r.x, sweep - 40, r.w, 80)
  // vignette
  g.globalAlpha = alpha
  const vg = g.createRadialGradient(
    r.x + r.w / 2,
    r.y + r.h / 2,
    Math.min(r.w, r.h) * 0.44,
    r.x + r.w / 2,
    r.y + r.h / 2,
    Math.max(r.w, r.h) * 0.76,
  )
  vg.addColorStop(0, 'rgba(0,0,0,0)')
  // Light. The inset already sits in the composite's own vignette, and two
  // stacked falloffs turned the small feed into a dark square.
  vg.addColorStop(1, 'rgba(11,19,25,0.26)')
  g.fillStyle = vg
  g.fillRect(r.x, r.y, r.w, r.h)
  g.restore()
}

/* ------------------------------------------------------------------ */

export function HudCanvas() {
  const ref = useRef<HTMLCanvasElement>(null)
  const raf = useRef(0)

  useEffect(() => {
    const cv = ref.current!
    const g = cv.getContext('2d')!

    const resize = () => {
      const dpr = Math.min(window.devicePixelRatio || 1, 2)
      cv.width = Math.floor(window.innerWidth * dpr)
      cv.height = Math.floor(window.innerHeight * dpr)
      cv.style.width = `${window.innerWidth}px`
      cv.style.height = `${window.innerHeight}px`
      g.setTransform(dpr, 0, 0, dpr, 0, 0)
    }
    resize()
    window.addEventListener('resize', resize)

    const loop = () => {
      raf.current = requestAnimationFrame(loop)
      const t = useShow.getState().t
      g.save()
      g.clearRect(0, 0, window.innerWidth, window.innerHeight)
      paint(g, t)
      g.restore()
    }
    raf.current = requestAnimationFrame(loop)

    return () => {
      cancelAnimationFrame(raf.current)
      window.removeEventListener('resize', resize)
    }
  }, [])

  return (
    <canvas
      ref={ref}
      className="hud-canvas"
      aria-hidden
    />
  )
}

/* ------------------------------------------------------------------ */

function paint(g: CanvasRenderingContext2D, t: number) {
  const onb = viewState.onboard
  const ext = viewState.external
  const cam = viewState.onboardCamera
  const shown = viewState.onboardShown
  const weight = viewState.onboardWeight
  // Wall-clock time, for the parts of a live feed that must keep moving while
  // the mission is held: the scanline scroll and the recording pip.
  const amb = ambient()
  const d = droneAt(t, amb)

  const S = {
    detect: sceneById('detect'),
    localize: sceneById('localize'),
    search: sceneById('search'),
    control: sceneById('control'),
    approach: sceneById('approach'),
  }

  /* ---- external viewport chrome (only while it is an inset) ---- */
  if (weight > 0.1 && ext.w > 40 && viewState.externalShown > 0.02) {
    g.save()
    g.globalAlpha = weight * viewState.externalShown
    g.strokeStyle = C.g600
    g.lineWidth = 1
    g.strokeRect(ext.x + 0.5, ext.y + 0.5, ext.w - 1, ext.h - 1)
    label(g, ext.x, ext.y, 'EXTERNAL VIEW', C.black, C.white, 12, ext)
    g.restore()
  }

  if (shown < 0.02 || !cam || onb.w < 20) {
    drawExternalAnnotations(g, t, d)
    return
  }

  /* ---- onboard feed ---- */
  g.save()
  g.globalAlpha = shown

  feedTexture(g, onb, amb, 1)

  // frame + header
  g.strokeStyle = weight > 0.5 ? C.g500 : C.g600
  g.lineWidth = 1
  g.strokeRect(onb.x + 0.5, onb.y + 0.5, onb.w - 1, onb.h - 1)
  frameCorners(g, onb, C.yellow, Math.min(20, onb.w * 0.08), 0.85)

  const big = weight > 0.45
  const fs = big ? 14 : 9

  // top strip: what the feed is
  g.save()
  clipRect(g, onb)
  g.font = `600 ${fs}px ${FONT}`
  g.textBaseline = 'top'
  g.textAlign = 'left'
  g.fillStyle = C.white
  g.globalAlpha = shown * 0.9
  g.fillText('ONBOARD CAMERA', onb.x + 10, onb.y + 9)
  g.textAlign = 'right'
  g.fillStyle = C.g300
  const res = `${480}×${640}`
  g.fillText(res, onb.x + onb.w - 10, onb.y + 9)
  // Recording pip, placed off the measured width of the resolution so it
  // cannot sit on the first digit at a narrower inset.
  g.globalAlpha = shown * (0.45 + 0.55 * (0.5 + 0.5 * Math.sin(amb * 4)))
  g.fillStyle = C.yellow
  g.beginPath()
  g.arc(onb.x + onb.w - 20 - g.measureText(res).width, onb.y + 13.5, 3, 0, Math.PI * 2)
  g.fill()
  g.restore()

  // crosshair at the image centre
  const ccx = onb.x + onb.w / 2
  const ccy = onb.y + onb.h / 2
  const crossOn =
    ramp(t, S.detect.start, S.detect.start + 2) *
    (1 - ramp(t, MISSION.landTo - 3, MISSION.landTo - 1))
  if (crossOn > 0.01) {
    g.save()
    g.globalAlpha = shown * crossOn * 0.85
    g.strokeStyle = C.white
    g.lineWidth = 1
    const L = big ? 14 : 8
    g.beginPath()
    g.moveTo(ccx - L, ccy)
    g.lineTo(ccx - 3, ccy)
    g.moveTo(ccx + 3, ccy)
    g.lineTo(ccx + L, ccy)
    g.moveTo(ccx, ccy - L)
    g.lineTo(ccx, ccy - 3)
    g.moveTo(ccx, ccy + 3)
    g.lineTo(ccx, ccy + L)
    g.stroke()
    if (big) {
      g.globalAlpha = shown * crossOn * 0.55
      g.font = `500 14px ${FONT}`
      g.textAlign = 'left'
      g.textBaseline = 'middle'
      g.fillStyle = C.white
      g.fillText('MIDDLE OF THE PICTURE', ccx + L + 6, ccy)
    }
    g.restore()
  }

  /* ---- detections ---- */
  const activeKey = d.target
  // Before the first inference finishes, nothing is drawn: the audience sees
  // raw frames first, which is the point of the second scene.
  const inferenceOn = ramp(t, S.detect.start + 6, S.detect.start + 8)

  for (const p of PROPS) {
    const box = projectBox(p.center, p.half, cam, onb)
    if (!box.visible) continue
    if (box.x + box.w < onb.x || box.x > onb.x + onb.w) continue
    if (box.y + box.h < onb.y || box.y > onb.y + onb.h) continue

    const isActive = p.key === activeKey
    const conf = confidenceAt(t, p.key)
    const share = colorShareAt(t, p.key)
    // Only the requested class is a flight target; the other is drawn as a
    // rejected candidate, which is exactly the gate the detector applies.
    const accepted = isActive && conf >= DETECTOR.confidenceFloor && share >= 0.08

    let a = inferenceOn
    // The stop sign is the detection scene's subject, then hidden again until
    // the search finds it.
    if (p.key === 'stopSign' && t >= S.detect.end) a *= ramp(t, S.search.start + 6, S.search.start + 8)
    if (p.key === 'duckie' && t > S.search.start + 4) a *= 1 - ramp(t, S.search.start + 4, S.search.start + 8)
    if (a < 0.02) continue

    drawDetection(g, {
      g,
      box,
      rect: onb,
      prop: p,
      conf,
      share,
      accepted,
      alpha: shown * a,
      big,
      t,
      phase: d.phase,
    })
  }

  /* ---- pixel-offset construction, scene 5 ---- */
  const offOn =
    ramp(t, S.localize.start + 3, S.localize.start + 6) *
    (1 - ramp(t, S.localize.end - 2, S.localize.end))
  if (offOn > 0.01 && big) {
    const p = PROPS[0]
    const box = projectBox(p.center, p.half, cam, onb)
    if (box.visible) drawOffset(g, box, onb, shown * offOn, t)
  }

  /* ---- approach telemetry burnt into the feed ---- */
  if (t > S.control.start && t < MISSION.landTo - 1) {
    drawFeedTelemetry(g, onb, t, shown, big)
  }

  g.restore()
  drawExternalAnnotations(g, t, d)
}

/* ------------------------------------------------------------------ */

function drawDetection(
  _unused: unknown,
  o: {
    g: CanvasRenderingContext2D
    box: Box2
    rect: Rect
    prop: PropDef
    conf: number
    share: number
    accepted: boolean
    alpha: number
    big: boolean
    t: number
    phase: string
  },
) {
  const { g, box, rect, prop, conf, share, accepted, alpha, big, t } = o
  g.save()
  clipRect(g, rect)
  g.globalAlpha = alpha

  const stroke = accepted ? C.yellow : C.g400
  g.strokeStyle = stroke
  g.lineWidth = accepted ? 2 : 1
  if (!accepted) g.setLineDash([4, 4])
  g.strokeRect(box.x, box.y, box.w, box.h)
  g.setLineDash([])

  // corner emphasis
  if (accepted) {
    const L = Math.min(10, box.w * 0.3, box.h * 0.3)
    g.lineWidth = 3
    const pts: Array<[number, number, number, number]> = [
      [box.x, box.y, 1, 1],
      [box.x + box.w, box.y, -1, 1],
      [box.x, box.y + box.h, 1, -1],
      [box.x + box.w, box.y + box.h, -1, -1],
    ]
    for (const [x, y, sx, sy] of pts) {
      g.beginPath()
      g.moveTo(x + sx * L, y)
      g.lineTo(x, y)
      g.lineTo(x, y + sy * L)
      g.stroke()
    }
  }

  if (big || box.w > 44) {
    const size = big ? 14 : 9
    const text = accepted
      ? `${prop.coco} ${conf.toFixed(2)} · ${prop.color} ${share.toFixed(2)}`
      : `${prop.coco} ${conf.toFixed(2)} · not requested`
    const ly = box.y > rect.y + 26 ? box.y - 3 : box.y + box.h + size + 12
    const chipRoom: Rect = accepted && big
      ? { x: rect.x, y: rect.y, w: rect.w - 46, h: rect.h }
      : rect
    const { w, x: lx } = label(
      g,
      box.x,
      ly,
      text,
      accepted ? C.black : 'rgba(47,69,88,0.82)',
      accepted ? C.yellow : C.g300,
      size,
      chipRoom,
    )
    // class id chip
    if (accepted && big) {
      g.font = `600 ${size}px ${FONT}`
      g.fillStyle = C.yellow
      roundRect(g, lx + w + 4, ly - (size + 9), 42, size + 9, 3)
      g.fill()
      g.fillStyle = C.black
      g.textAlign = 'center'
      g.textBaseline = 'middle'
      g.fillText(`#${prop.cocoId}`, lx + w + 25, ly - (size + 9) / 2 + 0.5)
    }
  }

  // ROI hatch while HSV verification is running
  const hsvOn =
    ramp(t, sceneById('detect').start + 20, sceneById('detect').start + 22) *
    (1 - ramp(t, sceneById('detect').end - 2, sceneById('detect').end))
  if (accepted && hsvOn > 0.01 && big) {
    g.globalAlpha = alpha * hsvOn
    // the middle 60 % is the crop color_inside() actually samples
    const mx = box.x + box.w * 0.2
    const my = box.y + box.h * 0.2
    const mw = box.w * 0.6
    const mh = box.h * 0.6
    g.strokeStyle = prop.swatch
    g.lineWidth = 1
    g.setLineDash([3, 3])
    g.strokeRect(mx, my, mw, mh)
    g.setLineDash([])
    g.fillStyle = prop.swatch
    g.globalAlpha = alpha * hsvOn * 0.14
    g.fillRect(mx, my, mw, mh)
    g.globalAlpha = alpha * hsvOn
    g.font = `500 12px ${FONT}`
    g.fillStyle = prop.swatch
    g.textAlign = 'left'
    g.textBaseline = 'top'
    if (my + mh < rect.y + rect.h - 18) {
      g.fillText('colour checked here', mx, my + mh + 3)
    }
  }

  g.restore()
}

/** The Δu / Δv construction between the box centre and the image centre. */
function drawOffset(g: CanvasRenderingContext2D, box: Box2, rect: Rect, alpha: number, t: number) {
  const cx = rect.x + rect.w / 2
  const cy = rect.y + rect.h / 2
  const bx = box.x + box.w / 2
  const by = box.y + box.h / 2
  const k = smootherstep(ramp(t, sceneById('localize').start + 5, sceneById('localize').start + 8))

  g.save()
  clipRect(g, rect)
  g.globalAlpha = alpha

  // target centre marker
  g.strokeStyle = C.yellow
  g.lineWidth = 1.5
  g.beginPath()
  g.arc(bx, by, 5, 0, Math.PI * 2)
  g.stroke()
  g.beginPath()
  g.moveTo(bx - 9, by)
  g.lineTo(bx + 9, by)
  g.moveTo(bx, by - 9)
  g.lineTo(bx, by + 9)
  g.stroke()

  // Δu then Δv, drawn as an L so the two components read separately
  const ux = lerp(cx, bx, k)
  g.strokeStyle = C.blue
  g.lineWidth = 2
  g.setLineDash([5, 4])
  g.beginPath()
  g.moveTo(cx, cy)
  g.lineTo(ux, cy)
  g.stroke()
  if (k > 0.98) {
    g.beginPath()
    g.moveTo(bx, cy)
    g.lineTo(bx, by)
    g.stroke()
  }
  g.setLineDash([])

  g.font = `600 15px ${FONT}`
  g.textAlign = 'center'
  g.textBaseline = 'bottom'
  g.fillStyle = C.blue
  const du = (bx - cx) / (rect.w / 2)
  const dv = (by - cy) / (rect.h / 2)
  g.fillText(`left / right  ${du >= 0 ? '+' : ''}${du.toFixed(2)}`, (cx + ux) / 2, cy - 7)
  if (k > 0.98) {
    // Put the caption on whichever side of the vertical leg has room.
    const right = bx < rect.x + rect.w * 0.6
    g.save()
    g.translate(bx + (right ? 14 : -8), (cy + by) / 2)
    g.rotate(Math.PI / 2)
    g.textAlign = 'center'
    g.fillText(`up / down  ${dv >= 0 ? '+' : ''}${dv.toFixed(2)}`, 0, 0)
    g.restore()
  }
  g.restore()
}

/** A compact telemetry strip along the bottom of the onboard feed. */
function drawFeedTelemetry(
  g: CanvasRenderingContext2D,
  r: Rect,
  t: number,
  alpha: number,
  big: boolean,
) {
  const cam = viewState.onboardCamera
  if (!cam) return
  const box = projectBox(PROPS[1].center, PROPS[1].half, cam, r)
  const h = big ? 36 : 22
  const y = r.y + r.h - h
  g.save()
  clipRect(g, r)
  g.globalAlpha = alpha * 0.92
  g.fillStyle = 'rgba(47,69,88,0.82)'
  g.fillRect(r.x, y, r.w, h)
  g.globalAlpha = alpha
  g.font = `600 ${big ? 15 : 9}px ${FONT}`
  g.textBaseline = 'middle'
  const ex = box.visible ? box.errorX : NaN
  const area = box.visible ? box.area : 0
  const cells: Array<[string, string, string]> = [
    ['off-centre', Number.isNaN(ex) ? '--' : `${ex >= 0 ? '+' : ''}${ex.toFixed(2)}`, C.yellow],
    ['size', `${(area * 100).toFixed(1)} %`, C.yellow],
    ['speed', `${(droneAt(t).phase === 'approach' ? CONTROL.approachSpeed : 0).toFixed(2)} m/s`, C.blue],
  ]
  const cw = r.w / cells.length
  cells.forEach(([k, v, col], i) => {
    const x = r.x + i * cw + 8
    g.fillStyle = C.g400
    g.textAlign = 'left'
    g.fillText(k, x, y + h / 2)
    g.fillStyle = col
    g.fillText(v, x + (big ? 48 : 30), y + h / 2)
  })
  g.restore()
}

/* ------------------------------------------------------------------ */

/** Labels anchored to things in the external view: range line, nose vector. */
function drawExternalAnnotations(g: CanvasRenderingContext2D, t: number, d: ReturnType<typeof droneAt>) {
  const cam = viewState.externalCamera
  const r = viewState.external
  if (!cam || r.w < 120 || viewState.externalShown < 0.02) return

  const S = { control: sceneById('control'), approach: sceneById('approach') }
  const on =
    ramp(t, S.control.start + 20, S.control.start + 23) *
    (1 - ramp(t, MISSION.landTo - 4, MISSION.landTo - 2))
  if (on < 0.02) return

  const dronePt = projectPoint(new THREE.Vector3(d.x, d.z, -d.y), cam, r)
  const signPt = projectPoint(new THREE.Vector3(...toWorld(STOP_SIGN.x, STOP_SIGN.y, 0.19)), cam, r)
  if (!dronePt.infront || !signPt.infront) return

  const range = Math.hypot(STOP_SIGN.x - d.x, STOP_SIGN.y - d.y, STOP_SIGN.z - d.z)

  g.save()
  clipRect(g, r)
  g.globalAlpha = on

  // range line
  g.strokeStyle = C.blue
  g.lineWidth = 1.5
  g.setLineDash([6, 5])
  g.beginPath()
  g.moveTo(dronePt.x, dronePt.y)
  g.lineTo(signPt.x, signPt.y)
  g.stroke()
  g.setLineDash([])

  const mx = (dronePt.x + signPt.x) / 2
  const my = (dronePt.y + signPt.y) / 2
  label(g, mx - 46, my - 6, `SEPARATION  ${range.toFixed(2)} m`, C.blue, C.white, 13, r)
  // The honesty marker gets the same chip as the reading above it. Bare text
  // over a lit floor was unreadable at any size, and this is the one line
  // here that has to be read.
  label(
    g,
    mx - 46,
    my + 26,
    'DRAWN FOR THE SHOW · THE DRONE NEVER MEASURES THIS',
    'rgba(255,255,255,0.94)',
    C.g700,
    11,
    r,
  )

  g.restore()
}
