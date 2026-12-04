# Seek-and-Fly — presentation

An interactive, animated 3D presentation of **Seek-and-Fly: YOLO-Guided Autonomous
Approach**, Team Birdie's final robotics project.

It runs a four-minute cinematic sequence in which a Duckiedrone DD24 initialises,
looks at the world through its own camera, runs YOLO over the frames, verifies a
candidate by colour, turns on the spot until it finds the class it was asked for,
and flies to it — with the drone's onboard view and an external camera on screen
at the same time.

The presentation is a separate project. It reads nothing from, and writes nothing
to, [`../drone-vision-sim`](https://github.com/kenichi-maeda/drone-vision-sim);
it only describes it.

---

## What it is built from

| | |
| --- | --- |
| React 18 + TypeScript | component structure and presenter state |
| Three.js + React Three Fiber | the 3D stage, rendered twice per frame |
| Drei | small 3D helpers |
| GSAP | the seek-driven overlay timeline |
| Zustand | the single show clock |
| Vite | dev server and build |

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
| `→` / `PageDown` | Next scene |
| `←` / `PageUp` | Previous scene (or restart this one, if you are more than a second into it) |
| `Space` | Play / pause |
| `Enter` | Next section, and resume playing |
| `Home` | Restart from the top and play |
| `End` | Jump to the final scene |
| `R` | Replay the current scene |
| `F` | Toggle fullscreen |
| `Esc` | Close the help card, or leave fullscreen |
| `1`–`9`, `0` | Jump to scenes 1–10 |
| `Shift`+`1`, `Shift`+`2` | Jump to appendix scenes 11 and 12 |
| `?` | Show the keyboard card |
| `S` | Toggle the frame-rate readout |

Clicking anywhere on the timeline scrubs to that point. `window.__show` exposes the
clock in the browser console, so a presenter can jump to an exact second.

## Structure

The automatic run is **exactly 240 seconds** and stops there — the yellow mark on
the timeline. Scenes 11 and 12 are an appendix for questions; autoplay never
enters them, but `→` does.

| # | Scene | Duration | What it shows |
| ---: | --- | ---: | --- |
| 1 | Title | 15 s | Titles, team, the airframe spooling up, initialisation |
| 2 | The platform | 20 s | DD24 anatomy: camera, compute, flight hardware |
| 3 | Architecture | 20 s | The ten-stage pipeline, perception row and control row |
| 4 | Detection | 35 s | YOLOv8n inference and the HSV colour gate |
| 5 | Localisation | 25 s | Box centre to normalised image error; fisheye geometry |
| 6 | Search | 30 s | The bounded in-place yaw scan, and acquisition |
| 7 | Control | 30 s | Image error to PX4 setpoints; who owns which loop |
| 8 | Approach | 40 s | The closed-loop visual approach |
| 9 | Arrival | 15 s | Stop conditions, hold, AUTO.LAND |
| 10 | Debrief | 10 s | Milestones, challenges, closing titles |
| 11 | Appendix A | 26 s | Milestones in full |
| 12 | Appendix B | 30 s | Challenges, and proposal vs. built |

## How it is put together

```
src/
  show/
    facts.ts        every technical number, with its source and its status
    timeline.ts     the scene table; the 240 s run is asserted here
    flightPlan.ts   the mission as a pure function of time
    store.ts        the clock and the presenter's commands
    gsapTimeline.ts the seek-driven DOM timeline
  three/
    Stage.tsx       scene graph + the two-viewport renderer
    Duckiedrone.tsx the DD24, built to the manual's dimensions
    Lab.tsx         the netted indoor test space
    Props.tsx       duckie, stop sign, duckiebot
    cameraPlan.ts   the cinematic camera and the viewport split
    viewState.ts    the renderer → overlay bridge
  overlay/
    HudCanvas.tsx   bounding boxes, crosshair, pixel offset, telemetry
    projection.ts   world geometry → viewport pixels
    scenes/         one component per scene
  ui/               presenter chrome, keyboard, palette
```

Two decisions are worth knowing about:

**There is one clock, and everything is a function of it.** No scene owns an
animation loop. The drone's pose, the camera, every reveal and every number is
evaluated from the show time, so scrubbing backwards, replaying a scene, or
stepping back and forth repeatedly cannot leave a stale animation running or
desynchronise anything. The GSAP timeline is paused and seeked rather than
played, for the same reason.

**The two camera perspectives cannot drift apart.** One WebGL context renders the
same scene graph twice per frame through two scissored viewports — the external
cinematic camera and the drone's onboard camera. Because it is one scene on one
frame, when the drone yaws the onboard view yaws with it by construction. The
bounding boxes in the feed are produced by projecting each prop's real bounding
volume through the very camera that rendered those pixels, so a box cannot slide
off the object it belongs to.

**The airframe is not keyframed.** What is keyframed is the *setpoint pose* —
which is literally what `safe_hover.py` publishes. The airframe follows it
through a critically damped second-order filter, and roll and pitch come from the
acceleration that filter demands. Every bank and overshoot you see is a
consequence of the commanded motion. The blue ring during the approach is the
commanded pose running ahead of the vehicle.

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
  none is asserted. The rate shown in scene 4 is marked ILLUSTRATIVE.
- The only run quoted as real is the 2026-11-20 stop-sign flight: 1.53 m of
  commanded approach, box growth 2.94×, ending on the 30 s approach limit, landed
  and disarmed. The animation plays the designed success path and says so beside
  that figure.
- Milestone 4 is complete **in simulation**. The mission has not been flown on
  the physical drone.

## Source material

- [`kenichi-maeda/drone-vision-sim`](https://github.com/kenichi-maeda/drone-vision-sim)
  — `README.md`, `docs/operations_notes.md`, `packages/drone_vision/`
- [Duckiedrone DD24 operation manual](https://docs.duckietown.com/ente/opmanual-dd24/intro.html)
- `assets/final project proposal.png` — the Team Birdie proposal

## Performance

The stage draws roughly 60 FPS on a modern laptop, and held 60 FPS under software
rendering during the busiest scene while this was being built. Geometry is shared
through `useMemo`, the propellers become discs above a few hundred rad/s instead
of spinning three blades, the HUD is one 2D canvas repainted per frame rather
than React elements, and the renderer talks to the overlay through a plain
mutable object so viewport rectangles never pass through React state.

## Licence

Presentation code: MIT. The Duckiedrone and Duckietown names and documentation
belong to Duckietown.
