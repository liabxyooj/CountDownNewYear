import { Suspense, useEffect, useMemo, useRef, useState } from 'react'
import { useFrame, useLoader, useThree } from '@react-three/fiber'
import { Environment, Lightformer, RoundedBox, useTexture } from '@react-three/drei'
import * as THREE from 'three'
import { FontLoader } from 'three/examples/jsm/loaders/FontLoader.js'
import { TextGeometry } from 'three/examples/jsm/geometries/TextGeometry.js'
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js'
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js'
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js'
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js'
import ExtrudedText from './ExtrudedText.jsx'
import SimText, { LOOP } from './SimText.jsx'
import Toast, { BEER_URL } from './Toast.jsx'
import { PICTURE_URLS } from './zodiac.js'

// 残り 10 秒で待たせないよう、先に読み込んでおく
useTexture.preload(PICTURE_URLS)
useTexture.preload(BEER_URL)

const FONT_URL = './fonts/gentilis_bold.typeface.json'
const calm = window.matchMedia('(prefers-reduced-motion: reduce)').matches
const SPEED = calm ? 0.25 : 1
const damp = THREE.MathUtils.damp

/* ---------- 空:星空から初日の出へ ---------- */
function Sky({ dawn, celebrate, background }) {
  const textures = useTexture([background.day, background.night ?? background.day])
  const [day, night] = textures
  const mat = useRef()
  const time = useRef(0)
  const { camera, size } = useThree()
  const uniforms = useMemo(() => {
    for (const t of textures) t.colorSpace = THREE.SRGBColorSpace
    return {
      night: { value: night }, day: { value: day }, mixv: { value: dawn }, aspect: { value: 1 }, zoom: { value: 1 },
      focus: { value: background.focus ?? 0.5 },
      // 夜の絵がない背景は、青く沈めて夜にする
      tint: { value: new THREE.Color().setRGB(...(background.night ? [1, 1, 1] : background.dark ? [0.45, 0.45, 0.6] : [0.13, 0.15, 0.36])) },
    }
  }, [textures]) // eslint-disable-line
  useFrame((_, dt) => {
    const u = mat.current.uniforms
    time.current = celebrate ? time.current + dt : 0
    u.mixv.value = damp(u.mixv.value, dawn, 0.7, dt)
    u.zoom.value = 1 + 0.04 * (1 - Math.cos(time.current * 0.12)) * SPEED
    u.aspect.value = size.width / size.height
  })
  // 視差で端が見えないよう、視野より 15% 大きい板を奥に置く
  const dist = 60
  const h = 2 * dist * Math.tan(THREE.MathUtils.degToRad(camera.fov / 2)) * 1.15
  return (
    <mesh position={[0, 0, 14 - dist]} renderOrder={-1}>
      <planeGeometry args={[(h * size.width) / size.height, h]} />
      <shaderMaterial
        ref={mat}
        uniforms={uniforms}
        depthWrite={false}
        vertexShader="varying vec2 vUv; void main(){ vUv=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }"
        fragmentShader={`
          uniform sampler2D night, day; uniform float mixv, aspect, zoom, focus; uniform vec3 tint; varying vec2 vUv;
          void main(){
            float ia = 16./9.;
            vec2 s = aspect > ia ? vec2(1., ia/aspect) : vec2(aspect/ia, 1.);
            vec2 uv = (vUv-.5)*s/zoom + vec2(clamp(focus, s.x*.5, 1.-s.x*.5), .5);
            // 光は地平線から上へ広がる
            float m = smoothstep(0., 1., clamp(mixv*1.6 - abs(uv.y-.38)*.9*(1.-mixv), 0., 1.));
            gl_FragColor = vec4(mix(texture2D(night,uv).rgb*tint, texture2D(day,uv).rgb*.92, m), 1.);
          }`}
      />
    </mesh>
  )
}

/* ---------- 立体の数字 ---------- */
function useDigits() {
  const font = useLoader(FontLoader, FONT_URL)
  return useMemo(() => Array.from({ length: 10 }, (_, d) => {
    const g = new TextGeometry(String(d), {
      font, size: 1.05, depth: 0.3, curveSegments: 10,
      bevelEnabled: true, bevelSize: 0.03, bevelThickness: 0.05, bevelSegments: 4,
    })
    g.center()
    return g
  }), [font])
}

const Gold = () => <meshStandardMaterial color="#ffd58c" metalness={0.85} roughness={0.25} envMapIntensity={1.9} />

function Digit({ value, geos, ...props }) {
  const spin = useRef()
  const [shown, setShown] = useState(value)
  // 数字が変わるたびに縦へ一回転し、裏を向いた瞬間に差し替える
  const angle = useRef(0)
  const pending = useRef(value)
  useEffect(() => {
    if (value === pending.current) return
    pending.current = value
    if (calm) setShown(value)
    else angle.current = Math.PI * 2
  }, [value])
  useFrame((_, dt) => {
    if (angle.current <= 0) return
    angle.current = Math.max(0, angle.current - Math.min(dt, 0.05) * 14)
    if (angle.current < Math.PI && shown !== pending.current) setShown(pending.current)
    spin.current.rotation.x = angle.current
  })
  return (
    <group {...props}>
      <mesh ref={spin} geometry={geos[shown]}><Gold /></mesh>
    </group>
  )
}

function Unit({ value, label, geos, position }) {
  const text = String(value).padStart(2, '0')
  const step = 0.92
  // 日数が 3 桁以上でもカードの幅に収める
  const shrink = Math.min(1, 2 / (text.length * step))
  return (
    <group position={position}>
      <RoundedBox args={[2.4, 2.35, 0.35]} radius={0.16} smoothness={4} position-z={-0.45}>
        <meshPhysicalMaterial color="#3b1f58" metalness={0.25} roughness={0.28} clearcoat={1} transparent opacity={0.8} />
      </RoundedBox>
      <group position={[0, 0.28, 0]} scale={shrink}>
        {[...text].map((c, i) => (
          <Digit key={text.length - i} value={Number(c)} geos={geos} position={[(i - (text.length - 1) / 2) * step, 0, 0]} />
        ))}
      </group>
      <ExtrudedText text={label} size={0.36} depth={0.1} position={[0, -0.8, -0.1]} />
    </group>
  )
}

function Countdown({ seconds, geos, portrait, finale }) {
  const units = [
    [Math.floor(seconds / 86400), 'ວັນ'],
    [Math.floor(seconds / 3600) % 24, 'ຊົ່ວໂມງ'],
    [Math.floor(seconds / 60) % 60, 'ນາທີ'],
    [seconds % 60, 'ວິນາທີ'],
  ]
  // 最後の 10 秒は秒だけを大きく見せ、上に動物の場所をあける
  return units.map(([value, label], i) => (!finale || i === 3) && (
    <Unit
      key={label}
      value={value}
      label={label}
      geos={geos}
      position={finale ? [0, 0, 0] : portrait ? [(i % 2 - 0.5) * 2.7, i < 2 ? 1.3 : -1.3, 0] : [(i - 1.5) * 2.75, 0, 0]}
    />
  ))
}

function Year({ year, geos, scale, small, drop, turned }) {
  const ref = useRef()
  const t = useRef(0)
  const pose = useRef({ k: 0.5, y: drop })
  // 旧年で現れ、数字がめくれて新年になる
  const [shown, setShown] = useState(year - 1)
  useEffect(() => {
    if (!turned) return setShown(year - 1)
    const id = setTimeout(() => setShown(year), 700)
    return () => clearTimeout(id)
  }, [year, turned])
  useFrame((_, dt) => {
    t.current += dt
    const s = 1 - Math.exp(-t.current * 2.2)
    // 動物がいる間は小さく下に、文字になったら中央へ大きく
    const p = pose.current
    p.k = damp(p.k, small ? 0.5 : 1, 2.5, dt)
    p.y = damp(p.y, small ? drop : 0, 2.5, dt)
    ref.current.position.y = p.y
    ref.current.scale.setScalar(Math.max(0.001, s * scale * p.k))
    ref.current.rotation.y = (1 - s) * Math.PI * 2 * SPEED + Math.sin(t.current * 0.6) * 0.16 * SPEED
  })
  return (
    <group ref={ref} scale={0.001}>
      {[...String(shown).padStart(4, '0')].map((c, i) => (
        <Digit key={i} value={Number(c)} geos={geos} position={[(i - 1.5) * 0.95, 0, 0]} />
      ))}
    </group>
  )
}

/* ---------- 写真の回転木馬 ---------- */
function Photo({ texture, angle, radius }) {
  const { width, height } = texture.image
  const k = 2.15 / Math.max(width, height)
  const w = width * k
  const h = height * k
  const face = (z, ry) => (
    <mesh position-z={z} rotation-y={ry}>
      <planeGeometry args={[w, h]} />
      <meshBasicMaterial map={texture} />
    </mesh>
  )
  return (
    <group position={[Math.sin(angle) * radius, 0, Math.cos(angle) * radius]} rotation-y={angle}>
      <RoundedBox args={[w + 0.2, h + 0.2, 0.14]} radius={0.05} smoothness={3}>
        <meshStandardMaterial color="#ffe2b0" metalness={0.6} roughness={0.3} />
      </RoundedBox>
      {face(0.075, 0)}
      {face(-0.075, Math.PI)}
    </group>
  )
}

function Carousel({ photos, radius, y }) {
  const textures = useTexture(photos)
  useMemo(() => textures.forEach((t) => { t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8 }), [textures])
  const ring = useRef()
  const drag = useRef({ on: false, x: 0, v: 0 })
  const gl = useThree((s) => s.gl)

  useEffect(() => {
    const el = gl.domElement
    const down = (e) => { drag.current.on = true; drag.current.x = e.clientX; el.setPointerCapture(e.pointerId) }
    const move = (e) => {
      if (!drag.current.on) return
      const d = (e.clientX - drag.current.x) * 0.005
      drag.current.x = e.clientX
      drag.current.v = d * 60
      ring.current.rotation.y += d
    }
    const up = () => { drag.current.on = false }
    el.addEventListener('pointerdown', down)
    el.addEventListener('pointermove', move)
    el.addEventListener('pointerup', up)
    el.addEventListener('pointercancel', up)
    return () => {
      el.removeEventListener('pointerdown', down)
      el.removeEventListener('pointermove', move)
      el.removeEventListener('pointerup', up)
      el.removeEventListener('pointercancel', up)
    }
  }, [gl])

  useFrame((_, dt) => {
    if (drag.current.on) return
    drag.current.v = damp(drag.current.v, -0.11 * SPEED, 1.5, dt)
    ring.current.rotation.y += drag.current.v * dt
  })

  return (
    <group position={[0, y, -1]} rotation-x={0.07}>
      <group ref={ring}>
        {textures.map((t, i) => (
          <Photo key={photos[i]} texture={t} angle={(i / textures.length) * Math.PI * 2} radius={radius} />
        ))}
      </group>
    </group>
  )
}

/* ---------- 桜の花びら ---------- */
function Petals({ count = 170 }) {
  const ref = useRef()
  const geometry = useMemo(() => {
    const s = new THREE.Shape()
    s.moveTo(0, -0.16)
    s.bezierCurveTo(0.17, -0.04, 0.13, 0.14, 0.04, 0.17)
    s.lineTo(0, 0.12)
    s.lineTo(-0.04, 0.17)
    s.bezierCurveTo(-0.13, 0.14, -0.17, -0.04, 0, -0.16)
    const g = new THREE.ShapeGeometry(s, 6)
    const p = g.attributes.position
    for (let i = 0; i < p.count; i++) p.setZ(i, (p.getX(i) ** 2 + p.getY(i) ** 2) * 2)
    g.computeVertexNormals()
    return g
  }, [])
  const seeds = useMemo(() => Array.from({ length: count }, () => ({
    x: (Math.random() - 0.5) * 26, y: Math.random() * 16, z: Math.random() * 17 - 9,
    v: 0.35 + Math.random() * 0.6, r: Math.random() * 6.28, s: 0.5 + Math.random() * 0.7,
  })), [count])
  const dummy = useMemo(() => new THREE.Object3D(), [])
  useFrame(({ clock }) => {
    const t = clock.elapsedTime * SPEED
    seeds.forEach((p, i) => {
      dummy.position.set(p.x + Math.sin(t * 0.5 + p.r) * 1.2, 8 - ((p.y + t * p.v) % 16), p.z)
      dummy.rotation.set(t * p.v + p.r, t * 0.7 + p.r, p.r)
      dummy.scale.setScalar(p.s)
      dummy.updateMatrix()
      ref.current.setMatrixAt(i, dummy.matrix)
    })
    ref.current.instanceMatrix.needsUpdate = true
  })
  return (
    <instancedMesh ref={ref} args={[geometry, undefined, count]} frustumCulled={false}>
      <meshStandardMaterial color="#ffc4d4" emissive="#ff8fae" emissiveIntensity={0.25} side={THREE.DoubleSide} roughness={0.7} />
    </instancedMesh>
  )
}

/* ---------- 花火 ---------- */
const BURSTS = calm ? 2 : 7
const SPARKS = 220
const COLORS = ['#ffd27a', '#ff7f9f', '#ff9f6b', '#c9a0ff', '#fff1c9']

function Fireworks() {
  const geo = useRef()
  const data = useMemo(() => ({
    pos: new Float32Array(BURSTS * SPARKS * 3).fill(999),
    col: new Float32Array(BURSTS * SPARKS * 3),
    bursts: Array.from({ length: BURSTS }, (_, i) => ({ age: -i * 0.45, dirs: null })),
  }), [])

  useFrame((_, rawDt) => {
    const dt = Math.min(rawDt, 0.05)
    data.bursts.forEach((b, bi) => {
      b.age += dt
      if (b.age < 0) return
      if (!b.dirs || b.age > 2.8) {
        b.age = 0
        b.origin = [(Math.random() - 0.5) * 20, 1 + Math.random() * 6, -7 - Math.random() * 7]
        b.color = new THREE.Color(COLORS[Math.floor(Math.random() * COLORS.length)])
        const power = 3 + Math.random() * 2
        b.dirs = Array.from({ length: SPARKS }, () =>
          new THREE.Vector3().randomDirection().multiplyScalar(power * (0.85 + Math.random() * 0.15)))
      }
      const spread = 1 - Math.exp(-b.age * 1.7)
      const glow = 3.2 * Math.max(0, 1 - b.age / 2.8) ** 1.6
      for (let i = 0; i < SPARKS; i++) {
        const o = (bi * SPARKS + i) * 3
        const d = b.dirs[i]
        data.pos[o] = b.origin[0] + d.x * spread
        data.pos[o + 1] = b.origin[1] + d.y * spread - b.age * b.age * 0.32
        data.pos[o + 2] = b.origin[2] + d.z * spread
        data.col[o] = b.color.r * glow
        data.col[o + 1] = b.color.g * glow
        data.col[o + 2] = b.color.b * glow
      }
    })
    geo.current.attributes.position.needsUpdate = true
    geo.current.attributes.color.needsUpdate = true
  })
  return (
    <points frustumCulled={false}>
      <bufferGeometry ref={geo}>
        <bufferAttribute attach="attributes-position" args={[data.pos, 3]} />
        <bufferAttribute attach="attributes-color" args={[data.col, 3]} />
      </bufferGeometry>
      <pointsMaterial size={0.13} vertexColors transparent depthWrite={false} blending={THREE.AdditiveBlending} />
    </points>
  )
}

/* ---------- 光のにじみ ---------- */
function Effects() {
  const { gl, scene, camera, size, viewport } = useThree()
  const composer = useMemo(() => {
    const target = new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, samples: 4 })
    const c = new EffectComposer(gl, target)
    c.addPass(new RenderPass(scene, camera))
    c.addPass(new UnrealBloomPass(new THREE.Vector2(256, 256), 0.45, 0.6, 1.0))
    c.addPass(new OutputPass())
    return c
  }, [gl, scene, camera])
  useEffect(() => () => { composer.passes.forEach((p) => p.dispose?.()); composer.dispose() }, [composer])
  useEffect(() => {
    composer.setPixelRatio(viewport.dpr)
    composer.setSize(size.width, size.height)
  }, [composer, size, viewport.dpr])
  useFrame(() => composer.render(), 1)
  return null
}

export default function Scene({ seconds, celebrate, before, after, signature, year, photos, background, onClink }) {
  const geos = useDigits()
  const { size } = useThree()
  const aspect = size.width / size.height
  const portrait = aspect < 0.85
  const world = 11.6 * aspect // z=0 で見える幅
  const maxText = world * 0.88
  const fit = Math.min(1, (world * (portrait ? 0.87 : 0.94)) / (portrait ? 5.4 : 11))
  const rig = useRef()
  // 朝の明るい空では濃い文字にして読みやすさを保つ
  const ink = celebrate && !background.dark ? { color: '#6a1f4b', side: '#ffe3b8' } : {}

  // 演出の時計。t = 0 が年の替わる瞬間、pass は何周目か
  const finale = !celebrate && seconds <= 10
  const live = celebrate || finale
  const show = useRef({ t: -5, pass: 0, stage: 'off' })
  const [turned, setTurned] = useState(false)
  const [animalOn, setAnimalOn] = useState(true)
  useFrame((_, dt) => {
    const s = show.current
    if (!live) {
      s.stage = 'off'
    } else if (s.stage === 'off') {
      // 新年になってから開いた人にも、今年の動物が変わるところから見せる
      Object.assign(s, { t: celebrate ? -4 : -seconds, pass: 0, stage: celebrate ? 'on' : 'finale' })
    } else if (s.stage === 'finale' && celebrate) {
      s.stage = 'on'
      s.t = 0
    } else {
      s.t += Math.min(dt, 0.25)
      if (s.stage === 'finale') s.t = Math.min(s.t, -0.01)
      if (s.t >= LOOP) { s.t = 0; s.pass++ }
    }
    const now = s.stage === 'on' && (s.t >= 0 || s.pass > 0)
    if (now !== turned) setTurned(now)
  })

  const message = live ? after : before
  const messageProps = {
    ...ink, text: message, size: message.includes('\n') ? 0.62 : 0.74, maxWidth: maxText,
    position: [0, portrait ? 4.05 : 4.3, 0],
  }
  const signatureProps = {
    ...ink, text: signature, size: 0.4, depth: 0.12, maxWidth: maxText,
    position: [0, portrait ? -1.2 : 0.4, 0.4],
  }

  // 残り 24 時間を切ると、地平線から少しずつ明るくなる
  const dawn = celebrate ? 1 : 0.35 * Math.max(0, 1 - seconds / 86400)

  useFrame(({ pointer }, dt) => {
    rig.current.rotation.y = damp(rig.current.rotation.y, pointer.x * 0.13 * SPEED, 3, dt)
    rig.current.rotation.x = damp(rig.current.rotation.x, -pointer.y * 0.05 * SPEED, 3, dt)
  })

  return (
    <>
      <Suspense fallback={null}>
        <Sky key={background.id} background={background} dawn={dawn} celebrate={celebrate} />
      </Suspense>
      <ambientLight intensity={0.9} color="#ffe6da" />
      <directionalLight position={[4, 6, 9]} intensity={2.2} color="#fff0d8" />
      <pointLight position={[0, -3, -6]} intensity={14} color="#ff9b7a" />
      <Environment resolution={128} frames={1}>
        <color attach="background" args={['#2c1c46']} />
        <Lightformer intensity={5} position={[0, 5, 4]} scale={[12, 2, 1]} color="#fff3dc" />
        <Lightformer intensity={3} position={[-6, 0, 3]} rotation-y={Math.PI / 2} scale={[5, 3, 1]} color="#ffb7a0" />
        <Lightformer intensity={3} position={[6, 1, 3]} rotation-y={-Math.PI / 2} scale={[5, 3, 1]} color="#c6b2ff" />
        <Lightformer intensity={1.5} position={[0, -4, 5]} scale={[10, 1.5, 1]} color="#ff9f7a" />
      </Environment>

      <group ref={rig}>
        {live ? (
          <Suspense fallback={null}><SimText
            message={messageProps}
            signature={signatureProps}
            animal={portrait
              ? { ground: 0.12, scale: Math.min(1.25, world * 0.23), width: world * 0.86, height: 4.4 }
              : { ground: 1.23, scale: 1.3, width: world * 0.8, height: 4.2 }}
            year={year}
            show={show}
            onAnimal={setAnimalOn}
          /></Suspense>
        ) : (
          <>
            <ExtrudedText {...messageProps} />
            <ExtrudedText {...signatureProps} />
          </>
        )}
        <group position={[0, portrait ? 1.45 : 2.1, 0]} scale={fit}>
          {celebrate
            ? <Year year={year} geos={geos} scale={portrait ? 1.3 : 2} small={animalOn} drop={portrait ? -2 : -1.65} turned={turned} />
            : (
              <group position-y={finale ? (portrait ? -2 : -1.65) : 0} scale={finale ? 0.68 : 1}>
                <Countdown seconds={seconds} geos={geos} portrait={portrait} finale={finale} />
              </group>
            )}
        </group>
        {live && (
          <Suspense fallback={null}><Toast
            show={show}
            position={portrait ? [0, -2.5, 3.6] : [0, -1.6, 6.2]} // 写真の輪より手前
            scale={portrait ? Math.min(0.95, world * 0.155) : 0.78}
            reach={portrait ? 4 : 3 + world * 0.4}
            onClink={onClink}
          /></Suspense>
        )}
        {photos.length > 0 && (
          <Suspense fallback={null}>
            <Carousel photos={photos} radius={portrait ? 3.7 : 5.7} y={portrait ? -3.3 : -1.75} />
          </Suspense>
        )}
      </group>
      <Petals />
      {celebrate && <Fireworks />}
      <Effects />
    </>
  )
}
