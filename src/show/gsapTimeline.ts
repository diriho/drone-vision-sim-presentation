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
    tl.set(root, { '--scene-accent': perception ? '#FFC83D' : '#1769AA' }, s.start)

    if (wash && s.start > 0) {
      // A short veil across the cut: up fast, down slow.
      tl.fromTo(
        wash,
        { opacity: 0 },
        { opacity: 0.5, duration: 0.22, ease: 'power2.in' },
        s.start - 0.22,
      ).to(wash, { opacity: 0, duration: 0.78, ease: 'power2.out' }, s.start)
    }
  }

  return tl
}
