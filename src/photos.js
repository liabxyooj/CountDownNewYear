import { BUILT_IN, builtInUrl } from './config.js'

// 追加した写真は端末内の IndexedDB にだけ保存する(外部には送らない)
function store(mode, run) {
  return new Promise((resolve, reject) => {
    const open = indexedDB.open('new-life-countdown', 1)
    open.onupgradeneeded = () => open.result.createObjectStore('kv')
    open.onerror = () => reject(open.error)
    open.onsuccess = () => {
      const db = open.result
      const tx = db.transaction('kv', mode)
      const req = run(tx.objectStore('kv'))
      tx.oncomplete = () => { db.close(); resolve(req.result) }
      tx.onerror = tx.onabort = () => { db.close(); reject(tx.error) }
    }
  })
}

// 写真はリポジトリに含めていないので、実際に置いてあるものだけを使う
let available = []
async function findBuiltIn() {
  const found = await Promise.all(BUILT_IN.map((name) => new Promise((resolve) => {
    const img = new Image()
    img.onload = () => resolve(name)
    img.onerror = () => resolve(null)
    img.src = builtInUrl(name)
  })))
  available = found.filter(Boolean)
}

export const defaultPhotos = () =>
  available.map((name) => ({ id: name, url: builtInUrl(name), on: true }))

export async function loadPhotos() {
  await findBuiltIn()
  const saved = await store('readonly', (s) => s.get('photos'))
  if (!saved) return defaultPhotos()
  const list = saved
    .filter((p) => p.blob || available.includes(p.id))
    .map((p) => ({ ...p, url: p.blob ? URL.createObjectURL(p.blob) : builtInUrl(p.id) }))
  // 後から config.js に足した写真も一覧に出す
  for (const p of defaultPhotos()) if (!list.some((q) => q.id === p.id)) list.push(p)
  return list
}

export const savePhotos = (list) =>
  store('readwrite', (s) => s.put(list.map(({ id, on, blob }) => ({ id, on, blob })), 'photos'))

/** 選んだ画像を長辺 1024px の JPEG にする(向きも補正) */
export async function importPhoto(file) {
  const bmp = await createImageBitmap(file, { imageOrientation: 'from-image' })
  const k = Math.min(1, 1024 / Math.max(bmp.width, bmp.height))
  const c = document.createElement('canvas')
  c.width = Math.max(1, Math.round(bmp.width * k))
  c.height = Math.max(1, Math.round(bmp.height * k))
  const ctx = c.getContext('2d')
  ctx.fillStyle = '#fff'
  ctx.fillRect(0, 0, c.width, c.height)
  ctx.drawImage(bmp, 0, 0, c.width, c.height)
  bmp.close()
  const blob = await new Promise((ok, ng) => c.toBlob((b) => (b ? ok(b) : ng(new Error('encode'))), 'image/jpeg', 0.86))
  return { id: `u${Date.now()}-${Math.random().toString(36).slice(2, 8)}`, blob, url: URL.createObjectURL(blob), on: true }
}
