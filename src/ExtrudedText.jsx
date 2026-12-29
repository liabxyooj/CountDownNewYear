import { useEffect, useMemo, useState } from 'react'
import * as THREE from 'three'

export const FAMILY = `'Noto Serif Lao', 'Noto Serif', 'Noto Serif JP', 'Hiragino Mincho ProN', 'Yu Mincho', serif`
const PX = 150
const LAYERS = 18

function draw(text, stroke) {
  const lines = text.split('\n')
  const ctx = document.createElement('canvas').getContext('2d')
  const font = `700 ${PX}px ${FAMILY}`
  ctx.font = font
  const textWidth = Math.max(1, ...lines.map((l) => ctx.measureText(l).width))
  // 長文でもテクスチャ上限に収める
  const k = Math.min(1, 4000 / (textWidth + PX))
  const w = Math.ceil((textWidth + PX) * k)
  const lh = PX * 1.5
  const h = Math.ceil((lines.length * lh + PX * 0.3) * k)
  const { canvas } = ctx
  canvas.width = w
  canvas.height = h
  ctx.scale(k, k)
  ctx.font = font
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  ctx.fillStyle = ctx.strokeStyle = '#fff'
  ctx.lineWidth = stroke
  ctx.lineJoin = 'round'
  lines.forEach((l, i) => {
    const at = [l, w / k / 2, PX * 0.15 + lh * (i + 0.5)]
    ctx.fillText(...at)
    // 小さな文字は細い横線が消えやすいので縁取りで太らせる
    ctx.strokeText(...at)
  })
  const map = new THREE.CanvasTexture(canvas)
  map.colorSpace = THREE.SRGBColorSpace
  map.anisotropy = 8
  return { map, w: w / k / PX, h: h / k / PX }
}

/** フォントの読み込みを待って文字の絵を作る */
export function useTextArt(text, size) {
  const [fontReady, setFontReady] = useState(0)
  useEffect(() => {
    let alive = true
    document.fonts.load(`700 20px 'Noto Serif Lao'`, 'ລາວ').then(() => alive && setFontReady(1), () => {})
    return () => { alive = false }
  }, [])
  const stroke = size < 0.5 ? 7 : 3
  const art = useMemo(() => draw(text, stroke), [text, stroke, fontReady])
  useEffect(() => () => art.map.dispose(), [art])
  return art
}

/**
 * どの言語でも立体になる文字。
 * 文字の整形はブラウザに任せ、同じ字形を奥行き方向に重ねて厚みを作る。
 */
export default function ExtrudedText({ text, size = 0.7, maxWidth = 11, depth = 0.24, color = '#fff0cf', side = '#a4573c', ...props }) {
  const art = useTextArt(text, size)
  if (!text.trim()) return null
  const s = Math.min(size, maxWidth / art.w)
  return (
    <group {...props} scale={s}>
      {Array.from({ length: LAYERS }, (_, i) => {
        const front = i === LAYERS - 1
        return (
          <mesh key={i} position-z={(i / (LAYERS - 1) - 0.5) * (depth / size)}>
            <planeGeometry args={[art.w, art.h]} />
            <meshBasicMaterial map={art.map} color={front ? color : side} alphaTest={0.35} alphaToCoverage side={THREE.DoubleSide} />
          </mesh>
        )
      })}
    </group>
  )
}
