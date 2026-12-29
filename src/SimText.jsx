import { useEffect, useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import ExtrudedText, { useTextArt } from './ExtrudedText.jsx'

const MAX = 4500
const GATHER = 4.2 // 粒子が集まって文字になるまで
const HOLD = 12 // 立体文字として見せる時間
const BURST = 1.5 // 再び飛び散る時間
const calm = window.matchMedia('(prefers-reduced-motion: reduce)').matches

const dot = (() => {
  const c = document.createElement('canvas')
  c.width = c.height = 32
  const x = c.getContext('2d')
  x.fillStyle = '#fff'
  x.arc(16, 16, 15, 0, 7)
  x.fill()
  return new THREE.CanvasTexture(c)
})()

// 文字の形から、粒子が帰る場所を取り出す
function sample(art) {
  const { width, height } = art.map.image
  const { data } = art.map.image.getContext('2d').getImageData(0, 0, width, height)
  const inside = (x, y) => data[(y * width + x) * 4 + 3] > 120
  let step = 3
  let pts
  do {
    pts = []
    for (let y = 0; y < height; y += step) for (let x = 0; x < width; x += step) if (inside(x, y)) pts.push(x, y)
    step++
  } while (pts.length / 2 > MAX)
  step--
  const unit = art.w / width
  const n = pts.length / 2
  const home = new Float32Array(n * 3)
  for (let i = 0; i < n; i++) {
    home[i * 3] = (pts[i * 2] - width / 2) * unit
    home[i * 3 + 1] = (height / 2 - pts[i * 2 + 1]) * unit
    home[i * 3 + 2] = (Math.random() - 0.5) * 0.3
  }
  return { n, home, step: step * unit }
}

/** 粒子シミュレーションで現れる文字。集まる → 立体文字 → 飛び散る、を繰り返す */
export default function SimText(props) {
  return calm || !props.text.trim() ? <ExtrudedText {...props} /> : <Sim {...props} />
}

function Sim({ text, size = 0.7, maxWidth = 11, color = '#fff0cf', side = '#a4573c', position, ...rest }) {
  const art = useTextArt(text, size)
  const scale = Math.min(size, maxWidth / art.w)
  const solid = useRef()
  const points = useRef()
  const clock = useRef(0)

  const sim = useMemo(() => {
    const s = sample(art)
    const pos = new Float32Array(s.n * 3)
    const vel = new Float32Array(s.n * 3)
    const col = new Float32Array(s.n * 3)
    const [a, b] = [new THREE.Color(color), new THREE.Color(side)]
    const c = new THREE.Color()
    for (let i = 0; i < s.n; i++) {
      const o = i * 3
      const angle = Math.random() * Math.PI * 2
      const r = 3 + Math.random() * 9
      pos[o] = Math.cos(angle) * r
      pos[o + 1] = Math.sin(angle) * r * 0.7
      pos[o + 2] = (Math.random() - 0.5) * 12
      c.lerpColors(a, b, Math.random() < 0.25 ? 1 : 0).toArray(col, o)
    }
    return { ...s, pos, vel, col }
  }, [art, color, side])
  useEffect(() => { clock.current = 0 }, [sim])

  useFrame((_, raw) => {
    const dt = Math.min(raw, 1 / 30)
    const { n, home, pos, vel } = sim
    let t = (clock.current += dt)
    const holding = t >= GATHER && t < GATHER + HOLD
    solid.current.visible = holding
    points.current.visible = !holding
    if (holding) return

    if (t >= GATHER + HOLD && t - dt < GATHER + HOLD) {
      // 中心から外へ弾ける
      for (let i = 0; i < n; i++) {
        const o = i * 3
        pos.set(home.subarray(o, o + 3), o)
        const a = Math.random() * Math.PI * 2
        const p = 2 + Math.random() * 5
        vel[o] = home[o] * 0.7 + Math.cos(a) * p
        vel[o + 1] = 2 + Math.sin(a) * p
        vel[o + 2] = (Math.random() - 0.3) * 8
      }
    }
    const bursting = t >= GATHER + HOLD
    if (bursting && t >= GATHER + HOLD + BURST) t = clock.current = 0

    const drag = Math.exp(-(bursting ? 1.1 : 3.6) * dt)
    for (let i = 0; i < n; i++) {
      const o = i * 3
      if (bursting) {
        vel[o + 1] -= 5 * dt
      } else {
        // 左から順にばねの力が働き、途中は渦に流される
        const pull = THREE.MathUtils.clamp((t - (home[o] / art.w + 0.5) * 1.3) / 1.2, 0, 1)
        const k = 26 * pull * pull
        const swirl = 3.5 * (1 - pull)
        vel[o] += ((home[o] - pos[o]) * k + (-pos[o + 1] + Math.sin(pos[o + 2] + t * 2)) * swirl) * dt
        vel[o + 1] += ((home[o + 1] - pos[o + 1]) * k + (pos[o] * 0.5 + Math.cos(pos[o] + t * 2)) * swirl) * dt
        vel[o + 2] += ((home[o + 2] - pos[o + 2]) * k + Math.sin(pos[o + 1] + t) * swirl) * dt
      }
      for (let j = o; j < o + 3; j++) {
        vel[j] *= drag
        pos[j] += vel[j] * dt
      }
    }
    points.current.geometry.attributes.position.needsUpdate = true
  })

  return (
    <group position={position}>
      <group ref={solid} visible={false}>
        <ExtrudedText text={text} size={size} maxWidth={maxWidth} color={color} side={side} {...rest} />
      </group>
      <points ref={points} key={sim.n + text} scale={scale} frustumCulled={false}>
        <bufferGeometry>
          <bufferAttribute attach="attributes-position" args={[sim.pos, 3]} />
          <bufferAttribute attach="attributes-color" args={[sim.col, 3]} />
        </bufferGeometry>
        <pointsMaterial size={sim.step * scale * 2.6} map={dot} alphaTest={0.5} vertexColors />
      </points>
    </group>
  )
}
