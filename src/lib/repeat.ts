// Daily tasks and learn topics.
// A daily item uses `date` as its start day, `time` as the time each day, and `repeatUntil`
// as its last day. Each day you tick it, that day is saved in `doneDays`.
// It stops showing when the last day has passed, or when you finish it
// (task marked done / topic marked learned).
import { daysBetween, fmtDay, fmtHour, parseTime, todayStr } from './dates'
import type { Item } from './types'

export function isDaily(i: Item | null | undefined): boolean {
  return !!i && i.repeat === 'daily' && (i.type === 'task' || i.type === 'learn')
}

export function isFinished(i: Item): boolean {
  return i.type === 'task' ? i.status === 'done' : i.status === 'learned'
}

// Shows on Today on this day?
export function activeOn(i: Item, day = todayStr()): boolean {
  return isDaily(i) && !isFinished(i) && !!i.date && i.date <= day && (!i.repeatUntil || day <= i.repeatUntil)
}

export function hasEnded(i: Item, day = todayStr()): boolean {
  return isDaily(i) && !!i.repeatUntil && i.repeatUntil < day
}

export function doneOn(i: Item, day = todayStr()): boolean {
  return !!i.doneDays?.includes(day)
}

// Tick / untick one day. Returns the fields to save.
export function toggleDayFields(i: Item, day = todayStr()): Partial<Item> {
  const days = new Set(i.doneDays ?? [])
  if (days.has(day)) days.delete(day)
  else days.add(day)
  const out: Partial<Item> = { doneDays: [...days].sort() }
  // first tick on a topic you have not started: it is now "learning"
  if (i.type === 'learn' && days.has(day) && (i.status ?? 'tolearn') === 'tolearn') out.status = 'learning'
  return out
}

// Days ticked inside the start…end range.
export function daysDone(i: Item): number {
  return (i.doneDays ?? []).filter((d) => (!i.date || d >= i.date) && (!i.repeatUntil || d <= i.repeatUntil)).length
}

// All days from start to end (null when there is no end day).
export function totalDays(i: Item): number | null {
  if (!i.date || !i.repeatUntil) return null
  return Math.max(1, daysBetween(i.date, i.repeatUntil) + 1)
}

// How much of a goal this item fills: 0…1.
// Normal item: 1 when done / learned. Daily item: days ticked ÷ all its days
// (or 1 when you finish it). A daily item with no end day counts only when finished.
export function goalShare(i: Item): number {
  if (isFinished(i)) return 1
  if (!isDaily(i)) return 0
  const total = totalDays(i)
  return total ? Math.min(1, daysDone(i) / total) : 0
}

// "Daily · 7:00 pm · until 31 Mar · 12 of 115 days"
export function repeatText(i: Item): string {
  const total = totalDays(i)
  const today = todayStr()
  const parts = ['Daily']
  const h = parseTime(i.time)
  if (h !== null) parts.push(fmtHour(h))
  if (i.date && i.date > today) parts.push('starts ' + fmtDay(i.date))
  if (hasEnded(i, today)) parts.push('ended ' + fmtDay(i.repeatUntil!))
  else if (i.repeatUntil) parts.push('until ' + fmtDay(i.repeatUntil))
  parts.push(total ? `${daysDone(i)} of ${total} days` : `${daysDone(i)} day${daysDone(i) === 1 ? '' : 's'} done`)
  return parts.join(' · ')
}

// Days in a date range that a daily item was ticked (for the Done log and Weekly review).
export function doneDaysBetween(i: Item, from: string, to = todayStr()): string[] {
  return (i.doneDays ?? []).filter((d) => d >= from && d <= to)
}

