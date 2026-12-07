import { useEffect, useRef, useState } from 'react'
import { addItem, defaultSpace, deleteItem, updateItem, useItems } from '../../lib/actions'
import { requestPersist } from '../../lib/backup'
import { fmtAgo } from '../../lib/dates'
import type { Item } from '../../lib/types'
import { askConfirm, askText, showAlert } from '../../components/dialogs'
import { confirmDelete, Icon, Sheet, TopBar, useApp, useBusy, useFab } from '../../components/ui'

export function Diagrams({ onBack }: { onBack: () => void }) {
  const { toast, settings } = useApp()
  const items = useItems('diagram')
  // keep only the id: the open diagram is always read fresh, so a rename is never lost
  const [viewId, setViewId] = useState<string | null>(null)
  const [sketch, setSketch] = useState<{ item: Item | null } | null>(null)
  // Folders: every diagram has a folder (old ones without one are in "General").
  const [folder, setFolder] = useState('All')
  const [newFolders, setNewFolders] = useState<string[]>([]) // made here, still empty
  const [saving, setSaving] = useState<string | null>(null) // "Saving 3 of 10…"
  useFab('New sketch', () => setSketch((cur) => cur ?? { item: null }))
  const fileRef = useRef<HTMLInputElement>(null)
  const all = items ?? []
  const folderOf = (d: Item) => d.folder || GENERAL
  const folders = Array.from(new Set([...all.map(folderOf), ...newFolders])).sort((a, b) => a.localeCompare(b))
  // newest first, by when it was added (editing a title does not move it, so Previous/Next stay put)
  const list = all.filter((d) => folder === 'All' || folderOf(d) === folder).sort((a, b) => b.createdAt - a.createdAt)
  const view = viewId ? all.find((i) => i.id === viewId) ?? null : null
  const setView = (d: Item | null) => setViewId(d ? d.id : null)
  // new things go into the folder you are looking at
  const target = folder === 'All' ? GENERAL : folder
  const at = view ? list.findIndex((d) => d.id === view.id) : -1

  // Save one or many pictures, one after another (big photos are made smaller first).
  async function addPictures(files: File[]) {
    if (saving) return
    let ok = 0
    let full = false
    const failed: string[] = []
    try {
      // saved last-to-first so the newest-first list shows them in the order you picked them
      for (let n = 0; n < files.length; n++) {
        const i = files.length - 1 - n
        setSaving(files.length > 1 ? `Saving ${n + 1} of ${files.length}…` : 'Saving…')
        let dataUrl: string
        try {
          dataUrl = await resizeImage(files[i], 1600)
        } catch {
          failed.push(files[i].name)
          continue
        }
        try {
          await addItem('diagram', { kind: 'image', title: files[i].name.replace(/\.[^.]+$/, '') || 'Picture', image: dataUrl, folder: target, space: defaultSpace(settings) })
          ok++
        } catch {
          // the device has no room left: stop, and say how many were saved
          full = true
          break
        }
      }
    } finally {
      setSaving(null)
    }
    if (ok) {
      toast(ok === 1 ? `Picture saved in ${target}` : `${ok} pictures saved in ${target}`)
      requestPersist().catch(() => {}) // ask the browser to keep the pictures safe (no pop-up)
    }
    if (full) await showAlert(`Storage is full. ${ok} of ${files.length} pictures were saved. Free some space on the device, then add the rest.`)
    if (failed.length)
      await showAlert(`${failed.length === 1 ? 'This picture' : 'These pictures'} could not be opened: ${failed.reverse().join(', ')}. Try JPG or PNG photos.`)
  }

  async function makeFolder() {
    const name = (await askText('New folder name', 'Create'))?.trim()
    if (!name || name === 'All') return
    if (!folders.includes(name)) setNewFolders((f) => [...f, name])
    setFolder(name)
  }

  async function renameFolder() {
    if (folder === 'All') return
    const name = (await askText(`New name for "${folder}"`, 'Rename'))?.trim()
    if (!name || name === folder || name === 'All') return
    const ids = all.filter((d) => folderOf(d) === folder).map((d) => d.id)
    for (const id of ids) await updateItem(id, { folder: name })
    setNewFolders((f) => f.map((x) => (x === folder ? name : x)))
    setFolder(name)
    toast(`Folder renamed to ${name}`)
  }

  if (sketch) return <SketchEditor item={sketch.item} folder={target} onDone={() => setSketch(null)} />

  return (
    <>
      <TopBar title="More" onBack={onBack} />
      <div className="stack" style={{ gap: 6 }}>
        <h1 className="h1">Diagrams &amp; Sketches</h1>
        <span className="small muted">Draw with your finger, mouse or pen, or save photos of diagrams. Keep them in folders.</span>
      </div>
      <div className="row-flex wrap" style={{ gap: 8 }}>
        <button type="button" className="btn dark" onClick={() => setSketch({ item: null })}>
          <Icon name="pen" size={16} /> New sketch
        </button>
        <button type="button" className="btn" disabled={!!saving} onClick={() => fileRef.current?.click()}>
          <Icon name="image" size={16} /> {saving ?? 'Add pictures'}
        </button>
        <input
          ref={fileRef}
          type="file"
          accept="image/*"
          multiple
          hidden
          onChange={(e) => {
            const files = Array.from(e.target.files ?? [])
            e.target.value = ''
            if (files.length) addPictures(files)
          }}
        />
      </div>
      <div className="stack" style={{ gap: 8 }}>
        <div className="row-flex wrap" style={{ gap: 6 }} role="group" aria-label="Folders">
          {['All', ...folders].map((f) => (
            <button key={f} type="button" aria-pressed={folder === f} className={'chip small' + (folder === f ? ' on' : '')} onClick={() => setFolder(f)}>
              {f}
              {f !== 'All' && <span className="muted"> {all.filter((d) => folderOf(d) === f).length}</span>}
            </button>
          ))}
          <button type="button" className="chip small" onClick={makeFolder}>
            + New folder
          </button>
        </div>
        <span className="tiny muted">
          {folder === 'All' ? `New pictures and sketches go in "${GENERAL}". Pick a folder first to save into it.` : `New pictures and sketches go in "${folder}". `}
          {folder !== 'All' && (
            <button type="button" className="link-btn" onClick={renameFolder}>
              Rename folder
            </button>
          )}
        </span>
      </div>
      <div className="grid-2" style={{ gap: 14 }}>
        {list.map((d) => (
          <button key={d.id} type="button" className="stack rise" style={{ gap: 6, border: 0, background: 'none', padding: 0, textAlign: 'left' }} onClick={() => setView(d)}>
            {d.image ? <img className="thumb" src={d.image} alt="" /> : <span className="thumb" />}
            <span style={{ fontSize: 14, fontWeight: 500 }}>{d.title || 'Untitled'}</span>
            <span className="tiny muted">
              {d.kind === 'sketch' ? 'Sketch' : 'Picture'} · {folder === 'All' ? folderOf(d) + ' · ' : ''}
              {fmtAgo(d.updatedAt)}
            </span>
          </button>
        ))}
      </div>
      {!list.length && <p className="empty">{folder === 'All' ? 'No diagrams yet.' : 'This folder is empty. Add pictures or a sketch.'}</p>}

      {view && (
        <Sheet title={view.title || 'Diagram'} onClose={() => setView(null)}>
          {view.image && <img src={view.image} alt={view.title} style={{ width: '100%', borderRadius: 12, border: '1px solid var(--card-border)', background: '#FFFFFF' }} />}
          {list.length > 1 && at >= 0 && (
            <div className="row-flex" style={{ justifyContent: 'space-between', gap: 8 }}>
              <button type="button" className="btn" disabled={at === 0} onClick={() => setView(list[at - 1])}>
                Previous
              </button>
              <span className="small muted num">
                {at + 1} of {list.length}
              </span>
              <button type="button" className="btn" disabled={at === list.length - 1} onClick={() => setView(list[at + 1])}>
                Next
              </button>
            </div>
          )}
          <label className="field">
            <span>Title</span>
            <input key={view.id + 't'} className="input" defaultValue={view.title} onChange={(e) => updateItem(view.id, { title: e.target.value.trim() })} />
          </label>
          <label className="field">
            <span>Folder</span>
            <select
              className="select"
              value={folderOf(view)}
              onChange={async (e) => {
                let f = e.target.value
                if (f === '__new') {
                  const name = (await askText('New folder name', 'Create'))?.trim()
                  if (!name || name === 'All') return
                  f = name
                }
                await updateItem(view.id, { folder: f })
                toast(`Moved to ${f}`)
              }}
            >
              {Array.from(new Set([...folders, folderOf(view)])).map((f) => (
                <option key={f} value={f}>
                  {f}
                </option>
              ))}
              <option value="__new">New folder…</option>
            </select>
          </label>
          <label className="field">
            <span>Notes</span>
            <textarea key={view.id + 'n'} className="textarea" rows={3} defaultValue={view.body ?? ''} onChange={(e) => updateItem(view.id, { body: e.target.value.trim() || undefined })} />
          </label>
          <div className="row-flex wrap" style={{ gap: 8 }}>
            <button
              type="button"
              className="btn dark"
              onClick={() => {
                setSketch({ item: view })
                setView(null)
              }}
            >
              <Icon name="pen" size={16} /> Draw on it
            </button>
            <button
              type="button"
              className="btn danger"
              onClick={async () => {
                if (!(await confirmDelete('this diagram'))) return
                await deleteItem(view.id)
                setView(null)
              }}
            >
              <Icon name="trash" size={16} /> Delete
            </button>
          </div>
        </Sheet>
      )}
    </>
  )
}

const GENERAL = 'General'

async function resizeImage(file: File, max: number): Promise<string> {
  const url = URL.createObjectURL(file)
  try {
    const img = await new Promise<HTMLImageElement>((res, rej) => {
      const i = new Image()
      i.onload = () => res(i)
      i.onerror = rej
      i.src = url
    })
    const scale = Math.min(1, max / Math.max(img.width, img.height))
    const c = document.createElement('canvas')
    c.width = Math.round(img.width * scale)
    c.height = Math.round(img.height * scale)
    c.getContext('2d')!.drawImage(img, 0, 0, c.width, c.height)
    return c.toDataURL('image/jpeg', 0.85)
  } finally {
    URL.revokeObjectURL(url)
  }
}

// ---------- Sketch editor ----------
interface Stroke {
  color: string
  width: number
  erase: boolean
  pts: [number, number][] // 0..1 coordinates, so the drawing survives a resize
}

const PENS = [
  { id: 'ink', label: 'Ink', color: '#1C1B19' },
  { id: 'red', label: 'Red', color: '#8C2F2B' },
  { id: 'blue', label: 'Blue', color: '#1F3A93' },
]

function SketchEditor({ item, folder, onDone }: { item: Item | null; folder: string; onDone: () => void }) {
  const { toast, settings } = useApp()
  const wrap = useRef<HTMLDivElement>(null)
  const canvas = useRef<HTMLCanvasElement>(null)
  const bg = useRef<HTMLImageElement | null>(null)
  const strokes = useRef<Stroke[]>([])
  const current = useRef<Stroke | null>(null)
  const [pen, setPen] = useState('ink')
  const [erase, setErase] = useState(false)
  const [size, setSize] = useState(3)
  const [title, setTitle] = useState(item?.title ?? '')
  const [count, setCount] = useState(0)
  const [busy, run] = useBusy()

  function redraw() {
    const c = canvas.current
    if (!c) return
    const ctx = c.getContext('2d')!
    const w = c.width
    const h = c.height
    ctx.globalCompositeOperation = 'source-over'
    ctx.fillStyle = '#FFFFFF'
    ctx.fillRect(0, 0, w, h)
    if (bg.current) {
      const img = bg.current
      const s = Math.min(w / img.width, h / img.height)
      ctx.drawImage(img, (w - img.width * s) / 2, (h - img.height * s) / 2, img.width * s, img.height * s)
    }
    const dpr = window.devicePixelRatio || 1
    for (const st of [...strokes.current, ...(current.current ? [current.current] : [])]) {
      if (st.pts.length < 1) continue
      ctx.strokeStyle = st.erase ? '#FFFFFF' : st.color
      ctx.lineWidth = st.width * dpr * (st.erase ? 4 : 1)
      ctx.lineCap = 'round'
      ctx.lineJoin = 'round'
      ctx.beginPath()
      st.pts.forEach(([x, y], i) => (i === 0 ? ctx.moveTo(x * w, y * h) : ctx.lineTo(x * w, y * h)))
      if (st.pts.length === 1) ctx.lineTo(st.pts[0][0] * w + 0.1, st.pts[0][1] * h)
      ctx.stroke()
    }
  }

  // Draw just one new piece of a line (instead of the whole picture) – keeps drawing smooth.
  function drawSegment(st: Stroke, a: [number, number], b: [number, number]) {
    const c = canvas.current
    if (!c) return
    const ctx = c.getContext('2d')!
    const dpr = window.devicePixelRatio || 1
    ctx.globalCompositeOperation = 'source-over'
    ctx.strokeStyle = st.erase ? '#FFFFFF' : st.color
    ctx.lineWidth = st.width * dpr * (st.erase ? 4 : 1)
    ctx.lineCap = 'round'
    ctx.lineJoin = 'round'
    ctx.beginPath()
    ctx.moveTo(a[0] * c.width, a[1] * c.height)
    ctx.lineTo(b[0] * c.width, b[1] * c.height)
    ctx.stroke()
  }

  useEffect(() => {
    function fit() {
      const c = canvas.current
      const box = wrap.current
      if (!c || !box) return
      const dpr = window.devicePixelRatio || 1
      c.width = Math.round(box.clientWidth * dpr)
      c.height = Math.round(box.clientHeight * dpr)
      redraw()
    }
    if (item?.image) {
      const img = new Image()
      img.onload = () => {
        bg.current = img
        redraw()
      }
      img.src = item.image
    }
    fit()
    window.addEventListener('resize', fit)
    return () => window.removeEventListener('resize', fit)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  function point(e: React.PointerEvent): [number, number] {
    const r = canvas.current!.getBoundingClientRect()
    return [(e.clientX - r.left) / r.width, (e.clientY - r.top) / r.height]
  }

  const save = () =>
    run(async () => {
      const c = canvas.current
      if (!c) return
      const image = c.toDataURL('image/png')
      if (item) await updateItem(item.id, { image, title: title.trim() || item.title, kind: item.kind === 'image' && !strokes.current.length ? 'image' : 'sketch' })
      else await addItem('diagram', { kind: 'sketch', image, title: title.trim() || 'Sketch', folder, space: defaultSpace(settings) })
      toast('Sketch saved')
      onDone()
    })

  const color = PENS.find((p) => p.id === pen)!.color

  return (
    <>
      <div className="topbar">
        <button type="button" className="btn" style={{ border: 0, paddingLeft: 8, marginLeft: -8 }} onClick={async () => (count && !(await askConfirm('Leave without saving your drawing?', { ok: 'Leave', danger: true })) ? null : onDone())}>
          <Icon name="back" size={18} /> Cancel
        </button>
        <button type="button" className="btn dark" disabled={busy} onClick={save}>
          Save
        </button>
      </div>
      <input className="input" aria-label="Sketch title" placeholder="Title, e.g. Sensor wiring" value={title} onChange={(e) => setTitle(e.target.value)} />
      <div className="row-flex wrap" style={{ gap: 6 }} role="toolbar" aria-label="Drawing tools">
        {PENS.map((p) => (
          <button
            key={p.id}
            type="button"
            aria-pressed={!erase && pen === p.id}
            className={'chip small' + (!erase && pen === p.id ? ' on' : '')}
            onClick={() => {
              setPen(p.id)
              setErase(false)
            }}
          >
            <span style={{ width: 10, height: 10, borderRadius: '50%', background: p.color, border: '1px solid var(--line)' }} aria-hidden="true" />
            {p.label}
          </button>
        ))}
        <button type="button" aria-pressed={erase} className={'chip small' + (erase ? ' on' : '')} onClick={() => setErase(!erase)}>
          <Icon name="eraser" size={14} /> Eraser
        </button>
        <label className="row-flex small muted" style={{ gap: 6 }}>
          Size
          <input type="range" min={1} max={10} value={size} onChange={(e) => setSize(Number(e.target.value))} aria-label="Pen size" />
        </label>
        <button
          type="button"
          className="icon-btn"
          aria-label="Undo"
          disabled={!count}
          onClick={() => {
            strokes.current.pop()
            setCount(strokes.current.length)
            redraw()
          }}
        >
          <Icon name="undo" size={16} />
        </button>
        <button
          type="button"
          className="btn danger"
          disabled={!count}
          onClick={async () => {
            if (!(await askConfirm('Clear your drawing?', { ok: 'Clear', danger: true }))) return
            strokes.current = []
            setCount(0)
            redraw()
          }}
        >
          Clear
        </button>
      </div>
      <div ref={wrap} className="sketch-area" style={{ height: '60dvh' }}>
        <canvas
          ref={canvas}
          aria-label="Drawing area"
          onPointerDown={(e) => {
            e.currentTarget.setPointerCapture(e.pointerId)
            current.current = { color, width: e.pointerType === 'pen' ? size * Math.max(0.4, e.pressure || 0.5) * 1.6 : size, erase, pts: [point(e)] }
            redraw()
          }}
          onPointerMove={(e) => {
            const st = current.current
            if (!st) return
            const prev = st.pts[st.pts.length - 1]
            const next = point(e)
            st.pts.push(next)
            drawSegment(st, prev, next)
          }}
          onPointerUp={() => {
            if (current.current) strokes.current.push(current.current)
            current.current = null
            setCount(strokes.current.length)
          }}
          onLostPointerCapture={() => {
            if (current.current) {
              strokes.current.push(current.current)
              current.current = null
              setCount(strokes.current.length)
            }
          }}
          onPointerCancel={() => {
            current.current = null
            redraw()
          }}
        />
      </div>
    </>
  )
}
