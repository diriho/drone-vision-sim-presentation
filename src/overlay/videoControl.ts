/**
 * The footage on screen, if any, so the presenter keys can reach it.
 *
 * Only one scene is ever mounted, so there is at most one set of footage to
 * drive. The scene registers a controller here while it is on screen. The
 * sound setting is kept here rather than on an element, so turning the sound
 * on in one video scene carries into the next.
 */

export interface VideoCtl {
  /** Play or pause everything on screen. */
  toggle(): void
  /** Sound on or off, for the clip that carries the audio. */
  toggleMute(): void
  /** Shift the second of two synced clips by `d` seconds. */
  nudge?(d: number): void
}

export const videoPrefs = { muted: true }

export const activeVideo = {
  ctl: null as VideoCtl | null,

  /** Each returns false when there is nothing to drive, so the key falls through. */
  toggle(): boolean {
    if (!this.ctl) return false
    this.ctl.toggle()
    return true
  },
  toggleMute(): boolean {
    if (!this.ctl) return false
    this.ctl.toggleMute()
    return true
  },
  nudge(d: number): boolean {
    if (!this.ctl?.nudge) return false
    this.ctl.nudge(d)
    return true
  },
}
