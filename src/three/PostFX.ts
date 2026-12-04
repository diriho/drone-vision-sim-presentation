/**
 * PostFX - a hand-rolled, manually driven post-processing chain.
 *
 * Why this exists instead of `postprocessing` / `@react-three/postprocessing`:
 * the stage renders the same scene twice per frame through two scissored
 * viewports (the cinematic external camera and the drone's onboard camera as an
 * inset panel), using its own `setViewport` / `setScissor` / `render` calls. The
 * library passes own the render loop and assume one camera, one full-frame draw.
 * This class owns nothing - the caller wraps its existing draw calls in
 * `begin()` / `end()` and the chain resolves whatever landed in the HDR target.
 *
 * COLOUR SPACE - read this before "fixing" anything.
 * Every pass here is a raw `ShaderMaterial`, so three injects neither
 * `<tonemapping_fragment>` nor `<colorspace_fragment>`. That is deliberate:
 *   - the scene renders into a HalfFloat target with `toneMapping` forced to
 *     NoToneMapping, so it stays in linear HDR and highlights exceed 1.0;
 *   - the bright pass, the blur pyramid and the composite all work in linear;
 *   - the composite is the single place that tone-maps, and it is the single
 *     place that encodes sRGB, by hand, on the very last line.
 * Do not add `outputColorSpace` handling, do not set `texture.colorSpace` to
 * SRGBColorSpace on any of these targets, and do not re-enable the renderer's
 * tone mapping for these passes - any of those double-applies a transfer
 * function and the image goes milky.
 *
 * Usage:
 *
 *   const fx = new PostFX(gl)
 *   // per frame:
 *   fx.setSize(size.width, size.height, gl.getPixelRatio())   // cheap; no-op if unchanged
 *   const post = fx.available
 *   if (post) fx.begin('#f4f5f7')
 *   ...existing setViewport / setScissor / render calls, unchanged...
 *   if (post) fx.end({ time: t })
 *
 * Every state change made here is undone before `end()` returns, so the
 * `if (post)` guards are the only edit the draw loop needs. If `available` is
 * false - or if `setSize` was never called - `begin()` and `end()` do nothing
 * and the draws land on the canvas exactly as they do today.
 *
 * At `exposure: 1.0` this reads a little brighter than the renderer's built-in
 * ACESFilmicToneMapping (measured on a flat linear ramp: 0.18 -> 138 vs 127,
 * 0.95 -> 233 vs 225 in sRGB 8-bit), because of the shadow lift in the grade.
 * `exposure: ~0.9` matches the current look if you want the change to be
 * invisible apart from the bloom.
 *
 * @see Stage.tsx for the caller.
 */

import * as THREE from 'three'

export interface PostFXOptions {
  /** Seconds; drives the temporal grain. Never assume it increases monotonically. */
  time: number
  exposure?: number
  bloom?: number
  grain?: number
  vignette?: number
  aberration?: number
  sharpen?: number
}

/** Levels in the bloom pyramid, finest (half resolution) first. */
const LEVELS = 4

/**
 * Per-level blur reach, in destination texels.
 *
 * The coarse levels are deliberately reined in. The two viewports sit side by
 * side in one framebuffer - a bright, near-white room next to a dark onboard
 * feed - and bloom knows nothing about the scissor boundary, so a wide radius
 * on the deepest level smears the white room into the inset's black border and
 * reads as a halo bug rather than as glow.
 */
const BLUR_RADIUS = [1.0, 1.0, 0.9, 0.75]

/** Soft-knee threshold, in linear HDR. See the note in the bright-pass shader. */
const BLOOM_THRESHOLD = 1.0
const BLOOM_KNEE = 0.2

/** Ceiling applied to the bright pass, to stop one blown pixel flickering. */
const BLOOM_CLAMP = 24.0

/** Weight used when a coarse level is added into the next finer one. */
const UPSAMPLE_WEIGHT = 0.5

const DEFAULTS = {
  exposure: 1.0,
  bloom: 0.5,
  grain: 0.012,
  vignette: 0.18,
  aberration: 0.0008,
  sharpen: 0.25,
} as const

/**
 * Shared vertex shader. The geometry is a single oversized triangle in clip
 * space, so the vertex shader ignores the camera matrices entirely and just
 * passes the attribute through.
 */
const VERT = /* glsl */ `
varying vec2 vUv;
void main() {
  vUv = uv;
  gl_Position = vec4(position.xy, 0.0, 1.0);
}
`

/**
 * Bright pass: half-resolution downsample plus a soft-knee highlight extract.
 *
 * The threshold sits at 1.0 in LINEAR HDR and that is the whole point. This
 * presentation is a bright white room on a near-white background; diffuse white
 * lands just under 1.0 after exposure, so a threshold any lower makes the
 * entire screen glow and the result looks cheap. At 1.0 only things that are
 * genuinely brighter than paper white bloom: the emissive ceiling luminaires,
 * the status LEDs, and specular hits on the airframe's metal.
 */
const FRAG_BRIGHT = /* glsl */ `
precision highp float;

uniform sampler2D tSrc;
uniform vec2 uTexel;      // one texel of tSrc, in uv
uniform vec3 uCurve;      // (threshold - knee, 2 * knee, 0.25 / knee)
uniform float uThreshold;
uniform float uClamp;

varying vec2 vUv;

void main() {
  // Four taps, one source texel off the destination centre in each diagonal.
  // The destination centre lands exactly on a source texel corner, so every tap
  // is itself a bilinear average of four texels: a 4x4 tent for four fetches.
  // Averaged BEFORE thresholding, so a lone over-bright pixel cannot pop in and
  // out of the pyramid between frames as a firefly.
  vec3 c = texture2D(tSrc, vUv + vec2( uTexel.x,  uTexel.y)).rgb
         + texture2D(tSrc, vUv + vec2(-uTexel.x,  uTexel.y)).rgb
         + texture2D(tSrc, vUv + vec2( uTexel.x, -uTexel.y)).rgb
         + texture2D(tSrc, vUv + vec2(-uTexel.x, -uTexel.y)).rgb;
  c *= 0.25;
  c = min(c, vec3(uClamp));

  float br = max(c.r, max(c.g, c.b));

  // Soft knee: quadratic ramp through the knee band, linear above it, so the
  // bloom fades in rather than switching on at a hard edge.
  float soft = clamp(br - uCurve.x, 0.0, uCurve.y);
  soft = uCurve.z * soft * soft;

  float contribution = max(soft, br - uThreshold) / max(br, 1e-5);
  gl_FragColor = vec4(c * contribution, 1.0);
}
`

/**
 * Separable Gaussian. Nine taps collapsed into five bilinear fetches by sitting
 * each outer tap between two texels and letting the hardware do the first
 * weighting - the standard linear-sampling trick; the weights below are the
 * exact 9-tap binomial weights regrouped for it.
 */
const FRAG_BLUR = /* glsl */ `
precision highp float;

uniform sampler2D tSrc;
uniform vec2 uOffset;     // one tap unit along the blur axis, in uv

varying vec2 vUv;

void main() {
  vec3 c  = texture2D(tSrc, vUv).rgb * 0.2270270270;
  c += texture2D(tSrc, vUv + uOffset * 1.3846153846).rgb * 0.3162162162;
  c += texture2D(tSrc, vUv - uOffset * 1.3846153846).rgb * 0.3162162162;
  c += texture2D(tSrc, vUv + uOffset * 3.2307692308).rgb * 0.0702702703;
  c += texture2D(tSrc, vUv - uOffset * 3.2307692308).rgb * 0.0702702703;
  gl_FragColor = vec4(c, 1.0);
}
`

/** Upsample-and-add. Additively blended, so the destination accumulates. */
const FRAG_UPSAMPLE = /* glsl */ `
precision highp float;

uniform sampler2D tSrc;
uniform float uWeight;

varying vec2 vUv;

void main() {
  gl_FragColor = vec4(texture2D(tSrc, vUv).rgb * uWeight, 1.0);
}
`

/**
 * Final composite, straight to the default framebuffer.
 *
 * Order: aberration-aware scene fetch -> + bloom -> exposure -> ACES ->
 * grade -> vignette -> grain -> unsharp -> sRGB encode.
 */
const FRAG_COMPOSITE = /* glsl */ `
precision highp float;

uniform sampler2D tScene;
uniform sampler2D tBloom;
uniform vec2  uResolution;   // tScene size in device pixels
uniform float uExposure;
uniform float uBloom;
uniform float uGrain;
uniform float uVignette;
uniform float uAberration;
uniform float uSharpen;
uniform float uTime;

varying vec2 vUv;

const vec3 LUMA = vec3(0.2126, 0.7152, 0.0722);

// A restrained grade. This is a technical presentation, not a film LUT: the
// tints are a couple of percent, enough to stop the white room reading as a
// flat grey wash, not enough for anyone to notice a "look".
const vec3 SHADOW_TINT    = vec3(0.970, 0.988, 1.038);  // cool-neutral
const vec3 HIGHLIGHT_TINT = vec3(1.020, 1.006, 0.986);  // barely warm
const vec3 SHADOW_LIFT    = vec3(0.010, 0.012, 0.017);  // slight, and cool
const float CONTRAST      = 0.18;                       // blend toward the S-curve

/** ACES filmic, the fitted Narkowicz/Hill approximation. Linear in, 0..1 out. */
vec3 aces(vec3 x) {
  const float a = 2.51;
  const float b = 0.03;
  const float c = 2.43;
  const float d = 0.59;
  const float e = 0.14;
  return clamp((x * (a * x + b)) / (x * (c * x + d) + e), 0.0, 1.0);
}

/** Dave Hoskins' hash13 - cheap, and good enough for grain. */
float hash13(vec3 p3) {
  p3 = fract(p3 * 0.1031);
  p3 += dot(p3, p3.zyx + 31.32);
  return fract((p3.x + p3.y) * p3.z);
}

/** Manual sRGB OETF. The one and only transfer function in this chain. */
vec3 srgbEncode(vec3 c) {
  vec3 lo = c * 12.92;
  vec3 hi = pow(max(c, vec3(1e-5)), vec3(1.0 / 2.4)) * 1.055 - 0.055;
  return mix(lo, hi, step(vec3(0.0031308), c));
}

/** Exposed and tone-mapped scene, without bloom - the unsharp mask's input. */
vec3 toned(vec2 uv) {
  return aces(texture2D(tScene, uv).rgb * uExposure);
}

void main() {
  vec2 texel = 1.0 / uResolution;

  vec2 d = vUv - 0.5;
  float r2 = dot(d, d) * 4.0;     // ~1.0 at the edge midpoints, ~2.0 at the corners

  // --- chromatic aberration -------------------------------------------------
  // Zero at the centre, growing with r^2. It has to happen at fetch time, so
  // it is folded into the scene sample rather than applied to the graded
  // result: R and B are read at slightly larger and smaller radii than G.
  // uAberration is the uv-space displacement at the corner, so 0.0008 is
  // roughly a pixel and a half on a 1080p canvas.
  vec2 off = d * r2 * uAberration;
  vec3 hdr;
  hdr.r = texture2D(tScene, vUv + off).r;
  hdr.g = texture2D(tScene, vUv).g;
  hdr.b = texture2D(tScene, vUv - off).b;

  // --- bloom, exposure, tone map -------------------------------------------
  hdr += texture2D(tBloom, vUv).rgb * uBloom;
  vec3 col = aces(hdr * uExposure);

  // Kept for the unsharp mask below: the centre tap, matching the neighbours
  // (no bloom, no aberration), so the high-pass is of the image and not of
  // the glow.
  vec3 centre = toned(vUv);

  // --- grade ----------------------------------------------------------------
  float l = dot(col, LUMA);
  col *= mix(SHADOW_TINT, HIGHLIGHT_TINT, smoothstep(0.0, 0.85, l));
  col += SHADOW_LIFT * (1.0 - smoothstep(0.0, 0.5, l));
  // smoothstep(0,1,x) IS the S-curve pivoted on 0.5; blending a fraction of it
  // gives mild contrast without crushing either end.
  col = mix(col, smoothstep(vec3(0.0), vec3(1.0), col), CONTRAST);

  // --- vignette -------------------------------------------------------------
  col *= 1.0 - uVignette * smoothstep(0.2, 1.4, r2);

  // --- film grain -----------------------------------------------------------
  // Quantised to 24 Hz so it reads as film rather than as per-frame noise, and
  // wrapped into a 1024-step window so the hash input stays small enough for
  // fp32 to resolve. GLSL's mod() is floor-based, so negative time wraps
  // cleanly - and the whole thing is a pure function of uTime, which matters
  // because the host scrubs time backwards and the same instant must look
  // identical every time it is drawn.
  float tq = mod(floor(uTime * 24.0), 1024.0);
  float g = hash13(vec3(vUv * uResolution, tq));
  float lg = dot(col, LUMA);
  // Strongest in the mid-tones; nearly gone in the highlights, and faded out
  // of the deepest shadows so black panels stay black.
  float gw = smoothstep(0.0, 0.10, lg) * (1.0 - smoothstep(0.35, 1.0, lg) * 0.92);
  col += (g - 0.5) * (2.0 * uGrain) * gw;

  // --- sharpen --------------------------------------------------------------
  // Light 5-tap unsharp mask, applied last. The high-pass is taken from the
  // tone-mapped scene rather than from the fully graded result: re-running the
  // grade four more times would cost far more than it is worth, and the grade
  // is near-identity at this amplitude anyway.
  vec3 nb = toned(vUv + vec2(texel.x, 0.0))
          + toned(vUv - vec2(texel.x, 0.0))
          + toned(vUv + vec2(0.0, texel.y))
          + toned(vUv - vec2(0.0, texel.y));
  col += (centre - nb * 0.25) * uSharpen;

  gl_FragColor = vec4(srgbEncode(clamp(col, 0.0, 1.0)), 1.0);
}
`

type Uniforms = Record<string, THREE.IUniform>

function makePassMaterial(fragmentShader: string, uniforms: Uniforms): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms,
    vertexShader: VERT,
    fragmentShader,
    // Fullscreen passes: nothing to test against, nothing worth writing.
    depthTest: false,
    depthWrite: false,
    blending: THREE.NoBlending,
  })
}

export class PostFX {
  /** False if the context could not give us what we need. */
  readonly available: boolean

  private readonly renderer: THREE.WebGLRenderer

  /** MSAA sample count actually in use on the HDR target; 0 when unavailable. */
  private readonly samples: number

  // --- reused scene graph (one of each, for the whole lifetime) --------------
  private readonly fsScene = new THREE.Scene()
  private readonly fsCamera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1)
  private readonly fsGeometry: THREE.BufferGeometry
  private readonly fsMesh: THREE.Mesh
  /**
   * An empty scene, rendered once per frame purely to force the MSAA resolve.
   * See the long comment in `end()`.
   */
  private readonly resolveScene = new THREE.Scene()

  private readonly matBright: THREE.ShaderMaterial
  private readonly matBlur: THREE.ShaderMaterial
  private readonly matUpsample: THREE.ShaderMaterial
  private readonly matComposite: THREE.ShaderMaterial

  /** Stand-in for the bloom texture when bloom is switched off. */
  private readonly blackTexture: THREE.DataTexture

  // --- rectangle mirror (see installRectMirror) -----------------------------
  private readonly origSetViewport: THREE.WebGLRenderer['setViewport']
  private readonly origSetScissor: THREE.WebGLRenderer['setScissor']
  private readonly origSetScissorTest: THREE.WebGLRenderer['setScissorTest']
  private readonly mirrorScratch = new THREE.Vector4()
  private mirrorInstalled = false

  // --- targets --------------------------------------------------------------
  private hdr: THREE.WebGLRenderTarget | null = null
  private readonly levels: THREE.WebGLRenderTarget[] = []
  private readonly temps: THREE.WebGLRenderTarget[] = []

  // --- sizing ---------------------------------------------------------------
  /** Canvas size in CSS pixels: the units `renderer.setViewport` wants. */
  private readonly cssSize = new THREE.Vector2(1, 1)
  private widthPx = 0
  private heightPx = 0

  // --- saved renderer state (scratch; never reallocated) --------------------
  private readonly savedViewport = new THREE.Vector4()
  private readonly savedScissor = new THREE.Vector4()
  private readonly savedClearColor = new THREE.Color()
  private savedTarget: THREE.WebGLRenderTarget | null = null
  private savedScissorTest = false
  private savedClearAlpha = 1
  private savedToneMapping: THREE.ToneMapping = THREE.NoToneMapping
  private savedAutoClear = false

  /** True between a successful `begin()` and its `end()`. */
  private active = false

  constructor(renderer: THREE.WebGLRenderer) {
    this.renderer = renderer

    const caps = renderer.capabilities
    const gl = renderer.getContext()

    // WebGL2 is required: half-float colour targets and `samples` both depend
    // on it. Note that `capabilities.isWebGL2` is NOT the test - in three 0.169
    // it is hard-coded to `true` for backwards compatibility (see
    // three.module.js: "isWebGL2: true, // keeping this for backwards
    // compatibility"), so the context itself has to be interrogated.
    const isWebGL2 =
      typeof WebGL2RenderingContext !== 'undefined'
        ? gl instanceof WebGL2RenderingContext
        : caps.isWebGL2 === true

    // RGBA16F is NOT colour-renderable in bare WebGL2 - it needs one of these.
    const halfFloatRenderable =
      renderer.extensions.has('EXT_color_buffer_half_float') ||
      renderer.extensions.has('EXT_color_buffer_float')

    // MSAA is the one thing we degrade rather than refuse: without it the chain
    // still works, the stage edges are just aliased.
    let samples = isWebGL2 && caps.maxSamples >= 2 ? Math.min(4, caps.maxSamples) : 0

    let available = isWebGL2 && halfFloatRenderable

    // Trust nothing: actually build a tiny target and ask the driver whether the
    // framebuffer came out complete. Some mobile/ANGLE configurations advertise
    // the extension and then refuse the attachment.
    if (available) {
      const probe = this.probe(samples)
      if (!probe.ok && samples > 0) {
        // MSAA alone may be what failed - retry without it before giving up.
        samples = 0
        available = this.probe(0).ok
      } else {
        available = probe.ok
      }
    }

    this.samples = samples
    this.available = available

    // --- fullscreen geometry: one oversized triangle, shared by every pass ---
    // A triangle rather than a quad: two fewer vertices, no diagonal seam, and
    // the rasteriser does not have to walk two triangles' worth of setup.
    const geo = new THREE.BufferGeometry()
    geo.setAttribute(
      'position',
      new THREE.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3),
    )
    geo.setAttribute('uv', new THREE.Float32BufferAttribute([0, 0, 2, 0, 0, 2], 2))
    this.fsGeometry = geo

    this.blackTexture = new THREE.DataTexture(new Uint8Array([0, 0, 0, 255]), 1, 1)
    this.blackTexture.needsUpdate = true

    this.matBright = makePassMaterial(FRAG_BRIGHT, {
      tSrc: { value: null },
      uTexel: { value: new THREE.Vector2() },
      uCurve: {
        value: new THREE.Vector3(
          BLOOM_THRESHOLD - BLOOM_KNEE,
          BLOOM_KNEE * 2.0,
          0.25 / BLOOM_KNEE,
        ),
      },
      uThreshold: { value: BLOOM_THRESHOLD },
      uClamp: { value: BLOOM_CLAMP },
    })

    this.matBlur = makePassMaterial(FRAG_BLUR, {
      tSrc: { value: null },
      uOffset: { value: new THREE.Vector2() },
    })

    this.matUpsample = makePassMaterial(FRAG_UPSAMPLE, {
      tSrc: { value: null },
      uWeight: { value: UPSAMPLE_WEIGHT },
    })
    // Explicit ONE/ONE rather than AdditiveBlending, which is SRC_ALPHA/ONE and
    // so would quietly depend on the alpha these shaders happen to write.
    this.matUpsample.blending = THREE.CustomBlending
    this.matUpsample.blendEquation = THREE.AddEquation
    this.matUpsample.blendSrc = THREE.OneFactor
    this.matUpsample.blendDst = THREE.OneFactor
    this.matUpsample.blendEquationAlpha = THREE.AddEquation
    this.matUpsample.blendSrcAlpha = THREE.OneFactor
    this.matUpsample.blendDstAlpha = THREE.OneFactor

    this.matComposite = makePassMaterial(FRAG_COMPOSITE, {
      tScene: { value: null },
      tBloom: { value: null },
      uResolution: { value: new THREE.Vector2(1, 1) },
      uExposure: { value: DEFAULTS.exposure },
      uBloom: { value: DEFAULTS.bloom },
      uGrain: { value: DEFAULTS.grain },
      uVignette: { value: DEFAULTS.vignette },
      uAberration: { value: DEFAULTS.aberration },
      uSharpen: { value: DEFAULTS.sharpen },
      uTime: { value: 0 },
    })

    // One mesh for every pass; `pass()` swaps the material on it rather than
    // keeping four meshes (or allocating one per frame).
    this.fsMesh = new THREE.Mesh(geo, this.matComposite)
    // The vertex shader bypasses the projection matrix, so the bounding sphere
    // three would otherwise cull against is meaningless.
    this.fsMesh.frustumCulled = false
    this.fsMesh.matrixAutoUpdate = false
    this.fsScene.add(this.fsMesh)

    // Keep the originals whether or not the mirror goes in, so `dispose()` has
    // something unambiguous to put back.
    this.origSetViewport = renderer.setViewport.bind(renderer)
    this.origSetScissor = renderer.setScissor.bind(renderer)
    this.origSetScissorTest = renderer.setScissorTest.bind(renderer)
    if (this.available) this.installRectMirror()
  }

  // ==========================================================================
  // Rectangle mirror
  // ==========================================================================

  /**
   * Keeps `hdr.viewport` / `hdr.scissor` / `hdr.scissorTest` in step with the
   * renderer's user-level viewport, scissor and scissor test.
   *
   * This is not a nicety, it is what makes a scissored multi-viewport draw work
   * at all when the destination is a render target.
   *
   * `renderer.setRenderTarget(rt)` restores the GL viewport, scissor and
   * scissor test from **the render target's own** `viewport` / `scissor` /
   * `scissorTest` fields - not from the values the caller passed to
   * `renderer.setViewport()` / `setScissor()` / `setScissorTest()`. Several
   * things inside a single `renderer.render()` bind a different target and then
   * come back: the shadow-map pass, the transmission pass, cube cameras. Each
   * of those returns through `setRenderTarget(hdr)` and silently replaces the
   * caller's panel rectangle with the HDR target's own - full size, scissor off
   * - so the camera for the *second* viewport ends up drawing over the whole
   * target and erasing the first one.
   *
   * It is invisible without post because the destination is then `null`, and
   * for `null` three restores from the user-level values instead, which are
   * still correct. So the bug only ever appears once an offscreen target is in
   * the way - i.e. it is ours to fix, not the call site's.
   *
   * The wrappers go on the renderer *instance* (three assigns these as own
   * properties, not on the prototype), are installed once, and only write
   * through while a frame is in flight, so there is nothing to leak if the
   * caller throws between `begin()` and `end()`.
   */
  private installRectMirror(): void {
    const r = this.renderer
    r.setViewport = (x: THREE.Vector4 | number, y?: number, w?: number, h?: number): void => {
      this.origSetViewport(x, y, w, h)
      this.syncRect()
    }
    r.setScissor = (x: THREE.Vector4 | number, y?: number, w?: number, h?: number): void => {
      this.origSetScissor(x, y, w, h)
      this.syncRect()
    }
    r.setScissorTest = (enable: boolean): void => {
      this.origSetScissorTest(enable)
      this.syncRect()
    }
    this.mirrorInstalled = true
  }

  private syncRect(): void {
    const hdr = this.hdr
    if (!this.active || hdr === null) return
    const r = this.renderer
    // The user-level values are in CSS pixels; a render target's are in device
    // pixels. `.round()` matches what three's own setViewport does, so the
    // mirrored rectangle is bit-identical to the one the caller got.
    const pr = r.getPixelRatio()
    hdr.viewport.copy(r.getViewport(this.mirrorScratch)).multiplyScalar(pr).round()
    hdr.scissor.copy(r.getScissor(this.mirrorScratch)).multiplyScalar(pr).round()
    hdr.scissorTest = r.getScissorTest()
  }

  private uninstallRectMirror(): void {
    if (!this.mirrorInstalled) return
    const r = this.renderer
    r.setViewport = this.origSetViewport
    r.setScissor = this.origSetScissor
    r.setScissorTest = this.origSetScissorTest
    this.mirrorInstalled = false
  }

  // ==========================================================================
  // Sizing
  // ==========================================================================

  setSize(widthCss: number, heightCss: number, dpr: number): void {
    if (!this.available) return

    // Track the CSS size unconditionally: it is what the final pass hands to
    // `setViewport`, which multiplies by the renderer's own pixel ratio.
    this.cssSize.set(Math.max(1, widthCss), Math.max(1, heightCss))

    const max = this.renderer.capabilities.maxTextureSize
    const w = Math.min(max, Math.max(1, Math.round(widthCss * dpr)))
    const h = Math.min(max, Math.max(1, Math.round(heightCss * dpr)))

    if (this.hdr !== null && w === this.widthPx && h === this.heightPx) return

    this.widthPx = w
    this.heightPx = h
    this.allocate(w, h)
  }

  private allocate(w: number, h: number): void {
    this.disposeTargets()

    this.hdr = new THREE.WebGLRenderTarget(w, h, {
      format: THREE.RGBAFormat,
      type: THREE.HalfFloatType,
      minFilter: THREE.LinearFilter,
      magFilter: THREE.LinearFilter,
      generateMipmaps: false,
      depthBuffer: true,
      stencilBuffer: false,
      samples: this.samples,
      // NoColorSpace: the scene lands here linear and must stay linear.
      colorSpace: THREE.NoColorSpace,
    })
    this.hdr.texture.name = 'PostFX.hdr'

    // The pyramid starts at half resolution. Each level halves again; four
    // levels, finest first.
    let lw = Math.max(1, w >> 1)
    let lh = Math.max(1, h >> 1)
    for (let i = 0; i < LEVELS; i++) {
      this.levels.push(this.makeBloomTarget(lw, lh, `PostFX.level${i}`))
      this.temps.push(this.makeBloomTarget(lw, lh, `PostFX.temp${i}`))
      lw = Math.max(1, lw >> 1)
      lh = Math.max(1, lh >> 1)
    }

    const res = this.matComposite.uniforms.uResolution.value as THREE.Vector2
    res.set(w, h)
    const texel = this.matBright.uniforms.uTexel.value as THREE.Vector2
    texel.set(1 / w, 1 / h)
  }

  /** Half-float, no depth, no mipmaps, bilinear - the pyramid's house style. */
  private makeBloomTarget(w: number, h: number, name: string): THREE.WebGLRenderTarget {
    const rt = new THREE.WebGLRenderTarget(w, h, {
      format: THREE.RGBAFormat,
      type: THREE.HalfFloatType,
      minFilter: THREE.LinearFilter,
      magFilter: THREE.LinearFilter,
      wrapS: THREE.ClampToEdgeWrapping,
      wrapT: THREE.ClampToEdgeWrapping,
      generateMipmaps: false,
      depthBuffer: false,
      stencilBuffer: false,
      samples: 0,
      colorSpace: THREE.NoColorSpace,
    })
    rt.texture.name = name
    return rt
  }

  // ==========================================================================
  // Frame
  // ==========================================================================

  /**
   * Binds the HDR target and clears it. After this returns, the caller's own
   * `setViewport` / `setScissor` / `render` calls land in that target.
   */
  begin(clearColor: THREE.ColorRepresentation): void {
    if (!this.available || this.hdr === null) return

    const r = this.renderer

    // Save everything we are about to touch. The caller runs with
    // `autoClear = false` and does its own per-viewport clears, and it leaves
    // the scissor test in whatever state its last draw needed, so none of this
    // can be assumed back to a default.
    this.savedTarget = r.getRenderTarget()
    r.getViewport(this.savedViewport)
    r.getScissor(this.savedScissor)
    this.savedScissorTest = r.getScissorTest()
    r.getClearColor(this.savedClearColor)
    this.savedClearAlpha = r.getClearAlpha()
    this.savedToneMapping = r.toneMapping
    this.savedAutoClear = r.autoClear

    // The renderer is configured with ACESFilmicToneMapping for the no-post
    // path. Tone mapping must happen exactly once, and our composite does it,
    // so the scene has to land in the HDR target ungraded. Restored in end().
    r.toneMapping = THREE.NoToneMapping

    // Binding a render target makes three apply that target's own viewport,
    // scissor and scissorTest - full-size, full-size, off - so this already
    // escapes whatever rectangle the caller left behind. setScissorTest(false)
    // additionally syncs the renderer's user-level flag, which setRenderTarget
    // does not touch and which would otherwise come back when we later bind
    // the default framebuffer.
    // Start the frame from a clean full-target rectangle. These three fields
    // are what a nested re-bind inside the caller's render() will restore from,
    // and `syncRect()` keeps them honest from here on.
    const hdr = this.hdr
    hdr.viewport.set(0, 0, hdr.width, hdr.height)
    hdr.scissor.set(0, 0, hdr.width, hdr.height)
    hdr.scissorTest = false

    r.setRenderTarget(hdr)
    r.setScissorTest(false)
    r.setClearColor(clearColor, 1)
    r.clear(true, true, false)

    // Last: from here the mirror writes the caller's rectangles through to the
    // target, and our own calls above are deliberately excluded.
    this.active = true
  }

  /** Resolves, blooms, tone-maps, grades and presents to the default framebuffer. */
  end(opts: PostFXOptions): void {
    if (!this.available || this.hdr === null || !this.active) return
    this.active = false

    const r = this.renderer
    const hdr = this.hdr

    // The mirror has left the target's rectangle fields holding whichever panel
    // the caller drew last. Put them back to the full target before anything
    // below binds it again, so no pass of ours inherits a panel.
    hdr.viewport.set(0, 0, hdr.width, hdr.height)
    hdr.scissor.set(0, 0, hdr.width, hdr.height)
    hdr.scissorTest = false

    // Nothing below wants an implicit clear - in particular the upsample passes
    // accumulate additively and a stray clear would wipe the pyramid. The
    // caller's value is restored at the bottom.
    r.autoClear = false

    // --- MSAA resolve --------------------------------------------------------
    // Verified against node_modules/three/build/three.module.js (0.169.0):
    // WebGLRenderer.render() ends with
    //   if (_currentRenderTarget !== null) textures.updateMultisampleRenderTarget(...)
    // and that function resolves via
    //   _gl.blitFramebuffer(0, 0, width, height, 0, 0, width, height, mask, NEAREST)
    // with no scissor handling of its own. setRenderTarget does NOT resolve.
    //
    // Two consequences:
    //  1. rt.texture is only valid after a render() into the target, which is
    //     true here - the caller has just drawn.
    //  2. blitFramebuffer obeys the scissor test. Each of the caller's two
    //     render() calls therefore resolved only its own scissor rectangle, and
    //     when the onboard panel is centred neither rectangle covers the whole
    //     canvas - the background would keep the previous frame's resolved
    //     pixels and ghost.
    // Rendering an empty scene with the scissor off re-runs the resolve across
    // the full target. It issues no draw calls, so the cost is a render-list
    // build over zero objects.
    if (this.samples > 0) {
      r.setScissorTest(false)
      r.render(this.resolveScene, this.fsCamera)
    }

    const exposure = opts.exposure ?? DEFAULTS.exposure
    const bloom = opts.bloom ?? DEFAULTS.bloom

    if (bloom > 0) this.renderBloom(hdr)

    // --- composite -----------------------------------------------------------
    const u = this.matComposite.uniforms
    u.tScene.value = hdr.texture
    u.tBloom.value = bloom > 0 ? this.levels[0].texture : this.blackTexture
    u.uExposure.value = exposure
    // Normalised by the pyramid's total gain (1 + w + w^2 + w^3) so that
    // `bloom` reads as "fraction of the thresholded highlight energy added
    // back" and is independent of LEVELS.
    u.uBloom.value = bloom / this.pyramidGain()
    u.uGrain.value = opts.grain ?? DEFAULTS.grain
    u.uVignette.value = opts.vignette ?? DEFAULTS.vignette
    u.uAberration.value = opts.aberration ?? DEFAULTS.aberration
    u.uSharpen.value = opts.sharpen ?? DEFAULTS.sharpen
    u.uTime.value = opts.time

    this.pass(this.matComposite, null)

    // --- restore -------------------------------------------------------------
    // Render target first: binding the default framebuffer recomputes the GL
    // viewport/scissor from the renderer's user-level values, so those have to
    // be put back after the bind, not before.
    r.toneMapping = this.savedToneMapping
    r.setRenderTarget(this.savedTarget)
    r.setViewport(this.savedViewport)
    r.setScissor(this.savedScissor)
    r.setScissorTest(this.savedScissorTest)
    r.setClearColor(this.savedClearColor, this.savedClearAlpha)
    r.autoClear = this.savedAutoClear
  }

  /** 1 + w + w^2 + ... over the pyramid, i.e. the gain of the upsample chain. */
  private pyramidGain(): number {
    let gain = 0
    for (let i = 0; i < LEVELS; i++) gain += Math.pow(UPSAMPLE_WEIGHT, i)
    return gain
  }

  private renderBloom(hdr: THREE.WebGLRenderTarget): void {
    const levels = this.levels
    const temps = this.temps

    // 1. Bright pass: full-res HDR -> half-res highlights.
    this.matBright.uniforms.tSrc.value = hdr.texture
    this.pass(this.matBright, levels[0])

    // 2. Progressive blur down the pyramid. The horizontal pass of each level
    //    below the first reads the level above it, so the downsample and the
    //    blur are the same fetch - there is no separate decimation pass.
    const blurOffset = this.matBlur.uniforms.uOffset.value as THREE.Vector2
    for (let i = 0; i < LEVELS; i++) {
      const dst = levels[i]
      const src = i === 0 ? levels[0] : levels[i - 1]
      const radius = BLUR_RADIUS[i]

      // Offsets are in DESTINATION texels for both halves, so a level that also
      // downsamples gets a filter wide enough for its own resolution. Safe
      // because the source was already low-passed by the level above.
      this.matBlur.uniforms.tSrc.value = src.texture
      blurOffset.set(radius / dst.width, 0)
      this.pass(this.matBlur, temps[i])

      this.matBlur.uniforms.tSrc.value = temps[i].texture
      blurOffset.set(0, radius / dst.height)
      this.pass(this.matBlur, dst)
    }

    // 3. Upsample and add, coarsest into finest. Bilinear magnification is the
    //    upsample filter; the result accumulates in levels[0].
    for (let i = LEVELS - 1; i > 0; i--) {
      this.matUpsample.uniforms.tSrc.value = levels[i].texture
      this.pass(this.matUpsample, levels[i - 1])
    }
  }

  /**
   * One fullscreen pass. Always full-size and always with the scissor test off:
   * the caller's scissor rectangle covers one viewport panel, and clipping our
   * own passes to it would post-process a sixth of the frame.
   */
  private pass(material: THREE.ShaderMaterial, dest: THREE.WebGLRenderTarget | null): void {
    const r = this.renderer
    this.fsMesh.material = material
    r.setRenderTarget(dest)
    if (dest === null) {
      // The default framebuffer takes its viewport from the renderer's
      // user-level value, which is still the caller's panel rectangle.
      r.setViewport(0, 0, this.cssSize.x, this.cssSize.y)
    }
    // Binding a target already turned the GL scissor off; this keeps the
    // renderer's own flag in step, and is what actually disables it for the
    // default framebuffer.
    r.setScissorTest(false)
    r.render(this.fsScene, this.fsCamera)
  }

  // ==========================================================================
  // Teardown
  // ==========================================================================

  dispose(): void {
    // Hand the renderer's own methods back before anything else: leaving a
    // wrapper behind on a renderer that outlives this instance would keep a
    // dead PostFX alive through the closure.
    this.uninstallRectMirror()
    this.disposeTargets()
    this.fsGeometry.dispose()
    this.matBright.dispose()
    this.matBlur.dispose()
    this.matUpsample.dispose()
    this.matComposite.dispose()
    this.blackTexture.dispose()
    this.fsScene.remove(this.fsMesh)
  }

  private disposeTargets(): void {
    this.hdr?.dispose()
    this.hdr = null
    for (const rt of this.levels) rt.dispose()
    for (const rt of this.temps) rt.dispose()
    this.levels.length = 0
    this.temps.length = 0
    // Drop references so a disposed texture cannot be bound by a stale uniform.
    this.matBright.uniforms.tSrc.value = null
    this.matBlur.uniforms.tSrc.value = null
    this.matUpsample.uniforms.tSrc.value = null
    this.matComposite.uniforms.tScene.value = null
    this.matComposite.uniforms.tBloom.value = null
  }

  // ==========================================================================
  // Capability probe
  // ==========================================================================

  /**
   * Allocate a 4x4 half-float target for real and ask the driver whether the
   * framebuffer is complete. Never throws: on any failure the caller falls back
   * to drawing straight to the canvas.
   */
  private probe(samples: number): { ok: boolean } {
    const r = this.renderer
    let rt: THREE.WebGLRenderTarget | null = null
    const previous = r.getRenderTarget()
    // Borrowing the save slots is safe here: probing only happens in the
    // constructor, long before the first begin().
    r.getViewport(this.savedViewport)
    r.getScissor(this.savedScissor)
    const scissorTest = r.getScissorTest()

    try {
      rt = new THREE.WebGLRenderTarget(4, 4, {
        format: THREE.RGBAFormat,
        type: THREE.HalfFloatType,
        minFilter: THREE.LinearFilter,
        magFilter: THREE.LinearFilter,
        generateMipmaps: false,
        depthBuffer: true,
        stencilBuffer: false,
        samples,
        colorSpace: THREE.NoColorSpace,
      })
      // setRenderTarget is what triggers three's setupRenderTarget, i.e. the
      // actual texture/renderbuffer allocation and attachment.
      r.setRenderTarget(rt)
      const gl = r.getContext()
      const ok = gl.checkFramebufferStatus(gl.FRAMEBUFFER) === gl.FRAMEBUFFER_COMPLETE
      return { ok }
    } catch {
      return { ok: false }
    } finally {
      r.setRenderTarget(previous)
      r.setViewport(this.savedViewport)
      r.setScissor(this.savedScissor)
      r.setScissorTest(scissorTest)
      rt?.dispose()
    }
  }
}
