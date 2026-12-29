import * as THREE from 'three'

const rand = Math.random
const WOOL = new THREE.Color('#fffaf0')
const SHADE = new THREE.Color('#b98aa8')
const FACE = new THREE.Color('#4a2f3f')
const HORN = new THREE.Color('#e0a03c')
const EYE = new THREE.Color('#ffffff')
const LIGHT = new THREE.Vector3(0.35, 0.8, 0.5).normalize()

/**
 * 粒子の帰る場所として、立体のひつじ(右向き)の表面に n 個の点を置く。
 * leg: 歩くときの振れ幅の符号(脚以外は 0)
 */
export function buildSheep(n) {
  const pos = new Float32Array(n * 3)
  const col = new Float32Array(n * 3)
  const leg = new Float32Array(n)
  const d = new THREE.Vector3()
  const p = new THREE.Vector3()
  const c = new THREE.Color()

  const blob = (x, y, z, rx, ry, rz) => {
    d.randomDirection()
    p.set(x + d.x * rx, y + d.y * ry, z + d.z * rz)
  }
  const wool = () => c.lerpColors(SHADE, WOOL, THREE.MathUtils.clamp(d.dot(LIGHT) * 0.75 + 0.5, 0, 1))
  const side = () => (rand() < 0.5 ? -1 : 1)

  for (let i = 0; i < n; i++) {
    const k = rand()
    if (k < 0.6) {
      // もこもこの胴体
      d.randomDirection()
      const lump = 1 + 0.075 * Math.sin(d.x * 11) * Math.sin(d.y * 11 + 1) + 0.05 * Math.sin(d.z * 13 + d.x * 5)
      p.set(d.x * 1.35 * lump, d.y * 0.92 * lump, d.z * 0.85 * lump)
      wool()
    } else if (k < 0.64) {
      blob(-1.38, 0.2, 0, 0.2, 0.22, 0.2) // しっぽ
      wool()
    } else if (k < 0.71) {
      blob(1.42, 1.02, 0, 0.36, 0.27, 0.36) // 頭の毛
      wool()
    } else if (k < 0.82) {
      blob(1.62, 0.55, 0, 0.42, 0.42, 0.31) // 顔
      p.y -= (p.x - 1.62) * 0.45
      c.copy(FACE)
    } else if (k < 0.86) {
      const s = side()
      blob(1.4, 0.62, s * 0.52, 0.12, 0.1, 0.24) // 耳
      c.copy(FACE)
    } else if (k < 0.91) {
      // うず巻きの角
      const s = side()
      const t = rand()
      const a = 1.9 + t * Math.PI * 2.3
      const r = 0.36 * (1 - t * 0.65)
      d.randomDirection().multiplyScalar(0.075 * (1.2 - t))
      p.set(1.3 + Math.cos(a) * r + d.x, 0.78 + Math.sin(a) * r + d.y, s * (0.4 + t * 0.12) + d.z)
      c.copy(HORN)
    } else if (k < 0.922) {
      const s = side()
      blob(1.82, 0.62, s * 0.27, 0.07, 0.08, 0.05) // 目
      c.copy(EYE)
    } else {
      const [sx, sz] = [side(), side()]
      const a = rand() * Math.PI * 2
      const h = rand()
      p.set(sx * 0.72 + Math.cos(a) * 0.14, -0.68 - h * 0.95, sz * 0.4 + Math.sin(a) * 0.14)
      leg[i] = sx * sz * h
      c.copy(FACE)
    }
    p.toArray(pos, i * 3)
    c.toArray(col, i * 3)
  }
  return { pos, col, leg }
}
