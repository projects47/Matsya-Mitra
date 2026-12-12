import type { Coordinates } from './harbours'

type WeatherResponse = {
  current?: {
    time?: string
    temperature_2m?: number
    wind_speed_10m?: number
    wind_direction_10m?: number
  }
}

type MarineResponse = {
  current?: {
    time?: string
    wave_height?: number
    wave_direction?: number
    sea_level_height_msl?: number
  }
}

export type CoastalConditions = {
  weatherAvailable: boolean
  marineAvailable: boolean
  weatherTime: string | null
  marineTime: string | null
  temperature: number | null
  windSpeed: number | null
  windDirection: number | null
  waveHeight: number | null
  waveDirection: number | null
  seaLevelHeight: number | null
}

export const emptyCoastalConditions: CoastalConditions = {
  weatherAvailable: false,
  marineAvailable: false,
  weatherTime: null,
  marineTime: null,
  temperature: null,
  windSpeed: null,
  windDirection: null,
  waveHeight: null,
  waveDirection: null,
  seaLevelHeight: null,
}

async function fetchJson<T>(url: string, signal: AbortSignal): Promise<T> {
  const response = await fetch(url, { signal })
  if (!response.ok) {
    throw new Error(`Coastal data request failed (${response.status})`)
  }
  return response.json() as Promise<T>
}

export async function fetchCoastalConditions({ latitude, longitude }: Coordinates, signal: AbortSignal): Promise<CoastalConditions> {
  const location = new URLSearchParams({ latitude: String(latitude), longitude: String(longitude), timezone: 'Asia/Kolkata' })
  const [weatherResult, marineResult] = await Promise.allSettled([
    fetchJson<WeatherResponse>(`https://api.open-meteo.com/v1/forecast?${location}&current=temperature_2m,wind_speed_10m,wind_direction_10m`, signal),
    fetchJson<MarineResponse>(`https://marine-api.open-meteo.com/v1/marine?${location}&current=wave_height,wave_direction,sea_level_height_msl`, signal),
  ])
  const weather = weatherResult.status === 'fulfilled' ? weatherResult.value.current : undefined
  const marine = marineResult.status === 'fulfilled' ? marineResult.value.current : undefined

  const conditions: CoastalConditions = {
    weatherAvailable: Boolean(weather),
    marineAvailable: Boolean(marine),
    weatherTime: weather?.time ?? null,
    marineTime: marine?.time ?? null,
    temperature: typeof weather?.temperature_2m === 'number' ? weather.temperature_2m : null,
    windSpeed: typeof weather?.wind_speed_10m === 'number' ? weather.wind_speed_10m : null,
    windDirection: typeof weather?.wind_direction_10m === 'number' ? weather.wind_direction_10m : null,
    waveHeight: typeof marine?.wave_height === 'number' ? marine.wave_height : null,
    waveDirection: typeof marine?.wave_direction === 'number' ? marine.wave_direction : null,
    seaLevelHeight: typeof marine?.sea_level_height_msl === 'number' ? marine.sea_level_height_msl : null,
  }

  return conditions
}
