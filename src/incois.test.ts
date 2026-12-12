import { describe, expect, it } from 'vitest'
import { defaultHarbour, findNearestHarbour } from './harbours'
import { advisoriesForHarbour, parseIncoisFeed } from './incois'

const watch = {
  District: 'UTTARA KANNADA', STATE: 'KARNATAKA', Alert: 'SWELL SURGE WATCH', 'Issue Date': '10-12-2026',
  Message: 'Forecast during 17:30 hours on 10-12-2026 to 23:30 hours on 11-12-2026.',
}

const payloadFor = (...rows: typeof watch[]) => ({ LatestHWADate: 'None', LatestSSADate: '20261210', SSAJson: JSON.stringify(rows) })

describe('nearest mapped harbour', () => {
  it.each([
    [14.81, 74.13, 'karwar'],
    [13.36, 74.72, 'malpe'],
    [15.60, 73.74, 'chapora'],
    [20.3, 86.7, 'paradip'],
  ])('matches coordinates %s, %s to %s', (latitude, longitude, id) => {
    const result = findNearestHarbour({ latitude, longitude })
    expect(result.harbour.id).toBe(id)
    expect(result.distanceKm).toBeLessThan(3)
  })
})

describe('INCOIS advisories', () => {
  it('matches state and district and interprets published time windows as IST', () => {
    const advisories = parseIncoisFeed(payloadFor(watch, { ...watch, District: 'UDUPI' }, { ...watch, STATE: 'GOA' }))
    expect(advisoriesForHarbour(advisories, defaultHarbour, Date.parse('2026-12-11T17:59:00Z'))).toMatchObject([
      { title: watch.Alert, startsAt: Date.parse('2026-12-10T12:00:00Z'), endsAt: Date.parse('2026-12-11T18:00:00Z') },
    ])
    expect(advisoriesForHarbour(advisories, defaultHarbour, Date.parse('2026-12-11T18:01:00Z'))).toEqual([])
  })

  it('keeps a published notice visible when the validity window cannot be interpreted', () => {
    const advisories = parseIncoisFeed(payloadFor({ ...watch, Message: 'Check for updates.' }))
    expect(advisoriesForHarbour(advisories, defaultHarbour, Date.now())[0]).toMatchObject({ startsAt: null, endsAt: null })
  })

  it('does not claim that a date-only notice is in effect', () => {
    const advisories = parseIncoisFeed(payloadFor({ ...watch, Message: 'Forecast during 10-12-2026 to 11-12-2026.' }))
    expect(advisoriesForHarbour(advisories, defaultHarbour, Date.parse('2026-12-11T17:00:00Z'))[0]).toMatchObject({ startsAt: null })
    expect(advisoriesForHarbour(advisories, defaultHarbour, Date.parse('2026-12-11T18:30:00Z'))).toEqual([])
  })

  it('distinguishes an explicit empty feed from malformed data', () => {
    expect(parseIncoisFeed({ LatestHWADate: 'None', LatestSSADate: 'None' })).toEqual([])
    expect(() => parseIncoisFeed({ LatestHWADate: 'None' })).toThrow()
    expect(() => parseIncoisFeed({ ...payloadFor(watch), SSAJson: '[{}]' })).toThrow()
  })
})
