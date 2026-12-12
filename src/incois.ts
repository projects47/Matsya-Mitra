import type { Harbour } from './harbours'

export const incoisAdvisoryUrl = 'https://incois.gov.in/site/services/hwa.jsp'
const feedUrl = 'https://sarat.incois.gov.in/incoismobileappdata/rest/incois/hwassalatestdata'

type Advisory = {
  district: string
  state: string
  title: string
  message: string
  issued: string
  startsAt: number | null
  endsAt: number | null
}

const categories = [
  { date: 'LatestHWADate', data: 'HWAJson' },
  { date: 'LatestSSADate', data: 'SSAJson' },
] as const

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function parseWindow(message: string): Pick<Advisory, 'startsAt' | 'endsAt'> {
  const dates = [...message.matchAll(/(?:(\d{1,2}):(\d{2})\s*(?:hours?\s*)?(?:on\s*)?)?\b(\d{2})-(\d{2})-(\d{4})\b/gi)]
  if (dates.length !== 2) return { startsAt: null, endsAt: null }

  const timestamps = dates.map(([, hour, minute, day, month, year], index) => {
    const date = `${year}-${month}-${day}`
    const calendar = new Date(`${date}T00:00:00Z`)
    if (!Number.isFinite(calendar.getTime()) || calendar.toISOString().slice(0, 10) !== date) return NaN
    const time = hour && minute ? `${hour.padStart(2, '0')}:${minute}` : index === 0 ? '00:00' : '23:59'
    return Date.parse(`${date}T${time}:00+05:30`)
  })
  const [startsAt, endsAt] = timestamps
  return Number.isFinite(startsAt) && Number.isFinite(endsAt) && startsAt <= endsAt
    ? { startsAt: dates.every((date) => date[1]) ? startsAt : null, endsAt }
    : { startsAt: null, endsAt: null }
}

export function parseIncoisFeed(payload: unknown): Advisory[] {
  if (!isRecord(payload)) throw new Error('Invalid INCOIS response')
  return categories.flatMap(({ date, data }) => {
    if (payload[date] === 'None') return []
    const issueDate = payload[date]
    const encoded = payload[data]
    if (typeof issueDate !== 'string' || !/^\d{8}$/.test(issueDate) || typeof encoded !== 'string') {
      throw new Error('Missing INCOIS advisory data')
    }
    const rows: unknown = JSON.parse(encoded)
    if (!Array.isArray(rows)) throw new Error('Invalid INCOIS advisory data')
    return rows.map((row: unknown) => {
      if (!isRecord(row)) throw new Error('Invalid INCOIS advisory')
      const { District: district, STATE: state, Alert: title, Message: message, 'Issue Date': issued } = row
      if (typeof district !== 'string' || !district.trim() || typeof state !== 'string' || !state.trim()
        || typeof title !== 'string' || !title.trim() || typeof message !== 'string' || !message.trim()) {
        throw new Error('Invalid INCOIS advisory fields')
      }
      return { district, state, title, message, issued: typeof issued === 'string' ? issued : '', ...parseWindow(message) }
    })
  })
}

const normalizeArea = (value: string) => value.trim().toUpperCase().replace(/\s+/g, ' ')

export function advisoriesForHarbour(advisories: Advisory[], harbour: Harbour, now: number) {
  return advisories.filter((advisory) => (
    normalizeArea(advisory.state) === normalizeArea(harbour.state)
    && advisory.district.split(',').some((district) => normalizeArea(district) === normalizeArea(harbour.district))
    && (advisory.endsAt === null || advisory.endsAt >= now)
  ))
}

export async function fetchIncoisAdvisories(signal: AbortSignal) {
  const response = await fetch(feedUrl, { signal, cache: 'no-store' })
  if (!response.ok) throw new Error(`INCOIS request failed (${response.status})`)
  return parseIncoisFeed(await response.json())
}
