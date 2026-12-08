import { useEffect, useMemo, useState } from 'react'
import { inSpace, quoteOfDay, saveSettings, spaceName, toggleHabit, toggleTask, updateItem, useHabitLog, useHabits, useItems } from '../lib/actions'
import { dayHour, dayHoursNow, dayOf, dayTimes, fmtClock, fmtHour, fmtTime, partOfDay, timeParts, todayStr } from '../lib/dates'
import { activeOn, doneOn, isDaily, isFinished, toggleDayFields } from '../lib/repeat'
import { isDue, memoryStrength, onLearned, onRevised, wantsRevision } from '../lib/srs'
import { IDEA_STAGES, type Item } from '../lib/types'
import { TaskSheet } from '../components/TaskSheet'
import { TaskRow } from '../components/TaskRow'
import { Check, SpacesBar, TopBar, useApp } from '../components/ui'

type TLKind = 'routine' | 'task' | 'learn' | 'revise'
interface TLEntry {
  key: string
  kind: TLKind
  time: string | null // HH:MM, null = any time
  state: 'done' | 'part' | 'todo'
  item?: Item
  part?: 'morning' | 'evening'
  list?: Item[]
}



// Order in a list: by time in YOUR day (1:00 am after 11 pm when your evening is after midnight); no time last.
function listTime(i: Item): number {
  return i.time ? (dayHour(i.time) ?? 99) : 99
}

export function Today() {
  const { settings, go, toast, openCapture } = useApp()
  const items = useItems()
  const habits = useHabits()
  const today = todayStr()
  const log = useHabitLog(today)
  const [now, setNow] = useState(() => new Date())
  const [editTask, setEditTask] = useState<Item | null>(null)
  const [ripple, setRipple] = useState<string | null>(null)
  const space = settings.activeSpace

  useEffect(() => {
    const tick = () => setNow(new Date())
    const t = setInterval(tick, 30000)
    // coming back to the app after a while: update the clock and the day straight away
    const onShow = () => document.visibilityState === 'visible' && tick()
    document.addEventListener('visibilitychange', onShow)
    window.addEventListener('focus', tick)
    return () => {
      clearInterval(t)
      document.removeEventListener('visibilitychange', onShow)
      window.removeEventListener('focus', tick)
    }
  }, [])

  function pulse(key: string) {
    setRipple(key)
    setTimeout(() => setRipple((r) => (r === key ? null : r)), 750)
  }

  const all = items ?? []
  const doneToday = (i: Item) => !!i.doneAt && dayOf(i.doneAt) === today
  // a daily item that is still running counts as done when you ticked it today
  const runningDaily = (i: Item) => isDaily(i) && !isFinished(i)
  const tickedToday = (i: Item) => (runningDaily(i) ? doneOn(i, today) : i.type === 'task' ? i.status === 'done' : i.status === 'learned')

  const todayTasks = useMemo(
    () =>
      all
        .filter((i) => i.type === 'task' && inSpace(i, space) && (runningDaily(i) ? activeOn(i, today) : i.status !== 'someday' && !!i.date && i.date <= today && (i.status !== 'done' || doneToday(i))))
        .sort((a, b) => Number(tickedToday(a)) - Number(tickedToday(b)) || Number(!!b.starred) - Number(!!a.starred) || listTime(a) - listTime(b)),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [all, space, today],
  )

  const doneSet = new Set((log ?? []).map((l) => l.habitId))
  const morning = (habits ?? []).filter((h) => h.part === 'morning')
  const evening = (habits ?? []).filter((h) => h.part === 'evening')
  const mDone = morning.filter((h) => doneSet.has(h.id)).length
  const eDone = evening.filter((h) => doneSet.has(h.id)).length

  const learnToday = all.filter((i) => i.type === 'learn' && inSpace(i, space) && (runningDaily(i) ? activeOn(i, today) : i.date === today && (i.status !== 'learned' || (i.learnedAt && dayOf(i.learnedAt) === today))))
  const due = all.filter((i) => i.type === 'learn' && inSpace(i, space) && isDue(i, today))
  const revisedToday = all.filter((i) => i.type === 'learn' && inSpace(i, space) && i.lastReviewed && dayOf(i.lastReviewed) === today && i.learnedAt && dayOf(i.learnedAt) !== today)

  // ----- Build the timeline -----
  const entries: TLEntry[] = []
  const st = (done: number, total: number): TLEntry['state'] => (total > 0 && done === total ? 'done' : done > 0 ? 'part' : 'todo')
  if (morning.length) entries.push({ key: 'morning', kind: 'routine', part: 'morning', time: settings.morningTime, state: st(mDone, morning.length) })
  todayTasks.filter((t) => t.time).forEach((t) => entries.push({ key: t.id, kind: 'task', time: t.time!, item: t, state: tickedToday(t) ? 'done' : 'todo' }))
  learnToday.forEach((l) => entries.push({ key: l.id, kind: 'learn', time: l.time ?? null, item: l, state: tickedToday(l) ? 'done' : 'todo' }))
  if (due.length || revisedToday.length) {
    entries.push({ key: 'revise', kind: 'revise', time: settings.reviseTime, list: [...due, ...revisedToday], state: due.length === 0 ? 'done' : revisedToday.length ? 'part' : 'todo' })
  }
  if (evening.length) entries.push({ key: 'evening', kind: 'routine', part: 'evening', time: settings.eveningTime, state: st(eDone, evening.length) })
  // late-night times (after midnight, before your new day starts) go at the end, after Evening
  // things with no time ("any time today") go first; never mix them in with late-night times
  const sortKey = (t: string | null) => (t ? (dayHour(t) ?? 0) : -1)
  entries.sort((a, b) => sortKey(a.time) - sortKey(b.time))

  const h = dayHoursNow(now)
  const nowIndex = entries.findIndex((e) => e.time !== null && (dayHour(e.time) ?? 0) > h)
  const timeline: (TLEntry | 'now')[] = [...entries]
  timeline.splice(nowIndex === -1 ? entries.length : nowIndex, 0, 'now')

  // ----- Day progress -----
  // The bar runs from your Morning time to your Evening time (Settings → Your day).
  const { start: DAY_START, end: DAY_END } = dayTimes()
  const span = DAY_END - DAY_START
  const frac = Math.max(0, Math.min(1, (h - DAY_START) / span))
  const pctOf = (t: string) => ((Math.max(DAY_START, Math.min(DAY_END, dayHour(t) ?? DAY_START)) - DAY_START) / span) * 100
  const minsLeft = Math.max(0, Math.round((DAY_END - h) * 60))
  const leftText = h < DAY_START ? `Day starts at ${fmtHour(DAY_START)}` : minsLeft === 0 ? 'Day is done' : `${minsLeft >= 60 ? `${Math.floor(minsLeft / 60)} h ` : ''}${minsLeft % 60} m left`
  const marks = entries.filter((e) => e.time)
  const tasksDone = todayTasks.filter(tickedToday).length
  const learnTotal = learnToday.length + due.length + revisedToday.length
  const learnDone = learnToday.filter(tickedToday).length + revisedToday.length

  // ----- Idea + quote -----
  const idea = all
    .filter((i) => i.type === 'idea' && i.kind === 'idea' && inSpace(i, space) && ['seed', 'exploring', 'building'].includes(i.status ?? ''))
    .sort((a, b) => b.updatedAt - a.updatedAt)[0]
  const quote = quoteOfDay(all, today)

  const [y, m, d] = today.split('-').map(Number)
  const dateObj = new Date(y, m - 1, d)

  async function onTask(t: Item) {
    const nowDone = await toggleTask(t)
    if (nowDone) pulse(t.id)
  }

  return (
    <>
      <TopBar />

      <header className="rise" style={{ display: 'flex', alignItems: 'flex-end', flexWrap: 'wrap', gap: 12, rowGap: 10, animationDelay: '.04s' }}>
        <span className="serif num today-date" style={{ fontWeight: 500, lineHeight: 0.82, letterSpacing: '-0.02em' }}>
          {d}
        </span>
        <div className="stack" style={{ gap: 3, paddingBottom: 3 }}>
          <span className="serif" style={{ fontStyle: 'italic', fontSize: 22, lineHeight: 1 }}>
            {dateObj.toLocaleDateString(undefined, { weekday: 'long' })}
          </span>
          <span className="small muted">{dateObj.toLocaleDateString(undefined, { month: 'long', year: 'numeric' })}</span>
        </div>
        <div className="stack" style={{ marginLeft: 'auto', alignItems: 'flex-end', gap: 3, paddingBottom: 3 }}>
          <span className="label">{partOfDay(now)}{settings.name ? `, ${settings.name}` : ''}</span>
          <span className="num" style={{ fontSize: 15, fontWeight: 500, whiteSpace: 'nowrap' }}>
            {fmtClock(now)}
          </span>
        </div>
      </header>

      <div className="rise" style={{ marginTop: -8, animationDelay: '.08s' }}>
        <SpacesBar value={space} onChange={(id) => saveSettings({ activeSpace: id })} />
      </div>

      <section className="card raised rise stack" style={{ gap: 14, animationDelay: '.12s' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-end', flexWrap: 'wrap', gap: 6 }}>
          <div className="stack" style={{ gap: 4 }}>
            <span className="label">Day progress</span>
            <span className="serif num" style={{ fontSize: 30, fontWeight: 500, lineHeight: 1 }}>
              {Math.round(frac * 100)}%<span style={{ fontFamily: 'var(--sans)', fontSize: 12, fontWeight: 400, color: 'var(--muted)', whiteSpace: 'nowrap' }}> of today</span>
            </span>
          </div>
          <span className="small muted num" style={{ whiteSpace: 'nowrap' }}>
            {leftText}
          </span>
        </div>
        <div className="ruler" role="img" aria-label={`Day progress ${Math.round(frac * 100)} percent. ${tasksDone} of ${todayTasks.length} tasks done.`}>
          <span className="track" />
          <span className="fill fillin" style={{ width: `${frac * 100}%` }} />
          {marks.map((e, i) => (
            <span key={e.key} className={'mark markin' + (e.state === 'done' ? ' done' : '')} style={{ left: `${pctOf(e.time!)}%`, animationDelay: `${0.5 + i * 0.08}s` }} />
          ))}
          <span className="now" style={{ left: `${frac * 100}%` }} />
          <span className="tick" style={{ left: '0%' }}>{fmtHour(DAY_START)}</span>
          <span className="tick mid" style={{ left: '33.33%', transform: 'translateX(-50%)' }}>{fmtHour(DAY_START + span / 3)}</span>
          <span className="tick mid" style={{ left: '66.67%', transform: 'translateX(-50%)' }}>{fmtHour(DAY_START + (2 * span) / 3)}</span>
          <span className="tick" style={{ left: '100%', transform: 'translateX(-100%)' }}>{fmtHour(DAY_END)}</span>
        </div>
        <div className="grid-3" style={{ gap: 8, paddingTop: 12, borderTop: '1px solid var(--line)' }}>
          <Stat value={`${tasksDone}/${todayTasks.length}`} label="Tasks done" />
          <Stat value={`${mDone + eDone}/${morning.length + evening.length}`} label="Habits" />
          <Stat value={`${learnDone}/${learnTotal}`} label="Learning" />
        </div>
      </section>

      <section className="rise stack" style={{ animationDelay: '.16s' }}>
        <div className="section-head">
          <h2 className="h2">Today</h2>
          <span className="small muted">{todayTasks.length ? `${tasksDone} of ${todayTasks.length} done` : ''}</span>
        </div>
        {todayTasks.map((t) => (
          <TaskRow
            key={t.id}
            task={t}
            warn={!runningDaily(t) && t.date && t.date < today && t.status !== 'done' ? 'Overdue' : undefined}
            meta={(runningDaily(t) ? 'Daily · ' : '') + (t.time ? fmtTime(t.time) + ' · ' : '') + spaceName(settings, t.space)}
            onEdit={() => setEditTask(t)}
            onDone={(d) => d && pulse(t.id)}
          />
        ))}
        {!todayTasks.length && (
          <button type="button" className="btn" style={{ alignSelf: 'flex-start', marginTop: 12 }} onClick={() => openCapture({ type: 'task', lock: true })}>
            Plan a task for today
          </button>
        )}
      </section>

      <section className="rise stack" style={{ gap: 4, animationDelay: '.2s' }}>
        <div className="section-head" style={{ marginBottom: 4 }}>
          <h2 className="h2">Your day</h2>
          <span className="small muted">Timeline</span>
        </div>
        <div className="timeline">
          {timeline.map((e) =>
            e === 'now' ? (
              <div key="now" className="tl-now">
                <span className="now-label">NOW</span>
                <span className="now-dot pulse" />
                <span className="now-line" />
                <span className="now-time num">{fmtClock(now)}</span>
              </div>
            ) : (
              <div key={e.key} className="tl-row">
                <span className="tl-time">
                  {e.time ? timeParts(e.time)[0] : 'Any'}
                  {!e.time && <span className="tl-ampm">time</span>}
                  {e.time && timeParts(e.time)[1] && <span className="tl-ampm">{timeParts(e.time)[1]}</span>}
                </span>
                <span className={'tl-node ' + e.state}>{ripple === e.key && <span className="ripple" />}</span>
                <TimelineCard
                  entry={e}
                  morning={morning}
                  evening={evening}
                  doneSet={doneSet}
                  onHabit={async (id, key) => {
                    const on = await toggleHabit(id)
                    if (on) pulse(key)
                  }}
                  onTask={onTask}
                  onLearn={async (it) => {
                    if (runningDaily(it)) {
                      const on = !doneOn(it, today)
                      await updateItem(it.id, toggleDayFields(it, today))
                      if (on) {
                        pulse(it.id)
                        toast('Done for today. See you tomorrow.')
                      }
                      return
                    }
                    const rev = wantsRevision(it)
                    await updateItem(it.id, it.status === 'learned' ? { status: 'tolearn', learnedAt: undefined, nextReview: undefined, reviewStep: undefined, lastReviewed: undefined } : onLearned(rev))
                    if (it.status !== 'learned') {
                      pulse(it.id)
                      toast(rev ? 'Learned. First review tomorrow.' : 'Learned.')
                    }
                  }}
                  onRevise={async (it) => {
                    await updateItem(it.id, onRevised(it))
                    pulse('revise')
                  }}
                  openLearn={(it) => go('learn', it.id)}
                  openReviseList={() => go('learn', 'filter:revise')}
                />
              </div>
            ),
          )}
          {entries.length === 0 && <p className="empty" style={{ paddingLeft: 62 }}>Nothing on your timeline yet. Give a task a time, or plan a topic to learn today.</p>}
        </div>
      </section>

      {idea && (
        <section className="card rise stack" style={{ gap: 12, animationDelay: '.26s' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <span className="label">Idea · {spaceName(settings, idea.space)}</span>
            <span className="tiny muted">Stage {IDEA_STAGES.findIndex((s) => s.id === idea.status) + 1} of 4</span>
          </div>
          <button type="button" className="serif" style={{ fontSize: 20, fontWeight: 500, border: 0, background: 'none', padding: 0, textAlign: 'left' }} onClick={() => go('ideas', idea.id)}>
            {idea.title}
          </button>
          <StageBar status={idea.status} />
          <button
            type="button"
            className="btn"
            style={{ alignSelf: 'flex-start' }}
            onClick={() => {
              const i = IDEA_STAGES.findIndex((s) => s.id === idea.status)
              const next = IDEA_STAGES[Math.min(i + 1, 3)].id
              updateItem(idea.id, { status: next, stageAt: Date.now() })
              toast(`Moved to ${IDEA_STAGES[Math.min(i + 1, 3)].label}`)
            }}
          >
            Move to next stage
          </button>
        </section>
      )}

      <section className="rise stack" style={{ padding: '22px 8px', borderTop: '1px solid var(--line)', borderBottom: '1px solid var(--line)', alignItems: 'center', gap: 8, textAlign: 'center', animationDelay: '.3s' }}>
        <span className="label">Quote of the day</span>
        {quote ? (
          <>
            <span className="serif" style={{ fontStyle: 'italic', fontSize: 23, lineHeight: 1.3 }}>
              “{quote.title}”
            </span>
            {quote.author && <span className="small muted">{quote.author}</span>}
          </>
        ) : (
          <button type="button" className="btn" onClick={() => openCapture({ type: 'quote', lock: true })}>
            Save your first quote
          </button>
        )}
      </section>

      {editTask && <TaskSheet item={editTask} onClose={() => setEditTask(null)} />}
    </>
  )
}

function Stat({ value, label }: { value: string; label: string }) {
  return (
    <div className="stack" style={{ gap: 2 }}>
      <span className="serif num" style={{ fontSize: 21, fontWeight: 500 }}>
        {value}
      </span>
      <span className="tiny muted">{label}</span>
    </div>
  )
}

export function StageBar({ status }: { status?: string }) {
  const idx = IDEA_STAGES.findIndex((s) => s.id === status)
  return (
    <div className="stages">
      {IDEA_STAGES.map((s, i) => (
        <div key={s.id} className="stack" style={{ gap: 6 }}>
          <span className={'stage-seg' + (i <= idx ? ' on' : '')} style={{ transitionDelay: `${i * 0.06}s` }} />
          <span className={'tiny stage-name' + (i === idx ? ' cur' : '')} style={{ color: i === idx ? 'var(--ink)' : 'var(--muted)', fontWeight: i === idx ? 600 : 400 }}>
            {s.label}
          </span>
        </div>
      ))}
    </div>
  )
}

function TimelineCard(props: {
  entry: TLEntry
  morning: { id: string; name: string }[]
  evening: { id: string; name: string }[]
  doneSet: Set<string>
  onHabit: (id: string, key: string) => void
  onTask: (t: Item) => void
  onLearn: (t: Item) => void
  onRevise: (t: Item) => void
  openLearn: (t: Item) => void
  openReviseList: () => void
}) {
  const { entry: e } = props
  const today = todayStr()
  if (e.kind === 'routine') {
    const list = e.part === 'morning' ? props.morning : props.evening
    const done = list.filter((h) => props.doneSet.has(h.id)).length
    return (
      <div className="card stack" style={{ padding: '12px 14px', gap: 8, borderRadius: 12 }}>
        <div className="row-flex" style={{ justifyContent: 'space-between' }}>
          <span className="label">{e.part === 'morning' ? 'Morning routine' : 'Evening routine'}</span>
          <span className="tiny muted">
            {done} of {list.length}
          </span>
        </div>
        <span className="h3" style={{ fontSize: 17 }}>
          {e.part === 'morning' ? 'Start the day' : 'Wind down'}
        </span>
        <div className="row-flex wrap" style={{ gap: 6 }}>
          {list.map((hb) => {
            const on = props.doneSet.has(hb.id)
            return (
              <button key={hb.id} type="button" aria-pressed={on} className={'chip' + (on ? ' on' : '')} onClick={() => props.onHabit(hb.id, e.key)}>
                {on && (
                  <svg width="11" height="11" viewBox="0 0 14 14" aria-hidden="true">
                    <path className="draw" d="M2.5 7.5 L5.8 10.5 L11.5 3.8" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
                  </svg>
                )}
                {hb.name}
              </button>
            )
          })}
        </div>
      </div>
    )
  }
  if (e.kind === 'task' && e.item) {
    const t = e.item
    const daily = isDaily(t) && !isFinished(t)
    const done = daily ? doneOn(t, today) : t.status === 'done'
    return (
      <div className="card stack" style={{ padding: '12px 14px', gap: 6, borderRadius: 12 }}>
        <div className="row-flex" style={{ justifyContent: 'space-between' }}>
          <span className="label">{daily ? 'Task · daily' : 'Task'}</span>
          <span className="tiny muted">{done ? (daily ? 'Done today' : 'Done') : daily ? 'Every day' : 'Planned'}</span>
        </div>
        <button type="button" className="row-btn" style={{ minHeight: 44 }} onClick={() => props.onTask(t)}>
          <Check on={done} />
          <span className={done ? 'done-text' : ''} style={{ fontSize: 15 }}>
            {t.title}
          </span>
        </button>
      </div>
    )
  }
  if (e.kind === 'learn' && e.item) {
    const l = e.item
    const daily = isDaily(l) && !isFinished(l)
    const learned = daily ? doneOn(l, today) : l.status === 'learned'
    return (
      <div className="card stack" style={{ padding: '12px 14px', gap: 8, borderRadius: 12 }}>
        <div className="row-flex" style={{ justifyContent: 'space-between' }}>
          <span className="label">{daily ? 'Learn · daily' : 'Learn'}</span>
          <span className="tiny muted">{l.minutes ? `${l.minutes} min` : ''}</span>
        </div>
        <button type="button" className="h3" style={{ fontSize: 17, border: 0, background: 'none', padding: 0, textAlign: 'left' }} onClick={() => props.openLearn(l)}>
          {l.title}
        </button>
        <button type="button" className={'btn' + (learned ? ' dark' : '')} style={{ alignSelf: 'flex-start' }} onClick={() => props.onLearn(l)}>
          {learned && (
            <svg width="11" height="11" viewBox="0 0 14 14" aria-hidden="true">
              <path className="draw" d="M2.5 7.5 L5.8 10.5 L11.5 3.8" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
          )}
          {daily ? (learned ? 'Done today' : 'Mark done today') : learned ? 'Learned' : 'Mark as learned'}
        </button>
      </div>
    )
  }
  // revise: topics still due come first; only 4 fit, the rest are one tap away
  const list = [...(e.list ?? [])].sort((a, b) => Number(isDue(b, today)) - Number(isDue(a, today)))
  const hidden = list.length - 4
  return (
    <div className="card stack" style={{ padding: '12px 14px', gap: 4, borderRadius: 12 }}>
      <div className="row-flex" style={{ justifyContent: 'space-between' }}>
        <span className="label" style={{ color: 'var(--accent)' }}>
          Revise
        </span>
        <span className="tiny muted">Faded = you may be forgetting</span>
      </div>
      {list.slice(0, 4).map((it) => {
        const dueNow = isDue(it, today)
        return (
          <div key={it.id} className="row-flex" style={{ minHeight: 44 }}>
            <button
              type="button"
              className={'h3 grow' + (dueNow ? '' : ' reink')}
              style={{ fontSize: 17, border: 0, background: 'none', padding: 0, textAlign: 'left', opacity: dueNow ? Math.max(0.35, memoryStrength(it)) : 1 }}
              onClick={() => props.openLearn(it)}
            >
              {it.title}
            </button>
            {dueNow ? (
              <button type="button" className="btn accent" onClick={() => props.onRevise(it)}>
                Revise
              </button>
            ) : (
              <span className="tiny muted">Revised</span>
            )}
          </div>
        )
      })}
      {hidden > 0 && (
        <button type="button" className="link-btn" style={{ alignSelf: 'flex-start', margin: '2px 0 -4px' }} onClick={props.openReviseList}>
          + {hidden} more to revise
        </button>
      )}
    </div>
  )
}
