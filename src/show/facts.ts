/**
 * Facts extracted from the project itself. Every technical number shown in the
 * presentation comes from here, and every entry names where it came from.
 *
 * Sources:
 *  R  = kenichi-maeda/drone-vision-sim  (local checkout ../drone-vision-sim)
 *  P  = the Team Birdie final project proposal (assets/final project proposal.png)
 *  D  = docs.duckietown.com/ente/opmanual-dd24
 *
 * `status` is shown on screen next to the claim:
 *  built       - the behaviour exists in the repository and has been flown in sim
 *  partial     - code exists, but it is untuned / on a separate track / not in this mission
 *  proposed    - from the proposal; not implemented in the repository
 *  illustrative- a value invented for the animation only, with no measurement behind it
 */

export type Status = 'built' | 'partial' | 'proposed' | 'illustrative'

export const STATUS_LABEL: Record<Status, string> = {
  built: 'IMPLEMENTED',
  partial: 'PARTIAL',
  proposed: 'PROPOSED',
  illustrative: 'ILLUSTRATIVE',
}

export const TEAM = ['Niyati', 'Vishwa', 'Don', 'Ken', 'Madeleine']

/** Duckiedrone DD24-B hardware (source: D, opmanual-dd24). */
export const PLATFORM = {
  name: 'Duckiedrone DD24',
  frame: '2.5 mm carbon-fibre sandwich, 27.2 cm square plates',
  motors: 'LHI DX2205 2300 KV × 4',
  props: 'Diatone 4040 polycarbonate, 4 in, three-bladed',
  fc: 'Mamba F405 MK2 V2 — PX4',
  compute: 'Raspberry Pi 4 Model B (4 GB) on the Duckiedrone HUT v1.2',
  camera: 'RPi Camera (G) · OV5647 · 160° fisheye, mount tilted 60°',
  tof: '5 × VL53L1X (down, front, sides)',
  link: 'MAVLink from the Pi to the FC — no RC transmitter',
}

/** The simulated front camera (source: R maps/tag_sandbox/cameras.yaml + vision_lib.py). */
export const CAMERA = {
  width: 480,
  height: 640,
  frameRate: 30,
  model: 'equidistant (fisheye)',
  fx: 311.2,
  fy: 311.07,
  cx: 240.0,
  cy: 320.0,
  distortion: [-0.0285, 0.0145, -0.0169, 0.0031],
  undistortBalance: 0.7,
  topic: '/<robot>/camera_node/image/compressed',
}

/** The detector (source: R yolo_detector.py, target.env, launchers/default.sh). */
export const DETECTOR = {
  model: 'YOLOv8n — stock COCO weights, not fine-tuned',
  file: 'assets/yolov8n.onnx',
  runtime: 'OpenCV DNN, CPU, 2 threads',
  inputSize: 640,
  letterboxPad: 114,
  everyNFrames: 2,
  confidenceFloor: 0.08,
  nms: 0.45,
  allowedClasses: '11 stop_sign · 32 sports_ball',
  flightMaxArea: 0.18,
  viewMaxArea: 0.45,
  /** What the detector publishes per accepted detection. */
  message: [
    'class_id',
    'confidence',
    'center_x',
    'center_y',
    'error_x',
    'error_y',
    'width',
    'height',
  ],
  topic: '/drone_vision/yolo_detection',
}

/** HSV colour verification (source: R vision_lib.py color_inside / COLOR_RANGES). */
export const HSV = {
  space: 'OpenCV HSV — H 0-179, S 0-255, V 0-255',
  cropMargin: 0.2,
  minShare: 0.08,
  ranges: {
    yellow: { h: [21, 35], s: [140, 255], v: [70, 255] },
    red: { h: [[0, 8], [170, 179]], s: [120, 255], v: [50, 255] },
  },
  note: 'The strongest saturated colour in the middle 60 % of the box wins. The box is only a flight target if that colour matches the class.',
}

/** The two props this map is built to show (source: R vision_lib.SPECIFIED_OBJECTS + maps/tag_sandbox/frames.yaml). */
export const TARGETS = {
  duckie: { cocoId: 32, cocoName: 'sports_ball', label: 'duckie', color: 'yellow', pos: [0.16, 0.38] },
  stopSign: { cocoId: 11, cocoName: 'stop_sign', label: 'stop sign', color: 'red', pos: [-0.42, 0.9] },
  duckiebot: { label: 'duckiebot (not a target)', color: 'blue', pos: [0.0, 1.15] },
}

/** The flight node (source: R safe_hover.py defaults + docs/operations_notes.md). */
export const CONTROL = {
  node: 'safe_hover.py',
  setpointTopic: '/mavros/setpoint_position/local',
  setpointType: 'geometry_msgs/PoseStamped — x, y, z + yaw quaternion',
  setpointRate: 20,
  modes: ['AUTO.TAKEOFF', 'OFFBOARD', 'AUTO.LAND'],
  takeoffAlt: 0.6,
  takeoffSpeed: 0.8,
  searchYawRate: -0.31,
  searchSeconds: 40,
  confirmations: 2,
  centeringKp: 1.5,
  centeringDeadband: 0.08,
  centeringStepLimit: 0.2,
  centeringMaxOffset: 1.2,
  centeringHold: 1.5,
  centeringSeconds: 25,
  approachSpeed: 0.08,
  approachTolerance: 0.2,
  approachMaxErrorX: 0.45,
  growthGoal: 2.5,
  arrivalArea: 0.02,
  arrivalErrorY: 0.75,
  approachTimeout: 30,
  reacquireSeconds: 8,
  lossTimeout: 5,
}

/** The PID that does exist in the repository (source: R velocity_hold/control.py + config/*.yaml). */
export const PID = {
  where: 'packages/drone_vision/velocity_hold/',
  law: 'u = Kp·e + Ki·∫e dt + Kd·de/dt + K',
  purpose: 'Optical-flow velocity hold for the real DD24-B — a separate track from the sim approach mission',
  velocity: { Kp: 0.15, Ki: 0.0, Kd: 0.0, K: 0.0, out: '±0.10 rad tilt' },
  altitudeSim: { Kp: 0.1, Ki: 0.0, Kd: 0.22, K: 0.7, out: '0-1 normalised thrust' },
  altitudeReal: { Kp: 0.1, Ki: 0.0, Kd: 0.1, K: 0.45, out: '0.34-0.50 thrust' },
  tuned: false,
}

/** The one recorded run we are allowed to quote (source: R docs/operations_notes.md). */
export const RECORDED_RUN = {
  date: '2026-11-20',
  target: 'stop sign',
  approachCommanded: 1.53,
  boxGrowth: 2.94,
  ending: 'hit the 30 s approach limit, then landed and disarmed',
  video: 'docs/stop-sign-flight.mp4',
}

/** Project milestones, with what the repository actually shows (source: P + R). */
export const MILESTONES = [
  {
    n: 1,
    title: 'Detection on recorded video',
    detail: 'YOLOv8n ONNX read through OpenCV DNN; scripts/test_vision_lib.py checks the colour gate off-drone.',
    status: 'built' as Status,
  },
  {
    n: 2,
    title: 'Live detection on the camera feed',
    detail: 'yolo_detector runs on the live Duckiematrix camera topic and serves annotated frames on the camera page.',
    status: 'built' as Status,
  },
  {
    n: 3,
    title: 'Hover and turn to face the target',
    detail: 'AUTO.TAKEOFF → OFFBOARD handoff, bounded yaw search, image-error yaw centering. Flown in simulation.',
    status: 'built' as Status,
  },
  {
    n: 4,
    title: 'Full approach and stop',
    detail: 'Flown in simulation end to end. The run ends in AUTO.LAND on the target, not in an indefinite standoff hover. Not yet flown on the physical DD24.',
    status: 'partial' as Status,
  },
]

/** Engineering challenges (source: P, with what the repository does about each). */
export const CHALLENGES = [
  {
    key: 'fps',
    title: 'Detection rate below the camera rate',
    proposal: 'Detection FPS below the camera’s 20 FPS on a Raspberry Pi 4.',
    response: 'Inference runs on every 2nd frame and OpenCV is pinned to 2 threads so the Matrix physics loop keeps its cores.',
    status: 'built' as Status,
    measured: false,
  },
  {
    key: 'lost',
    title: 'Losing the target',
    proposal: 'Sweep, hover, land.',
    response: 'Translation freezes at the measured pose, one bounded 8 s yaw reacquisition runs, then it resumes or lands. It never moves forward without vision.',
    status: 'built' as Status,
    measured: true,
  },
  {
    key: 'hover',
    title: 'Stable hover',
    proposal: 'Hold position while turning and approaching.',
    response: 'PX4 holds the streamed pose; the node only moves that pose. A separate optical-flow velocity hold for the real drone exists but is untuned.',
    status: 'partial' as Status,
    measured: true,
  },
  {
    key: 'stop',
    title: 'Knowing when to stop',
    proposal: 'Front ToF (VL53L1X, ~4 m) plus box-size growth.',
    response: 'The front ToF is not used by this mission. Stopping is image-only: 2.5× relative box growth AND absolute area ≥ 0.02 while centred, or the target dropping below error_y 0.75.',
    status: 'partial' as Status,
    measured: true,
  },
  {
    key: 'safety',
    title: 'Safety',
    proposal: 'Minimum stop distance, kill switch, netted area.',
    response: 'Flight is disabled until the camera page requests it; speed is capped at 0.08 m/s; every phase has a timeout; a stale pose or estimator fault lands it. The Dashboard KILL button is the stop of last resort.',
    status: 'built' as Status,
    measured: true,
  },
]

/** Where the proposal and the built system differ. Shown verbatim in the show. */
export const DELTAS = [
  {
    topic: 'Control output',
    proposed: 'Offboard velocity setpoints',
    built: 'Position setpoints — a PoseStamped target pose streamed at 20 Hz; PX4 flies to it',
  },
  {
    topic: 'Range sensing',
    proposed: 'Front VL53L1X ToF (~4 m) + box growth',
    built: 'Box growth only. No metric range, no obstacle avoidance',
  },
  {
    topic: 'Confidence gate',
    proposed: '> 70 % score',
    built: '0.08 floor + a colour match. Stock COCO weights score these sim props low',
  },
  {
    topic: 'End of run',
    proposed: 'Stop at a safe distance and hover',
    built: 'AUTO.LAND once the visual arrival cue holds',
  },
]
