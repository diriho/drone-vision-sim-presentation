/**
 * The footage the show ends on, one scene each.
 *
 * Put the files in `public/videos/`. Vite serves that folder as-is at
 * `/videos/...`, in dev and in the built site alike, so the videos are never
 * pushed through the bundler.
 *
 * A slide holds one clip, or two that play side by side in sync. Portrait or
 * landscape does not need to be set: each clip's real shape is read from the
 * file when it loads. The words on the slides are edited here too.
 */

import type { SceneId } from './timeline'

/** Fractions of the frame to hide on each side, 0-1. The file is untouched. */
export interface Crop {
  top?: number
  bottom?: number
  left?: number
  right?: number
}

export interface Clip {
  /** File name inside public/videos/. */
  file: string
  /** Small label above the clip, used when two clips sit side by side. */
  label?: string
  crop?: Crop
  /**
   * Only a first guess at the shape, used until the file loads (and for the
   * placeholder when it is missing).
   */
  hint: 'portrait' | 'landscape'
  /** The clip whose sound M turns on. Every other clip stays muted. */
  audio?: boolean
  /**
   * Side-by-side clips only. Seconds this clip is shifted against the other:
   * positive starts it later, negative starts it further in. The [ and ] keys
   * nudge it live while presenting; copy the number they show back here.
   */
  start?: number
}

export interface VideoSlide {
  scene: SceneId
  kicker: string
  title: string
  lead: string
  /** Which accent the slide wears, matching the rest of the show. */
  tone: 'perception' | 'control'
  /** One clip, or two shown side by side and kept in sync. */
  clips: Clip[]
}

export const VIDEOS: VideoSlide[] = [
  {
    scene: 'videoSim',
    kicker: 'Demo 1 · Simulation',
    title: 'Testing in simulation.',
    lead: 'The camera dashboard and the simulation, running together.',
    tone: 'control',
    clips: [
      {
        file: 'drone_sim.mp4',
        hint: 'landscape',
        audio: true,
        // The recording has 55px black bars above and below the picture (of 1080).
        crop: { top: 55 / 1080, bottom: 55 / 1080 },
      },
    ],
  },
  {
    scene: 'videoDuck',
    kicker: 'Demo 2 · Real drone',
    title: 'Finding the duck on the real drone.',
    lead: 'Birdie, the real Duckiedrone, finds the rubber duck and lands in front of it.',
    tone: 'perception',
    clips: [
      {
        file: 'duck-landing.mp4',
        hint: 'portrait',
        audio: true,
        // The top third of this clip is empty room; show only the flight.
        crop: { top: 1 / 3 },
      },
    ],
  },
  {
    scene: 'videoMulti',
    kicker: 'Demo 3 · Full flight',
    title: 'Full flight test with the dashboard.',
    lead: 'The onboard dashboard and the room, recorded at the same time.',
    tone: 'perception',
    clips: [
      {
        file: 'multi_object_dashboard.mp4',
        label: 'Onboard dashboard',
        hint: 'landscape',
        // The screen recording is mostly black: the dashboard panel sits at
        // x 884-1904, y 146-1070 of the 1920x1080 frame.
        crop: { left: 884 / 1920, right: 16 / 1920, top: 146 / 1080, bottom: 10 / 1080 },
        // Checked against the phone footage: takeoff (~4 s) and the landing by
        // the duck (~41-44 s) line up with both clips starting together.
        start: 0,
      },
      {
        file: 'multi-object-v1.mov',
        label: 'In the room',
        hint: 'landscape',
        audio: true,
        // About an inch off the right edge at presentation size.
        crop: { right: 0.11 },
        start: 0,
      },
    ],
  },
]

export function videoFor(scene: SceneId): VideoSlide | undefined {
  return VIDEOS.find((v) => v.scene === scene)
}
