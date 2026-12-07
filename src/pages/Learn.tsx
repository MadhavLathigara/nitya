import { useRef, useState, type ReactNode } from 'react'
import { addItem, defaultSpace, deleteItem, descendants, inSpace, updateItem, useItems } from '../lib/actions'
import { downloadICS } from '../lib/calendar'
import { fmtDay, todayStr } from '../lib/dates'
import { activeOn, isDaily, isFinished, repeatText } from '../lib/repeat'
import { RepeatFields } from '../components/RepeatFields'
import { isDue, memoryStrength, onLearned, onRevised, startRevision, stopRevision, wantsRevision } from '../lib/srs'
import { LEARN_KINDS, type Item, type LearnKind } from '../lib/types'
import { AUTO_FOCUS, confirmDelete, DateTimeInput, Icon, Sheet, SpacesBar, SpaceSelect, StarButton, TopBar, useApp, useBusy, useFab } from '../components/ui'

type Filter = 'all' | 'today' | 'revise' | 'important'
const FILTERS: { id: Filter; label: string }[] = [
  { id: 'all', label: 'All' },
  { id: 'today', label: 'Today' },
  { id: 'revise', label: 'Revise' },
  { id: 'important', label: 'Important' },
]
const kindLabel = (k?: string) => LEARN_KINDS.find((x) => x.id === k)?.label ?? 'Topic'
const statusLabel = (s?: string) => (s === 'learned' ? 'Learned' : s === 'learning' ? 'Learning' : 'To learn')

export function Learn() {
  const { settings, sub } = useApp()
  const items = useItems('learn')
  // Today's "+ N more to revise" opens Learn on the Revise filter
  const [filter, setFilter] = useState<Filter>(sub === 'filter:revise' ? 'revise' : 'all')
  const [space, setSpace] = useState(settings.activeSpace)
  const [openId, setOpenId] = useState<string | null>(sub?.startsWith('filter:') ? null : sub)
  const today = todayStr()
  const openItem = openId && openId !== 'new' ? (items ?? []).find((i) => i.id === openId) : null
  const setOpen = (v: Item | 'new' | null) => setOpenId(v === null ? null : v === 'new' ? 'new' : v.id)
  useFab('Add to Learn', () => setOpen('new'))

  const all = (items ?? []).filter((i) => inSpace(i, space))
  const dueCount = all.filter((i) => isDue(i, today)).length

  let flat: Item[] | null = null
  if (filter === 'today') flat = all.filter((i) => (isDaily(i) && !isFinished(i) ? activeOn(i, today) : i.date === today) || isDue(i, today))
  if (filter === 'revise') flat = all.filter((i) => isDue(i, today)).sort((a, b) => (a.nextReview ?? '').localeCompare(b.nextReview ?? ''))
  if (filter === 'important') flat = all.filter((i) => i.starred)

  const ids = new Set(all.map((i) => i.id))
  const childrenOf = (id: string) => all.filter((i) => i.parentId === id).sort((a, b) => a.createdAt - b.createdAt)
  const roots = all.filter((i) => !i.parentId || !ids.has(i.parentId)).sort((a, b) => order(a) - order(b) || a.createdAt - b.createdAt)

  function renderTree(list: Item[], depth: number): ReactNode {
    return list.map((it) => (
      <div key={it.id}>
        <LearnRow item={it} depth={depth} onOpen={() => setOpen(it)} />
        {renderTree(childrenOf(it.id), depth + 1)}
      </div>
    ))
  }

  return (
    <>
      <TopBar
        right={
          <button type="button" className="btn dark" onClick={() => setOpen('new')}>
            <Icon name="plus" size={16} /> Add
          </button>
        }
      />
      <div className="stack" style={{ gap: 6 }}>
        <h1 className="h1">Learn</h1>
        <span className="small muted">
          {all.filter((i) => i.status === 'learned').length} learned · {all.filter((i) => i.status !== 'learned').length} to learn · {dueCount} due for revision
        </span>
      </div>
      <SpacesBar value={space} onChange={setSpace} />
      <div className="row-flex wrap" style={{ gap: 6, marginTop: -8 }}>
        {FILTERS.map((f) => (
          <button key={f.id} type="button" aria-pressed={filter === f.id} className={'chip small' + (filter === f.id ? ' on' : '')} onClick={() => setFilter(f.id)}>
            {f.label}
            {f.id === 'revise' && dueCount > 0 ? ` · ${dueCount}` : ''}
          </button>
        ))}
      </div>

      <section className="stack" style={{ borderTop: '1px solid var(--line)' }}>
        {flat ? flat.map((it) => <LearnRow key={it.id} item={it} depth={0} onOpen={() => setOpen(it)} />) : renderTree(roots, 0)}
        {(flat ? flat.length === 0 : roots.length === 0) && (
          <p className="empty">
            {filter === 'revise' ? 'Nothing to revise right now. Well done.' : filter === 'important' ? 'Tap the star on any topic to mark it important.' : 'Nothing here yet. Add a field, subject or topic.'}
          </p>
        )}
      </section>

      <p className="tiny muted" style={{ margin: 0 }}>
        Topics with "Revise this topic" on come back for revision after 1, 3, 7, 14, 30 and 60 days. The thin bar shows how fresh each one still is. Daily topics show on Today every day until their last day.
      </p>

      {(openId === 'new' || openItem) && <LearnSheet key={openId} item={openItem ?? null} all={items ?? []} onClose={() => setOpen(null)} />}
    </>
  )
}

function order(i: Item) {
  return ['field', 'subject', 'topic', 'short', 'tool'].indexOf(i.kind ?? 'topic')
}

function LearnRow({ item, depth, onOpen }: { item: Item; depth: number; onOpen: () => void }) {
  const today = todayStr()
  const due = isDue(item, today)
  const strength = memoryStrength(item, today)
  const big = item.kind === 'field' || item.kind === 'subject'
  return (
    <div className="list-row" style={{ paddingLeft: depth * 16 }}>
      <button type="button" className="row-btn" onClick={onOpen}>
        <span className="grow stack" style={{ gap: 4 }}>
          <span className={big ? 'serif' : ''} style={{ fontSize: big ? 18 : 15, fontWeight: big ? 500 : 400 }}>
            {item.title}
          </span>
          <span className="tiny muted">
            {kindLabel(item.kind)} · {statusLabel(item.status)}
            {isDaily(item) && item.status !== 'learned' ? ` · ${repeatText(item)}` : item.date && item.status !== 'learned' ? ` · planned ${fmtDay(item.date)}` : ''}
            {due ? '' : item.nextReview && item.status === 'learned' && item.revise !== false ? ` · review ${fmtDay(item.nextReview)}` : ''}
          </span>
          {item.status === 'learned' && !!item.nextReview && item.revise !== false && (
            <span className="row-flex" style={{ gap: 8, marginTop: 2 }}>
              <span className="memory" aria-label={`Memory ${Math.round(strength * 100)} percent`}>
                <span style={{ width: `${strength * 100}%` }} />
              </span>
              {due && <span className="tiny" style={{ color: 'var(--accent)', fontWeight: 600 }}>Revise now</span>}
            </span>
          )}
        </span>
      </button>
      <StarButton on={!!item.starred} label={item.title} onToggle={() => updateItem(item.id, { starred: !item.starred })} />
    </div>
  )
}

export function LearnSheet({ item, all, onClose }: { item: Item | null; all: Item[]; onClose: () => void }) {
  const { settings, toast } = useApp()
  const [title, setTitle] = useState(item?.title ?? '')
  const [kind, setKind] = useState<LearnKind>((item?.kind as LearnKind) ?? 'topic')
  const [parentId, setParentId] = useState(item?.parentId ?? '')
  const [goalId, setGoalId] = useState(item?.goalId ?? '')
  const goals = useItems('goal')
  // goals you can link to: open ones, plus the one already linked (even if reached)
  const goalChoices = (goals ?? []).filter((g) => g.status !== 'done' || g.id === item?.goalId).sort((a, b) => a.createdAt - b.createdAt)
  const canLinkGoal = kind !== 'field' && kind !== 'subject' // fields and subjects are groups, not things you finish
  const [space, setSpace] = useState(() => item?.space ?? defaultSpace(settings))
  const [, run] = useBusy()
  const closed = useRef(false)
  const [body, setBody] = useState(item?.body ?? '')
  const [date, setDate] = useState(item?.date ?? '')
  const [time, setTime] = useState(item?.time ?? '')
  const [minutes, setMinutes] = useState(item?.minutes ? String(item.minutes) : '')
  const [status, setStatus] = useState(item?.status ?? 'tolearn')
  const [starred, setStarred] = useState(!!item?.starred)
  const [revise, setRevise] = useState(() => wantsRevision(item))
  const [repeat, setRepeat] = useState(item?.repeat === 'daily')
  const [until, setUntil] = useState(item?.repeatUntil ?? '')
  const goalDate = (id: string) => (goals ?? []).find((g) => g.id === id)?.date
  // A topic can't be put inside itself or inside one of its own children (that would hide both).
  const inside = item ? descendants(all, item.id) : new Set<string>()
  const parents = all.filter((i) => (i.kind === 'field' || i.kind === 'subject') && i.id !== item?.id && !inside.has(i.id))
  const today = todayStr()

  const save = () => run(doSave)
  async function doSave() {
    if (closed.current) return
    const t = title.trim()
    if (!t) {
      closed.current = true
      onClose()
      return
    }
    const mins = Math.round(Number(minutes))
    const fields: Partial<Item> = {
      title: t,
      kind,
      parentId: parentId || undefined,
      goalId: canLinkGoal ? goalId || undefined : undefined,
      space,
      body: body.trim() || undefined,
      date: date || undefined,
      time: time || undefined,
      minutes: mins > 0 ? Math.min(mins, 1440) : undefined,
      status,
      starred,
    }
    const dailyOn = canLinkGoal && repeat
    fields.repeat = dailyOn ? 'daily' : undefined
    fields.repeatUntil = undefined
    if (dailyOn) {
      if (!fields.date) fields.date = today
      let end = until
      if (end && end < fields.date) {
        end = fields.date
        toast('The last day was before the start day, so it is now the start day')
      }
      fields.repeatUntil = end || undefined
    }
    const learnable = kind !== 'field' && kind !== 'subject'
    const wantRevise = learnable && revise
    fields.revise = learnable ? wantRevise : undefined
    if (status === 'learned' && item?.status !== 'learned') Object.assign(fields, onLearned(wantRevise))
    else if (status === 'learned' && wantRevise && !item?.nextReview) Object.assign(fields, startRevision())
    else if (status === 'learned' && !wantRevise && item?.nextReview) Object.assign(fields, stopRevision())
    if (status !== 'learned' && item?.status === 'learned') Object.assign(fields, { learnedAt: undefined, nextReview: undefined, reviewStep: undefined, lastReviewed: undefined })
    closed.current = true
    if (item) await updateItem(item.id, fields)
    else await addItem('learn', fields)
    onClose()
  }

  return (
    <Sheet title={item ? kindLabel(kind) : 'Add to Learn'} onClose={() => save()}>
      <div className="row-flex">
        <input className="input grow" aria-label="Title" placeholder="e.g. Timer interrupts on STM32" value={title} onChange={(e) => setTitle(e.target.value)} style={{ fontSize: 17 }} autoFocus={!item && AUTO_FOCUS} />
        <StarButton on={starred} onToggle={() => setStarred(!starred)} label={title || 'item'} />
      </div>
      <div className="row-flex wrap" style={{ gap: 6 }}>
        {LEARN_KINDS.map((k) => (
          <button key={k.id} type="button" aria-pressed={kind === k.id} className={'chip small' + (kind === k.id ? ' on' : '')} onClick={() => setKind(k.id)}>
            {k.label}
          </button>
        ))}
      </div>
      <label className="field">
        <span>Belongs to</span>
        <select className="select" value={parentId} onChange={(e) => setParentId(e.target.value)}>
          <option value="">Nothing (top level)</option>
          {parents.map((p) => (
            <option key={p.id} value={p.id}>
              {kindLabel(p.kind)}: {p.title}
            </option>
          ))}
        </select>
        <span className="tiny muted">Where it sits in your Learn list (a Field or Subject).</span>
      </label>
      {canLinkGoal && (
        <label className="field">
          <span>Part of a goal</span>
          <select
            className="select"
            value={goalId}
            onChange={(e) => {
              if (repeat && (!until || until === goalDate(goalId)) && goalDate(e.target.value)) setUntil(goalDate(e.target.value)!)
              setGoalId(e.target.value)
            }}
          >
            <option value="">No goal</option>
            {goalChoices.map((g) => (
              <option key={g.id} value={g.id}>
                {g.title}
              </option>
            ))}
          </select>
          <span className="tiny muted">{goalChoices.length ? 'Learning it moves the goal forward.' : 'Add goals in More → Goals & Aims.'}</span>
        </label>
      )}
      <div className="stack" style={{ gap: 6 }}>
        <span className="small muted">Status</span>
        <div className="row-flex wrap" style={{ gap: 6 }}>
          {(['tolearn', 'learning', 'learned'] as const).map((s) => (
            <button key={s} type="button" aria-pressed={status === s} className={'chip small' + (status === s ? ' on' : '')} onClick={() => setStatus(s)}>
              {statusLabel(s)}
            </button>
          ))}
        </div>
      </div>
      {kind !== 'field' && kind !== 'subject' && (
        <div className="stack" style={{ gap: 4 }}>
          <button type="button" aria-pressed={revise} className={'chip small' + (revise ? ' on' : '')} style={{ alignSelf: 'flex-start' }} onClick={() => setRevise(!revise)}>
            {revise ? 'Revise this topic: on' : 'Revise this topic: off'}
          </button>
          <span className="tiny muted">
            {revise
              ? status === 'learned'
                ? 'It comes back on Today to revise after 1, 3, 7, 14, 30 and 60 days.'
                : 'When you mark it learned, it comes back on Today after 1, 3, 7… days.'
              : 'Off: no revision reminders. Turn it on only if you want to revise this topic.'}
          </span>
        </div>
      )}
      {item?.status === 'learned' && status === 'learned' && revise && !!item.nextReview && (
        <div className="card row-flex" style={{ padding: 12, justifyContent: 'space-between' }}>
          <span className="small">
            {isDue(item, today) ? 'Due for revision now.' : `Next review: ${item.nextReview ? fmtDay(item.nextReview) : '—'}`}
          </span>
          <button
            type="button"
            className="btn accent"
            onClick={async () => {
              await updateItem(item.id, onRevised(item))
              toast('Revised. Next review is set.')
              save()
            }}
          >
            Revise now
          </button>
        </div>
      )}
      <div className="grid-2">
        <label className="field">
          <span>{repeat && canLinkGoal ? 'Start day' : 'Plan for day'}</span>
          <DateTimeInput type="date" value={date} onChange={setDate} />
        </label>
        <label className="field">
          <span>{repeat && canLinkGoal ? 'Time each day' : 'Time'}</span>
          <DateTimeInput type="time" value={time} onChange={setTime} />
        </label>
      </div>
      {canLinkGoal && (
        <RepeatFields
          on={repeat}
          onToggle={() => {
            if (!repeat) {
              if (!date) setDate(today)
              if (!until && goalDate(goalId)) setUntil(goalDate(goalId)!)
            }
            setRepeat(!repeat)
          }}
          start={date}
          until={until}
          setUntil={setUntil}
          goalDate={goalDate(goalId)}
          what="topic"
        />
      )}
      {item && isDaily(item) && <span className="tiny muted">{status === 'learned' ? 'Learned: it no longer shows on Today.' : repeatText(item) + '. Mark it Learned when you are done for good.'}</span>}
      <div className="grid-2">
        <label className="field">
          <span>Minutes</span>
          <input className="input" type="number" min={1} max={1440} inputMode="numeric" value={minutes} onChange={(e) => setMinutes(e.target.value)} />
        </label>
        <SpaceSelect value={space} onChange={setSpace} />
      </div>
      <label className="field">
        <span>Notes</span>
        <textarea className="textarea" rows={4} value={body} onChange={(e) => setBody(e.target.value)} placeholder="Key points, links, datasheet pages…" />
      </label>
      <div className="row-flex wrap" style={{ gap: 8 }}>
        <button type="button" className="btn dark" onClick={() => save()}>
          Save
        </button>
        {date && (
          <button type="button" className="btn" onClick={() => downloadICS([{ ...(item ?? ({} as Item)), id: item?.id ?? 'new', type: 'learn', title, date, time: time || undefined, minutes: minutes ? Number(minutes) : undefined, body } as Item], 'nitya-learn')}>
            <Icon name="download" size={16} /> Add to calendar
          </button>
        )}
        {item && (
          <button
            type="button"
            className="btn danger"
            onClick={async () => {
              const kids = all.filter((i) => i.parentId === item.id).length
              if (!(await confirmDelete(kids ? `"${item.title}" and the ${kids} items inside it` : `"${item.title}"`))) return
              closed.current = true
              await deleteItem(item.id)
              onClose()
            }}
          >
            <Icon name="trash" size={16} /> Delete
          </button>
        )}
      </div>
    </Sheet>
  )
}
