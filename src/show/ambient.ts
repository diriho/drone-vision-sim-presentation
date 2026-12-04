/**
 * The ambient clock.
 *
 * The show has two kinds of time, and keeping them apart is what lets the
 * presentation be paced by the presenter rather than by a stopwatch.
 *
 *   - *Show time* (`useShow().t`) is the mission's own time. It advances only
 *     while a scene's animated beat is running, and freezes when the beat
 *     settles. Everything structural is a pure function of it, so scrubbing
 *     and replaying are always safe.
 *
 *   - *Ambient time* is wall-clock time, and never stops. It drives the things
 *     that must keep breathing while the presenter talks over a held frame:
 *     hover wander, the camera's hand-held float, pulsing halos, film grain.
 *
 * Without the split, a held frame would be a freeze-frame - a dead image. With
 * it, the drone hangs in the air and the camera keeps drifting for as long as
 * the presenter needs, while the mission itself waits.
 */

let amb = 0

/** Seconds of wall-clock time since the show loaded. */
export const ambient = () => amb

/** Advanced once per frame from the master rAF loop, whether playing or not. */
export const stepAmbient = (dt: number) => {
  amb += dt
}
