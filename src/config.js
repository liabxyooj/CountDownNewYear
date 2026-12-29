// 最初から入っている写真(public/photos)。画面の「ຕັ້ງຄ່າ」からも選び直せる
export const BUILT_IN = [
  'newborn', 'family', 'snow_close', 'sakura', 'beach_lift', 'blue_car',
  'beach_family', 'autumn', 'snow_walk', 'beach_dad', 'red_dress', 'kamikochi',
]
export const builtInUrl = (name) => `./photos/${name}.jpg`

// 背景 7 種類。night がないものは同じ絵を夜の色にして使う。dark は新年も暗めの空(明るい文字にする)。
// focus は縦長の画面で切り抜くときの中心(0=左端、1=右端)
export const BACKGROUNDS = [
  { id: 'fuji', name: 'ພູເຂົາໄຟຟູຈິ', day: './gen/dawn.jpg', night: './gen/night.jpg' },
  { id: 'mekong', name: 'ແມ່ນ້ຳຂອງ', day: './gen/mekong.jpg' },
  { id: 'sakura', name: 'ດອກຊາກຸຣະ', day: './gen/sakura.jpg' },
  { id: 'lantern', name: 'ໂຄມລອຍ', day: './gen/lantern.jpg', dark: true },
  { id: 'aurora', name: 'ແສງເໜືອ', day: './gen/aurora.jpg', dark: true },
  { id: 'shibuya', name: 'ຊິບູຢະ ໂຕກຽວ', day: './gen/shibuya.jpg', dark: true },
  { id: 'vientiane', name: 'ວຽງຈັນ', day: './gen/vientiane.jpg', focus: 0.8 },
]
export const thumbUrl = (id) => `./gen/thumb-${id}.jpg`

const KEY = 'new-life-countdown'
const DAY = 86400000
// 自動更新のとき、新年の演出を何日間続けてから次の年へ進むか
const CELEBRATE_DAYS = 7

const pad = (n, len = 2) => String(n).padStart(len, '0')
export const yearOf = (target) => Number(target.slice(0, 4))
export const withYear = (target, year) => pad(year, 4) + target.slice(4)

// 毎年自動:演出期間が過ぎた日時を、次に来る年まで進める
export function rollForward(target, now = Date.now()) {
  let t = target
  while (new Date(t).getTime() + CELEBRATE_DAYS * DAY <= now) t = withYear(t, yearOf(t) + 1)
  return t
}

export const defaults = () => ({
  target: rollForward(`${new Date().getFullYear()}-01-01T00:00`),
  auto: true,
  before: 'ຊີວິດໃໝ່ ກຳລັງຈະເລີ່ມຕົ້ນ',
  after: 'ສະບາຍດີປີໃໝ່\nຍິນດີຕ້ອນຮັບສູ່ຊີວິດໃໝ່',
  signature: 'ຄອບຄົວເຮົາ ພ້ອມກັນສູ່ປີທີ່ດີທີ່ສຸດ',
  song: 'https://www.youtube.com/watch?v=CPWtDctm0z8',
  sound: true,
  background: 'fuji',
})

// 以前の日本語の初期文。変更されずに保存されていたらラオス語の初期文へ置き換える
const OLD = {
  before: '新しい人生が、もうすぐ始まる',
  after: 'あけましておめでとう\n新しい人生へ、ようこそ',
  signature: '家族みんなで、最高の一年に',
}

export function loadSettings() {
  const base = defaults()
  try {
    const saved = JSON.parse(localStorage.getItem(KEY)) || {}
    for (const k in OLD) if (saved[k] === OLD[k]) delete saved[k]
    const merged = { ...base, ...saved }
    if (Number.isNaN(new Date(merged.target).getTime())) merged.target = base.target
    if (!BACKGROUNDS.some((b) => b.id === merged.background)) merged.background = base.background
    return merged
  } catch {
    return base
  }
}

// 保存できない環境(プライベートモードなど)でも表示は続ける
export function saveSettings(settings) {
  try {
    localStorage.setItem(KEY, JSON.stringify(settings))
    return true
  } catch {
    return false
  }
}

/** YouTube 以外は、音声ファイルを直接指す http(s) の URL として扱う */
export function audioUrl(url) {
  try {
    const u = new URL(url.trim())
    return /^https?:$/.test(u.protocol) && /\.(mp3|m4a|ogg|wav)$/i.test(u.pathname) ? u.href : null
  } catch {
    return null
  }
}

/** YouTube の URL から動画 ID を取り出す。該当しなければ null */
export function youtubeId(url) {
  try {
    const u = new URL(url.trim())
    const host = u.hostname.replace(/^(www|m|music)\./, '')
    let id = null
    if (host === 'youtu.be') id = u.pathname.slice(1)
    else if (host === 'youtube.com' || host === 'youtube-nocookie.com') {
      id = u.searchParams.get('v') || u.pathname.match(/^\/(?:embed|shorts|live)\/([^/]+)/)?.[1]
    }
    return /^[\w-]{11}$/.test(id || '') ? id : null
  } catch {
    return null
  }
}
