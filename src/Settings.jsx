import { useEffect, useState } from 'react'
import { BACKGROUNDS, audioUrl, defaults, thumbUrl, rollForward, withYear, yearOf, youtubeId } from './config.js'
import { defaultPhotos, importPhoto } from './photos.js'

const MAX_PHOTOS = 16

export default function Settings({ open, settings, photos, onSave, onClose }) {
  const [form, setForm] = useState(settings)
  const [year, setYear] = useState(String(yearOf(settings.target)))
  const [list, setList] = useState(photos)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  function fill(next, nextPhotos) {
    setForm(next)
    setYear(String(yearOf(next.target)))
    setList(nextPhotos)
    setError('')
  }

  useEffect(() => {
    if (!open) return
    fill(settings, photos)
    const onKey = (e) => e.key === 'Escape' && onClose()
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [open]) // eslint-disable-line

  const put = (patch) => setForm((f) => ({ ...f, ...patch }))
  const set = (key) => (e) => put({ [key]: e.target.value })
  const validYear = (v) => /^\d{4}$/.test(v) && Number(v) >= 1971

  function changeYear(v) {
    setYear(v)
    if (validYear(v) && form.target) put({ target: withYear(form.target, Number(v)) })
  }
  function changeDate(v) {
    put({ target: v })
    if (v) setYear(String(yearOf(v)))
  }

  async function addPhotos(e) {
    const files = [...e.target.files]
    e.target.value = ''
    setBusy(true)
    setError('')
    const results = await Promise.allSettled(files.map(importPhoto))
    const added = results.filter((r) => r.status === 'fulfilled').map((r) => r.value)
    setList((l) => [...added, ...l])
    if (added.length < files.length) setError('ມີບາງຮູບທີ່ເປີດບໍ່ໄດ້ ກະລຸນາໃຊ້ JPG ຫຼື PNG')
    setBusy(false)
  }

  async function submit(e) {
    e.preventDefault()
    const count = list.filter((p) => p.on).length
    if (!validYear(year)) return setError('ກະລຸນາໃສ່ປີເປັນຕົວເລກ 4 ໂຕ')
    if (Number.isNaN(new Date(form.target).getTime())) return setError('ກະລຸນາໃສ່ວັນ ແລະ ເວລາ')
    if (form.song.trim() && !youtubeId(form.song) && !audioUrl(form.song)) return setError('ລິ້ງເພງບໍ່ຖືກຕ້ອງ (ໃຊ້ລິ້ງ YouTube ຫຼື MP3)')
    if (count > MAX_PHOTOS) return setError(`ກະລຸນາເລືອກຮູບບໍ່ເກີນ ${MAX_PHOTOS} ຮູບ`)
    // 自動更新では、過ぎた年を選んでも次に来る年へ進む
    const target = form.auto ? rollForward(form.target) : form.target
    if (await onSave({ ...form, target }, list)) onClose()
    else setError('ສະແດງຜົນແລ້ວ ແຕ່ບັນທຶກໃສ່ browser ນີ້ບໍ່ໄດ້')
  }

  return (
    <div className={`stage ${open ? 'open' : ''}`} inert={!open}>
      <form className="panel" onSubmit={submit} noValidate role="dialog" aria-label="ຕັ້ງຄ່າ">
        <h2>ຕັ້ງຄ່າ</h2>

        <label>
          ຂໍ້ຄວາມຕອນນັບຖອຍຫຼັງ
          <textarea rows="2" maxLength="80" value={form.before} onChange={set('before')} />
        </label>
        <label>
          ຂໍ້ຄວາມຕອນຮອດປີໃໝ່
          <textarea rows="2" maxLength="80" value={form.after} onChange={set('after')} />
        </label>
        <label>
          ຄຳອວຍພອນສັ້ນໆ (ປະຫວ່າງ = ບໍ່ສະແດງ)
          <input maxLength="60" value={form.signature} onChange={set('signature')} />
        </label>

        <div className="years">
          <span>
            ປີເກົ່າ
            <output>{validYear(year) ? Number(year) - 1 : '—'}</output>
          </span>
          <b aria-hidden="true">→</b>
          <label>
            ປີໃໝ່
            <input type="number" min="1971" max="9999" value={year} onChange={(e) => changeYear(e.target.value)} />
          </label>
        </div>
        <label>
          ວັນ ແລະ ເວລາ
          <input type="datetime-local" max="9999-12-31T23:59" value={form.target} onChange={(e) => changeDate(e.target.value)} />
        </label>
        <label className="check">
          <input type="checkbox" checked={form.auto} onChange={(e) => put({ auto: e.target.checked })} />
          ປ່ຽນເປັນປີຕໍ່ໄປໂດຍອັດຕະໂນມັດ (7 ມື້ຫຼັງປີໃໝ່)
        </label>

        <label>
          ເພງຕອນຮອດປີໃໝ່ (ລິ້ງ YouTube ຫຼື MP3) — ມີແຕ່ສຽງ
          <input type="url" value={form.song} onChange={set('song')} placeholder="https://www.youtube.com/watch?v=…" />
        </label>

        <fieldset>
          <legend>ພາບພື້ນຫຼັງ</legend>
          <div className="bgs">
            {BACKGROUNDS.map((b) => (
              <label key={b.id}>
                <input type="radio" name="background" checked={form.background === b.id} onChange={() => put({ background: b.id })} />
                <img src={thumbUrl(b.id)} alt="" />
                {b.name}
              </label>
            ))}
          </div>
        </fieldset>

        <fieldset>
          <legend>ຮູບພາບ ({list.filter((p) => p.on).length}/{MAX_PHOTOS})</legend>
          <label className="add">
            {busy ? 'ກຳລັງເພີ່ມ…' : 'ເພີ່ມຮູບ'}
            <input type="file" accept="image/*" multiple disabled={busy} onChange={addPhotos} />
          </label>
          <div className="grid">
            {list.map((p, i) => (
              <div key={p.id} className="thumb">
                <button
                  type="button"
                  aria-pressed={p.on}
                  aria-label={`ຮູບທີ ${i + 1}`}
                  onClick={() => setList((l) => l.map((q) => (q.id === p.id ? { ...q, on: !q.on } : q)))}
                >
                  <img src={p.url} alt="" loading="lazy" />
                </button>
                {p.blob && (
                  <button type="button" className="del" aria-label={`ລຶບຮູບທີ ${i + 1}`}
                    onClick={() => setList((l) => l.filter((q) => q.id !== p.id))}>×</button>
                )}
              </div>
            ))}
          </div>
        </fieldset>

        <div className="foot">
          {error && <p className="error" role="alert">{error}</p>}
          <div className="row">
            {/* 追加した写真は消さず、選択だけ外す */}
            <button type="button" className="quiet" onClick={() => fill(
              { ...defaults(), sound: form.sound },
              [...defaultPhotos(), ...list.filter((p) => p.blob).map((p) => ({ ...p, on: false }))],
            )}>ຄ່າເລີ່ມຕົ້ນ</button>
            <button type="button" className="quiet" onClick={onClose}>ປິດ</button>
            <button type="submit" className="primary" disabled={busy}>ບັນທຶກ</button>
          </div>
        </div>
      </form>
    </div>
  )
}
