import type { DateRange, RangePreset } from '../types'

const DAY_MS = 86_400_000

function pad(value: number): string {
  return String(value).padStart(2, '0')
}

export function localDate(date: Date): string {
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`
}

export function startOfDay(date: Date): Date {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate())
}

function atTime(date: Date, hour: number, minute: number, second: number): Date {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate(), hour, minute, second)
}

function isoWithOffset(date: Date, endOfDay: boolean): string {
  const value = atTime(date, endOfDay ? 23 : 0, endOfDay ? 59 : 0, endOfDay ? 59 : 0)
  const offset = -value.getTimezoneOffset()
  const sign = offset >= 0 ? '+' : '-'
  const hours = pad(Math.floor(Math.abs(offset) / 60))
  const minutes = pad(Math.abs(offset) % 60)
  return `${localDate(value)}T${pad(value.getHours())}:${pad(value.getMinutes())}:${pad(value.getSeconds())}${sign}${hours}:${minutes}`
}

export function resolveRange(preset: RangePreset, customSince: string, customUntil: string, now = new Date()): DateRange {
  if (preset === 'custom') {
    const since = customSince ? new Date(`${customSince}T00:00:00`) : startOfDay(now)
    const until = customUntil ? new Date(`${customUntil}T00:00:00`) : startOfDay(now)
    return { since: isoWithOffset(since, false), until: isoWithOffset(until, true) }
  }
  const today = startOfDay(now)
  const mondayOffset = (today.getDay() + 6) % 7
  const thisMonday = new Date(today.getTime() - mondayOffset * DAY_MS)
  if (preset === 'this-week') {
    return { since: isoWithOffset(thisMonday, false), until: isoWithOffset(today, true) }
  }
  if (preset === 'last-week') {
    const previousMonday = new Date(thisMonday.getTime() - 7 * DAY_MS)
    const previousSunday = new Date(thisMonday.getTime() - DAY_MS)
    return { since: isoWithOffset(previousMonday, false), until: isoWithOffset(previousSunday, true) }
  }
  return { since: isoWithOffset(new Date(today.getTime() - 6 * DAY_MS), false), until: isoWithOffset(today, true) }
}

export function resolveDayRange(dateText: string, now = new Date()): DateRange {
  const parsed = dateText ? new Date(`${dateText}T00:00:00`) : startOfDay(now)
  const day = Number.isNaN(parsed.getTime()) ? startOfDay(now) : parsed
  return { since: isoWithOffset(day, false), until: isoWithOffset(day, true) }
}

export function rangeDates(range: DateRange): Date[] {
  const start = new Date(range.since)
  const end = new Date(range.until)
  const days: Date[] = []
  for (let cursor = startOfDay(start); cursor <= end && days.length < 14; cursor = new Date(cursor.getTime() + DAY_MS)) {
    days.push(cursor)
  }
  return days
}

export function rangeLabel(range: DateRange): string {
  const since = new Date(range.since)
  const until = new Date(range.until)
  return `${since.getMonth() + 1}月${since.getDate()}日 – ${until.getMonth() + 1}月${until.getDate()}日`
}

export function isoWeek(dateText: string): number {
  const date = new Date(dateText)
  const value = new Date(Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()))
  const day = value.getUTCDay() || 7
  value.setUTCDate(value.getUTCDate() + 4 - day)
  const yearStart = new Date(Date.UTC(value.getUTCFullYear(), 0, 1))
  return Math.ceil(((value.getTime() - yearStart.getTime()) / DAY_MS + 1) / 7)
}

export function dayKey(iso: string): string {
  const date = new Date(iso)
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`
}

export function dayLabel(key: string): string {
  const date = new Date(`${key}T00:00:00`)
  const names = ['日', '一', '二', '三', '四', '五', '六']
  return `${date.getMonth() + 1}/${date.getDate()} 周${names[date.getDay()]}`
}

export function fullDayLabel(key: string): string {
  if (!key) return ''
  const date = new Date(`${key}T00:00:00`)
  if (Number.isNaN(date.getTime())) return key
  const names = ['日', '一', '二', '三', '四', '五', '六']
  return `${date.getFullYear()}年${date.getMonth() + 1}月${date.getDate()}日 周${names[date.getDay()]}`
}

export function timeLabel(iso: string): string {
  const date = new Date(iso)
  return `${pad(date.getHours())}:${pad(date.getMinutes())}`
}

export function shortRange(range: DateRange): string {
  const since = new Date(range.since)
  const until = new Date(range.until)
  return `${localDate(since)} → ${localDate(until)}`
}
