import { useCallback, useEffect, useState } from 'react'

const root = document.documentElement
const current = () => document.fullscreenElement ?? document.webkitFullscreenElement ?? null
const canRequest = Boolean(root.requestFullscreen ?? root.webkitRequestFullscreen)
// ホーム画面のアイコンから開いたときは、最初から全画面
const standalone = navigator.standalone === true || window.matchMedia('(display-mode: fullscreen), (display-mode: standalone)').matches

/** toggle は、ブラウザが全画面にできないとき(iPhone の Safari など)false を返す */
export function useFullscreen() {
  const [full, setFull] = useState(Boolean(current()))
  useEffect(() => {
    const on = () => setFull(Boolean(current()))
    document.addEventListener('fullscreenchange', on)
    document.addEventListener('webkitfullscreenchange', on)
    return () => {
      document.removeEventListener('fullscreenchange', on)
      document.removeEventListener('webkitfullscreenchange', on)
    }
  }, [])
  const toggle = useCallback(async () => {
    try {
      if (current()) await (document.exitFullscreen ?? document.webkitExitFullscreen).call(document)
      else if (!canRequest) return false
      else await (root.requestFullscreen ?? root.webkitRequestFullscreen).call(root, { navigationUI: 'hide' })
      return true
    } catch {
      return false
    }
  }, [])
  return { full, standalone, toggle }
}

/** カウントダウンの途中でスマホの画面が消えないようにする */
export function useWakeLock(on) {
  useEffect(() => {
    if (!on || !navigator.wakeLock) return
    let lock
    let alive = true
    const get = async () => {
      if (document.visibilityState !== 'visible') return
      try {
        const next = await navigator.wakeLock.request('screen')
        if (alive) lock = next
        else next.release()
      } catch { /* 省電力モードなどでは使えない */ }
    }
    get()
    document.addEventListener('visibilitychange', get)
    return () => {
      alive = false
      document.removeEventListener('visibilitychange', get)
      lock?.release().catch(() => {})
    }
  }, [on])
}

/** 操作がないまま ms たったら true */
export function useIdle(on, ms = 4000) {
  const [idle, setIdle] = useState(false)
  useEffect(() => {
    setIdle(false)
    if (!on) return
    let id
    const wake = () => {
      setIdle(false)
      clearTimeout(id)
      id = setTimeout(() => setIdle(true), ms)
    }
    wake()
    const events = ['pointerdown', 'pointermove', 'keydown']
    events.forEach((e) => window.addEventListener(e, wake))
    return () => {
      clearTimeout(id)
      events.forEach((e) => window.removeEventListener(e, wake))
    }
  }, [on, ms])
  return idle
}
