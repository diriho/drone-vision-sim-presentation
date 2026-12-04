/**
 * One paused GSAP timeline for the show's DOM-level motion.
 *
 * It is never played. Every animation frame the master clock seeks it to the
 * show time. GSAP contributes its easing and its tidy handling of
 * overlapping tweens, while the clock stays the only source of truth - which
 * is what makes scrubbing, replaying and stepping backwards behave exactly
 * like playback.
 *
 * What it drives: the dissolve veil at each scene boundary, and the accent
 * colour the chrome picks up from the current scene.
 */

import gsap from 'gsap'
import { SCENES, TOTAL_DURATION } from './timeline'

let tl: gsap.core.Timeline | null = null

export const WASH_ID = 'stage-wash'

export function gsapTimeline(): gsap.core.Timeline {
  if (tl) return tl

  const wash = document.getElementById(WASH_ID)
  const root = document.documentElement

  tl = gsap.timeline({ paused: true })
  // Hold the full length so seek() past the last tween never clamps.
  tl.to({}, { duration: TOTAL_DURATION }, 0)

  for (const s of SCENES) {
    const perception = s.id === 'title' || s.id === 'detect' || s.id === 'localize'
    tl.set(root, { '--scene-accent': perception ? '#E8C45B' : '#7FA7C4' }, s.start)

    if (wash && s.start > 0) {
      // A cross-dissolve, and nothing more: the veil is already up at the cut
      // and falls away as the new scene's camera move begins.
      //
      // It must not start *before* the boundary. A scene now holds on its last
      // frame for as long as the presenter talks, so a veil that rose in the
      // closing moments of a scene would sit over that held frame, dimming it.
      tl.fromTo(
        wash,
        { opacity: 0.3 },
        { opacity: 0, duration: 1.1, ease: 'power2.out' },
        s.start,
      )
    }
  }

  return tl
}
