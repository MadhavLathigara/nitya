import { useState } from 'react'
import { deleteItem, updateItem, useItems } from '../lib/actions'
import { downloadICS } from '../lib/calendar'
import { todayStr } from '../lib/dates'
import { isFinished, repeatText } from '../lib/repeat'
import type { Item } from '../lib/types'
import { RepeatFields } from './RepeatFields'
import { confirmDelete, DateTimeInput, Icon, Sheet, SpaceSelect, StarButton, useApp } from './ui'

export function TaskSheet({ item, onClose }: { item: Item; onClose: () => void }) {
  const { toast } = useApp()
  const goals = useItems('goal')
  const [title, setTitle] = useState(item.title)
  const [body, setBody] = useState(item.body ?? '')
  const [space, setSpace] = useState(item.space)
  const [date, setDate] = useState(item.date ?? '')
  const [time, setTime] = useState(item.time ?? '')
  const [someday, setSomeday] = useState(item.status === 'someday')
  const [goal, setGoal] = useState(item.parentId ?? '')
  const [starred, setStarred] = useState(!!item.starred)
  const [repeat, setRepeat] = useState(item.repeat === 'daily')
  const [until, setUntil] = useState(item.repeatUntil ?? '')
  const goalDate = (id: string) => (goals ?? []).find((g) => g.id === id)?.date
  const daily = repeat && !someday

  function toggleRepeat() {
    if (!repeat) {
      if (!date) setDate(todayStr())
      if (!until && goalDate(goal)) setUntil(goalDate(goal)!)
      setSomeday(false)
    }
    setRepeat(!repeat)
  }

  async function save(extra: Partial<Item> = {}) {
    let end = daily ? until : ''
    const start = daily ? date || todayStr() : date
    if (end && end < start) {
      end = start
      toast('The last day was before the start day, so it is now the start day')
    }
    await updateItem(item.id, {
      title: title.trim() || item.title,
      body: body.trim() || undefined,
      space,
      date: someday ? undefined : start || undefined,
      time: someday ? undefined : time || undefined,
      status: item.status === 'done' ? 'done' : someday ? 'someday' : 'todo',
      parentId: goal || undefined,
      starred,
      repeat: daily ? 'daily' : undefined,
      repeatUntil: end || undefined,
      ...extra,
    })
    onClose()
  }

  return (
    <Sheet title="Task" onClose={() => save()}>
      <div className="row-flex">
        <input className="input grow" aria-label="Task title" value={title} onChange={(e) => setTitle(e.target.value)} style={{ fontSize: 17 }} />
        <StarButton on={starred} onToggle={() => setStarred(!starred)} label={title} />
      </div>
      <label className="field">
        <span>Notes</span>
        <textarea className="textarea" rows={3} value={body} onChange={(e) => setBody(e.target.value)} />
      </label>
      {!repeat && (
        <button type="button" className={'chip' + (someday ? ' on' : '')} aria-pressed={someday} style={{ alignSelf: 'flex-start' }} onClick={() => setSomeday(!someday)}>
          Someday (no date)
        </button>
      )}
      {!someday && (
        <div className="grid-2">
          <label className="field">
            <span>{daily ? 'Start day' : 'Day'}</span>
            <DateTimeInput type="date" value={date} onChange={setDate} />
          </label>
          <label className="field">
            <span>{daily ? 'Time each day' : 'Time (shows on timeline)'}</span>
            <DateTimeInput type="time" value={time} onChange={setTime} />
          </label>
        </div>
      )}
      {!someday && <RepeatFields on={repeat} onToggle={toggleRepeat} start={date} until={until} setUntil={setUntil} goalDate={goalDate(goal)} what="task" />}
      {item.repeat === 'daily' && (
        <div className="card row-flex wrap" style={{ padding: 12, justifyContent: 'space-between', gap: 8 }}>
          <span className="small">{isFinished(item) ? 'Finished. It no longer shows on Today.' : repeatText(item)}</span>
          {isFinished(item) ? (
            <button type="button" className="btn" onClick={() => save({ status: 'todo', doneAt: undefined })}>
              Start again
            </button>
          ) : (
            <button type="button" className="btn" onClick={async () => { await save({ status: 'done', doneAt: Date.now() }); toast('Finished. It stops showing on Today.') }}>
              Finished, stop it
            </button>
          )}
        </div>
      )}
      <SpaceSelect value={space} onChange={setSpace} />
      <label className="field">
        <span>Part of a goal</span>
        <select
          className="select"
          value={goal}
          onChange={(e) => {
            // a daily task that ended with the old goal now ends with the new goal
            if (repeat && (!until || until === goalDate(goal)) && goalDate(e.target.value)) setUntil(goalDate(e.target.value)!)
            setGoal(e.target.value)
          }}
        >
          <option value="">No goal</option>
          {(goals ?? []).map((g) => (
            <option key={g.id} value={g.id}>
              {g.title}
            </option>
          ))}
        </select>
      </label>
      <div className="row-flex wrap" style={{ gap: 8 }}>
        <button type="button" className="btn dark" onClick={() => save()}>
          Save
        </button>
        {!someday && date && (
          <button type="button" className="btn" onClick={() => downloadICS([{ ...item, title, date, time: time || undefined, repeat: daily ? 'daily' : undefined, repeatUntil: daily ? until || undefined : undefined }], 'nitya-task')}>
            <Icon name="download" size={16} /> Add to calendar
          </button>
        )}
        <button
          type="button"
          className="btn danger"
          onClick={async () => {
            if (!(await confirmDelete('this task'))) return
            await deleteItem(item.id)
            toast('Task deleted')
            onClose()
          }}
        >
          <Icon name="trash" size={16} /> Delete
        </button>
      </div>
    </Sheet>
  )
}
