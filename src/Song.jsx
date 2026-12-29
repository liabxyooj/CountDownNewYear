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

/** 新年になったら曲を流す。音だけを使い、映像は画面に出さない */
export default function Song({ url, active, playing }) {
  const id = youtubeId(url)
  if (id) return <YouTubeSong id={id} visible={active} playing={playing} />
  const src = audioUrl(url)
  return src ? <FileSong src={src} active={active} playing={playing} /> : null
}

function Failed({ href }) {
  return <a className="song-link" href={href} target="_blank" rel="noreferrer">ຫຼິ້ນເພງບໍ່ໄດ້ — ເປີດລິ້ງເພງ</a>
}

function FileSong({ src, active, playing }) {
  const ref = useRef()
  const [failed, setFailed] = useState(false)
  useEffect(() => setFailed(false), [src])
  useEffect(() => {
    if (playing) ref.current.play().catch(() => {})
    else ref.current.pause()
    if (!active) ref.current.currentTime = 0
  }, [src, active, playing])
  return (
    <>
      <audio ref={ref} src={src} loop preload="auto" onError={() => setFailed(true)} />
      {failed && active && <Failed href={src} />}
    </>
  )
}

function YouTubeSong({ id, playing, visible }) {
  const host = useRef()
  const player = useRef()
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
            // 曲が終わったら最初から繰り返す
            if (e.data === YT.PlayerState.ENDED) { e.target.seekTo(0); e.target.playVideo() }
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

  useEffect(() => {
    if (!ready) return
    if (playing) player.current.playVideo()
    else player.current.pauseVideo()
  }, [ready, playing])

  // 次の再生に備えて頭出しする
  useEffect(() => {
    if (ready && !visible) player.current.cueVideoById(id)
  }, [ready, visible, id])

  return (
    <>
      <div ref={host} className="song" inert aria-hidden="true" />
      {failed && visible && <Failed href={`https://www.youtube.com/watch?v=${id}`} />}
    </>
  )
}
