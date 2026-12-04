/**
 * The bridge between the renderer and the DOM overlay.
 *
 * Written once per frame by the Stage, read once per frame by the HUD. It is
 * a plain mutable object on purpose: pushing viewport rectangles through
 * React state at 60 Hz would re-render the whole overlay tree every frame.
 */

import type * as THREE from 'three'

export interface Rect {
  x: number
  y: number
  w: number
  h: number
}

export const viewState: {
  external: Rect
  onboard: Rect
  onboardWeight: number
  onboardShown: number
  externalShown: number
  onboardCamera: THREE.PerspectiveCamera | null
  externalCamera: THREE.PerspectiveCamera | null
  dpr: number
} = {
  external: { x: 0, y: 0, w: 1, h: 1 },
  onboard: { x: 0, y: 0, w: 1, h: 1 },
  onboardWeight: 0,
  onboardShown: 0,
  externalShown: 1,
  onboardCamera: null,
  externalCamera: null,
  dpr: 1,
}

// Exposed so the automated checks can test the DOM overlay against the exact
// rectangles the renderer drew into.
declare global {
  interface Window {
    __viewState?: typeof viewState
  }
}
if (typeof window !== 'undefined') window.__viewState = viewState
