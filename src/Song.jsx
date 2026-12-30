import { useEffect, useRef, useState } from 'react'
import { audioUrl, youtubeId } from './config.js'

let api
function loadApi() {
  api ??= new Promise((resolve, reject) => {
    if (window.YT?.Player) return resolve(window.YT)
    window.onYouTubeIframeAPIReady = () => resolve(window.YT)
    const s = document.createElement('script')
    s.src = 'https://www.youtube.com/iframe_api'
    s.onerror = () => { api = null; s.remove(); reject(new Error('offline')) }
    document.head.append(s)
  })
  return api
}

/**
 * 新年になったら曲を流す。音だけを使い、映像は画面に出さない。
 * 最後まで流れたら onEnd を呼ぶ。
 * arm: 直前の数秒。読み込みの待ち時間をなくすため、音を消して先に再生しておく
 */
export default function Song({ url, active, playing, arm, onEnd }) {
  const id = youtubeId(url)
  if (id) return <YouTubeSong id={id} visible={active} playing={playing} arm={arm} onEnd={onEnd} />
  const src = audioUrl(url)
  return src ? <FileSong src={src} active={active} playing={playing} arm={arm} onEnd={onEnd} /> : null
}

function Failed({ href }) {
  return <a className="song-link" href={href} target="_blank" rel="noreferrer">ຫຼິ້ນເພງບໍ່ໄດ້ — ເປີດລິ້ງເພງ</a>
}

// スマホのブラウザが自動再生を止めたときの、手で始めるボタン
function Blocked({ onClick }) {
  return <button type="button" className="song-link" onClick={onClick}>ແຕະເພື່ອຫຼິ້ນເພງ</button>
}

function FileSong({ src, active, playing, arm, onEnd }) {
  const ref = useRef()
  const started = useRef(false)
  const [blocked, setBlocked] = useState(false)
  const [failed, setFailed] = useState(false)
  useEffect(() => setFailed(false), [src])
  useEffect(() => {
    const a = ref.current
    if (!active) started.current = false
    a.muted = !playing
    if (playing || arm) {
      if (!started.current) a.currentTime = 0
      started.current = playing
      a.play().then(() => setBlocked(false), (e) => playing && e.name === 'NotAllowedError' && setBlocked(true))
    } else {
      a.pause()
      setBlocked(false)
      if (!active) a.currentTime = 0
    }
  }, [src, active, playing, arm])
  return (
    <>
      <audio ref={ref} src={src} preload="auto" onEnded={() => started.current && onEnd()} onError={() => setFailed(true)} />
      {blocked && !failed && <Blocked onClick={() => ref.current.play().then(() => setBlocked(false), () => {})} />}
      {failed && active && <Failed href={src} />}
    </>
  )
}

function YouTubeSong({ id, playing, visible, arm, onEnd }) {
  const host = useRef()
  const player = useRef()
  const end = useRef(onEnd)
  end.current = onEnd
  const started = useRef(false)
  const [blocked, setBlocked] = useState(false)
  const [ready, setReady] = useState(false)
  const [failed, setFailed] = useState(false)

  useEffect(() => {
    let alive = true
    setReady(false)
    setFailed(false)
    const el = document.createElement('div')
    host.current.append(el)
    loadApi().then((YT) => {
      if (!alive) return
      player.current = new YT.Player(el, {
        width: '100%',
        height: '100%',
        videoId: id,
        playerVars: { playsinline: 1, rel: 0, origin: window.location.origin },
        events: {
          onReady: () => alive && setReady(true),
          onError: () => alive && setFailed(true),
          onStateChange: (e) => {
            if (e.data === YT.PlayerState.PLAYING) setBlocked(false)
            // 先読み中(音なし)に終わっても無視する
            if (e.data === YT.PlayerState.ENDED && started.current) end.current()
          },
        },
      })
    }).catch(() => alive && setFailed(true))
    const box = host.current
    return () => {
      alive = false
      player.current?.destroy?.()
      player.current = null
      box.replaceChildren()
    }
  }, [id])

  // 次の再生に備えて頭出しする(下の再生より先に実行する)
  useEffect(() => {
    if (!ready || visible) return
    started.current = false
    player.current.cueVideoById(id)
  }, [ready, visible, id])

  useEffect(() => {
    if (!ready) return
    const p = player.current
    setBlocked(false)
    if (playing) {
      if (!started.current) p.seekTo(0, true)
      started.current = true
      p.unMute()
      p.playVideo()
      const check = setTimeout(() => {
        const { PLAYING, BUFFERING } = window.YT.PlayerState
        if (![PLAYING, BUFFERING].includes(p.getPlayerState())) setBlocked(true)
      }, 3000)
      return () => clearTimeout(check)
    }
    if (arm) {
      p.mute()
      p.playVideo()
    } else p.pauseVideo()
  }, [ready, playing, arm])

  function start() {
    setBlocked(false)
    player.current.unMute()
    player.current.playVideo()
  }

  return (
    <>
      <div ref={host} className="song" inert aria-hidden="true" />
      {blocked && !failed && <Blocked onClick={start} />}
      {failed && visible && <Failed href={`https://www.youtube.com/watch?v=${id}`} />}
    </>
  )
}
