# Seek-and-Fly — implementation summary

Team Birdie · Duckiedrone DD24-B · `kenichi-maeda/drone-vision-sim`

A walk through what is actually built: the physical drone's flight stack first,
then the target selection in `velocity_hold/find_test.py` in detail, then the
rest of the project. Companion to [FAQ.md](FAQ.md), which answers the
presentation questions; this page is the code map behind those answers.

Keep one thing in mind throughout: **two different aircraft share this
repository.** The simulated drone in the Duckiematrix (`birdie123test`, branch
`main`, flown by `safe_hover.py` with PX4 position setpoints) and `birdie`, the
physical DD24-B (branches `real-drone` and `control/flight-tests`, flown by our
own attitude-and-thrust loop). They share the idea — camera → YOLO → image
error → motion — and almost no code below that.

---

## 1. The physical drone: what runs where

Nothing flight-critical runs on the laptop except perception. The flight loop
runs on the drone's own Raspberry Pi, inside the `ros2-mavros` container that
Duckietown already starts. The package is copied in as a tarball to
`/tmp/dv/drone_vision` and run from there — it is never installed into the
image, so it has to be copied again after a container is recreated.

| Where | Process | Source |
| --- | --- | --- |
| Laptop | YOLO page on port 8091 | `yolo-dashboard/server.py` |
| Laptop | SSH forward of rosbridge port 9001 | — |
| Laptop browser | Mission Control (the pilot's arm/disarm) | the Pi dashboard |
| Pi host, crontab | camera/HIL guard | `scripts/birdie_guard.sh` |
| Pi, `driver-camera` | picamera2 stream watchdog | `scripts/picamera2_null_preview.py` |
| Pi, `ros2-mavros` | read-only recorder | `scripts/record_metrics.py` |
| Pi, `ros2-mavros` | **the flight** | `drone_vision/velocity_hold/*_test.py` |

Two generations of flight code exist on the physical drone, and it matters
which one a number came from:

- **`velocity_hold/flight.py`** (`birdie monitor` / `birdie fly`) is the older
  node. It flew the two duck hops of 2026-12-03 and owns `BirdieAltitude` and
  `DuckMission` in `control.py`. Everything in
  `docs/real-drone/what-we-know.md` describes this node.
- **`velocity_hold/altitude_test.py` → `hold_test.py` → `duck_test.py` →
  `find_test.py`** is the current family on `control/flight-tests`, written
  after those hops (2026-12-06 to 12-08). This is what the find mission flies,
  and it is the code described below.

### The four layers of the current stack

Each file subclasses the one above it and overrides one thing. Reading them in
this order is the fastest way to understand the flight.

**`altitude_test.py` — the flight itself.** Phases `wait → offboard → climb →
hover → down → land → done`; any fault jumps straight to `land`. It never
arms: the pilot arms from Mission Control, and only an arm the script *watches
happen* starts a flight. Height is the bottom VL53L1X on
`/{robot}/altitude_node/altitude`, tilt-corrected, with a jump filter; there is
no PX4 altitude on this airframe. Output is `AttitudeTarget` on
`/mavros/setpoint_raw/attitude` at 20 Hz, type mask "attitude and thrust only".
A takeoff ramp (0.40 rising at 0.04/s toward 0.52) hands over to a PID
(`K` 0.49, `Kp` 0.15, `Ki` 0.08, `Kd` 0.05) at the first valid height; the
target altitude rises at 0.10 m/s to 0.25 m and sinks at 0.08 m/s on the way
down. Everything sent is multiplied by the pack-voltage scale (14.7 V
reference, filtered, clamped 0.90–1.12) and capped at 0.56. It also sets the
MAVROS `thrust_scaling` parameter to 1 at startup — unset, MAVROS silently
drops every attitude message.

**`hold_test.py` — stay in one place.** Adds the camera. Frames from
`/{robot}/camera_node/image/compressed` are decoded at half size on a
dedicated thread (so a 150 ms frame never stalls the 20 Hz loop) and turned
into a horizontal velocity by `flow.py`. Two PIDs (`vKp` 0.15, `vKi` 0.10,
`vKd` 0) convert that velocity into roll and pitch, limited to 0.05 rad
(~3°). Velocity older than 0.5 s counts as missing: the tilt goes level for
that sample but the integral is kept; after 1.0 s with nothing valid the
integral is thrown away. `--lock` swaps the frame-to-frame flow for
`keyframe.py`, which measures position against a saved reference frame and
gently flies back to the spot where the hover started.

**`rotate_test.py` — turn without drifting.** Rotates the held heading slowly
and freezes the velocity integral while turning, because a yaw reads partly as
sideways motion in the floor flow. It logs commanded turn vs. IMU vs. flow.

**`duck_test.py` — the mission.** Inside the hover phase it runs a second,
finer state machine of *tasks*:

```
settle → search → center → steady → approach → stop → (down)
```

`search` yaws left at 0.15 rad/s (~9°/s) until the target is seen, and lands
after a full circle with nothing. `center` turns toward the target at
0.5 rad/s per unit of image error until the error is inside ±0.25 for 0.4 s.
`steady` then holds still for 1.5 s so the fake sideways flow from the turn
dies out. `approach` asks the velocity loop for 0.08 m/s *forward* instead of
zero and does not yaw at all while creeping — a turn during the creep made the
hold sway (2026-12-07). `stop` holds for 0.5 s, then the flight descends. The
velocity integral is frozen during `search`, `center` and `stop`, and learns
during `steady` and `approach`, where it cancels a slow sideways slide.

**`find_test.py` — the same flight, with the target chosen at flight time.**
That is the next section.

---

## 2. Target selection: `velocity_hold/find_test.py`

96 lines, and all of it is about *which* object this flight is for. The flight
behaviour is inherited unchanged from `DuckTest`.

### End to end

1. **The operator picks the object on the laptop page.** The form at
   `http://127.0.0.1:8091/` POSTs to `/target`. `canonical_target()` resolves
   aliases (`duck`, `duckie`, `yellow duck` → `rubber duck`; `bottle` →
   `water bottle`). An unknown name is a 400 and nothing is sent.
2. **The page queues a command.** If the name is one of the three flight
   objects, `send_command()` stores `"<ms timestamp> find <name>"`. The
   timestamp is the command's identity.
3. **The page repeats itself.** `flight_publish_loop()` republishes the latest
   command on `/drone_vision/command` (`std_msgs/String`) and the selected
   target's box on `/drone_vision/yolo_detection` every 0.1 s over rosbridge,
   so a reconnect still delivers the choice.
4. **The drone de-duplicates by id.** `FindTest.on_command()` ignores a message
   whose first field equals the last id it saw, so the repeat is not a new
   press.
5. **A command only counts while hovering.** If the phase is not `hover`, it
   logs `command '...' ignored: not hovering yet` — but it *still records the
   id*. A Find pressed before the drone is up is consumed and never acted on;
   you have to press Find again. This is deliberate and is documented in
   `docs/real-drone/find-mission.md`.
6. **The control loop acts on it.** `attitude()` picks up the pending command
   only while hovering, verifies the verb is `find` and the name is in
   `CLASS_IDS`, and calls `start_find()`. An unknown command is logged and
   dropped. If nothing arrives within `--wait-max` (15 s), the flight goes
   `down` with `no Find in 15 s`.

### `start_find()` — what choosing a target changes

```python
CLASS_IDS   = {"rubber duck": 32, "ball": 2, "water bottle": 3}
CLOSE_SCALE = {"rubber duck": 1.0, "ball": 0.8, "water bottle": 2.2}
```

- `self.want` is set, which arms the class gate below.
- `args.close_box` becomes the duck's threshold (`--close-box`, default 0.18)
  times that object's `CLOSE_SCALE`. A taller object fills the same share of
  the picture from farther away, so the stop size has to differ per object:
  **ball 14 %, rubber duck 18 %, water bottle 40 %** of picture height.
- Every piece of target state is cleared: last detection, the three-box
  history, metres crept, seconds approached, radians searched, the lost timer.
  A Find is a clean start, not a continuation.
- The task goes to `search`, and the log line says exactly what will stop it:
  `find water bottle: stops at 40% of the picture tall, searching to the left`.

`CLASS_IDS` mirrors `FLIGHT_IDS` in `yolo-dashboard/server.py`. The duck keeps
COCO 32 for historical reasons; 2 and 3 are just agreed numbers, since YOLOE is
prompted by name and has no COCO class for these props.

### The class gate

```python
def on_duck(self, msg):
    data = list(msg.data)
    if self.want is not None and len(data) >= 9 and round(data[0]) == CLASS_IDS[self.want]:
        super().on_duck(msg)
```

Four lines, and they are the whole point of the file. Before a Find, `want` is
`None` and **no detection is accepted at all** — the drone cannot acquire
anything while it is still waiting. After a Find, only the asked-for class
reaches the mission, so the search keeps turning past a duck sitting in plain
view when you asked for a ball (`test_another_object_ignores_the_duck` checks
exactly that). Everything downstream — ending the search, centering, the close
test, and the box masked out of the optical flow — sees only the chosen object.

There is a second, independent filter on the laptop: `flight_record()` only
publishes the box of the object named in the page's `target_name`, taking the
highest-confidence box of that name. Other objects stay drawn on the page and
are never sent. The drone's gate is the backstop in case the page's selection
and the drone's command ever disagree.

### Where it decides to stop

The approach ends on whichever of these comes first, checked in this order:

| Rule | Default | Source |
| --- | --- | --- |
| crept far enough | 1.5 m | `approach_m`, integrated from the camera's floor flow |
| target lost | 1.0 s | no fresh detection of the chosen class |
| time limit | 25 s | `--approach-max` |
| close enough | box ≥ `close_box` (median of the last 3 detections) | per-object, as above |

Then it faces the target for 0.5 s so the forward speed is gone, and descends.
The median-of-three guards the size rule against one bad frame. Note that the
page's own range code 3 ("close", a box ≥ 64 px tall) is a *duck-only* signal —
for the ball and the bottle the page only reports "in range" or "at the edge" —
so the per-object `close_box` fraction is what actually stops those two.

### Find-mission defaults

`make_parser()` re-defaults the inherited flags to the settings of the best
duck runs: the measured trim, `--approach-dist 1.5`, `--approach-max 25`, and
the target's box masked out of the floor flow (`--no-mask` disables it).
`--wait-max` is added. The hover backstop is extended by the wait, so waiting
for a Find does not eat into the flight.

### Why the flow masks the target

`duck_test.run_flow()` blows the detection's box (grown 50 % on each side, to
cover the box arriving a frame late) out of the flow's floor mask for that
frame, mapping the page's straightened-picture fractions back to raw fisheye
pixels first (`straight_to_raw()`, 110° equidistant model). Points on the
object are not floor points: left in, they give a wrong velocity, which would
corrupt both the position hold and the `approach_m` distance the stop rule
depends on. The share of the floor masked out is logged as `masked`.

---

## 3. Perception: the laptop YOLO page

`yolo-dashboard/server.py` (~1550 lines) is the detector, the operator console
and the only thing that talks to the drone about targets.

- **Frames** come from `/birdie/camera_node/image/compressed` through rosbridge
  with `cbor-raw` encoding — the JSON path made rosbridge stringify every
  36 KB frame and held the page to 10–15 fps at ~370 ms latency; `cbor-raw`
  gives 25–30 fps at 50–130 ms. A frame older than ~400 ms is dropped *without*
  closing the subscription, because closing an idle socket has stopped the
  camera driver outright.
- **The detector** is YOLOE (`yoloe-11s-seg.pt`, not in git), prompted with
  `rubber duck`, `ball`, `water bottle` at confidence 0.25. Stock COCO weights
  were tried and failed: YOLOv8n and YOLOX missed the duck or called it a
  traffic light. It runs at about 3.6 fps.
- **Between detector frames** a colour lock keeps the box alive: `follow_duck()`
  tracks the yellow body nearest the last box, `looks_like_duck()` requires an
  orange beak before accepting a *new* lock, and one missed detector frame
  holds the last good box for 0.8 s. The camera runs at ~8 fps and the detector
  at ~2–3.6, so without this the flight would see the target blink out.
- **HSV colour gates** back up the class everywhere: the page measures the
  dominant saturated colour inside each box, which is also how a duck the
  detector misses still gets named.

### The wire format

One `std_msgs/Float32MultiArray` on `/drone_vision/yolo_detection`, nine
fields, published ~10×/s:

| Index | Meaning |
| --- | --- |
| 0 | class id (32 duck, 2 ball, 3 bottle) |
| 1 | confidence |
| 2–3 | box centre x, y (0–1) |
| 4 | horizontal image error, −1 left … +1 right |
| 5 | vertical image error |
| 6–7 | box width, height as a fraction of the image |
| 8 | range code: 1 in range, 2 too far, 3 close, 4 touching the edge |

Field 4 is the quantity the whole control loop runs on. Field 7 is what the
stop rule reads. Field 8 is the page's own opinion of distance:
`DUCK_MIN_H` 48 px is "in range", `DUCK_STOP_H` 64 px is "close". The 64 px
number replaced 260 px — a duck 8 cm from the lens, which from 0.3 m up can
never happen, which is why on 2026-12-03 the stop rule never fired and the
drone flew into the duck.

The page also shows armed state, mode, heartbeat status, pack voltage and
height, and computes READY (disarmed, `STABILIZED`, status 3, a voltage, a
height, a picture newer than 1.5 s). A picture older than 2 s is dimmed with
CAMERA STOPPED across the middle — in the middle because Mission Control's
camera block crops the top and bottom.

---

## 4. Velocity from the camera

No GPS, no barometer, no magnetometer, no PX4 position estimate. Horizontal
velocity is measured by `velocity_hold/flow.py`:

1. A fisheye camera model (`vision_lib.py` calibration, scaled to the decoded
   frame size) turns pixels into rays.
2. A floor mask, built on the first frame **while the drone is still on the
   ground**, keeps only pixels looking clearly below the horizon, minus the
   drone's own shadow box. (Building it on the first airborne frame once
   blocked thrust commands for long enough to drop the drone.)
3. Shi-Tomasi corners are tracked with Lucas-Kanade between frames, with a
   forward-backward consistency check.
4. Both point sets are projected onto the floor plane at the measured height,
   with the IMU's roll and pitch applied.
5. `estimateAffinePartial2D` with RANSAC gives the rigid shift and rotation of
   the floor between the frames; the drone's velocity is the negative of it.
   At least 20 inliers, and under 2.0 m/s, or the sample is invalid.

`keyframe.py` is the same machinery compared against a *saved reference frame*
rather than the previous frame, so a hovering drone's offset does not
accumulate error; it re-keys when too few reference points remain in view.
That is what `--lock` flies.

The honest caveat: the camera tilt is assumed to be 60° below the horizon
(DD24-B spec), while one still frame measured on a table suggests 31–40°. A
simulation of "assume 60, truth 35" reads forward speed at 0.80–0.83 of truth.
The check is the carry test in `docs/velocity_hold.md` — carry the drone one
measured metre and compare. It has not been settled.

---

## 5. Altitude, thrust and trim

This is the part with no equivalent in the simulator, because PX4 on this board
has no altitude to hold.

- **Height** is one downward time-of-flight sensor. Below 0.05 m it reads zero,
  so a height only exists after liftoff. A step bigger than 0.05 m + 1.0 m/s ×
  the sample gap is held back for up to 0.5 s before being accepted: in the
  second duck hop, readings stepping 0.15 ↔ 0.36 m were read as 1 m/s climbs,
  the brake cut thrust to its floor, and the drone touched down twice.
- **Thrust** in the current family is the `altitude_test` PID with
  anti-windup, an integral limit, a slew limit of 0.5/s, and a landing ramp.
  In the older `flight.py` it is `BirdieAltitude`: a learned hover thrust
  (0.44–0.52) plus a proportional term and a climb brake, clamped to 0.42–0.53
  at every height.
- **The pack voltage is part of the command.** A hover is thrust × pack
  voltage, not a thrust percentage: ~7.2 held 0.30 m, 7.0 sank, 7.45–7.55 shot
  to 0.75 m. So the command is scaled by 14.7 V / filtered pack voltage,
  clamped 0.90–1.12, and never sent above 0.56. The script refuses to take off
  below 15.2 V resting.
- **Trim.** A real frame does not fly level. The software trim is
  pitch +0.014 rad, roll +0.011 rad, measured over seven flights on 2026-12-06
  and tuned over three on 12-07, plus an extra 0.003 rad nose-down below 0.12 m
  because trimmed takeoffs still slid backward. Board-level trim lives in PX4
  (`SENS_BOARD_Y_OFF` 1.66, `SENS_BOARD_X_OFF` −0.25) and must not be
  duplicated in the attitude quaternion.

---

## 6. Safety

The script never arms and never disarms. That is the design, not an omission.

| Guard | Behaviour |
| --- | --- |
| Blind arm | No height messages, no camera frame, or no floor mask → `refused`, never asks for OFFBOARD, motors stay at idle |
| Already airborne / already armed | Refuses; only an arm it watches happen starts a flight |
| Weak pack | Under 15.2 V → refused |
| Runaway | Measured speed over 0.4 m/s for 0.7 s → land |
| Tilt | Roll or pitch over 0.35 rad → land |
| Height lost | 2 s without a reading in flight → land |
| Thrust saturated | At the cap for 3 s → land (pack too weak for the target height) |
| Too high | Target + 0.20 m → come down |
| Ctrl-C | First one starts the slow landing; a second quits (ground only) |
| Pilot | Space in Mission Control disarms, including in the air |

Landing is always the same slow ramp, and on the floor the script drops thrust
to zero, asks for `STABILIZED`, then asks PX4 to disarm — PX4 ignores a plain
disarm in OFFBOARD on this airframe, because with no altitude estimate its land
detector never says "landed".

---

## 7. Logs and tests

Each run writes three CSVs to `/tmp/alt-test/` inside `ros2-mavros`:
`alt-*` (phase, target, height, thrust, PID terms, pack, scale, mode, armed),
`hold-*` (flow velocity, validity, inliers, flow latency, commanded tilt, PID
terms, distance moved, yaw, lock state) and `duck-*` (task, whether the target
was seen, range code, image error, box height, detection age, radians searched,
seconds and metres approached, share of the floor masked). The older `flight.py`
writes `/tmp/birdie-metrics/hold.jsonl`, and `record_metrics.py` writes
`flight.jsonl` — what PX4 *accepted*: thrust, motor outputs, pack, mode, PX4
text, side ranges.

The whole stack is testable on a laptop with no drone and no simulator:
`packages/drone_vision/test/` stubs ROS (`fake_ros.py`) and flies the missions
against a Python model of the aircraft — `test_find_test.py` drives the find
mission with fake page commands (no command → lands; duck found → full task
sequence; ask for a ball with a duck in view → never centres; `CLOSE_SCALE`
applied correctly; a command sent before the hover is ignored), plus
`test_control.py`, `test_flow.py`, `test_hold_test.py`, `test_duck_test.py`,
`test_altitude_test.py`, `test_rotate_test.py`, `test_keyframe.py`,
`test_flight_birdie.py` and `test_camera_watchdog.py`.

```bash
cd packages/drone_vision && PYTHONPATH=. python -m pytest -q test
```

---

## 8. Keeping the camera alive

Three distinct camera failures were diagnosed on 2026-12-03, and two pieces of
infrastructure exist only because of them:

- **A Duckiematrix attaches.** Port 11411 is open on the lab network; a
  simulator that attaches writes `hil/connection`, and while that key is set
  the real camera and time-of-flight drivers drop their readings and wait for
  the simulator. `scripts/birdie_guard.sh` (crontab, on the Pi host) clears the
  key every second, and restarts a camera driver that has stopped using CPU.
- **The driver freezes while the sensor still streams.**
  `scripts/picamera2_null_preview.py` replaces picamera2's null preview inside
  `driver-camera` and restarts the stream in place if no frame arrives for 1 s.
  Three real stalls were caught and recovered in about 0.2 s each. It is lost
  whenever that container is recreated.
- **The sensor sends no pixels at all.** Interrupts at zero, `Detected
  resolution: 0x0`. Software cannot fix this one; it survived a full power
  cycle and points at the ribbon cable.

Carrying the drone triggers the freeze path — after moving it, wait for READY
before arming.

---

## 9. The simulator side

Flown from the camera page at port 8090, with a completely different control
strategy: PX4 *has* a position estimate there, so `safe_hover.py` moves a
single `PoseStamped` target at 20 Hz on `/mavros/setpoint_position/local` and
lets PX4 fly to it. Phases: `takeoff` (AUTO.TAKEOFF, slow climb) → `prestream`
→ `handoff` (camera confirms the climb, then request OFFBOARD) → `search`
(hold x, y, z and yaw only, a little over one full turn) → `center` →
`approach` (forward along the heading, slowing as the box grows and as the
target drifts off-centre) → one bounded `reacquire` → AUTO.LAND.

- `yolo_detector.py` is the simulator detector: stock YOLOv8n COCO ONNX
  (`assets/yolov8n.onnx`), letterboxed to 640×640, class-gated to the requested
  id, NMS, then an HSV colour check — the props score so low on stock weights
  that the confidence floor is 0.08 and colour does the real work. Targets are
  `duckie` (COCO 32 `sports ball`, yellow) and `stop sign` (COCO 11, red).
- `camera_view.py` is the browser page (fisheye and undistorted views, YOLO
  box, flight phase, object picker), `drive_link.py` the keyboard drive,
  `camera_probe.py` the camera watchdog and sampler, `scripts/view_camera.py`
  the port forward.
- Closeness is read from box-area *growth* (2.5×, plus an absolute area of
  0.02), the target dropping low in the frame, or the approach timeout.
- `maps/tag_sandbox/` is the map, `patches/` holds the Duckiematrix engine
  patches (binary decoder, MAVLink timing, lockstep timeouts, keyboard hold),
  `recipe/` the workbench image, `docs/stop-sign-flight.mp4` a recorded run.

`safe_hover.py`, `view_camera.py`, `yolo_detector.py`, `yolo_infer.py` and
`config/z_pid.yaml` are simulator-only and **must not be run on birdie** —
`safe_hover.py` arms by itself and flies position setpoints the real airframe
cannot follow.

---

## 10. What is still open

Worth saying out loud rather than discovering in a question:

- The current `*_test` family — the find mission included — has flown the duck
  hops it was tuned on, but the newest altitude law, height gate and flow
  thread in `flight.py` were deployed and never flown.
- The camera tilt (60° assumed vs. ~35° measured once) is unresolved; the carry
  test settles it.
- The 64 px "close" threshold was inferred from a single hop and has not been
  checked against a duck at a measured distance on a table.
- `CLOSE_SCALE` for the ball and the bottle is a reasoned guess from object
  height, tuned by eye; if a flight stops early or late for one object, that
  object's number in `find_test.py` is the single knob.
- What was under the drone when the height reading stepped in the second hop is
  still unknown.
- The camera stopped sending pixels at the end of 2026-12-03 and the ribbon
  reseat was the next step.

---

## File map

| Topic | File |
| --- | --- |
| Find mission and target selection | `packages/drone_vision/drone_vision/velocity_hold/find_test.py` |
| Mission state machine | `.../velocity_hold/duck_test.py` |
| Velocity hold, camera thread | `.../velocity_hold/hold_test.py` |
| Flight, altitude, safety, landing | `.../velocity_hold/altitude_test.py` |
| Slow turn | `.../velocity_hold/rotate_test.py` |
| Optical flow, camera model, floor geometry | `.../velocity_hold/flow.py` |
| Keyframe position lock | `.../velocity_hold/keyframe.py` |
| PID, altitude law, voltage scale, older mission | `.../velocity_hold/control.py` |
| Older real-drone node | `.../velocity_hold/flight.py` |
| Detector page, target choice, duck lock | `yolo-dashboard/server.py` |
| Simulator mission | `.../drone_vision/safe_hover.py` |
| Simulator detector | `.../drone_vision/yolo_detector.py` |
| Camera/HIL guards | `scripts/birdie_guard.sh`, `scripts/picamera2_null_preview.py` |
| Flight recorder | `scripts/record_metrics.py` |
| Run the find mission | `docs/real-drone/find-mission.md` |
| Session checklist | `docs/real-drone/README.md` |
| What each file does | `docs/real-drone/files.md` |
| Aircraft state, flight history | `docs/real-drone/what-we-know.md`, `docs/real_drone.md` |
| Velocity hold notes and gains | `docs/velocity_hold.md` |
| Simulator parameters | `docs/operations_notes.md` |

Physical-drone work is on `control/flight-tests` (current) and `real-drone`
(the older node); neither is merged to `main`.
