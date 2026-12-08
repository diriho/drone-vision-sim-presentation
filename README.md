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

The eight beats of the presentation proper add up to about **59 seconds** of motion.
How long the presentation takes is up to you — it is written to be talked through
in **five minutes or less**.

## What it is built from

| | |
| --- | --- |
| React 18 + TypeScript | component structure and presenter state |
| Three.js + React Three Fiber | the 3D stage, rendered twice per frame |
| Drei | `Environment` / `Lightformer`, and small 3D helpers |
| GSAP | the seek-driven overlay timeline |
| Zustand | the show clock |
| Vite | dev server and build |

Nothing is fetched at runtime. Every texture, material and light in the room is
generated procedurally when the page loads.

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

`?post=0` on the URL turns off the post-processing chain — an escape hatch for a
machine that cannot carry it.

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
| `1`–`9` | Jump to a scene |
| `?` | Show the keyboard card |
| `S` | Toggle the frame-rate readout |

Clicking a segment of the rail jumps to that scene and plays it. `window.__show`
exposes the clock in the browser console.

## Structure

Nine scenes. Eight are the presentation; 8 is an appendix for questions.

| # | Scene | Beat | What it shows |
| ---: | --- | ---: | --- |
| 1 | Title | 6 s | Titles, team, the airframe spooling up on the pad |
| 2 | How it works | 7 s | Eight boxes: find it, then fly to it |
| 3 | Detection | 8 s | The detector proposes, the colour check decides |
| 4 | Aiming | 6 s | What "off-centre" means, on a −1 … +1 scale |
| 5 | Search | 8 s | Turning on the spot until it is seen |
| 6 | Control | 8 s | Off-centre to a turn; and what the real drone does instead |
| 7 | Approach | 11 s | Creeping in, the size cue, the stop and the landing |
| 8 | Challenges | 6 s | Appendix: five hard parts, and what we did |
| 9 | Close | 5 s | The closing line, the team, and the hand-off to the demo |

The flight plays out across scenes 5 to 7: the search, the turn onto the target,
the approach, and then the stop and the landing at the end of scene 7. Scene 9
is a lead-in, not a full stop: it ends on **UP NEXT — THE DEMO**, and the demo
scene goes after it.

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
    Duckiedrone.tsx the DD24, built to the manual's dimensions
    Lab.tsx         the indoor flight cage
    labTextures.ts  procedural PBR textures, generated on a canvas
    PostFX.ts       the HDR post chain: bloom, ACES, grade, grain
    Props.tsx       duckie, stop sign, duckiebot
    cameraPlan.ts   the cinematic camera and the viewport split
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

**Ambient time** is wall-clock time, and never stops. It drives the hover wander,
the camera's hand-held float, the scanlines and the recording pip on the feed, and
the film grain. Without it a held frame would be a freeze-frame — a dead image.
With it the aircraft hangs in the air and the camera keeps breathing for as long
as the presenter needs, while the mission itself waits.

### The two camera perspectives cannot drift apart

One WebGL context renders the same scene graph twice per frame through two
scissored viewports — the external cinematic camera and the drone's onboard
camera. Because it is one scene on one frame, when the drone yaws the onboard view
yaws with it by construction. The bounding boxes in the feed are produced by
projecting each prop's real bounding volume through the very camera that rendered
those pixels, so a box cannot slide off the object it belongs to.

### The airframe is not keyframed

What is keyframed is the *setpoint pose* — which is literally what
`safe_hover.py` publishes. The airframe follows it through a critically damped
second-order filter, and roll and pitch come from the acceleration that filter
demands. Every bank and overshoot you see is a consequence of the commanded
motion. The blue ring during the approach is the commanded pose running ahead of
the vehicle.

### How it is rendered

Everything in the room is generated at load: there are no downloaded textures,
no HDRIs and no model files. `labTextures.ts` draws fourteen PBR texture sets on
a 2D canvas from seeded value noise — sealed concrete, AprilTag mats, knotted
netting, brushed aluminium extrusion, acoustic tile, painted block, whiteboard,
case shell — and derives each normal map from its own height field with a Sobel
filter. The whole set costs about half a second, once.

Lighting is image-based. `<Lightformer>` panels sit exactly where the room's six
ceiling troffers are, so the long soft streak a 1.2 m fixture leaves across
sealed concrete, down a length of extrusion and over the airframe's carbon is a
reflection of an actual fixture. A single shadow-casting key, tight to the
flight volume, and a dim cool fill sit on top of it.

The scene then renders into a half-float HDR target with 4× MSAA, and
`PostFX.ts` finishes it: a four-level bloom pyramid thresholded at 1.0 — so only
true highlights bloom and a bright white room does not glow — then ACES filmic
tone mapping, a restrained grade, radial chromatic aberration, a vignette,
animated film grain and a light unsharp mask.

One subtlety worth recording, because it cost an afternoon: `setRenderTarget`
restores the GL viewport and scissor from the *render target's* own fields, not
from the values last passed to `setViewport`. Anything that binds another target
inside a `render()` call — the shadow pass, for one — comes back through it and
silently replaces the caller's panel rectangle with the target's full size. With
two scissored viewports that means the second one draws over the first. `PostFX`
mirrors the renderer's user-level rectangles into the target's fields to keep
them in step. It only bites once an offscreen target is in the way, which is why
the two-viewport renderer was correct for months before post-processing arrived.

### Colour

One palette, four values, and nothing outside it:

| | | |
|---|---|---|
| Sea glass | `#EEF2F3` | the page, the washes, every light surface |
| Ocean | `#7FA7C4` | **control** — setpoints, PID, the separation line |
| Warm stone | `#3B2A22` | headlines and body copy |
| Deep slate | `#2F4558` | dark panels, structure, and the hue every shadow is mixed from |

Two derived tokens do the work the four cannot. `C.amber` (`#7A5E24`) is the
yellow darkened until it holds 5.4:1 on sea glass, so **perception** can be
said in text as well as drawn; the yellow itself (`#E8C45B`) stays for fills and
marks, where the surface behind it carries the contrast. `D.d900`–`D.d400` are
the slate mixed down toward black, and every dark surface in the room — shells,
lenses, motor bells, plenums, the airframe's carbon — is drawn from that ramp,
so shadow in this room has one hue instead of five unrelated greys.

Three things keep their real colours and are deliberately off-palette: the stop
sign's red, the rubber duck's yellow and orange, and the Duckiebot's plate. The
detector's HSV gate is written against those hues in the repository. Recolouring
them to match the deck would make the colour-verification scene a lie.

### Camera moves happen on the way in

A scene's camera move runs at the *start* of the incoming scene, never at the end
of the outgoing one — because a scene holds on its last frame, and a move that ran
at the end of a scene would arrive at the next scene's framing while the presenter
was still talking over this one. Moves are flown on an arc rather than a straight
line, so they read as a camera flying rather than sliding down a rail.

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
- The flight cage, its netting, the AprilTag mats and the equipment in the room
  are a plausible indoor test space, not a measured survey of a particular lab.

## Performance

Measured in the busiest frames — scenes 4 and 8, both viewports live, the
approach running, post chain on — under a **software rasteriser** (SwiftShader),
at 1600×900: **60 fps, worst frame 16.8 ms**. On a GPU there is a great deal of head
room. Turning the post chain off with `?post=0` changes the frame time by about
a millisecond there.

What keeps it cheap: the environment is 49 draw calls and roughly 10 000
triangles, with 285 instances across 22 `InstancedMesh`es and no `useFrame` at
all; every geometry, material and texture is built once in `useMemo` and shared
across both viewports; the propellers become discs above a few hundred rad/s
instead of spinning three blades; the HUD is one 2D canvas repainted per frame
rather than React elements; and the renderer talks to the overlay through a
plain mutable object so viewport rectangles never pass through React state.

## Source material

- [`kenichi-maeda/drone-vision-sim`](https://github.com/kenichi-maeda/drone-vision-sim)
  — `README.md`, `docs/operations_notes.md`, `packages/drone_vision/`
- [Duckiedrone DD24 operation manual](https://docs.duckietown.com/ente/opmanual-dd24/intro.html)
- `assets/final project proposal.png` — the Team Birdie proposal

## Licence

Presentation code: MIT. The Duckiedrone and Duckietown names and documentation
belong to Duckietown.
