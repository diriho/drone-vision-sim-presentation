import { useRef } from 'react'
import { useTexture } from '@react-three/drei'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import { clamp, lerp } from '../lib/math'
import { ambient } from '../show/ambient'
import { SPAWN_YAW, droneAt } from '../show/flightPlan'
import { useShow } from '../show/store'
import roomUrl from '../../assets/flight-lab-backdrop.png'
import droneUrl from '../../assets/duckietown-logo.png'

export const REFERENCE_ASPECT = 1672 / 941
const AIRFRAME_ASPECT = 577 / 432
// Measured from the reference image. Positions below are in fractions of its height.
const PAD_X = (813 / 1672 - 0.5) * REFERENCE_ASPECT
const PAD_Y = 0.5 - 754 / 941

const SHADOW_VERTEX = /* glsl */ `
  varying vec2 point;
  void main() {
    point = uv * 2.0 - 1.0;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`

const SHADOW_FRAGMENT = /* glsl */ `
  varying vec2 point;
  uniform float strength;
  void main() {
    float radius = length(point);
    float opacity = exp(-4.3 * radius * radius) * (1.0 - smoothstep(0.65, 1.0, radius));
    gl_FragColor = vec4(0.07, 0.06, 0.085, opacity * strength);
  }
`

/** Composites the original Duckietown cutout into the reference lab camera shot. */
export function ReferenceShot() {
  const [room, drone] = useTexture([roomUrl, droneUrl], ([roomTexture, droneTexture]) => {
    roomTexture.colorSpace = THREE.SRGBColorSpace
    droneTexture.colorSpace = THREE.SRGBColorSpace
    // The dark guard edges need all of the original cutout's alpha detail.
    droneTexture.anisotropy = 4
  })
  const aircraft = useRef<THREE.Mesh>(null)
  const shadow = useRef<THREE.Mesh<THREE.PlaneGeometry, THREE.ShaderMaterial>>(null)
  const shadowUniforms = useRef({ strength: { value: 0.5 } })

  useFrame(() => {
    const cutout = aircraft.current
    const floorShadow = shadow.current
    if (!cutout || !floorShadow) return

    const pose = droneAt(useShow.getState().t, ambient())
    const height = Math.max(0, pose.z)
    const lift = clamp(height / 0.6)
    const heading = pose.yaw - SPAWN_YAW
    // Project the simulated flight onto the perspective of the photographed floor.
    const depth = 1 / (1 + 0.33 * Math.max(0, pose.y))
    const floorX = PAD_X + (pose.x * 0.37 + pose.y * 0.13) * depth
    const floorY = PAD_Y + pose.y * 0.27 * depth
    const size = lerp(0.45, 0.56, lift) * depth
    const airframeHeight = size / AIRFRAME_ASPECT

    cutout.scale.set(size, airframeHeight, 1)
    cutout.position.set(floorX, floorY + airframeHeight * 0.45 + height * 0.47 * depth, 0.02)
    // Foreshortening and banking suggest heading changes from the single image angle.
    cutout.rotation.set(
      pose.pitch * 1.5 + (1 - Math.cos(heading)) * 0.12,
      -Math.sin(heading) * 0.53,
      -pose.roll * 1.35 + Math.sin(heading) * 0.10,
      'YXZ',
    )

    floorShadow.position.set(floorX + lift * 0.028, floorY - lift * 0.036, 0.01)
    floorShadow.scale.set(size * lerp(0.67, 0.88, lift), size * lerp(0.24, 0.31, lift), 1)
    floorShadow.rotation.z = -0.13
    floorShadow.material.uniforms.strength.value = lerp(0.75, 0.38, lift)
  })

  return (
    <>
      <mesh>
        <planeGeometry args={[REFERENCE_ASPECT, 1]} />
        <meshBasicMaterial map={room} toneMapped={false} />
      </mesh>
      <mesh ref={shadow} renderOrder={1}>
        <planeGeometry />
        <shaderMaterial
          vertexShader={SHADOW_VERTEX}
          fragmentShader={SHADOW_FRAGMENT}
          uniforms={shadowUniforms.current}
          transparent
          depthWrite={false}
        />
      </mesh>
      <mesh ref={aircraft} renderOrder={2}>
        <planeGeometry />
        <meshBasicMaterial map={drone} transparent depthWrite={false} toneMapped={false} />
      </mesh>
    </>
  )
}
