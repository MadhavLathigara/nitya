// Small date helpers. Dates are stored as local YYYY-MM-DD strings.

// ----- Your day (Morning and Evening times from Settings) -----
// If your Evening time is after midnight (e.g. 1:00 am), your day does not end at
// midnight. The new day then starts halfway between Evening and Morning
// (1:00 am and 7:00 am -> 4:00 am). Until then, "today" is still yesterday's date.
let dayStartH = 7 // Morning
let dayEndH = 22 // Evening (can be more than 24, e.g. 25 = 1:00 am next night)
let rolloverH = 0 // when the date changes (0 = midnight)

export function setDayTimes(morning?: string, evening?: string) {
  const m = parseTime(morning) ?? 7
  let e = parseTime(evening) ?? 22
  if (e <= m) e += 24
  dayStartH = m
  dayEndH = e
  rolloverH = e > 24 ? (e - 24 + m) / 2 : 0
}

export function dayTimes() {
  return { start: dayStartH, end: dayEndH, rollover: rolloverH }
}

// A clock time placed on your day: times before the new-day point count as late night (24+).
export function dayHour(t?: string | null): number | null {
  const h = parseTime(t ?? undefined)
  if (h === null) return null
  return h < rolloverH ? h + 24 : h
}

// Now, on the same scale as dayHour.
export function dayHoursNow(d = new Date()): number {
  const h = d.getHours() + d.getMinutes() / 60
  return h < rolloverH ? h + 24 : h
}

// The day a moment belongs to (e.g. a task ticked at 12:30 am still counts for the day before
// when your evening is after midnight).
export function dayOf(ts: number): string {
  return todayStr(new Date(ts - rolloverH * 3600000))
}

// ----- 12-hour or 24-hour times (Settings → Your day → Time format) -----
let use24 = false
export function setTimeFormat(f?: string) {
  use24 = f === '24'
}

// 12-hour: "7 am", "7:30 pm", "Noon", "Midnight". 24-hour: "7:00", "19:30", "12:00", "0:00".
export function fmtHour(h: number): string {
  const x = ((Math.round(h * 4) / 4) % 24 + 24) % 24
  const hh = Math.floor(x)
  const mm = Math.round((x - hh) * 60)
  if (use24) return `${hh}:${String(mm).padStart(2, '0')}`
  if (mm === 0 && hh === 12) return 'Noon'
  if (mm === 0 && hh === 0) return 'Midnight'
  const h12 = hh % 12 === 0 ? 12 : hh % 12
  return `${h12}${mm ? ':' + String(mm).padStart(2, '0') : ''} ${hh < 12 ? 'am' : 'pm'}`
}

// Today's date. With no argument this is YOUR day (see above); with a date it is that date.
export function todayStr(d?: Date): string {
  if (!d) d = new Date(Date.now() - rolloverH * 3600000)
  const y = d.getFullYear()
  const m = String(d.getMonth() + 1).padStart(2, '0')
  const day = String(d.getDate()).padStart(2, '0')
  return `${y}-${m}-${day}`
}

export function addDays(dateStr: string, days: number): string {
  const [y, m, d] = dateStr.split('-').map(Number)
  const dt = new Date(y, m - 1, d)
  dt.setDate(dt.getDate() + days)
  return todayStr(dt)
}

export function daysBetween(a: string, b: string): number {
  const [y1, m1, d1] = a.split('-').map(Number)
  const [y2, m2, d2] = b.split('-').map(Number)
  const t1 = Date.UTC(y1, m1 - 1, d1)
  const t2 = Date.UTC(y2, m2 - 1, d2)
  return Math.round((t2 - t1) / 86400000)
}

export function parseTime(t?: string): number | null {
  if (!t) return null
  const [h, m] = t.split(':').map(Number)
  if (Number.isNaN(h) || h < 0 || h > 23) return null
  return h + (m || 0) / 60
}

export function hoursNow(d = new Date()): number {
  return d.getHours() + d.getMinutes() / 60
}

// Split a time into the number part and am/pm ("7:30" + "pm", or "19:30" + "" in 24-hour).
export function timeParts(t?: string): [string, string] {
  const h = parseTime(t)
  if (h === null) return ['', '']
  const hh = Math.floor(h)
  const mm = Math.round((h - hh) * 60)
  if (use24) return [`${hh}:${String(mm).padStart(2, '0')}`, '']
  const h12 = hh % 12 === 0 ? 12 : hh % 12
  return [`${h12}:${String(mm).padStart(2, '0')}`, hh < 12 ? 'am' : 'pm']
}

// "7:30 pm" (12-hour) or "19:30" (24-hour)
export function fmtTime(t?: string): string {
  const [n, ap] = timeParts(t)
  return ap ? `${n} ${ap}` : n
}

export function fmtClock(d = new Date()): string {
  return fmtTime(`${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`)
}

export function partOfDay(d = new Date()): string {
  const h = d.getHours()
  if (h < 5) return 'Night'
  if (h < 12) return 'Morning'
  if (h < 17) return 'Afternoon'
  if (h < 21) return 'Evening'
  return 'Night'
}

export function fmtDay(dateStr: string): string {
  const today = todayStr()
  const diff = daysBetween(today, dateStr)
  if (diff === 0) return 'Today'
  if (diff === 1) return 'Tomorrow'
  if (diff === -1) return 'Yesterday'
  const [y, m, d] = dateStr.split('-').map(Number)
  // show the year when it is not this year (a 2027 target must not look like this year)
  const sameYear = y === Number(today.slice(0, 4))
  return new Date(y, m - 1, d).toLocaleDateString(undefined, sameYear ? { day: 'numeric', month: 'short' } : { day: 'numeric', month: 'short', year: 'numeric' })
}

export function fmtAgo(ts: number): string {
  const diff = daysBetween(dayOf(ts), todayStr())
  if (diff <= 0) return 'today'
  if (diff === 1) return 'yesterday'
  return `${diff} days ago`
}

export function startOfWeek(dateStr = todayStr()): string {
  const [y, m, d] = dateStr.split('-').map(Number)
  const dt = new Date(y, m - 1, d)
  const dow = (dt.getDay() + 6) % 7 // Monday = 0
  dt.setDate(dt.getDate() - dow)
  return todayStr(dt)
}
