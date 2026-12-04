# Seek-and-Fly — presentation

An interactive, animated 3D presentation of **Seek-and-Fly: YOLO-Guided Autonomous
Approach**, Team Birdie's final robotics project.

A Duckiedrone DD24 initialises on the pad of an indoor flight cage, looks at the
world through its own camera, runs YOLO over the frames, verifies a candidate by
colour, turns on the spot until it finds the class it was asked for, and flies to
it — with the drone's onboard view and an external camera on screen at the same
time.

The presentation is a separate project. It reads nothing from, and writes nothing
to, [`../drone-vision-sim`](https://github.com/kenichi-maeda/drone-vision-sim);
it only describes it.

---

## It waits for you

There is no clock on this presentation and no countdown anywhere in it.

Each scene plays a **beat** — a few seconds of continuous 3D motion that eases in,
runs, and settles — and then **holds on its final frame for as long as you like**.
The aircraft keeps hovering, the camera keeps drifting, the feed keeps scanning,
and nothing advances until you press on. Talk for ten seconds or four minutes; the
show does not care.

<kbd>Space</kbd> alone will carry the whole presentation: it plays the beat, and
on a hold it moves to the next scene.

The six beats add up to about **97 seconds** of motion.
How long the presentation takes is up to you.

## What it is built from

| | |
| --- | --- |
| React 18 + TypeScript | component structure and presenter state |
| Three.js + React Three Fiber | the reference shot and 3D onboard simulation |
| Drei | `Environment` / `Lightformer`, and small 3D helpers |
| GSAP | the seek-driven overlay timeline |
| Zustand | the show clock |
| Vite | dev server and build |

The external shot uses two local PNGs. The onboard room materials are generated
when the page loads.

## Running it

```bash
npm install
npm run dev        # http://localhost:5178
```

```bash
npm run build      # production bundle in dist/
npm run preview    # serve the built bundle
npm run typecheck  # tsc, no emit
```

Present it full screen: open the page, press **F**, then **Home**.

## Keyboard

| Key | Action |
| --- | --- |
| `Space` | Play the beat — or, on a hold, move on to the next scene |
| `→` / `PageDown` | Next scene, and play its beat |
| `←` / `PageUp` | Previous scene, already resolved |
| `R` | Replay this scene's animation |
| `.` | Skip to the end of this beat and hold |
| `Enter` | Next scene |
| `Home` | Back to the opening |
| `End` | The final scene of the presentation proper |
| `F` | Toggle fullscreen |
| `Esc` | Close the help card, or leave fullscreen |
| `1`–`6` | Jump to one of the six scenes |
| `?` | Show the keyboard card |
| `S` | Toggle the frame-rate readout |

Clicking a segment of the rail jumps to that scene and plays it. `window.__show`
exposes the clock in the browser console.

## Structure

Six scenes total. Each scene groups several related technical beats while
remaining one presenter-controlled stop.

| # | Scene | Beat | What it shows |
| ---: | --- | ---: | --- |
| 1 | Opening + airframe | 16 s | Team, Duckiedrone reveal, camera, compute and guarded rotors |
| 2 | Perception | 24 s | Mission architecture, YOLO detection, colour verification and localisation |
| 3 | Find + align | 19 s | Bounded yaw search, target acquisition, centring and PX4 control |
| 4 | Approach + landing | 19 s | Closed-loop visual approach, arrival conditions and AUTO.LAND |
| 5 | Results | 12 s | Flight evidence, milestones and project outcome |
| 6 | Challenges + next steps | 7 s | Proposal versus implementation, limits and next steps |

## How it is put together

```
src/
  show/
    facts.ts        every technical number, with its source and its status
    timeline.ts     the scene table, and the two timebases
    ambient.ts      the wall clock, which never stops
    flightPlan.ts   the mission as a pure function of time
    store.ts        the clock and the presenter's commands
    gsapTimeline.ts the seek-driven DOM timeline
  three/
    Stage.tsx       scene graph, lighting, the two-viewport renderer
    ReferenceShot.tsx lab image, Duckietown cutout and flight animation
    Lab.tsx         geometry seen by the simulated onboard camera
    labTextures.ts  procedural PBR textures, generated on a canvas
    Props.tsx       duckie, stop sign, duckiebot
    cameraPlan.ts   the onboard camera and the viewport split
    viewState.ts    the renderer → overlay bridge
  overlay/
    HudCanvas.tsx   bounding boxes, crosshair, pixel offset, telemetry
    projection.ts   world geometry → viewport pixels
    scenes/         one component per scene
  ui/               presenter chrome, keyboard, palette
```

### Two clocks, and why

**Show time** is the mission's own time. It advances only while a beat is running
and freezes the moment the beat settles. Every structural thing on screen — the
drone's commanded pose, the camera, every reveal, every number — is a pure
function of it. No scene owns an animation loop, and the GSAP timeline is paused
and *seeked* rather than played. That is what makes scrubbing backwards,
replaying a scene, and stepping back and forth repeatedly safe: there is nothing
to leave running and nothing to go stale.

**Ambient time** drives hover drift, the rotor effect and the onboard recording
indicator while the presentation is held.

### External shot and onboard simulation

The external shot uses an edited copy of the supplied lab image. The baked
aircraft, shadow and HUD were removed so the original Duckietown PNG can move
over the lab. The renderer projects the mission pose onto the image, including
a floor shadow that follows the drone. Heading changes use perspective tilt
from the PNG’s fixed viewpoint.

The onboard simulation renders the mission targets in 3D. It uses the same
flight pose as the external shot. The HUD projects each target through the
onboard camera to place the detection boxes.

## On accuracy

`src/show/facts.ts` is the single source of every technical claim on screen, and
each entry records where it came from. Claims carry one of four badges:

- **IMPLEMENTED** — the behaviour is in the repository and has been flown in simulation
- **PARTIAL** — code exists, but it is untuned, on a separate track, or not used by this mission
- **PROPOSED** — from the project proposal; not implemented
- **ILLUSTRATIVE** — a value invented for the animation, with no measurement behind it

The proposal and the built system differ in four ways, and the presentation says
so rather than papering over them:

| | Proposal | Built |
| --- | --- | --- |
| Control output | offboard **velocity** setpoints | **position** setpoints — a `PoseStamped` streamed at 20 Hz; PX4 flies to it |
| Range sensing | front VL53L1X ToF (~4 m) + box growth | box growth only; no metric range, no obstacle avoidance |
| Confidence gate | > 70 % | 0.08 floor **plus** a colour match — stock COCO weights score these sim props low |
| End of run | stop at a safe distance and hover | hold, confirm, then `AUTO.LAND` |

Other things the presentation is careful about:

- The yaw centring law is **proportional only** (Kp 1.5 rad/unit, ±0.2 rad step
  limit, 0.08 deadband). The project's full PID is the optical-flow velocity hold
  in `velocity_hold/`, written for the physical DD24-B, untuned, and not used by
  the approach mission. The presentation shows it as exactly that.
- Our controller does not replace PX4's stabilisation. PX4 owns position,
  attitude and rate control.
- No detection-FPS or inference-latency figure has been measured on a Pi 4, so
  none is asserted. The rate shown in scene 2 is marked ILLUSTRATIVE.
- The only run quoted as real is the 2026-11-20 stop-sign flight: 1.53 m of
  commanded approach, box growth 2.94×, ending on the 30 s approach limit, landed
  and disarmed. The animation plays the designed success path and says so beside
  that figure.
- Milestone 4 is complete **in simulation**. The mission has not been flown on
  the physical drone.
- The flight cage, its netting, the AprilTag mats and the equipment in the room
  are a plausible indoor test space, not a measured survey of a particular lab.

## Source material

- [`kenichi-maeda/drone-vision-sim`](https://github.com/kenichi-maeda/drone-vision-sim)
  — `README.md`, `docs/operations_notes.md`, `packages/drone_vision/`
- [Duckiedrone DD24 operation manual](https://docs.duckietown.com/ente/opmanual-dd24/intro.html)
- `assets/duckietown-logo.png` is the original aircraft cutout shown in the presentation.
- `assets/drone testing env.png` is the lab reference used to make `assets/flight-lab-backdrop.png`.
- `assets/final project proposal.png` — the Team Birdie proposal

## Licence

Presentation code: MIT. The Duckiedrone and Duckietown names and documentation
belong to Duckietown.
