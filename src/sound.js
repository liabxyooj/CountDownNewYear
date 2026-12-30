// カウントダウンの音。音源ファイルを使わず、その場で合成する
let ctx = null

/** ブラウザの決まりで、クリックなどの操作の中で呼ぶ必要がある */
export async function unlock() {
  ctx ??= new (window.AudioContext || window.webkitAudioContext)()
  if (ctx.state !== 'running') await ctx.resume()
  return ctx.state === 'running'
}

function tone(freq, { at = 0, length = 0.2, gain = 0.1, type = 'sine' } = {}) {
  const t = ctx.currentTime + at
  const osc = ctx.createOscillator()
  const amp = ctx.createGain()
  osc.type = type
  osc.frequency.value = freq
  amp.gain.setValueAtTime(0.0001, t)
  amp.gain.exponentialRampToValueAtTime(gain, t + 0.006)
  amp.gain.exponentialRampToValueAtTime(0.0001, t + length)
  osc.connect(amp).connect(ctx.destination)
  osc.start(t)
  osc.stop(t + length + 0.02)
}

/** 毎秒の時計の音。最後の10秒は音程が上がり、鐘のように大きくなる */
export function tick(seconds) {
  if (ctx?.state !== 'running') return
  if (seconds > 10) {
    tone(seconds % 2 ? 1500 : 1150, { length: 0.05, gain: 0.05, type: 'triangle' })
    return
  }
  const f = 440 * 2 ** ((10 - seconds) / 12)
  tone(f, { length: 0.55, gain: 0.2, type: 'triangle' })
  tone(f * 2, { length: 0.35, gain: 0.07 })
}

/** 乾杯でジョッキが当たる音 */
export function clink() {
  if (ctx?.state !== 'running') return
  for (const [f, length, gain] of [[2150, 0.9, 0.12], [3270, 0.7, 0.08], [4810, 0.45, 0.05], [6900, 0.2, 0.04]]) tone(f, { length, gain })
  tone(2320, { at: 0.03, length: 0.7, gain: 0.07 })
}

/** 新年の瞬間の鐘と、上っていく和音 */
export function bell() {
  if (ctx?.state !== 'running') return
  for (const [ratio, gain] of [[1, 0.22], [2.01, 0.12], [2.99, 0.07], [4.2, 0.04]]) {
    tone(196 * ratio, { length: 3.4 / Math.sqrt(ratio), gain })
  }
  ;[523, 659, 784, 1047, 1319].forEach((f, i) => tone(f, { at: 0.12 + i * 0.11, length: 1.3, gain: 0.08 }))
}
