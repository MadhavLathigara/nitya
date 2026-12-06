import { fmtDay } from '../lib/dates'
import { DateTimeInput } from './ui'

// "Repeat daily" switch + "Until" day, used in the Task and Learn pop-ups.
export function RepeatFields(props: {
  on: boolean
  onToggle: () => void
  start: string
  until: string
  setUntil: (v: string) => void
  goalDate?: string
  what: 'task' | 'topic'
}) {
  const { on, start, until, goalDate } = props
  const bad = on && !!until && !!start && until < start
  return (
    <div className="stack" style={{ gap: 6 }}>
      <button type="button" aria-pressed={on} className={'chip small' + (on ? ' on' : '')} style={{ alignSelf: 'flex-start' }} onClick={props.onToggle}>
        {on ? 'Repeat daily: on' : 'Repeat daily: off'}
      </button>
      {on ? (
        <>
          <span className="tiny muted">
            Shows on Today every day from the start day{until ? ' to the end day' : ''}, at its time. Tick it each day you do it.
          </span>
          <label className="field">
            <span>Until (last day)</span>
            <DateTimeInput type="date" value={until} onChange={props.setUntil} />
          </label>
          <span className="tiny muted">
            {goalDate ? `Goal ends ${fmtDay(goalDate)}. ` : ''}
            {goalDate && until !== goalDate && (
              <button type="button" className="link-btn" onClick={() => props.setUntil(goalDate)}>
                Use goal's date
              </button>
            )}
            {!until && ' No end day: it repeats until you finish it.'}
          </span>
          {bad && <span className="tiny" style={{ color: 'var(--accent)', fontWeight: 600 }}>The last day is before the start day.</span>}
        </>
      ) : (
        <span className="tiny muted">Turn on for things you do every day, like learning a language for 30 minutes.</span>
      )}
    </div>
  )
}
