import { useEffect, useRef, useState } from 'react'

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

/** YouTube 公式プレーヤー。先に読み込んでおき、新年になったら再生する */
export default function Song({ id, playing, visible }) {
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
    <div className={`song ${visible ? 'on' : ''}`} inert={!visible}>
      <div ref={host} className="song-player" hidden={failed} />
      {failed && (
        <a href={`https://www.youtube.com/watch?v=${id}`} target="_blank" rel="noreferrer">
          ຫຼິ້ນເພງຢູ່ບ່ອນນີ້ບໍ່ໄດ້ — ເປີດໃນ YouTube
        </a>
      )}
    </div>
  )
}
