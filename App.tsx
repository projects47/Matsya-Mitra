import { FormEvent, useEffect, useMemo, useState } from 'react'
import { CircleMarker, MapContainer, Popup, TileLayer, WMSTileLayer, useMap, ZoomControl } from 'react-leaflet'
import {
  Anchor,
  ArrowUpRight,
  BarChart3,
  Bot,
  Check,
  ChevronRight,
  CircleHelp,
  CloudSun,
  Compass,
  Copy,
  ExternalLink,
  Fish,
  Gauge,
  Headphones,
  LifeBuoy,
  MapPin,
  MessageCircle,
  Pause,
  Play,
  Plus,
  Radio,
  RefreshCw,
  Send,
  ShieldAlert,
  Ship,
  Smartphone,
  Square,
  Waves,
  Wind,
  X,
} from 'lucide-react'
import { calculateCatchSummary, groupCatchEntriesByMonth, summarizeCatchBySpecies, type CatchEntry } from './catchTracker'
import { emptyCoastalConditions, fetchCoastalConditions, type CoastalConditions } from './coastalData'
import { defaultHarbour, findNearestHarbour, harbours, type Harbour } from './harbours'
import { IncoisAdvisories, useIncoisAdvisories } from './IncoisAdvisories'
import { translate, type Language } from './i18n'

type Section = 'today' | 'access' | 'harbour' | 'insights' | 'tracker' | 'demo' | 'install'
type BoatVerificationStatus = 'unverified' | 'pending' | 'verified'
type BoatDetails = {
  name: string
  registration: string
  type: string
  harbour: string
  owner: string
  phone: string
  verificationStatus: BoatVerificationStatus
  proofName: string
}
type HelpMessage = { role: 'user' | 'assistant'; text: string }

const emptyBoat: BoatDetails = {
  name: '',
  registration: '',
  type: '',
  harbour: '',
  owner: '',
  phone: '',
  verificationStatus: 'unverified',
  proofName: '',
}

const catchStorageKey = 'matsyamitra-catch-entries'
const languageStorageKey = 'matsyamitra-language'
const sampleCatchEntryIds = new Set(['seed-1', 'seed-2', 'seed-3', 'seed-4', 'seed-5'])
const estimatedKarwarCatchRates = [
  { species: 'Prawns', ratePerKg: 400 },
  { species: 'Crab', ratePerKg: 400 },
  { species: 'Mackerel', ratePerKg: 205 },
  { species: 'Sardine', ratePerKg: 170 },
  { species: 'Ribbonfish', ratePerKg: 150 },
]
const emptyCatchForm = {
  date: new Date().toISOString().slice(0, 10),
  species: '',
  catchKg: '',
  revenue: '',
  expenses: '',
}

type CoastalStatus = 'loading' | 'live' | 'partial' | 'unavailable'

function readCatchEntries(): CatchEntry[] {
  try {
    const stored = localStorage.getItem(catchStorageKey)
    if (stored !== null) {
      const entries = JSON.parse(stored) as CatchEntry[]
      const customEntries = entries.filter((entry) => !sampleCatchEntryIds.has(entry.id))
      if (customEntries.length !== entries.length) {
        localStorage.setItem(catchStorageKey, JSON.stringify(customEntries))
      }
      return customEntries
    }
    localStorage.setItem(catchStorageKey, JSON.stringify([]))
    return []
  } catch {
    return []
  }
}

function compassDirection(degrees: number | null | undefined): string {
  if (degrees == null || !Number.isFinite(degrees)) return 'direction unavailable'
  return ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'][Math.round(degrees / 45) % 8]
}

function formatVideoDuration(duration: number): string {
  const totalSeconds = Math.floor(duration)
  const minutes = Math.floor(totalSeconds / 60).toString().padStart(2, '0')
  const seconds = (totalSeconds % 60).toString().padStart(2, '0')
  return `${minutes}:${seconds}`
}

function RecenterMap({ request, center }: { request: number; center: [number, number] }) {
  const map = useMap()
  useEffect(() => {
    void map.setView(center, 8)
  }, [center, map, request])
  return null
}

const navItems: { id: Section; label: string; icon: typeof Compass }[] = [
  { id: 'today', label: 'Today', icon: Compass },
  { id: 'access', label: 'Access', icon: Headphones },
  { id: 'harbour', label: 'Harbour', icon: Anchor },
  { id: 'tracker', label: 'Catch log', icon: BarChart3 },
  { id: 'insights', label: 'Insights', icon: Gauge },
  { id: 'demo', label: 'Demo', icon: Play },
  { id: 'install', label: 'Install', icon: Smartphone },
]

function readLanguage(): Language {
  try {
    return localStorage.getItem(languageStorageKey) === 'kn' ? 'kn' : 'en'
  } catch {
    return 'en'
  }
}

function LanguagePicker({ language, onChange }: { language: Language; onChange: (language: Language) => void }) {
  return (
    <label className="language-switcher">
      <span className="sr-only">Language</span>
      <select aria-label="Language" value={language} onChange={(event) => onChange(event.target.value as Language)}>
        <option value="en">English</option>
        <option value="kn">ಕನ್ನಡ</option>
      </select>
    </label>
  )
}

const indianMobilePattern = /^\+91[\s-]?[6-9]\d{9}$/
const boatRegistrationPattern = /^IND-[A-Z]{2}-\d{1,4}-[A-Z]{2}-\d{1,6}$/i

function normalizeIndianMobile(phone: string): string {
  const compact = phone.trim().replace(/[\s-]/g, '')
  return compact.startsWith('+91') ? compact : compact
}

function isValidIndianMobile(phone: string): boolean {
  return indianMobilePattern.test(normalizeIndianMobile(phone))
}

function normalizeBoatRegistration(registration: string): string {
  return registration.trim().toUpperCase()
}

function isValidBoatRegistration(registration: string): boolean {
  return boatRegistrationPattern.test(normalizeBoatRegistration(registration))
}

function readBoat(): BoatDetails | null {
  try {
    const stored = localStorage.getItem('matsyamitra-boat')
    if (stored) {
      const savedBoat = { ...emptyBoat, ...JSON.parse(stored) } as BoatDetails
      const isSampleBoat = savedBoat.name === 'Sea Pearl'
        && savedBoat.registration === 'KA-05-MM-2048'
        && savedBoat.owner === 'Suresh Naik'
        && savedBoat.type === 'Motorised'
        && savedBoat.harbour === 'Karwar'
        && savedBoat.phone === '+91 98765 43210'
      if (isSampleBoat) {
        localStorage.removeItem('matsyamitra-boat')
        return null
      }
      savedBoat.phone = normalizeIndianMobile(savedBoat.phone)
      savedBoat.registration = normalizeBoatRegistration(savedBoat.registration)
      savedBoat.verificationStatus = isValidIndianMobile(savedBoat.phone) && isValidBoatRegistration(savedBoat.registration)
        ? 'verified'
        : 'unverified'
      return savedBoat
    }
    return null
  } catch {
    return null
  }
}

function App() {
  const [section, setSection] = useState<Section>('today')
  const [language, setLanguage] = useState<Language>(() => readLanguage())
  const [harbour, setHarbour] = useState(defaultHarbour)
  const [locationRequest, setLocationRequest] = useState<number | null>(0)
  const [detectedLocation, setDetectedLocation] = useState<{ latitude: number; longitude: number } | null>(null)
  const [harbourDistance, setHarbourDistance] = useState<number | null>(null)
  const [locationError, setLocationError] = useState('')
  const [boat, setBoat] = useState<BoatDetails | null>(() => readBoat())
  const [draft, setDraft] = useState<BoatDetails>(() => readBoat() ?? emptyBoat)
  const [boatOpen, setBoatOpen] = useState(false)
  const [editingBoat, setEditingBoat] = useState(false)
  const [sosOpen, setSosOpen] = useState(false)
  const [sosLocation, setSosLocation] = useState<{ latitude: number; longitude: number } | null>(null)
  const [sosConfirmed, setSosConfirmed] = useState(false)
  const [coastalReading, setCoastalReading] = useState<{ harbourId: string; data: CoastalConditions } | null>(null)
  const [conditionRefreshKey, setConditionRefreshKey] = useState(0)
  const [mapFocusRequest, setMapFocusRequest] = useState(0)
  const [demoDuration, setDemoDuration] = useState<number | null>(null)
  const [notice, setNotice] = useState('')
  const [copied, setCopied] = useState(false)
  const [speechState, setSpeechState] = useState<'idle' | 'speaking' | 'paused'>('idle')
  const [smsSpeechState, setSmsSpeechState] = useState<'idle' | 'speaking' | 'paused'>('idle')
  const [helpQuestion, setHelpQuestion] = useState('')
  const [helpMessages, setHelpMessages] = useState<HelpMessage[]>([])
  const [catchEntries, setCatchEntries] = useState<CatchEntry[]>(() => readCatchEntries())
  const [catchForm, setCatchForm] = useState(emptyCatchForm)
  const [catchPeriod, setCatchPeriod] = useState<'daily' | 'monthly'>('daily')
  const [insightMetric, setInsightMetric] = useState<'revenue' | 'net' | 'catch'>('revenue')
  const t = (text: string) => translate(text, language)
  const advisoryData = useIncoisAdvisories(harbour, conditionRefreshKey)
  const coastalData = coastalReading?.harbourId === harbour.id ? coastalReading.data : null
  const coastalStatus: CoastalStatus = !coastalData ? 'loading' : coastalData.weatherAvailable && coastalData.marineAvailable ? 'live'
    : coastalData.weatherAvailable || coastalData.marineAvailable ? 'partial' : 'unavailable'
  const modelTime = coastalData?.marineTime ?? coastalData?.weatherTime
  const lastUpdated = modelTime ? `${modelTime.slice(11, 16)} IST` : ''
  const changeLanguage = (nextLanguage: Language) => {
    setLanguage(nextLanguage)
    try {
      localStorage.setItem(languageStorageKey, nextLanguage)
    } catch {
      return
    }
  }

  useEffect(() => {
    document.documentElement.lang = language
  }, [language])

  useEffect(() => {
    const controller = new AbortController()
    const updateConditions = async () => {
      const data = await fetchCoastalConditions(harbour, controller.signal).catch(() => emptyCoastalConditions)
      if (!controller.signal.aborted) setCoastalReading({ harbourId: harbour.id, data })
    }

    void updateConditions()
    const refreshTimer = window.setInterval(updateConditions, 15 * 60 * 1000)

    return () => {
      controller.abort()
      window.clearInterval(refreshTimer)
    }
  }, [conditionRefreshKey, harbour])

  useEffect(() => {
    if (locationRequest === null) return
    if (!navigator.geolocation) {
      setDetectedLocation(null)
      setLocationError('Location is not available in this browser. Choose a harbour manually.')
      setLocationRequest(null)
      return
    }

    let active = true
    navigator.geolocation.getCurrentPosition(
      ({ coords }) => {
        if (!active) return
        setDetectedLocation({ latitude: coords.latitude, longitude: coords.longitude })
        const nearest = findNearestHarbour(coords)
        setHarbour(nearest.harbour)
        setHarbourDistance(nearest.distanceKm)
        setLocationRequest(null)
      },
      (error) => {
        if (!active) return
        setDetectedLocation(null)
        setLocationError(error.code === 1 ? 'Location permission was denied. Choose a harbour manually.' : 'Location could not be confirmed. Try again or choose a harbour manually.')
        setLocationRequest(null)
      },
      { enableHighAccuracy: false, maximumAge: 60000, timeout: 10000 },
    )
    return () => { active = false }
  }, [locationRequest])

  const requestLocationAccess = () => {
    setLocationError('')
    setDetectedLocation(null)
    setLocationRequest(Date.now())
  }

  const announce = (message: string) => {
    setNotice(t(message))
    window.setTimeout(() => setNotice(''), 3200)
  }

  const openBoatPanel = () => {
    setBoatOpen((open) => !open)
    setEditingBoat(false)
    setDraft(boat ?? emptyBoat)
  }

  const saveBoat = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    const cleanBoat = Object.fromEntries(
      Object.entries(draft).map(([key, value]) => typeof value === 'string' ? [key, value.trim()] : [key, value]),
    ) as BoatDetails
    cleanBoat.phone = normalizeIndianMobile(cleanBoat.phone)
    cleanBoat.registration = normalizeBoatRegistration(cleanBoat.registration)

    const phoneValid = isValidIndianMobile(cleanBoat.phone)
    const registrationValid = isValidBoatRegistration(cleanBoat.registration)
    if (!phoneValid) {
      announce('Phone must be a valid +91 number followed by exactly 10 digits.')
      return
    }
    if (!registrationValid) {
      announce('Boat registration must use IND-XX-N-MM-NNNN format.')
      return
    }

    cleanBoat.verificationStatus = 'verified'
    localStorage.setItem('matsyamitra-boat', JSON.stringify(cleanBoat))
    setBoat(cleanBoat)
    setDraft(cleanBoat)
    setEditingBoat(false)
    announce('Boat details saved on this device.')
  }

  const openSos = () => {
    setSosOpen(true)
    setSosConfirmed(false)
    setSosLocation(null)
    if (navigator.geolocation) {
      navigator.geolocation.getCurrentPosition(
        (position) => setSosLocation({ latitude: position.coords.latitude, longitude: position.coords.longitude }),
        () => setSosLocation(null),
        { enableHighAccuracy: true, timeout: 10000, maximumAge: 0 },
      )
    }
  }

  const createSosMessage = () => {
    if (!boat) return ''
    const locationText = sosLocation
      ? `Location: https://www.google.com/maps?q=${sosLocation.latitude},${sosLocation.longitude}`
      : 'Location: unavailable'
    return `MatsyaMitra SOS\nBoat: ${boat.name}\nRegistration: ${boat.registration}\nOwner: ${boat.owner}\nPhone: ${boat.phone}\n${locationText}\nVerification: ${boat.verificationStatus}`
  }

  const copySosMessage = async () => {
    const message = createSosMessage()
    if (!message) return
    try {
      await navigator.clipboard.writeText(message)
      announce('SOS details copied. No emergency receiver is connected yet.')
    } catch {
      announce('Clipboard access failed. Call 112 for an emergency.')
    }
  }

  const refreshConditions = () => {
    setConditionRefreshKey((current) => current + 1)
    announce('Refreshing coastal conditions and advisories.')
  }

  const copyBriefing = async () => {
    try {
      await navigator.clipboard.writeText(coastalBriefing)
      setCopied(true)
      window.setTimeout(() => setCopied(false), 2200)
      announce('Briefing copied.')
    } catch {
      announce('Clipboard access is not available in this browser.')
    }
  }

  const readAloud = () => {
    if (!('speechSynthesis' in window)) {
      announce('Voice playback is not available in this browser.')
      return
    }

    const briefingText = `Matsya Mitra coastal briefing. ${coastalBriefing}`
    const synth = window.speechSynthesis
    const utterance = new SpeechSynthesisUtterance(briefingText)

    utterance.onstart = () => setSpeechState('speaking')
    utterance.onpause = () => setSpeechState('paused')
    utterance.onresume = () => setSpeechState('speaking')
    utterance.onend = () => setSpeechState('idle')
    utterance.onerror = () => setSpeechState('idle')

    synth.cancel()
    synth.speak(utterance)
  }

  const pauseBriefing = () => {
    if (!('speechSynthesis' in window)) {
      announce('Voice playback is not available in this browser.')
      return
    }

    const synth = window.speechSynthesis
    if (!synth.speaking && !synth.paused) {
      readAloud()
      return
    }

    if (synth.paused) {
      synth.resume()
      setSpeechState('speaking')
      return
    }

    synth.pause()
    setSpeechState('paused')
  }

  const stopBriefing = () => {
    if (!('speechSynthesis' in window)) {
      announce('Voice playback is not available in this browser.')
      return
    }

    window.speechSynthesis.cancel()
    setSpeechState('idle')
    announce('Briefing stopped.')
  }

  const readSmsAloud = () => {
    if (!('speechSynthesis' in window)) {
      announce('Voice playback is not available in this browser.')
      return
    }

    const synth = window.speechSynthesis
    const utterance = new SpeechSynthesisUtterance(smsText)

    utterance.onstart = () => setSmsSpeechState('speaking')
    utterance.onpause = () => setSmsSpeechState('paused')
    utterance.onresume = () => setSmsSpeechState('speaking')
    utterance.onend = () => setSmsSpeechState('idle')
    utterance.onerror = () => setSmsSpeechState('idle')

    synth.cancel()
    synth.speak(utterance)
  }

  const pauseSms = () => {
    if (!('speechSynthesis' in window)) {
      announce('Voice playback is not available in this browser.')
      return
    }

    const synth = window.speechSynthesis
    if (!synth.speaking && !synth.paused) {
      readSmsAloud()
      return
    }

    if (synth.paused) {
      synth.resume()
      setSmsSpeechState('speaking')
      return
    }

    synth.pause()
    setSmsSpeechState('paused')
  }

  const stopSms = () => {
    if (!('speechSynthesis' in window)) {
      announce('Voice playback is not available in this browser.')
      return
    }

    window.speechSynthesis.cancel()
    setSmsSpeechState('idle')
    announce('SMS note stopped.')
  }

  const askHelpDesk = (question: string) => {
    const normalizedQuestion = question.toLowerCase()
    const conditionSummary = currentConditions.map(({ label, value, unit, note }) => `${label}: ${value} ${unit} (${note})`).join('; ')
    let answer = 'I can share Open-Meteo model conditions, INCOIS marine advisories, saved catch-log totals, and boat details. Fishing-zone information and market prices are not connected.'

    if (/safe|safety|depart|leave|go out|emergency/.test(normalizedQuestion)) {
      answer = 'I cannot determine whether it is safe to depart. Check the latest official advisories and confirm conditions with your harbour office before leaving. In an emergency, contact your local coast guard or harbour authority.'
    } else if (/warning|alert|advisory|advisories/.test(normalizedQuestion)) {
      answer = `INCOIS high-wave and swell-surge advisories for ${harbour.district}: ${advisoryData.headline}. See the advisory panel for the official bulletin and confirm conditions with your harbour office.`
    } else if (/weather|condition|wind|wave|tide|temperature|sea state/.test(normalizedQuestion)) {
      answer = coastalData && (coastalData.weatherAvailable || coastalData.marineAvailable)
        ? `Latest available model conditions: ${conditionSummary}. These are model outputs, not official observations or safety guidance. Check current official alerts and confirm with your harbour before departure.`
        : 'Current weather and marine model readings are unavailable. Check official alerts and confirm conditions with your harbour before departure.'
    } else if (/catch|species|fish types|what fish/.test(normalizedQuestion)) {
      const catchSummary = calculateCatchSummary(catchEntries)
      answer = catchEntries.length
        ? `Your catch log contains ${catchSummary.totalCatchKg.toLocaleString('en-IN')} kg across ${catchEntries.length} trips, with ₹${catchSummary.totalRevenue.toLocaleString('en-IN')} revenue and ₹${catchSummary.totalProfit.toLocaleString('en-IN')} net profit or loss.`
        : 'Your catch log is empty. Add a landing in Catch log to see your own recorded species, weight, revenue, and return.'
    } else if (/pfz|fishing zone|where/.test(normalizedQuestion)) {
      answer = 'Official INCOIS fishing-zone data is not connected, so no fishing zones are shown on this map. Check the INCOIS PFZ service and confirm locally; this app is not navigation guidance.'
    } else if (/price|market|rate|sell/.test(normalizedQuestion)) {
      answer = 'Live landing-centre prices are not available in this app. Please confirm current auction prices with your cooperative.'
    } else if (/boat|registration|vessel|owner/.test(normalizedQuestion)) {
      answer = boat ? `Your saved boat is ${boat.name} (${boat.registration}), a ${boat.type} boat based at ${boat.harbour}. The profile is stored only in this browser. Open My boat to review it.` : 'No boat is registered on this device yet. Open My boat in the header to save your vessel details in this browser.'
    } else if (/zoom|satellite|map/.test(normalizedQuestion)) {
      answer = `The map shows the official INCOIS PFZ advisory overlay centered on ${detectedLocation ? 'your browser-detected location' : harbour.name}. PFZ data may be time-limited and is not navigation or safety guidance. The satellite link opens Zoom Earth.`
    } else if (/sms|voice|listen|share|offline|install|phone/.test(normalizedQuestion)) {
      answer = 'The Access section can copy a safety note or read it aloud. SMS delivery and a phone hotline are not connected; the Install section contains browser home-screen instructions.'
    } else if (/location|harbour|karwar|where am i/.test(normalizedQuestion)) {
      answer = detectedLocation
        ? `Your map is centered on your browser-detected location near ${harbour.name} in ${harbour.district}, ${harbour.state}. Exact coordinates stay in this browser, but map tile services receive requests for the visible map area.`
        : `This dashboard is set to ${harbour.name} in ${harbour.district}, ${harbour.state}. The map is centered on the harbour you selected.`
    }

    setHelpMessages((messages) => [...messages, { role: 'user', text: question }, { role: 'assistant', text: answer }])
    setHelpQuestion('')
  }

  const submitHelpQuestion = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    const question = helpQuestion.trim()
    if (question) askHelpDesk(question)
  }

  const resolvedCoastalData = coastalData ?? emptyCoastalConditions
  const pfzMapCenter: [number, number] = detectedLocation
    ? [detectedLocation.latitude, detectedLocation.longitude]
    : [harbour.latitude, harbour.longitude]
  const liveModelNote = coastalStatus === 'unavailable' ? 'Feed unavailable' : 'Open-Meteo model'
  const currentConditions = [
    { label: 'Wind', value: resolvedCoastalData.windSpeed == null ? 'Unavailable' : resolvedCoastalData.windSpeed.toFixed(1), unit: resolvedCoastalData.windSpeed == null ? '' : 'km/h', note: resolvedCoastalData.windDirection == null ? liveModelNote : `From ${compassDirection(resolvedCoastalData.windDirection)} · model`, icon: Wind, tone: 'sea' },
    { label: 'Air temperature', value: resolvedCoastalData.temperature == null ? 'Unavailable' : resolvedCoastalData.temperature.toFixed(1), unit: resolvedCoastalData.temperature == null ? '' : '°C', note: liveModelNote, icon: CloudSun, tone: 'sun' },
    { label: 'Wave height', value: resolvedCoastalData.waveHeight == null ? 'Unavailable' : resolvedCoastalData.waveHeight.toFixed(2), unit: resolvedCoastalData.waveHeight == null ? '' : 'm', note: resolvedCoastalData.waveDirection == null ? liveModelNote : `From ${compassDirection(resolvedCoastalData.waveDirection)} · model`, icon: Waves, tone: 'blue' },
    { label: 'Sea level', value: resolvedCoastalData.seaLevelHeight == null ? 'Unavailable' : resolvedCoastalData.seaLevelHeight.toFixed(2), unit: resolvedCoastalData.seaLevelHeight == null ? '' : 'm', note: 'Model vs mean sea level', icon: ArrowUpRight, tone: 'coral' },
  ]
  const availableConditionText = currentConditions
    .filter(({ value }) => value !== 'Unavailable')
    .map(({ label, value, unit }) => `${label} ${value} ${unit}`)
    .join(', ')
  const coastalBriefing = availableConditionText
    ? `${harbour.name} model update ${lastUpdated || 'time unavailable'}: ${availableConditionText}. These are model estimates, not official warnings. Confirm conditions with your harbour before departure.`
    : `Current weather and marine model readings for ${harbour.name} are unavailable. Check official alerts and confirm conditions with your harbour before departure.`
  const smsText = coastalBriefing
  const latestCatchEntry = catchEntries.reduce<CatchEntry | null>((latest, entry) => !latest || entry.date > latest.date ? entry : latest, null)
  const currentHour = new Date().getHours()
  const dayPeriod = currentHour < 12 ? 'morning' : currentHour < 18 ? 'afternoon' : 'night'
  const currentDateLabel = new Intl.DateTimeFormat(language === 'kn' ? 'kn-IN' : 'en-IN', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric', timeZone: 'Asia/Kolkata' }).format(new Date()).toUpperCase()
  const periodEntries = useMemo(
    () => catchPeriod === 'monthly' ? groupCatchEntriesByMonth(catchEntries) : catchEntries,
    [catchEntries, catchPeriod],
  )
  const catchSummary = useMemo(() => calculateCatchSummary(periodEntries), [periodEntries])
  const allCatchSummary = useMemo(() => calculateCatchSummary(catchEntries), [catchEntries])
  const speciesInsights = useMemo(() => summarizeCatchBySpecies(catchEntries), [catchEntries])
  const topCatchRates = useMemo(
    () => speciesInsights
      .slice(0, 5)
      .map((entry) => ({
        species: entry.species,
        catchKg: entry.catchKg,
        revenue: entry.revenue,
        ratePerKg: entry.catchKg > 0 ? entry.revenue / entry.catchKg : 0,
      })),
    [speciesInsights],
  )
  const usingEstimatedRates = topCatchRates.length === 0 && harbour.id === defaultHarbour.id
  const catchRatesToDisplay = usingEstimatedRates
    ? estimatedKarwarCatchRates.map((entry) => ({ ...entry, catchKg: null }))
    : topCatchRates
  const netProfit = catchSummary.totalProfit
  const chartEntries = periodEntries.slice(-6)
  const chartMin = Math.min(0, ...chartEntries.map((entry) => entry.revenue - entry.expenses))
  const chartMax = Math.max(1, ...chartEntries.map((entry) => entry.revenue))
  const chartY = (value: number) => 172 - ((value - chartMin) / (chartMax - chartMin)) * 130
  const insightEntries = useMemo(() => groupCatchEntriesByMonth(catchEntries).slice(-6), [catchEntries])
  const insightValues = insightEntries.map((entry) => insightMetric === 'catch'
    ? entry.catchKg
    : insightMetric === 'net' ? entry.revenue - entry.expenses : entry.revenue)
  const insightMin = Math.min(0, ...insightValues)
  const insightMax = Math.max(1, ...insightValues)
  const insightZeroY = 210 - ((0 - insightMin) / (insightMax - insightMin)) * 170
  const insightBarWidth = Math.min(76, 560 / Math.max(insightEntries.length, 1))
  const insightPoints = insightEntries.map((entry, index) => ({
    entry,
    value: insightValues[index],
    x: insightEntries.length === 1 ? 380 : 60 + index * (640 / (insightEntries.length - 1)),
    y: 210 - ((insightValues[index] - insightMin) / (insightMax - insightMin)) * 170,
  }))

  const saveCatchEntry = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    const entry: CatchEntry = {
      id: `${Date.now()}`,
      date: catchForm.date,
      species: catchForm.species.trim(),
      catchKg: Number(catchForm.catchKg),
      revenue: Number(catchForm.revenue),
      expenses: Number(catchForm.expenses),
    }

    if (!entry.species || !entry.date || !Number.isFinite(entry.catchKg) || entry.catchKg <= 0 || !Number.isFinite(entry.revenue) || entry.revenue < 0 || !Number.isFinite(entry.expenses) || entry.expenses < 0) {
      announce('Enter a species, catch weight, revenue, and valid expenses.')
      return
    }

    const updatedEntries = [...catchEntries, entry].sort((a, b) => a.date.localeCompare(b.date))
    localStorage.setItem(catchStorageKey, JSON.stringify(updatedEntries))
    setCatchEntries(updatedEntries)
    setCatchForm({ ...emptyCatchForm, date: new Date().toISOString().slice(0, 10) })
    announce('Catch record saved on this device.')
  }

  const deleteCatchEntry = (id: string) => {
    const updatedEntries = catchEntries.filter((entry) => entry.id !== id)
    localStorage.setItem(catchStorageKey, JSON.stringify(updatedEntries))
    setCatchEntries(updatedEntries)
    announce('Catch record deleted.')
  }

  const chooseHarbour = (harbourId: string) => {
    const selected = harbours.find((entry) => entry.id === harbourId)
    if (!selected) return
    setDetectedLocation(null)
    setLocationRequest(null)
    setHarbourDistance(null)
    setLocationError('')
    setHarbour(selected)
  }
  const harbourControls = (
    <div className="harbour-controls">
      <label>{t('Briefing harbour')}
        <select value={harbour.id} onChange={(event) => chooseHarbour(event.target.value)}>
          {harbours.map((entry) => <option key={entry.id} value={entry.id}>{t(entry.name)} · {t(entry.state)}</option>)}
        </select>
      </label>
      <button className="map-focus" onClick={requestLocationAccess} disabled={locationRequest !== null}><MapPin size={15} />{t(locationRequest !== null ? 'Finding your harbour…' : 'Use my location')}</button>
      <p role="status">{locationError ? t(locationError) : harbourDistance !== null
        ? `${t('Nearest mapped harbour')} · ${Math.round(harbourDistance).toLocaleString(language === 'kn' ? 'kn-IN' : 'en-IN')} km ${t('away')}`
        : t('Your device coordinates stay in this browser.')}</p>
    </div>
  )

  return (
    <div className="app-shell">
      <header className="topbar">
        <a className="brand" href="#today" onClick={() => setSection('today')} aria-label="matsyamitra home">
          <span className="brand-mark"><img src="/matsyamitra_logo_day.svg" alt="" /></span>
          <span className="brand-copy"><strong>matsyamitra</strong><small>COMMUNITY COASTAL DESK</small></span>
        </a>
        <nav className="desktop-nav" aria-label="Main navigation">
          {navItems.map(({ id, label }) => (
            <button className={section === id ? 'nav-link active' : 'nav-link'} key={id} onClick={() => setSection(id)}>
              {t(label)}
            </button>
          ))}
        </nav>
        <div className="header-actions">
          <LanguagePicker language={language} onChange={changeLanguage} />
          <button className="boat-button" onClick={openBoatPanel} aria-expanded={boatOpen} aria-controls="boat-panel">
            <Ship size={17} /> <span>{t('My boat')}</span>
            {boat && <span className="boat-count"><Check size={12} /></span>}
          </button>
          {boat?.verificationStatus === 'verified' && (
            <button className="sos-button" onClick={openSos} aria-haspopup="dialog">
              <LifeBuoy size={17} /><span>SOS</span>
            </button>
          )}
          {boatOpen && (
            <section className="boat-panel" id="boat-panel" aria-label={t('Boat registration')}>
              <div className="boat-panel-heading">
                <div>
                  <span className="eyebrow">{t('YOUR VESSEL')}</span>
                  <h2>{t(boat && !editingBoat ? 'Boat profile' : boat ? 'Edit boat details' : 'Register your boat')}</h2>
                </div>
                <button className="icon-button panel-close" onClick={() => setBoatOpen(false)} aria-label="Close boat panel"><X size={18} /></button>
              </div>
              {boat && !editingBoat ? (
                <div className="saved-boat">
                  <div className="saved-boat-icon"><Ship size={23} /></div>
                  <div className="saved-boat-title"><strong>{boat.name}</strong><span>{boat.registration}</span></div>
                  <dl className="boat-facts">
                    <div><dt>{t('Type')}</dt><dd>{boat.type}</dd></div>
                    <div><dt>{t('Home harbour')}</dt><dd>{boat.harbour}</dd></div>
                    <div><dt>{t('Owner')}</dt><dd>{boat.owner}</dd></div>
                    <div><dt>{t('Contact')}</dt><dd>{boat.phone}</dd></div>
                    <div className="verification-fact"><dt>{t('Boat verification')}</dt><dd>{boat.verificationStatus === 'verified' ? t('Format verified') : boat.verificationStatus === 'pending' ? t('Pending review') : t('Not submitted')}</dd></div>
                  </dl>
                  <div className="boat-panel-actions">
                    <button className="text-button" onClick={() => setEditingBoat(true)}>{t('Edit details')}</button>
                    <button className="text-button danger-text" onClick={() => { localStorage.removeItem('matsyamitra-boat'); setBoat(null); setDraft(emptyBoat); setEditingBoat(false); announce('Boat profile removed from this device.') }}>{t('Remove profile')}</button>
                  </div>
                </div>
              ) : (
                <form className="boat-form" onSubmit={saveBoat}>
                  <p className="form-intro">{t('Keep your vessel details handy on this device.')}</p>
                  <label>{t('Boat name')}<input required autoComplete="off" placeholder={t('e.g. Sea Pearl')} value={draft.name} onChange={(event) => setDraft({ ...draft, name: event.target.value })} /></label>
                  <label>{t('Registration number')}<input required autoComplete="off" pattern="IND-[A-Z]{2}-[0-9]{1,4}-[A-Z]{2}-[0-9]{1,6}" title={t('Use IND-XX-N-MM-NNNN format, for example IND-MH-2-MM-7575')} placeholder="IND-MH-2-MM-7575" value={draft.registration} onChange={(event) => setDraft({ ...draft, registration: event.target.value.toUpperCase() })} /></label>
                  <div className="form-row">
                    <label>{t('Boat type')}<select required value={draft.type} onChange={(event) => setDraft({ ...draft, type: event.target.value })}><option value="" disabled>{t('Select type')}</option><option>{t('Motorised')}</option><option>{t('Traditional')}</option><option>{t('Mechanised')}</option><option>{t('Other')}</option></select></label>
                    <label>{t('Home harbour')}<input required placeholder={t('e.g. Karwar')} value={draft.harbour} onChange={(event) => setDraft({ ...draft, harbour: event.target.value })} /></label>
                  </div>
                  <label>{t('Owner name')}<input required autoComplete="name" placeholder={t('Full name')} value={draft.owner} onChange={(event) => setDraft({ ...draft, owner: event.target.value })} /></label>
                  <label>{t('Phone number')}<input required type="tel" autoComplete="tel" pattern="\+91[0-9 -]{10,13}" title={t('Enter +91 followed by exactly 10 digits')} placeholder="+91 98765 43210" value={draft.phone} onChange={(event) => setDraft({ ...draft, phone: event.target.value })} /></label>
                  <p className="verification-note">{t('The phone and registration formats are checked on this device. This format check does not confirm that the owner or vessel is real. Real identity verification requires a secure backend and official records.')}</p>
                  <div className="form-footer"><span>{t('Stored privately in this browser')}</span><button className="save-button" type="submit"><Check size={16} />{t('Save and verify format')}</button></div>
                  {boat && <button className="cancel-edit" type="button" onClick={() => { setEditingBoat(false); setDraft(boat) }}>{t('Cancel editing')}</button>}
                </form>
              )}
            </section>
          )}
        </div>
      </header>

      <div className="data-status-line" role="status" aria-live="polite">
        {t(coastalStatus === 'loading' ? 'Updating' : coastalStatus === 'live' ? 'Live data' : coastalStatus === 'partial' ? 'Partial data' : 'Feed offline')}{lastUpdated && ` · ${lastUpdated}`}
      </div>

      {sosOpen && boat?.verificationStatus === 'verified' && (
        <div className="sos-overlay" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) setSosOpen(false) }}>
          <section className="sos-dialog" role="dialog" aria-modal="true" aria-labelledby="sos-title">
            <div className="sos-dialog-heading">
              <div><span className="eyebrow">VERIFIED VESSEL EMERGENCY</span><h2 id="sos-title">Send SOS?</h2></div>
              <button className="icon-button" onClick={() => setSosOpen(false)} aria-label="Close SOS"><X size={18} /></button>
            </div>
            <p className="sos-warning">This demo can prepare SOS details, but it is not connected to a coast guard, harbour, or emergency receiver.</p>
            <dl className="sos-details">
              <div><dt>Boat</dt><dd>{boat.name} · {boat.registration}</dd></div>
              <div><dt>Owner</dt><dd>{boat.owner} · {boat.phone}</dd></div>
              <div><dt>Location</dt><dd>{sosLocation ? `${sosLocation.latitude.toFixed(5)}, ${sosLocation.longitude.toFixed(5)}` : 'Requesting location…'}</dd></div>
            </dl>
            {!sosConfirmed ? (
              <button className="sos-confirm-button" onClick={() => setSosConfirmed(true)}><ShieldAlert size={18} />Confirm emergency</button>
            ) : (
              <div className="sos-actions">
                <button className="sos-copy-button" onClick={copySosMessage}>Copy SOS details</button>
                <a className="sos-call-button" href="tel:112">Call 112</a>
              </div>
            )}
          </section>
        </div>
      )}

      <main>
        <div className="safety-banner">
          <span className="safety-symbol"><ShieldAlert size={17} /></span>
          <span><strong>{t('Safety first')}</strong><span>{t('Model readings are not safety warnings. Check official alerts and your harbour before departure.')}</span></span>
          <button onClick={() => announce(t('For emergencies, contact your local coast guard or harbour office immediately.'))}><LifeBuoy size={16} />{t('Emergency info')}</button>
        </div>

        {section === 'today' && (
          <>
            <section className="welcome-row">
              <div>
                <p className="eyebrow">{currentDateLabel} · {t(harbour.district)}</p>
                <p className="personal-greeting">{t(`Good ${dayPeriod}`)}, {boat?.owner.trim() || t('fisher')}.</p>
                <h1>{t('A clearer start')}<br /><span>{t('at sea.')}</span></h1>
                <p className="welcome-copy">{t('Your coastal briefing for the day, all in one place.')}</p>
              </div>
              <div className="trip-summary" aria-label="Latest landing summary">
                <div className="trip-summary-header">
                  <span className="trip-summary-label">{t('Latest landing')}</span>
                </div>
                <div className="trip-summary-grid">
                  <div className="trip-item">
                    <span>{t('Briefing harbour')}</span>
                    <strong>{t(harbour.name)}</strong>
                  </div>
                  <div className="trip-item">
                    <span>{t('Date')}</span>
                    <strong>{latestCatchEntry ? new Date(`${latestCatchEntry.date}T00:00:00`).toLocaleDateString(language === 'kn' ? 'kn-IN' : 'en-IN', { day: 'numeric', month: 'short' }) : t('No entry')}</strong>
                  </div>
                  <div className="trip-item">
                    <span>{t('Catch')}</span>
                    <strong>{latestCatchEntry ? `${latestCatchEntry.catchKg} kg` : t('Not logged')}</strong>
                  </div>
                </div>
                {!latestCatchEntry && (
                  <div className="trip-summary-empty">
                    <span>{t('Landing details come from your catch log; they are not detected automatically.')}</span>
                    <button type="button" className="trip-summary-action" onClick={() => setSection('tracker')}>
                      <Plus size={14} />{t('Log a landing')}
                    </button>
                  </div>
                )}
              </div>
            </section>

            {harbourControls}
            <IncoisAdvisories harbour={harbour} advisoryData={advisoryData} t={t} language={language} />

            <section className="trip-plan-panel" aria-label={t('Departure venue and return plan')}>
              <div className="trip-plan-header">
                <p className="eyebrow">{t('TRIP PLAN')}</p>
                <h3>{t('Today’s route')}</h3>
              </div>
              <div className="trip-plan-grid">
                <div className="trip-plan-item">
                  <span>{t('Departure')}</span>
                  <strong>05:30 AM</strong>
                  <small>{t(harbour.name)}</small>
                </div>
                <div className="trip-plan-item">
                  <span>{t('Venue')}</span>
                  <strong>{t(harbour.district)}</strong>
                  <small>{t(harbour.state)}</small>
                </div>
                <div className="trip-plan-item">
                  <span>{t('Return')}</span>
                  <strong>07:30 PM</strong>
                  <small>{t('Harbour check-in')}</small>
                </div>
              </div>
            </section>

            <section className="conditions-section" aria-labelledby="conditions-heading">
              <div className="section-heading">
                <div><p className="eyebrow">{t('AT A GLANCE')}</p><h2 id="conditions-heading">{t('Coastal conditions')}</h2></div>
                <div className="refresh-group"><span><span className={`condition-status-dot status-dot-${coastalStatus}`} />{t(coastalStatus === 'loading' ? 'Connecting to live feeds' : coastalStatus === 'live' ? 'Current model data' : coastalStatus === 'partial' ? 'Partial model data' : 'Live feeds unavailable')}{lastUpdated && ` · ${lastUpdated}`}</span><button className="refresh-button" onClick={refreshConditions}><RefreshCw size={15} />{t('Refresh')}</button></div>
              </div>
              <div className="condition-grid">
                {currentConditions.map(({ label, value, unit, note, icon: Icon, tone }) => (
                  <article className={`condition-card ${label === 'Wind' ? 'wind-card' : label === 'Air temperature' ? 'temperature-card' : label === 'Wave height' ? 'wave-card' : label === 'Tide' ? 'tide-card' : ''}`} key={label}>
                    <div className={`condition-icon ${tone}`}><Icon size={19} /></div>
                    <span className="condition-label">{t(label)}</span>
                    <strong className="condition-value">{value}<small>{unit}</small></strong>
                    <span className="condition-note">{note.startsWith('From ') ? `${t('From')} ${note.slice(5).replace(' · model', language === 'kn' ? ' · ಮಾದರಿ' : ' · model')}` : t(note)}</span>
                  </article>
                ))}
              </div>
              <p className="data-caveat"><CircleHelp size={14} />{t('Model data from')} <a href="https://open-meteo.com/" target="_blank" rel="noreferrer">Open-Meteo</a> {t('(marine wave model:')} <a href="https://www.dwd.de/EN/service/copyright/copyright_node.html" target="_blank" rel="noreferrer">DWD</a>). {t('This page polls every 15 minutes; readings are not official observations, warnings, or navigation guidance.')}</p>
            </section>

            <section className="dashboard-grid">
              <div className="map-panel">
                <div className="panel-title-row"><div><p className="eyebrow">{t(harbour.district)} · {t(harbour.state)}</p><h2>{t('Potential fishing zones')}</h2></div><button className="map-focus" onClick={() => setMapFocusRequest((request) => request + 1)}><MapPin size={15} />{t(detectedLocation ? 'My location' : harbour.name)}</button></div>
                <div className="map-frame">
                  <MapContainer center={pfzMapCenter} zoom={8} scrollWheelZoom={false} zoomControl={false} className="leaflet-map">
                    <RecenterMap request={mapFocusRequest} center={pfzMapCenter} />
                    <TileLayer attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors' url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png" />
                    <WMSTileLayer
                      url="https://incois.gov.in/geoserver/PFZ_Automation/wms"
                      layers="PFZ_Automation:pfzlines"
                      format="image/png"
                      transparent
                      version="1.1.1"
                      attribution='PFZ data &copy; <a href="https://incois.gov.in/geoportal/MFASPFZ/index.html" target="_blank" rel="noreferrer">INCOIS</a>'
                    />
                    <ZoomControl position="bottomright" />
                    <CircleMarker center={pfzMapCenter} radius={8} pathOptions={{ color: '#fff', weight: 2, fillColor: '#e7836e', fillOpacity: 1 }}><Popup>{t(detectedLocation ? 'Your detected location' : harbour.name)}<br />{t('PFZ information is advisory only. Confirm with INCOIS and your harbour.')}</Popup></CircleMarker>
                  </MapContainer>
                  <div className="map-legend"><span><i className="legend-zone" />{t('Official INCOIS PFZ')}</span><span><i className="legend-harbour" />{t(detectedLocation ? 'Your location' : harbour.name)}</span></div>
                </div>
                <p className="map-caption"><MapPin size={13} />{t(detectedLocation ? 'Centered on your browser-detected location. PFZ data is supplied by the official INCOIS map service.' : 'Map is centered on the selected harbour. PFZ data is supplied by the official INCOIS map service.')}</p>
                <p className="map-caption map-caveat">{t('PFZ advisories can be time-limited and may not cover every location. No marked zone is not a safety clearance; check the official map before departure.')} <a href="https://incois.gov.in/geoportal/MFASPFZ/index.html" target="_blank" rel="noreferrer">{t('Open full INCOIS PFZ map')} <ExternalLink size={11} /></a></p>
              </div>

              <aside className="briefing-column">
                <article className="market-panel">
                  <div className="panel-title-row"><div><p className="eyebrow">{t(usingEstimatedRates ? 'KARWAR COAST' : 'Catch log')}</p><h3>{t(usingEstimatedRates ? 'Potential catches' : 'Top catches')}</h3></div><span className="market-tag">{t(usingEstimatedRates ? 'EST. / KG' : 'Rate / kg')}</span></div>
                  {usingEstimatedRates && <p className="catch-estimate-note">{t('Approximate Karwar rates only; not live market prices. Confirm with your landing centre.')}</p>}
                  {!catchRatesToDisplay.length && <p>{t('No catch entries yet.')}</p>}
                  <div className="top-catch-list">
                    {catchRatesToDisplay.map(({ species, catchKg, ratePerKg }) => (
                      <div key={species} className="top-catch-row">
                        <div className="top-catch-meta">
                          <span className="top-catch-name">{t(species)}</span>
                          <small>{catchKg == null ? t('Estimate') : `${catchKg.toLocaleString('en-IN')} kg`}</small>
                        </div>
                        <strong>{usingEstimatedRates ? '≈' : ''}₹{usingEstimatedRates ? ratePerKg : ratePerKg.toFixed(2)}</strong>
                      </div>
                    ))}
                  </div>
                  <button className="text-button" onClick={() => setSection('tracker')}>{t('View catch log')} <ChevronRight size={14} /></button>
                </article>
              </aside>
            </section>

            <a className="zoom-earth-box" href="https://zoom.earth/maps/satellite/" target="_blank" rel="noreferrer">
              <span className="zoom-earth-copy"><span className="eyebrow">{t('SATELLITE VIEW')}</span><strong>{t('See the coast from above')}</strong><small>{t('Open Zoom Earth for a wider view of local conditions.')}</small></span>
              <span className="zoom-earth-link">{t('Open Zoom Earth')} <ExternalLink size={15} /></span>
            </a>

            <section className="helpdesk-panel" aria-labelledby="helpdesk-heading">
              <header className="helpdesk-hero">
                <div className="helpdesk-heading">
                  <span className="helpdesk-icon"><Waves size={20} /></span>
                  <div><p className="eyebrow">{t('LOCAL COASTAL ANSWERS / CHANNEL 01')}</p><h2 id="helpdesk-heading">{t('Coastal help desk')}</h2></div>
                  <span className="assistant-preview local"><i />{t('LOCAL GUIDE')}</span>
                </div>
                <p className="helpdesk-disclaimer">{t('Conditions use current Open-Meteo weather and marine model data. Verified warnings, market prices, and official fishing-zone data are not connected.')}</p>
                <div className="helpdesk-meta"><span>{t(harbour.name)} <b>·</b> {harbour.latitude.toFixed(2)}°N / {harbour.longitude.toFixed(2)}°E</span><span>{t('LOCAL INFO')} <i /></span></div>
                <div className="helpdesk-wave-art" aria-hidden="true"><Waves size={126} /><span>COAST<br />STATION / 01</span></div>
              </header>
              <div className="helpdesk-body">
                <div className="helpdesk-content" aria-live="polite">
                  {helpMessages.length === 0 ? (
                    <div className="assistant-welcome"><span className="assistant-avatar"><MessageCircle size={16} /></span><p>{t('Ask about current modeled conditions, official warnings, your saved catch log, market prices, or your boat.')}</p></div>
                  ) : (
                    <div className="helpdesk-messages">
                      {helpMessages.map((message, index) => <div className={`help-message ${message.role}`} key={`${index}-${message.role}`}><span className="message-avatar">{message.role === 'assistant' ? <Bot size={14} /> : <span>YOU</span>}</span><p>{message.text}</p></div>)}
                    </div>
                  )}
                </div>
                <div className="help-suggestions">
                  <button onClick={() => askHelpDesk('What are the sea conditions?')}>{t('Sea conditions')}</button>
                  <button onClick={() => askHelpDesk('Are there any official warnings?')}>{t('Official warnings')}</button>
                  <button onClick={() => askHelpDesk('Where are the fishing zones?')}>{t('Fishing zones')}</button>
                </div>
                <form className="helpdesk-form" onSubmit={submitHelpQuestion}>
                  <label className="sr-only" htmlFor="help-question">{t('Ask the coastal help desk')}</label>
                  <input id="help-question" value={helpQuestion} onChange={(event) => setHelpQuestion(event.target.value)} placeholder={t('Ask a coastal question...')} />
                  <button type="submit" aria-label={t('Send question')} disabled={!helpQuestion.trim()}><Send size={16} /></button>
                </form>
              </div>
            </section>

            <section className="help-strip">
              <div className="help-icon"><Waves size={20} /></div>
              <div className="briefing-callout">
                <p className="eyebrow">{t('NEED A QUICK BRIEF?')}</p>
                <strong>{t("Share today's safety note")}</strong>
                <span className="briefing-text">{coastalBriefing}</span>
              </div>
              <button className="outline-action" onClick={readAloud}><Headphones size={16} />{t('Read')}</button>
              <button className="outline-action" onClick={pauseBriefing} disabled={speechState === 'idle'}>{speechState === 'paused' ? <Play size={14} /> : <Pause size={14} />}{speechState === 'paused' ? t('Resume') : t('Pause')}</button>
              <button className="outline-action danger-action" onClick={stopBriefing} disabled={speechState === 'idle'}><Square size={12} />{t('Stop')}</button>
            </section>
          </>
        )}

        {section === 'access' && <section className="secondary-page access-page">
          <div className="section-stamp access-stamp" aria-hidden="true"><span className="stamp-symbol"><Radio size={20} /></span><span className="stamp-copy"><strong>COMMUNITY SIGNAL</strong><small>VOICE · SMS · SHARED BRIEFINGS</small></span><span className="signal-bars"><i /><i /><i /><i /><i /></span></div>
          <p className="eyebrow">{t('FOR EVERY KIND OF PHONE')}</p><h1>{t('Coastal updates for everyone.')}<br /><span>{t('Even without a smartphone.')}</span></h1><p className="page-lede">{t('Copy a short SMS note or play the briefing aloud to help share coastal information with your crew and community.')}</p>
          <div className="access-grid">
            <article className="feature-card feature-card-input">
              <div className="feature-number">01</div>
              <div className="feature-icon aqua"><Smartphone size={21} /></div>
              <p className="eyebrow">{t('BASIC PHONE')}</p>
              <h2>{t('SMS morning note')}</h2>
              <p>{t('Copy a short safety note to share with a crew member. SMS delivery is not connected.')}</p>
              <div className="sms-box">
                <div className="sms-box-header">
                  <span className="sms-chip">SMS</span>
                  <span className="sms-status">{t(smsSpeechState === 'speaking' ? 'Reading' : smsSpeechState === 'paused' ? 'Paused' : 'Ready')}</span>
                </div>
                <p className="sms-text">{smsText}</p>
                <div className="sms-actions">
                  <button className="outline-action sms-action" onClick={readSmsAloud}><Headphones size={15} />{t('Read')}</button>
                  <button className="outline-action sms-action" onClick={pauseSms}>{smsSpeechState === 'paused' ? <Play size={14} /> : <Pause size={14} />}{smsSpeechState === 'paused' ? t('Resume') : t('Pause')}</button>
                  <button className="outline-action danger-action sms-action" onClick={stopSms}><Square size={12} />{t('Stop')}</button>
                </div>
              </div>
              <div className="mini-form">
                <button className="card-action" onClick={copyBriefing}>{copied ? <Check size={16} /> : <Copy size={16} />}{copied ? t('Copied') : t('Copy message')}</button>
              </div>
            </article>
            <article className="feature-card feature-card-input">
              <div className="feature-number">02</div>
              <div className="feature-icon coral"><Headphones size={21} /></div>
              <p className="eyebrow">{t('ANY PHONE')}</p>
              <h2>{t('Listen to briefing')}</h2>
              <p>{t("Hear the safety note read aloud in your browser's available voice.")}</p>
              <div className="briefing-box">
                <div className="briefing-box-header">
                  <span className="briefing-chip">BRIEFING</span>
                  <span className="briefing-status">{t(speechState === 'speaking' ? 'Reading' : speechState === 'paused' ? 'Paused' : 'Ready')}</span>
                </div>
                <p className="briefing-text-inline">{coastalBriefing}</p>
                <div className="briefing-actions">
                  <button className="outline-action briefing-action" onClick={readAloud}><Headphones size={15} />{t('Read aloud')}</button>
                  <button className="outline-action briefing-action" onClick={pauseBriefing}>{speechState === 'paused' ? <Play size={14} /> : <Pause size={14} />}{speechState === 'paused' ? t('Resume') : t('Pause')}</button>
                  <button className="outline-action danger-action briefing-action" onClick={stopBriefing}><Square size={12} />{t('Stop')}</button>
                </div>
              </div>
            </article>
            <article className="feature-card feature-card-input">
              <div className="feature-number">03</div>
              <div className="feature-icon yellow"><Anchor size={21} /></div>
              <p className="eyebrow">{t('AT YOUR HARBOUR')}</p>
              <h2>{t('Community board')}</h2>
              <p>{t('Review the local checklist before departure. Verify current conditions with harbour staff.')}</p>
              <div className="mini-form mini-form-inline">
                <input type="text" value={t('Harbour check')} readOnly aria-label={t('Harbour board label')} />
                <button className="card-action" onClick={() => setSection('harbour')}>{t('Open harbour board')} <ChevronRight size={16} /></button>
              </div>
            </article>
          </div>
          <div className="local-note"><ShieldAlert size={18} /><p><strong>{t('Always verify locally.')}</strong> {t('SMS delivery and a voice hotline are not connected.')}</p></div>
        </section>}

        {section === 'harbour' && <section className="secondary-page harbour-page">
          <div className="section-stamp harbour-stamp" aria-hidden="true"><span className="stamp-symbol"><Compass size={20} /></span><span className="stamp-copy"><strong>HARBOUR CHART</strong><small>{t(harbour.name).toUpperCase()} · COASTAL CHECK-IN</small></span><span className="chart-coordinates">{harbour.latitude.toFixed(2)}°N<br />{harbour.longitude.toFixed(2)}°E</span></div>
          <p className="eyebrow">{t('Community board')} · {t(harbour.name)}</p><h1>{t('Confirm locally')}<br /><span>{t('before departure.')}</span></h1><p className="page-lede">{t('Use this checklist with your harbour office.')}</p>
          {harbourControls}
          <IncoisAdvisories harbour={harbour} advisoryData={advisoryData} t={t} language={language} />
          <div className="harbour-status-grid">
            <article><span className="status-icon green"><Waves size={19} /></span><p className="eyebrow">{t('SEA STATUS')}</p><strong>{t('Not verified')}</strong><small>{t('Check with harbour office')}</small></article>
            <article><span className="status-icon coral"><ShieldAlert size={19} /></span><p className="eyebrow">{t('OFFICIAL WARNINGS')}</p><strong>{t(advisoryData.headline)}</strong><small>INCOIS</small></article>
            <article><span className="status-icon blue"><Fish size={19} /></span><p className="eyebrow">{t('FISHING ZONES')}</p><strong>{t('No live zone data')}</strong><small>{t('Ask your cooperative')}</small></article>
            <article><span className="status-icon yellow"><Gauge size={19} /></span><p className="eyebrow">{t('MARKET PRICES')}</p><strong>{t('Not available')}</strong><small>{t('Ask at landing centre')}</small></article>
          </div>
          <div className="harbour-checklist"><div><p className="eyebrow">{t('BEFORE YOU LEAVE')}</p><h2>{t('Departure check')}</h2></div><ul><li><Check size={16} />{t('Check official weather and marine warnings')}</li><li><Check size={16} />{t('Confirm sea state with local harbour staff')}</li><li><Check size={16} />{t('Carry communication and safety equipment')}</li><li><Check size={16} />{t('Share your trip plan with someone on shore')}</li></ul><button className="card-action" onClick={() => { setBoatOpen(true); setEditingBoat(false) }}><Ship size={16} />{t('View my boat details')}</button></div>
        </section>}

        {section === 'insights' && <section className="secondary-page data-page">
          <div className="section-stamp insight-stamp" aria-hidden="true"><span className="stamp-symbol"><Gauge size={20} /></span><span className="stamp-copy"><strong>FISHER DATA</strong><small>COAST · CATCH · RETURNS</small></span><span className="data-indicator"><i /><i /><i /></span></div>
          <p className="eyebrow">{t('YOUR SAVED CATCH LOG')}</p><h1>{t('Insights from')}<br /><span>{t('your catch.')}</span></h1><p className="page-lede">{t('Catch, revenue, and profit analysis is calculated from the landing records you save in Catch log. No sample figures are mixed in.')}</p>

          <div className="insight-grid">
            <article className="data-card">
              <div className="data-card-head">
                <div>
                  <p className="eyebrow">{t(allCatchSummary.totalProfit < 0 ? 'NET LOSS' : 'NET PROFIT')}</p>
                  <h3>₹{Math.abs(allCatchSummary.totalProfit).toLocaleString('en-IN')}</h3>
                </div>
                <span className="data-card-icon"><ArrowUpRight size={16} /></span>
              </div>
              <div className="data-card-foot">
                <span className={allCatchSummary.totalProfit < 0 ? 'profit-negative' : 'trend-positive'}>{t(allCatchSummary.totalProfit < 0 ? 'Loss' : 'After expenses')}</span>
                <small>{catchEntries.length} {t(catchEntries.length === 1 ? 'trip recorded' : 'trips recorded')}</small>
              </div>
              <p className="insight-card-note">{t('Net result across all saved records')}</p>
            </article>

            <article className="data-card data-card-featured">
              <div className="data-card-head">
                <div>
                  <p className="eyebrow">{t('TOP EARNING CATCH')}</p>
                  <h3>{speciesInsights[0]?.species ?? t('No catch data yet')}</h3>
                </div>
                <span className="data-card-icon"><Fish size={16} /></span>
              </div>
              <div className="balance-panel">
                <span>{t('Recorded revenue')}</span>
                <strong>₹{(speciesInsights[0]?.revenue ?? 0).toLocaleString('en-IN')}</strong>
              </div>
              <p className="insight-feature-foot">{speciesInsights[0] ? `${speciesInsights[0].catchKg.toLocaleString('en-IN')} kg · ${speciesInsights[0].tripCount} ${t(speciesInsights[0].tripCount === 1 ? 'trip' : 'trips')}` : t('Add records in Catch log to see your top catch.')}</p>
            </article>

            <article className="data-card">
              <div className="data-card-head"><div><p className="eyebrow">{t('TOTAL CATCH')}</p><h3>{allCatchSummary.totalCatchKg.toLocaleString('en-IN')} kg</h3></div><span className="data-card-icon"><Fish size={16} /></span></div>
              <div className="data-card-foot"><span>{t(catchEntries.length ? 'From your log' : 'Waiting for first entry')}</span></div>
              <p className="insight-card-note">{t('All recorded landings combined')}</p>
            </article>

            <article className="data-card">
              <div className="data-card-head"><div><p className="eyebrow">{t('TOTAL REVENUE')}</p><h3>₹{allCatchSummary.totalRevenue.toLocaleString('en-IN')}</h3></div><span className="data-card-icon"><ArrowUpRight size={16} /></span></div>
              <div className="data-card-foot"><span>{t('Before expenses')}</span></div>
              <p className="insight-card-note">{t('Revenue recorded from all saved trips')}</p>
            </article>
          </div>

          <article className="data-chart-panel">
            <div className="data-chart-header">
              <div>
                <p className="eyebrow">{t('MONTHLY CATCH LOG')}</p>
                <h3>{t(insightMetric === 'catch' ? 'Catch weight' : insightMetric === 'net' ? 'Net return' : 'Revenue')}</h3>
              </div>
              <div className="chart-toggle-group">
                <button type="button" className={insightMetric === 'revenue' ? 'chip active' : 'chip'} aria-pressed={insightMetric === 'revenue'} onClick={() => setInsightMetric('revenue')}>{t('Revenue')}</button>
                <button type="button" className={insightMetric === 'net' ? 'chip active' : 'chip'} aria-pressed={insightMetric === 'net'} onClick={() => setInsightMetric('net')}>{t('Net')}</button>
                <button type="button" className={insightMetric === 'catch' ? 'chip active' : 'chip'} aria-pressed={insightMetric === 'catch'} onClick={() => setInsightMetric('catch')}>{t('Catch kg')}</button>
              </div>
            </div>

            {insightPoints.length ? <>
              <svg className="chart-svg" viewBox="0 0 760 250" preserveAspectRatio="none" role="img" aria-label={`Monthly ${insightMetric} analysis from your catch log`}>
                <g className="grid-lines">
                  <line x1="0" x2="760" y1="210" y2="210" />
                  <line x1="0" x2="760" y1="150" y2="150" />
                  <line x1="0" x2="760" y1="90" y2="90" />
                  <line x1="0" x2="760" y1="30" y2="30" />
                </g>
                <line x1="0" x2="760" y1={insightZeroY} y2={insightZeroY} className="insight-zero-line" />
                <g>{insightPoints.map(({ entry, value, x, y }) => {
                  const month = new Date(`${entry.date}T00:00:00`).toLocaleDateString('en-IN', { month: 'long', year: 'numeric' })
                  return <rect key={entry.id} x={x - insightBarWidth / 2} y={Math.min(y, insightZeroY)} width={insightBarWidth} height={Math.max(Math.abs(insightZeroY - y), 2)} rx="4" className={value < 0 ? 'insight-bar negative' : 'insight-bar'}>
                    <title>{`${month}: ${value.toLocaleString('en-IN')}${insightMetric === 'catch' ? ' kg' : ' ₹'}`}</title>
                  </rect>
                })}</g>
              </svg>

              <div className="chart-labels">{insightPoints.map(({ entry }) => <span key={entry.id}>{new Date(`${entry.date}T00:00:00`).toLocaleDateString('en-IN', { month: 'short', year: '2-digit' })}</span>)}</div>
            </> : <div className="tracker-empty insight-chart-empty">{t('Add catch records to see monthly insights here.')}</div>}
          </article>
        </section>}

        {section === 'tracker' && <section className="secondary-page tracker-page">
          <div className="section-stamp tracker-stamp" aria-hidden="true"><span className="stamp-symbol"><BarChart3 size={20} /></span><span className="stamp-copy"><strong>FISHER LOG</strong><small>CATCH · REVENUE · PROFIT & LOSS</small></span><span className="data-indicator"><i /><i /><i /></span></div>
          <p className="eyebrow">{t('YOUR LANDING RECORDS')}</p><h1>{t('Keep the catch,')}<br /><span>{t('know the return.')}</span></h1><p className="page-lede">{t('Record each landing in kilograms, note sales and trip expenses, and see how your returns change over time. Entries stay in this browser.')}</p>

          <div className="tracker-overview">
            <section className="tracker-form-panel">
              <div className="panel-title-row"><div><p className="eyebrow">{t('NEW LANDING')}</p><h2>{t('Record a catch')}</h2></div></div>
              <form className="catch-form" onSubmit={saveCatchEntry}>
                <label>{t('Date')}<input type="date" required value={catchForm.date} onChange={(event) => setCatchForm({ ...catchForm, date: event.target.value })} /></label>
                <label>{t('Fish or catch type')}<input required value={catchForm.species} onChange={(event) => setCatchForm({ ...catchForm, species: event.target.value })} placeholder={t('e.g. Mackerel')} /></label>
                <div className="form-row">
                  <label>{t('Catch weight (kg)')}<input type="number" min="0.1" step="0.1" required value={catchForm.catchKg} onChange={(event) => setCatchForm({ ...catchForm, catchKg: event.target.value })} placeholder="42" /></label>
                  <label>{t('Revenue (₹)')}<input type="number" min="0" step="0.01" required value={catchForm.revenue} onChange={(event) => setCatchForm({ ...catchForm, revenue: event.target.value })} placeholder="6400" /></label>
                </div>
                <label>{t('Trip expenses (₹)')}<input type="number" min="0" step="0.01" required value={catchForm.expenses} onChange={(event) => setCatchForm({ ...catchForm, expenses: event.target.value })} placeholder="2500" /></label>
                <button className="save-button full-width" type="submit"><Plus size={16} />{t('Save catch record')}</button>
              </form>
            </section>

            <section className="tracker-summary-panel">
              <div className="panel-title-row"><div><p className="eyebrow">{t(catchPeriod === 'daily' ? 'DAILY TOTALS' : 'MONTHLY TOTALS')}</p><h2>{t('Fisher summary')}</h2></div></div>
              <div className="tracker-metrics">
                <article><span>{t('Total catch')}</span><strong>{catchSummary.totalCatchKg.toLocaleString('en-IN')} kg</strong></article>
                <article><span>{t('Total revenue')}</span><strong>₹{catchSummary.totalRevenue.toLocaleString('en-IN')}</strong></article>
                <article><span>{t(netProfit < 0 ? 'Net loss' : 'Net profit')}</span><strong className={netProfit < 0 ? 'profit-negative' : 'profit-positive'}>₹{Math.abs(netProfit).toLocaleString('en-IN')}</strong></article>
                <article><span>{t('Revenue per kg')}</span><strong>₹{catchSummary.avgRevenuePerKg.toLocaleString('en-IN')}</strong></article>
              </div>
              <p className="tracker-formula">{t('Net profit or loss = revenue minus recorded expenses.')}</p>
            </section>
          </div>

          <section className="tracker-chart-panel">
            <div className="panel-title-row"><div><p className="eyebrow">{t(catchPeriod === 'daily' ? 'DAILY ENTRIES' : 'MONTHLY CREDITS')}</p><h2>{t('Revenue and net return')}</h2></div><div className="tracker-chart-controls"><div className="tracker-period-toggle" role="group" aria-label={t('Analysis period')}><button type="button" aria-pressed={catchPeriod === 'daily'} className={catchPeriod === 'daily' ? 'selected' : ''} onClick={() => setCatchPeriod('daily')}>{t('Daily')}</button><button type="button" aria-pressed={catchPeriod === 'monthly'} className={catchPeriod === 'monthly' ? 'selected' : ''} onClick={() => setCatchPeriod('monthly')}>{t('Monthly')}</button></div><div className="tracker-legend"><span><i className="legend-revenue" />{t('Revenue')}</span><span><i className="legend-profit" />{t('Net')}</span></div></div></div>
            {chartEntries.length ? <svg className="tracker-chart" viewBox="0 0 760 220" preserveAspectRatio="none" role="img" aria-label="Revenue and net return for recent catch entries">
              <line x1="38" y1={chartY(0)} x2="735" y2={chartY(0)} className="tracker-axis" />
              <line x1="38" y1="25" x2="38" y2="184" className="tracker-axis" />
              {chartEntries.map((entry, index) => {
                const x = 65 + index * (640 / Math.max(chartEntries.length - 1, 1))
                const revenueY = chartY(entry.revenue)
                const netY = chartY(entry.revenue - entry.expenses)
                return <g key={entry.id}>
                  <circle cx={x} cy={revenueY} r="5" className="tracker-revenue-point" />
                  <circle cx={x} cy={netY} r="5" className="tracker-profit-point" />
                  <text x={x} y="207" textAnchor="middle" className="tracker-chart-date">{new Date(`${entry.date}T00:00:00`).toLocaleDateString('en-IN', catchPeriod === 'monthly' ? { month: 'short', year: '2-digit' } : { day: 'numeric', month: 'short' })}</text>
                </g>
              })}
              <path d={chartEntries.map((entry, index) => { const x = 65 + index * (640 / Math.max(chartEntries.length - 1, 1)); const y = chartY(entry.revenue); return `${index ? 'L' : 'M'} ${x} ${y}` }).join(' ')} className="tracker-revenue-line" />
              <path d={chartEntries.map((entry, index) => { const x = 65 + index * (640 / Math.max(chartEntries.length - 1, 1)); const y = chartY(entry.revenue - entry.expenses); return `${index ? 'L' : 'M'} ${x} ${y}` }).join(' ')} className="tracker-profit-line" />
            </svg> : <div className="tracker-empty">{t('Add a landing record to see your revenue and net return trend.')}</div>}
          </section>

          <section className="tracker-records-panel">
            <div className="panel-title-row"><div><p className="eyebrow">{t('CATCH HISTORY')}</p><h2>{t('Saved records')}</h2></div></div>
            {catchEntries.length ? <div className="tracker-table-scroll"><table className="tracker-table">
              <thead><tr><th>{t('Date')}</th><th>{t('Catch')}</th><th>{t('Weight')}</th><th>{t('Revenue')}</th><th>{t('Expenses')}</th><th>{t('Profit / loss')}</th><th /></tr></thead>
              <tbody>{[...catchEntries].reverse().map((entry) => {
                const net = entry.revenue - entry.expenses
                return <tr key={entry.id}><td>{new Date(`${entry.date}T00:00:00`).toLocaleDateString(language === 'kn' ? 'kn-IN' : 'en-IN', { day: 'numeric', month: 'short', year: 'numeric' })}</td><td>{entry.species}</td><td>{entry.catchKg} kg</td><td>₹{entry.revenue.toLocaleString('en-IN')}</td><td>₹{entry.expenses.toLocaleString('en-IN')}</td><td className={net < 0 ? 'profit-negative' : 'profit-positive'}>{net < 0 ? '−' : ''}₹{Math.abs(net).toLocaleString('en-IN')}</td><td><button className="text-button danger-text" type="button" onClick={() => deleteCatchEntry(entry.id)} aria-label={`${t('Delete')} ${entry.species} record`}>{t('Delete')}</button></td></tr>
              })}</tbody>
            </table></div> : <div className="tracker-empty">{t('No records yet. Your saved catch entries and analysis will appear here.')}</div>}
          </section>
          <p className="tracker-disclaimer"><CircleHelp size={14} />{t('Analysis is calculated from the values you enter and stored only on this device.')}</p>
        </section>}

        {section === 'install' && <section className="secondary-page install-page">
          <div className="section-stamp install-stamp" aria-hidden="true"><span className="stamp-symbol"><Smartphone size={20} /></span><span className="stamp-copy"><strong>ON YOUR DEVICE</strong><small>LOCAL PROFILE · QUICK ACCESS</small></span><span className="device-indicator"><i /><i /><i /></span></div>
          <p className="eyebrow">{t('READY WHEN YOU ARE')}</p><h1>{t('Install with ease.')}<br /><span>{t('Start with confidence.')}</span></h1><p className="page-lede">{t('Keep this briefing easy to reach on your phone. Boat details are already stored only in this browser.')}</p>
          <article className="install-card">
            <div className="install-art">
              <div className="install-phone" role="img" aria-label="Phone preview of the MatsyaMitra Today dashboard">
                <div className="phone-screen">
                  <div className="phone-status"><span>{t(harbour.name).toUpperCase()}</span><span className="phone-status-signal"><i /><i /><i /></span></div>
                  <div className="phone-app-brand"><span><Waves size={11} /></span>MatsyaMitra<i /></div>
                  <div className="phone-welcome"><small>{t("TODAY'S COAST")}</small><strong>{t(`Good ${dayPeriod}`)}</strong></div>
                  <div className="phone-sea-card">
                    <small>{t('WAVE HEIGHT')}</small>
                    <strong>{currentConditions.find(({ label }) => label === 'Wave height')?.value ?? '--'}<em>{currentConditions.find(({ label }) => label === 'Wave height')?.unit ?? ''}</em></strong>
                    <span>{t('Current model reading')}</span>
                  </div>
                  <div className="phone-metrics">
                    <div><small>{t('WIND')}</small><strong>{currentConditions.find(({ label }) => label === 'Wind')?.value ?? '--'}<em>{currentConditions.find(({ label }) => label === 'Wind')?.unit ?? ''}</em></strong></div>
                    <div><small>{t('LAST CATCH')}</small><strong>{latestCatchEntry ? `${latestCatchEntry.catchKg} kg` : '--'}</strong></div>
                  </div>
                  <div className="phone-route"><small>{t('TRIP PLAN')}</small><strong>{t(harbour.name)}</strong></div>
                  <div className="phone-bottom-nav"><i /><i /><i /></div>
                </div>
              </div>
            </div>
            <div className="install-copy">
              <span className="eyebrow">{t('PHONE ACCESS')}</span>
              <h2>{t('Install guide')}</h2>
              <p className="install-intro">{t('Use the steps below to add MatsyaMitra to your phone as a shortcut or app.')}</p>
              <ol className="install-steps">
                <li>{t('Open this page in Chrome, Edge, or Safari on your mobile device.')}</li>
                <li>{t('Tap the browser menu button in the top-right corner of the screen.')}</li>
                <li>{t('Select')} <strong>{t('Add to Home Screen')}</strong> {t('or')} <strong>{t('Install app')}</strong>.</li>
                <li>{t('Confirm the pop-up by tapping')} <strong>{t('Add')}</strong> {t('or')} <strong>{t('Install')}</strong>.</li>
                <li>{t('Open the new shortcut from your home screen to use MatsyaMitra like a regular app.')}</li>
              </ol>
            </div>
          </article>
          <div className="privacy-line"><Check size={16} /><span>{t('Your boat profile stays on this device. No account or cloud sync is configured.')}</span></div>
        </section>}

        {section === 'demo' && <section className="secondary-page demo-page">
          <div className="section-stamp demo-stamp" aria-hidden="true"><span className="stamp-symbol"><Play size={20} /></span><span className="stamp-copy"><strong>MATSYAMITRA WALKTHROUGH</strong><small>FEATURES · HOW TO USE</small></span><span className="demo-duration">{demoDuration === null ? 'VIDEO DEMO' : formatVideoDuration(demoDuration)}</span></div>
          <p className="eyebrow">{t('OUR STORY')}</p>
          <h1>{t('The idea behind')}<br /><span>MatsyaMitra</span></h1>
          <p className="page-lede">{t('Get to know the idea and journey behind MatsyaMitra, and the fishing communities it aims to support.')}</p>
          <div className="demo-video-card">
            <video className="demo-video" controls preload="metadata" playsInline aria-label={t('MatsyaMitra app walkthrough video')} onLoadedMetadata={(event) => {
              const { duration } = event.currentTarget
              setDemoDuration(Number.isFinite(duration) ? duration : null)
            }}>
              <source src="/matsyamitra-demo.mp4" type="video/mp4" />
              {t('Your browser does not support video playback.')}
            </video>
          </div>
        </section>}
      </main>

      <footer className="app-footer"><a className="footer-brand" href="#today" onClick={() => setSection('today')}><Waves size={17} />MatsyaMitra</a><span>{t('Community coastal companion')}</span><span>{t('Model guidance is not a safety warning.')}</span></footer>

      <nav className="mobile-nav" aria-label="Main navigation">
        {navItems.map(({ id, label, icon: Icon }) => <button className={section === id ? 'mobile-nav-item active' : 'mobile-nav-item'} key={id} onClick={() => setSection(id)}><Icon size={19} /><span>{t(label)}</span></button>)}
      </nav>
      {notice && <div className="toast" role="status"><Check size={16} />{notice}</div>}
    </div>
  )
}

export default App
