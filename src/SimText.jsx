import { useEffect, useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import ExtrudedText, { FAMILY, useTextArt } from './ExtrudedText.jsx'
import { buildSheep } from './sheep.js'

const COUNT = 5600
const SHEEP = 9 // 文字の粒が集まって、ひつじになっている時間
const MORPH = 3.6 // ひつじ → メッセージ
const HOLD = 14 // 立体文字として読める時間
const BURST = 1.5 // 飛び散って、またひつじへ
const TEXT_AT = SHEEP + MORPH
const END_AT = TEXT_AT + HOLD
const GRID = 8 // 文字の絵を並べる升目
const calm = window.matchMedia('(prefers-reduced-motion: reduce)').matches

// メッセージの文字を 1 つずつ絵にして並べる(ラオス語の母音・声調記号は子音と組のまま)
function makeAtlas(text) {
  const seg = new Intl.Segmenter('lo', { granularity: 'grapheme' })
  const chars = [...new Set([...seg.segment(text)].map((s) => s.segment).filter((s) => s.trim()))].slice(0, GRID * GRID)
  const cell = 64
  const cv = document.createElement('canvas')
  cv.width = cv.height = GRID * cell
  const x = cv.getContext('2d')
  x.font = `700 42px ${FAMILY}`
  x.textAlign = 'center'
  x.textBaseline = 'middle'
  x.fillStyle = x.strokeStyle = '#fff'
  x.lineWidth = 3
  chars.forEach((ch, i) => {
    const at = [ch, (i % GRID + 0.5) * cell, (Math.floor(i / GRID) + 0.5) * cell, cell]
    x.fillText(...at)
    x.strokeText(...at)
  })
  const map = new THREE.CanvasTexture(cv)
  map.flipY = false
  return { map, count: Math.max(1, chars.length) }
}

// 文字の形の中の点を取り出し、画面上の位置に直す
function sample(art, scale, [ox, oy, oz]) {
  const { width, height } = art.map.image
  const { data } = art.map.image.getContext('2d').getImageData(0, 0, width, height)
  const unit = (art.w / width) * scale
  const out = []
  for (let y = 0; y < height; y += 4) for (let x = 0; x < width; x += 4) {
    if (data[(y * width + x) * 4 + 3] > 120) out.push(ox + (x - width / 2) * unit, oy + (height / 2 - y) * unit, oz)
  }
  return out
}

/**
 * 新年の文字シミュレーション。
 * メッセージの文字の粒 → 立体のひつじ → 読めるメッセージ → 飛び散る、を繰り返す
 */
export default function SimText({ message, signature, sheep, onSheep }) {
  useEffect(() => { if (calm) onSheep(false) }, []) // eslint-disable-line
  if (calm) return <><ExtrudedText {...message} /><ExtrudedText {...signature} /></>
  return <Sim message={message} signature={signature} sheep={sheep} onSheep={onSheep} />
}

function Sim({ message, signature, sheep, onSheep }) {
  const artA = useTextArt(message.text || ' ', message.size)
  const artB = useTextArt(signature.text || ' ', signature.size)
  const solid = useRef()
  const points = useRef()
  const material = useRef()
  const clock = useRef(0)
  const wasSheep = useRef(null)

  const body = useMemo(() => {
    const pos = new Float32Array(COUNT * 3)
    for (let i = 0; i < COUNT; i++) {
      const a = Math.random() * Math.PI * 2
      const r = 5 + Math.random() * 9
      pos.set([Math.cos(a) * r, Math.sin(a) * r * 0.7, (Math.random() - 0.5) * 12], i * 3)
    }
    return { pos, vel: new Float32Array(COUNT * 3), shape: buildSheep(COUNT) }
  }, [])

  const text = useMemo(() => {
    const spots = [
      ...sample(artA, Math.min(message.size, message.maxWidth / artA.w), message.position),
      ...sample(artB, Math.min(signature.size, signature.maxWidth / artB.w), signature.position),
    ]
    const m = spots.length / 3
    // 散らばりが偏らないよう、行き先をまぜて割り当てる
    const order = Array.from({ length: m }, (_, i) => i)
    for (let i = m - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1))
      ;[order[i], order[j]] = [order[j], order[i]]
    }
    const home = new Float32Array(COUNT * 3)
    for (let i = 0; i < COUNT && m; i++) {
      const o = order[i % m] * 3
      home.set([spots[o], spots[o + 1], spots[o + 2] + (Math.random() - 0.5) * 0.2], i * 3)
    }
    return home
  }, [artA, artB, message.size, message.maxWidth, signature.size, signature.maxWidth, ...message.position, ...signature.position])

  const atlas = useMemo(() => makeAtlas(message.text + signature.text), [message.text, signature.text])
  useEffect(() => () => atlas.map.dispose(), [atlas])
  const glyph = useMemo(() => Float32Array.from({ length: COUNT }, () => Math.floor(Math.random() * atlas.count)), [atlas])
  const ink = message.color ?? '#fff0cf'
  const uniforms = useMemo(() => ({
    atlas: { value: atlas.map }, ink: { value: new THREE.Color(ink) }, morph: { value: 0 }, px: { value: 1 },
  }), [atlas, ink])

  useFrame(({ gl, camera }, raw) => {
    const dt = Math.min(raw, 1 / 30)
    const { pos, vel, shape } = body
    let t = (clock.current += dt)
    if (t >= END_AT + BURST) t = clock.current = 0

    const isSheep = t < SHEEP
    if (isSheep !== wasSheep.current) { wasSheep.current = isSheep; onSheep(isSheep) }
    const holding = t >= TEXT_AT && t < END_AT
    solid.current.visible = holding
    points.current.visible = !holding
    const u = material.current.uniforms
    u.px.value = gl.domElement.height * 0.5 * camera.projectionMatrix.elements[5]
    u.morph.value = THREE.MathUtils.smoothstep(t, SHEEP + 0.4, TEXT_AT - 0.6)
    if (holding) return

    if (t >= END_AT && t - dt < END_AT) {
      for (let i = 0; i < COUNT; i++) {
        const o = i * 3
        const a = Math.random() * Math.PI * 2
        const p = 1.5 + Math.random() * 4
        for (let j = o; j < o + 3; j++) pos[j] = text[j]
        vel[o] = text[o] * 0.5 + Math.cos(a) * p
        vel[o + 1] = 1.5 + Math.sin(a) * p
        vel[o + 2] = (Math.random() - 0.3) * 6
      }
    }

    const bursting = t >= END_AT
    const drag = Math.exp(-(bursting ? 1.1 : isSheep ? 6 : 4.5) * dt)
    // ひつじは体を左右に向けながら、その場で歩く
    const yaw = -0.35 + Math.sin(t * 0.7) * 0.4
    const [cy, sy] = [Math.cos(yaw) * sheep.scale, Math.sin(yaw) * sheep.scale]
    const step = Math.sin(t * 5)
    const hop = Math.abs(Math.cos(t * 5)) * 0.07
    for (let i = 0; i < COUNT; i++) {
      const o = i * 3
      if (bursting) {
        vel[o + 1] -= 5 * dt
      } else {
        let hx, hy, hz, pull
        if (isSheep) {
          const x = shape.pos[o] + shape.leg[i] * step * 0.28
          const z = shape.pos[o + 2]
          hx = x * cy + z * sy
          hz = z * cy - x * sy
          hy = sheep.y + (shape.pos[o + 1] + hop) * sheep.scale
          pull = Math.min(1, Math.max(0, (t - (i % 97) / 97 * 0.9) / 1.3))
        } else {
          hx = text[o]; hy = text[o + 1]; hz = text[o + 2]
          pull = Math.min(1, Math.max(0, (t - SHEEP - (i % 89) / 89) / 1.1))
        }
        const k = 48 * pull * pull
        const swirl = 3.5 * (1 - pull)
        vel[o] += ((hx - pos[o]) * k + (-(pos[o + 1] - sheep.y) + Math.sin(pos[o + 2] + t * 2)) * swirl) * dt
        vel[o + 1] += ((hy - pos[o + 1]) * k + (pos[o] * 0.5 + Math.cos(pos[o] + t * 2)) * swirl) * dt
        vel[o + 2] += ((hz - pos[o + 2]) * k + Math.sin(pos[o + 1] + t) * swirl) * dt
      }
      for (let j = o; j < o + 3; j++) {
        vel[j] *= drag
        pos[j] += vel[j] * dt
      }
    }
    points.current.geometry.attributes.position.needsUpdate = true
  })

  return (
    <>
      <group ref={solid} visible={false}>
        <ExtrudedText {...message} />
        <ExtrudedText {...signature} />
      </group>
      <points ref={points} frustumCulled={false}>
        <bufferGeometry>
          <bufferAttribute attach="attributes-position" args={[body.pos, 3]} />
          <bufferAttribute attach="attributes-tint" args={[body.shape.col, 3]} />
          <bufferAttribute key={atlas.map.uuid} attach="attributes-glyph" args={[glyph, 1]} />
        </bufferGeometry>
        <shaderMaterial
          key={atlas.map.uuid + ink}
          ref={material}
          uniforms={uniforms}
          vertexShader={`
            attribute vec3 tint; attribute float glyph;
            uniform float morph, px; uniform vec3 ink;
            varying vec3 vCol; varying vec2 vCell;
            void main(){
              vCol = mix(tint, ink, morph);
              vCell = vec2(mod(glyph, ${GRID}.), floor(glyph / ${GRID}.));
              vec4 mv = modelViewMatrix * vec4(position, 1.);
              gl_Position = projectionMatrix * mv;
              gl_PointSize = mix(${(0.2).toFixed(2)}, .05, morph) * px / -mv.z;
            }`}
          fragmentShader={`
            uniform sampler2D atlas; uniform float morph;
            varying vec3 vCol; varying vec2 vCell;
            void main(){
              float g = texture2D(atlas, (vCell + gl_PointCoord) / ${GRID}.).a;
              float c = 1. - smoothstep(.4, .5, distance(gl_PointCoord, vec2(.5)));
              if (mix(g, c, step(.5, morph)) < .4) discard;
              gl_FragColor = vec4(vCol, 1.);
            }`}
        />
      </points>
    </>
  )
}
