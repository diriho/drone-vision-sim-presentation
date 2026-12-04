/**
 * Projecting world geometry into a viewport.
 *
 * The bounding boxes in the onboard feed are produced by projecting the
 * prop's real bounding volume through the same camera that rendered the
 * frame, so a box can never drift away from the object it is drawn around.
 */

import * as THREE from 'three'
import type { Rect } from '../three/viewState'

const corner = new THREE.Vector3()

export interface Box2 {
  x: number
  y: number
  w: number
  h: number
  /** Fraction of the frame the box covers - the detector's `area`. */
  area: number
  /** Normalised image error of the box centre, the detector's own units. */
  errorX: number
  errorY: number
  visible: boolean
}

/**
 * Project an axis-aligned world box into viewport pixels.
 * `pad` grows the result slightly, the way a detector's box sits a little
 * outside the silhouette.
 */
export function projectBox(
  center: THREE.Vector3,
  half: THREE.Vector3,
  camera: THREE.PerspectiveCamera,
  rect: Rect,
  pad = 1.06,
): Box2 {
  let minX = Infinity
  let minY = Infinity
  let maxX = -Infinity
  let maxY = -Infinity
  let anyFront = false
  let allFront = true

  camera.updateMatrixWorld()
  const vp = new THREE.Matrix4().multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse)

  for (let i = 0; i < 8; i++) {
    corner.set(
      center.x + (i & 1 ? half.x : -half.x),
      center.y + (i & 2 ? half.y : -half.y),
      center.z + (i & 4 ? half.z : -half.z),
    )
    const v = corner.clone().applyMatrix4(vp)
    // applyMatrix4 on a Vector3 already divides by w; check the camera-space
    // depth separately so points behind the lens are rejected.
    const camSpace = corner.clone().applyMatrix4(camera.matrixWorldInverse)
    if (camSpace.z < -camera.near) anyFront = true
    else allFront = false
    const px = rect.x + ((v.x + 1) / 2) * rect.w
    const py = rect.y + ((1 - v.y) / 2) * rect.h
    minX = Math.min(minX, px)
    maxX = Math.max(maxX, px)
    minY = Math.min(minY, py)
    maxY = Math.max(maxY, py)
  }

  const cx = (minX + maxX) / 2
  const cy = (minY + maxY) / 2
  const w = (maxX - minX) * pad
  const h = (maxY - minY) * pad
  const box: Box2 = {
    x: cx - w / 2,
    y: cy - h / 2,
    w,
    h,
    area: (w * h) / (rect.w * rect.h),
    errorX: (cx - (rect.x + rect.w / 2)) / (rect.w / 2),
    errorY: (cy - (rect.y + rect.h / 2)) / (rect.h / 2),
    visible: anyFront && allFront && w > 2 && h > 2,
  }
  return box
}

/** Project a single world point into viewport pixels. */
export function projectPoint(
  p: THREE.Vector3,
  camera: THREE.PerspectiveCamera,
  rect: Rect,
): { x: number; y: number; infront: boolean } {
  camera.updateMatrixWorld()
  const camSpace = p.clone().applyMatrix4(camera.matrixWorldInverse)
  const v = p.clone().project(camera)
  return {
    x: rect.x + ((v.x + 1) / 2) * rect.w,
    y: rect.y + ((1 - v.y) / 2) * rect.h,
    infront: camSpace.z < -camera.near,
  }
}

/** Does the box lie inside the frame at all? */
export function insideRect(b: Box2, r: Rect, margin = 0): boolean {
  return (
    b.visible &&
    b.x + b.w > r.x - margin &&
    b.x < r.x + r.w + margin &&
    b.y + b.h > r.y - margin &&
    b.y < r.y + r.h + margin
  )
}
