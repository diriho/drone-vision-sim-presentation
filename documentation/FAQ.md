# Seek-and-Fly — questions and answers

Team Birdie · Duckiedrone DD24-B · `kenichi-maeda/drone-vision-sim`

One thing to keep straight before reading any answer below: **there are two
different flying things in this project.** The simulated drone in the
Duckiematrix, and `birdie`, the physical DD24-B. They share the perception
code and almost nothing else, so several of these questions have two answers.

---

## Explain slides 3 and 4 in one paragraph

Slide 3 is the map and slide 4 is the first stop on it. Slide 3 lays the whole
system out as a single closed loop of ten stages, split into two halves:
perception (camera frame → YOLOv8n → class gate and non-maximum suppression →
HSV colour check → image error) and control (phase machine → yaw correction →
target pose → PX4 via MAVROS → the airframe → the next camera frame). The point
of drawing it that way is that stage 10 changes what stage 01 sees — perception
and control are not two features bolted together, they are one loop, and the
quantity that travels around it is measured in the image, not in metres. Slide 4
then zooms into the first half and answers "what counts as a target": a frame is
letterboxed to 640×640 and run through YOLOv8n on the CPU, boxes are filtered to
the requested class and cleaned up with NMS, and then — because stock COCO
weights score these props very low — anything above a confidence floor of 0.08 is
handed to a colour check that samples the middle 60 % of the box and requires the
expected colour to hold at least 8 % of it. A box becomes a flight target only if
all four gates agree: confident enough, right class, right colour, and not
already filling the frame.

---

## How does it know it has covered the distance to the target?

**It doesn't, and that is deliberate — nothing in this loop measures distance.**

The airframe carries a front VL53L1X time-of-flight sensor, and the original
proposal planned to use it. The flown mission never reads it. So "am I close
enough?" has to be answered from the picture alone, and the two drones answer it
differently.

**In the simulator**, closeness is read from how much the bounding box has
*grown*. When the approach begins, the node records the box's area as a fraction
of the frame (`initial_area`) and sets a goal of 2.5× that, capped so the box
cannot be required to fill more than about 15 % of the frame. The approach ends
when the box reaches that area *and* is still centred within ±0.20 of frame
centre. Two other things can end it first: the target dropping below `error_y`
0.75 — meaning it has fallen out the bottom of the forward camera, which is what
happens when you are on top of a ground object — or the 30-second approach
timeout.

Note what "commanded travel" on the approach slide is and is not. The node moves
a *pose*, stepping it forward at up to 0.08 m/s scaled by how centred and how
large the target is, and PX4 flies to that pose. The number shown is the integral
of those steps — how far the drone was *told* to go. In the recorded 2026-11-20
run that reads 1.53 m while the actual separation was smaller, because the pose
runs ahead of the airframe. It is a command, not a measurement.

**On the physical drone** there is a second, independent estimate: the optical
flow that birdie already uses to hold position. Flow over the floor gives a
velocity in m/s, and integrating it over the approach gives `approach_m`, the
metres actually crept forward. That is dead reckoning off the camera, so it
drifts, but it is a real distance rather than a command. The approach then ends
on whichever of four rules fires first:

1. the duck's box height reaches 18 % of the picture (median of the last three
   detections, so one bad frame cannot trigger it);
2. the laptop page reports "close" — a box at least 64 px tall;
3. `approach_m` reaches the set distance (0.61 m by default, 1.5 m in the find
   mission);
4. the approach time limit expires.

Then it faces the target, holds still for a second so the forward speed is gone,
and lands.

The 64 px threshold has history worth knowing. It used to be 260 px, which is a
duck about 8 cm from the lens. From 0.3 m up, a duck on the floor never gets that
close — so on the first real attempt the stop rule simply never fired and the
drone flew into the duck. The current numbers came from flying it repeatedly and
watching where it should have stopped.

---

## What happens if the object is not found during the yaw?

**It lands.** In both drones the search is bounded, on purpose — nothing in this
system wanders.

**In the simulator**, the search is a time budget: a 0.5 s initial hold plus 40
seconds of in-place yaw. The drone does not translate at all during it; only the
yaw setpoint moves, led slightly ahead of the measured heading. If the budget
expires with no confirmed detection, the node logs "Target not found during
bounded in-place scan" and goes to AUTO.LAND. Acceptance needs two consecutive
confirmed frames, so a single lucky frame does not start an approach.

**On birdie**, the search is one circle at 0.45 rad/s. If the full turn completes
with nothing found, the flight lowers thrust and comes down. There is also a
120-second backstop.

Three related cases, since they are easy to confuse with this one:

- **Lost while centring** (sim): if the target goes missing for more than 4
  seconds while the drone is turning to face it, it lands.
- **Lost during the approach** (sim): translation freezes immediately at the
  measured pose — it never moves forward on a stale detection — and *one* bounded
  8-second yaw reacquisition runs. If that finds the target, the approach
  resumes. If not, it lands. There is a special case: if the target was last seen
  centred and low in the frame, that is treated as arrival rather than loss, and
  it lands on the object.
- **Lost during the approach** (birdie): a full second with no detection ends the
  approach. During the search phase, the same one-second rule sends it back to
  turning.

---

## What was the main difference between the simulator and the real drone?

**The simulator knows where it is. The real drone has no idea.**

Everything else follows from that. In the Duckiematrix, PX4 has a position
estimate, so our node can publish a `PoseStamped` target pose at 20 Hz and let
PX4 fly to it. Every manoeuvre in the whole mission — the turn, the approach, the
stop — is a change to that one pose. Position control is free.

On the physical DD24-B it is not available at all. The Mamba F405 board has no
GPS, no barometer, no magnetometer and no current sensor, and PX4 therefore has
no local position and no local altitude. Nothing can hold a position because
nothing knows what the position is. So birdie has to fly itself:

- **Height** comes from a downward time-of-flight sensor, and thrust is held by
  our own altitude law rather than by PX4.
- **Horizontal velocity** comes from optical flow over the floor, scaled by that
  height, and the drone tilts against it to stay put.
- **The output** is attitude and thrust, not a pose.

That one difference is what made the five engineering challenges in Appendix B
hardware problems rather than software ones. A few of the consequences:

| | Simulator | birdie |
| --- | --- | --- |
| Control output | A pose; PX4 flies to it | Attitude and thrust, 20 Hz |
| Holding still | Free | Optical flow + a tilt loop |
| Height | PX4 | Downward ToF, our own law |
| Detector | YOLOv8n, stock COCO weights | YOLOE, prompted by name |
| Camera | Always there | Three distinct ways it stops |
| Thrust | A number | Thrust × pack voltage; the battery changes what it means |

Two smaller ones that cost real time. **Battery**: a hover is a product of thrust
and pack voltage, not a thrust percentage — 50 % on a fresh pack and 50 % on a
sagging one are different aircraft, so the command is scaled against a 14.7 V
reference. **Trim**: a real frame does not sit level. Birdie's was measured over
ten flights and is corrected in software, with a little extra nose-down below
0.12 m because trimmed takeoffs still slid backward.

---

## Where the answers come from

| Topic | File |
| --- | --- |
| Simulator mission | `packages/drone_vision/drone_vision/safe_hover.py` (branch `main`) |
| Real-drone flight | `packages/drone_vision/drone_vision/velocity_hold/` (branch `control/flight-tests`) |
| Flight notes | `docs/real-drone/what-we-know.md`, `docs/real_drone.md`, `docs/velocity_hold.md` |
| Detector page | `yolo-dashboard/server.py` |

The physical-drone work lives on `control/flight-tests` and is not merged to
`main`.
