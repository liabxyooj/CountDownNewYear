import { useEffect, useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import { useTexture } from '@react-three/drei'
import * as THREE from 'three'
import ExtrudedText, { FAMILY, useTextArt } from './ExtrudedText.jsx'
import { PICTURE_H, PICTURE_URLS, buildPicture, buildZodiac, pictureOf } from './zodiac.js'

const COUNT = 5600
const ANIMAL = 9 // 新しい年の動物でいる時間
const MORPH = 3.6 // 動物 → メッセージ
const HOLD = 14 // 立体文字として読める時間
const BURST = 1.5 // 飛び散って、また動物へ
const TEXT_AT = ANIMAL + MORPH
const END_AT = TEXT_AT + HOLD
export const LOOP = END_AT + BURST
const GRID = 8 // 文字の絵を並べる升目
const calm = window.matchMedia('(prefers-reduced-motion: reduce)').matches

// 背の高い馬や尾の長い竜も画面に収まるよう、使える幅と高さに合わせる
const FOOT = -1.63
function fitAnimal({ pos }, { scale, width, height }) {
  let [x0, x1, top] = [0, 0, 0]
  for (let o = 0; o < pos.length; o += 3) {
    x0 = Math.min(x0, pos[o]); x1 = Math.max(x1, pos[o]); top = Math.max(top, pos[o + 1])
  }
  return { mid: (x0 + x1) / 2, k: Math.min(scale, width / (x1 - x0), height / (top + 0.15 - FOOT)) }
}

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
 * 文字の粒が今年の動物になり(t < 0)、年が替わる瞬間(t = 0)に新しい年の動物へ変わる。
 * そのあと 読めるメッセージ → 飛び散る → 新しい年の動物、を繰り返す。show は Scene が進める共通の時計
 */
export default function SimText({ message, signature, animal, year, show, onAnimal }) {
  useEffect(() => { if (calm) onAnimal(false) }, []) // eslint-disable-line
  if (calm) return <><ExtrudedText {...message} /><ExtrudedText {...signature} /></>
  return <Sim message={message} signature={signature} animal={animal} year={year} show={show} onAnimal={onAnimal} />
}

function Sim({ message, signature, animal, year, show, onAnimal }) {
  const artA = useTextArt(message.text || ' ', message.size)
  const artB = useTextArt(signature.text || ' ', signature.size)
  const solid = useRef()
  const points = useRef()
  const material = useRef()
  const wasAnimal = useRef(null)
  const prev = useRef(null)
  const start = useRef(0)

  const body = useMemo(() => {
    const pos = new Float32Array(COUNT * 3)
    for (let i = 0; i < COUNT; i++) {
      const a = Math.random() * Math.PI * 2
      const r = 5 + Math.random() * 9
      pos.set([Math.cos(a) * r, Math.sin(a) * r * 0.7, (Math.random() - 0.5) * 12], i * 3)
    }
    return { pos, vel: new Float32Array(COUNT * 3) }
  }, [])
  const pictures = useTexture(PICTURE_URLS)
  const shapes = useMemo(() => [year - 1, year].map((y) => {
    const map = pictures[PICTURE_URLS.indexOf(pictureOf(y))]
    if (!map) return buildZodiac(y, COUNT)
    map.colorSpace = THREE.SRGBColorSpace
    map.anisotropy = 8
    return { ...buildPicture(map.image, COUNT), map }
  }), [year, pictures])
  const planes = useRef([])

  const fits = useMemo(() => shapes.map((s) => fitAnimal(s, animal)), [shapes, animal.scale, animal.width, animal.height])
  const middle = animal.ground + 1.6 * animal.scale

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
    atlas: { value: atlas.map }, ink: { value: new THREE.Color(ink) }, morph: { value: 0 }, evolve: { value: 0 }, shrink: { value: 0 }, px: { value: 1 },
  }), [atlas, ink])

  useFrame(({ gl, camera }, raw) => {
    const dt = Math.min(raw, 1 / 30)
    const { pos, vel } = body
    const { t, pass } = show.current
    const before = prev.current
    prev.current = t
    if (before === null) start.current = t
    const shape = shapes[t < 0 ? 0 : 1]
    const { k: size, mid } = fits[t < 0 ? 0 : 1]

    const isAnimal = t < ANIMAL
    if (isAnimal !== wasAnimal.current) { wasAnimal.current = isAnimal; onAnimal(isAnimal) }
    const holding = t >= TEXT_AT && t < END_AT
    solid.current.visible = holding
    points.current.visible = !holding
    const u = material.current.uniforms
    u.px.value = gl.domElement.height * 0.5 * camera.projectionMatrix.elements[5]
    u.morph.value = THREE.MathUtils.smoothstep(t, ANIMAL + 0.4, TEXT_AT - 0.6)
    u.evolve.value = pass > 0 ? 1 : THREE.MathUtils.smoothstep(t, 0, 0.7)
    planes.current.forEach((m) => m && (m.visible = false))
    if (holding) return

    // 年が替わる瞬間、今年の動物がはじけて新しい年の動物になる
    if (pass === 0 && before < 0 && t >= 0) {
      for (let i = 0; i < COUNT; i++) {
        const o = i * 3
        const p = 5 + Math.random() * 9
        vel[o] += pos[o] * p * 0.7
        vel[o + 1] += (pos[o + 1] - middle) * p * 0.7
        vel[o + 2] += (Math.random() - 0.3) * p
      }
    }
    if (t >= END_AT && before < END_AT) {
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
    const drag = Math.exp(-(bursting ? 1.1 : isAnimal ? 6 : 4.5) * dt)
    // 動物は体を左右に向けながら、その場で歩く
    const yaw = shape.map ? Math.sin(t * 0.9) * 0.28 : -0.35 + Math.sin(t * 0.7) * 0.4
    const [cy, sy] = [Math.cos(yaw) * size, Math.sin(yaw) * size]
    const step = Math.sin(t * 5)
    const hop = Math.abs(Math.cos(t * 5)) * 0.07
    // 粒が集まりきったら絵に置きかえ、次へ変わるときにまた粒へほどく
    let shown = 0
    if (shape.map && !bursting) {
      const age = t < 0 ? t - start.current : t
      shown = THREE.MathUtils.smoothstep(age, 1.5, 2.1) * (1 - THREE.MathUtils.smoothstep(t, ANIMAL, ANIMAL + 0.35))
      const m = planes.current[t < 0 ? 0 : 1]
      if (m) {
        m.visible = shown > 0.01
        m.material.opacity = shown
        m.position.set(0, animal.ground + (PICTURE_H / 2 + hop) * size, 0.08)
        m.rotation.y = yaw
        m.scale.setScalar(size)
      }
    }
    u.shrink.value = shown
    for (let i = 0; i < COUNT; i++) {
      const o = i * 3
      if (bursting) {
        vel[o + 1] -= 5 * dt
      } else {
        let hx, hy, hz, pull
        if (isAnimal) {
          const x = shape.pos[o] - mid + shape.leg[i] * step * 0.28
          const z = shape.pos[o + 2]
          hx = x * cy + z * sy
          hz = z * cy - x * sy
          hy = animal.ground + (shape.pos[o + 1] - FOOT + hop) * size
          pull = Math.min(1, Math.max(0, ((t < 0 ? t - start.current : t) - (i % 97) / 97 * 0.6) / 1.1))
        } else {
          hx = text[o]; hy = text[o + 1]; hz = text[o + 2]
          pull = Math.min(1, Math.max(0, (t - ANIMAL - (i % 89) / 89) / 1.1))
        }
        const k = 48 * pull * pull
        const swirl = 3.5 * (1 - pull)
        vel[o] += ((hx - pos[o]) * k + (-(pos[o + 1] - middle) + Math.sin(pos[o + 2] + t * 2)) * swirl) * dt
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
      {shapes.map((s, i) => s.map && (
        <mesh key={i} ref={(m) => { planes.current[i] = m }} visible={false} renderOrder={1}>
          <planeGeometry args={[s.width, PICTURE_H]} />
          <meshBasicMaterial map={s.map} color="#f4f4f4" transparent depthWrite={false} side={THREE.DoubleSide} />
        </mesh>
      ))}
      <points ref={points} frustumCulled={false}>
        <bufferGeometry>
          <bufferAttribute attach="attributes-position" args={[body.pos, 3]} />
          <bufferAttribute key={`a${year}`} attach="attributes-tintA" args={[shapes[0].col, 3]} />
          <bufferAttribute key={`b${year}`} attach="attributes-tintB" args={[shapes[1].col, 3]} />
          <bufferAttribute key={atlas.map.uuid} attach="attributes-glyph" args={[glyph, 1]} />
        </bufferGeometry>
        <shaderMaterial
          key={atlas.map.uuid + ink}
          ref={material}
          uniforms={uniforms}
          vertexShader={`
            attribute vec3 tintA, tintB; attribute float glyph;
            uniform float morph, evolve, shrink, px; uniform vec3 ink;
            varying vec3 vCol; varying vec2 vCell;
            void main(){
              vCol = mix(mix(tintA, tintB, evolve), ink, morph);
              vCell = vec2(mod(glyph, ${GRID}.), floor(glyph / ${GRID}.));
              vec4 mv = modelViewMatrix * vec4(position, 1.);
              gl_Position = projectionMatrix * mv;
              gl_PointSize = mix(${(0.2).toFixed(2)}, .05, morph) * (1. - shrink) * px / -mv.z;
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
