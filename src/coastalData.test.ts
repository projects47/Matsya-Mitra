import { afterEach, describe, expect, it, vi } from 'vitest'
import { fetchCoastalConditions } from './coastalData'
import { defaultHarbour } from './harbours'

const jsonResponse = (data: unknown) => ({ ok: true, json: async () => data })

describe('coastal data feed', () => {
  afterEach(() => vi.unstubAllGlobals())

  it('reads current weather and marine model values', async () => {
    vi.stubGlobal('fetch', vi.fn()
      .mockResolvedValueOnce(jsonResponse({ current: { time: '2026-10-12T19:00', temperature_2m: 30, wind_speed_10m: 10.7, wind_direction_10m: 344 } }))
      .mockResolvedValueOnce(jsonResponse({ current: { time: '2026-10-12T19:00', wave_height: 0.72, wave_direction: 199, sea_level_height_msl: -0.25 } })))

    const coordinates = { latitude: 13.35, longitude: 74.70 }
    const signal = new AbortController().signal
    const conditions = await fetchCoastalConditions(coordinates, signal)
    expect(fetch).toHaveBeenNthCalledWith(1, expect.stringContaining('latitude=13.35&longitude=74.7'), { signal })
    expect(fetch).toHaveBeenNthCalledWith(2, expect.stringContaining('latitude=13.35&longitude=74.7'), { signal })

    expect(conditions).toMatchObject({
      weatherAvailable: true,
      marineAvailable: true,
      temperature: 30,
      windSpeed: 10.7,
      waveHeight: 0.72,
      seaLevelHeight: -0.25,
    })
  })

  it('retains weather data when the marine feed is unavailable', async () => {
    vi.stubGlobal('fetch', vi.fn()
      .mockResolvedValueOnce(jsonResponse({ current: { time: '2026-10-12T19:00', temperature_2m: 30, wind_speed_10m: 10.7, wind_direction_10m: 344 } }))
      .mockRejectedValueOnce(new Error('Marine feed unavailable')))

    const conditions = await fetchCoastalConditions(defaultHarbour, new AbortController().signal)

    expect(conditions.weatherAvailable).toBe(true)
    expect(conditions.marineAvailable).toBe(false)
    expect(conditions.temperature).toBe(30)
    expect(conditions.waveHeight).toBeNull()
  })

  it('does not show sample readings when both live feeds fail', async () => {
    vi.stubGlobal('fetch', vi.fn()
      .mockRejectedValueOnce(new Error('Weather feed unavailable'))
      .mockRejectedValueOnce(new Error('Marine feed unavailable')))

    const conditions = await fetchCoastalConditions(defaultHarbour, new AbortController().signal)

    expect(conditions).toMatchObject({ weatherAvailable: false, marineAvailable: false, temperature: null, windSpeed: null, waveHeight: null, seaLevelHeight: null })
  })
})
