import { useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import { useTexture } from '@react-three/drei'
import * as THREE from 'three'

const DROPS = 90
const calm = window.matchMedia('(prefers-reduced-motion: reduce)').matches
const { clamp, smoothstep } = THREE.MathUtils

// 1 周目は 0 秒(年が替わる瞬間)に乾杯。2 周目からは少し待ってから
const timing = (pass) => (pass === 0
  ? { from: -1.4, hits: [0, 2.2], to: 5.5 }
  : { from: 0, hits: [1.4, 3.4], to: 6.5 })

// Gemini で生成したジョッキの絵(取っ手は左)。右のジョッキは左右を反転して使う
export const BEER_URL = './gen/beer.webp'
const HEIGHT = 2.55

/** ビールジョッキ 2 つの乾杯。show は Scene が進める共通の時計 */
export default function Toast({ show, position, scale, reach, onClink }) {
  const map = useTexture(BEER_URL)
  map.colorSpace = THREE.SRGBColorSpace
  map.anisotropy = 8
  const width = (HEIGHT * map.image.width) / map.image.height
  const root = useRef()
  const left = useRef()
  const right = useRef()
  const drops = useRef()
  const last = useRef(-99)
  const splash = useMemo(() => Array.from({ length: DROPS }, () => ({ p: new THREE.Vector3(), v: new THREE.Vector3(), r: 0, life: 0 })), [])
  const dummy = useMemo(() => new THREE.Object3D(), [])

  useFrame((_, raw) => {
    const { t, pass } = show.current
    const { from, hits, to } = timing(pass)
    const before = last.current
    last.current = t
    const on = t > from && t < to + 1.2
    root.current.visible = on
    if (!on) return

    for (const h of hits) {
      if (!(before < h && t >= h && t - h < 0.5)) continue
      onClink()
      if (calm) continue
      for (const d of splash) {
        d.p.set((Math.random() - 0.5) * 0.3, 1.15, (Math.random() - 0.5) * 0.5)
        d.v.set((Math.random() - 0.5) * 4.2, 2.2 + Math.random() * 3.6, (Math.random() - 0.3) * 3)
        d.r = 0.03 + Math.random() * 0.06
        d.life = 1
      }
    }

    // 両側から入り、いったん引いてからぶつけ、最後は左右へ下がる
    const away = (1 - smoothstep(t, from, from + 0.8) + smoothstep(t, to, to + 1.1)) * reach
    let gap = 0.3
    let tilt = 0.04
    if (!calm) for (const h of hits) {
      const hit = Math.exp(-(((t - h) / 0.15) ** 2))
      gap += 0.4 * Math.exp(-(((t - h + 0.42) / 0.2) ** 2)) - 0.3 * hit
      tilt += 0.2 * hit - 0.12 * Math.exp(-(((t - h + 0.42) / 0.2) ** 2))
    }
    const x = width / 2 + Math.max(0, gap) + away
    const bob = calm ? 0 : Math.sin(t * 2.4) * 0.05
    left.current.position.set(-x, bob, 0)
    right.current.position.set(x, bob, 0)
    left.current.rotation.set(0, 0.12 + Math.sin(t * 1.7) * 0.1, -tilt)
    right.current.rotation.set(0, -0.12 - Math.sin(t * 1.7) * 0.1, tilt)

    const dt = Math.min(raw, 0.05)
    splash.forEach((d, i) => {
      d.life = Math.max(0, d.life - dt / 1.3)
      d.v.y -= 8 * dt
      d.p.addScaledVector(d.v, dt)
      dummy.position.copy(d.p)
      dummy.scale.setScalar(d.r * clamp(d.life * 2.5, 0, 1))
      dummy.updateMatrix()
      drops.current.setMatrixAt(i, dummy.matrix)
    })
    drops.current.instanceMatrix.needsUpdate = true
  })

  return (
    <group ref={root} position={position} scale={scale} visible={false}>
      {[left, right].map((ref, i) => (
        <group key={i} ref={ref}>
          <mesh scale-x={i ? -1 : 1} renderOrder={2}>
            <planeGeometry args={[width, HEIGHT]} />
            <meshBasicMaterial map={map} color="#f4f4f4" transparent depthWrite={false} side={THREE.DoubleSide} />
          </mesh>
        </group>
      ))}
      <instancedMesh ref={drops} args={[undefined, undefined, DROPS]} frustumCulled={false}>
        <sphereGeometry args={[1, 10, 8]} />
        <meshStandardMaterial color="#5a3c00" emissive="#f7a800" emissiveIntensity={0.85} roughness={0.3} envMapIntensity={0.3} />
      </instancedMesh>
    </group>
  )
}
