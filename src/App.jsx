import { Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Canvas } from '@react-three/fiber'
import { NeutralToneMapping } from 'three'
import Scene from './Scene.jsx'
import Settings from './Settings.jsx'
import Song from './Song.jsx'
import { BACKGROUNDS, loadSettings, rollForward, saveSettings, yearOf, youtubeId } from './config.js'
import { defaultPhotos, loadPhotos, savePhotos } from './photos.js'
import { bell, tick, unlock } from './sound.js'

const PREVIEW_MS = 12000

export default function App() {
  const [settings, setSettings] = useState(loadSettings)
  const [photos, setPhotos] = useState(null)
  const [open, setOpen] = useState(false)
  const [previewAt, setPreviewAt] = useState(null)
  const [unlocked, setUnlocked] = useState(false)
  const [now, setNow] = useState(Date.now)

  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), 100)
    return () => clearInterval(id)
  }, [])

  useEffect(() => {
    loadPhotos().then(setPhotos, () => setPhotos(defaultPhotos()))
  }, [])

  // 音は最初の操作(クリック・タップ・キー)で使えるようになる
  useEffect(() => {
    if (unlocked) return
    const go = () => unlock().then((ok) => ok && setUnlocked(true), () => {})
    window.addEventListener('pointerup', go)
    window.addEventListener('keydown', go)
    return () => {
      window.removeEventListener('pointerup', go)
      window.removeEventListener('keydown', go)
    }
  }, [unlocked])

  const target = settings.auto ? rollForward(settings.target, now) : settings.target
  const targetMs = previewAt ?? new Date(target).getTime()
  const seconds = Math.max(0, Math.ceil((targetMs - now) / 1000))
  const celebrate = seconds === 0
  const message = celebrate ? settings.after : settings.before
  const soundOn = settings.sound && unlocked
  const songId = youtubeId(settings.song)

  const last = useRef(seconds)
  useEffect(() => {
    const before = last.current
    last.current = seconds
    if (!soundOn || before === seconds) return
    if (seconds > 0) tick(seconds)
    else if (before <= 3) bell()
  }, [seconds, soundOn])

  const shown = useMemo(() => (photos ?? []).filter((p) => p.on).map((p) => p.url), [photos])

  const save = useCallback(async (next, nextPhotos) => {
    setSettings(next)
    setPhotos(nextPhotos)
    setPreviewAt(null)
    const ok = saveSettings(next)
    try { await savePhotos(nextPhotos) } catch { return false }
    return ok
  }, [])

  function toggleSound() {
    // まだ音が許可されていないときの最初のクリックは「オンにする」
    const next = { ...settings, sound: !soundOn }
    setSettings(next)
    saveSettings(next)
  }

  return (
    <>
      <Canvas
        dpr={[1, 1.5]}
        camera={{ position: [0, 0, 14], fov: 45, far: 120 }}
        gl={{ toneMapping: NeutralToneMapping, antialias: false }}
        aria-label={message}
        role="img"
      >
        <Suspense fallback={null}>
          <Scene
            seconds={seconds}
            celebrate={celebrate}
            message={message}
            signature={settings.signature}
            year={yearOf(target)}
            photos={shown}
            background={BACKGROUNDS.find((b) => b.id === settings.background)}
          />
        </Suspense>
      </Canvas>

      {songId && <Song id={songId} visible={celebrate} playing={celebrate && soundOn} />}

      <div className="actions">
        <button onClick={toggleSound} aria-pressed={soundOn} className={soundOn ? '' : 'call'}>
          {soundOn ? 'ປິດສຽງ' : 'ເປີດສຽງ'}
        </button>
        {previewAt ? (
          <button onClick={() => setPreviewAt(null)}>ກັບໄປນັບຖອຍຫຼັງ</button>
        ) : !celebrate && (
          <button onClick={() => { setOpen(false); setPreviewAt(Date.now() + PREVIEW_MS) }}>
            ທົດລອງເບິ່ງປີໃໝ່
          </button>
        )}
        <button onClick={() => setOpen((v) => !v)} aria-expanded={open}>ຕັ້ງຄ່າ</button>
      </div>

      {photos && (
        <Settings
          open={open}
          settings={{ ...settings, target }}
          photos={photos}
          onClose={() => setOpen(false)}
          onSave={save}
        />
      )}
    </>
  )
}
