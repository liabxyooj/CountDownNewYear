import { Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Canvas } from '@react-three/fiber'
import { NeutralToneMapping } from 'three'
import Scene from './Scene.jsx'
import Settings from './Settings.jsx'
import Song from './Song.jsx'
import { BACKGROUNDS, loadSettings, rollForward, saveSettings, withYear, yearOf } from './config.js'
import { defaultPhotos, loadPhotos, savePhotos } from './photos.js'
import { useFullscreen, useIdle, useWakeLock } from './fullscreen.js'
import { bell, clink, tick, unlock } from './sound.js'

const PREVIEW_MS = 12000

export default function App() {
  const [settings, setSettings] = useState(loadSettings)
  const [photos, setPhotos] = useState(null)
  const [open, setOpen] = useState(false)
  const [previewAt, setPreviewAt] = useState(null)
  const [unlocked, setUnlocked] = useState(false)
  const [now, setNow] = useState(Date.now)
  const [hint, setHint] = useState(false)
  const { full, standalone, toggle } = useFullscreen()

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
    window.addEventListener('click', go)
    window.addEventListener('keydown', go)
    return () => {
      window.removeEventListener('pointerup', go)
      window.removeEventListener('click', go)
      window.removeEventListener('keydown', go)
    }
  }, [unlocked])

  // 曲が最後まで流れたら新年の演出を終え、次の年へのカウントダウン(最初の画面)に戻る
  const [ended, setEnded] = useState(null)
  const base = settings.auto ? rollForward(settings.target, now) : settings.target
  const target = base === ended ? withYear(base, yearOf(base) + 1) : base
  const onSongEnd = () => (previewAt ? setPreviewAt(null) : setEnded(target))
  const targetMs = previewAt ?? new Date(target).getTime()
  const seconds = Math.max(0, Math.ceil((targetMs - now) / 1000))
  const celebrate = seconds === 0
  const message = celebrate ? settings.after : settings.before
  const soundOn = settings.sound && unlocked

  // 全画面では、しばらく触らないとボタンを隠す(触るとまた出る)
  const wide = full || standalone
  const idle = useIdle(wide && !open && (soundOn || !settings.sound))
  useWakeLock(wide || celebrate || seconds <= 600)

  const toast = useRef()
  toast.current = () => soundOn && clink()
  const onClink = useCallback(() => toast.current(), [])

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
            before={settings.before}
            after={settings.after}
            onClink={onClink}
            signature={settings.signature}
            year={yearOf(target)}
            photos={shown}
            background={BACKGROUNDS.find((b) => b.id === settings.background)}
          />
        </Suspense>
      </Canvas>

      <Song url={settings.song} active={celebrate} playing={celebrate && soundOn} arm={!celebrate && seconds <= 10 && soundOn} onEnd={onSongEnd} />

      <div className={`actions ${idle ? 'idle' : ''}`}>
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
        {!standalone && (
          <button className="icon" aria-pressed={full} aria-label={full ? 'ອອກຈາກເຕັມຈໍ' : 'ເບິ່ງເຕັມຈໍ'} title={full ? 'ອອກຈາກເຕັມຈໍ' : 'ເບິ່ງເຕັມຈໍ'}
            onClick={async () => { if (!(await toggle())) setHint(true) }}>
            <svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <path d={full ? 'M9 4v5H4M15 4v5h5M9 20v-5H4M15 20v-5h5' : 'M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5'} />
            </svg>
          </button>
        )}
      </div>

      {hint && (
        <div className="hint" role="status">
          <p>ຖ້າຢາກເບິ່ງເຕັມຈໍໃນ iPhone: ກົດປຸ່ມແບ່ງປັນ (Share) → “Add to Home Screen” ແລ້ວເປີດຈາກໄອຄອນໃນໜ້າຈໍຫຼັກ</p>
          <button type="button" onClick={() => setHint(false)}>ປິດ</button>
        </div>
      )}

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
