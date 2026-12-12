import { useEffect, useState } from 'react'
import { Bell, ChevronRight } from 'lucide-react'
import type { Harbour } from './harbours'
import { advisoriesForHarbour, fetchIncoisAdvisories, incoisAdvisoryUrl } from './incois'

type Feed =
  | { status: 'loading' | 'unavailable' }
  | { status: 'ready'; advisories: Awaited<ReturnType<typeof fetchIncoisAdvisories>>; checkedAt: number }

export function useIncoisAdvisories(harbour: Harbour, refreshKey: number) {
  const [feed, setFeed] = useState<Feed>({ status: 'loading' })
  const [now, setNow] = useState(Date.now)

  useEffect(() => {
    let active = true
    let request: AbortController | undefined
    const checkFeed = async () => {
      if (request || document.visibilityState === 'hidden') return
      const controller = new AbortController()
      request = controller
      const timeout = window.setTimeout(() => controller.abort(), 12000)
      try {
        const advisories = await fetchIncoisAdvisories(controller.signal)
        const checkedAt = Date.now()
        if (active) {
          setNow(checkedAt)
          setFeed({ status: 'ready', advisories, checkedAt })
        }
      } catch {
        if (active) setFeed({ status: 'unavailable' })
      } finally {
        window.clearTimeout(timeout)
        request = undefined
      }
    }

    void checkFeed()
    const polling = window.setInterval(checkFeed, 5 * 60 * 1000)
    const clock = window.setInterval(() => setNow(Date.now()), 30 * 1000)
    document.addEventListener('visibilitychange', checkFeed)
    return () => {
      active = false
      request?.abort()
      window.clearInterval(polling)
      window.clearInterval(clock)
      document.removeEventListener('visibilitychange', checkFeed)
    }
  }, [refreshKey])

  const advisories = feed.status === 'ready' ? advisoriesForHarbour(feed.advisories, harbour, now) : []
  const headline = feed.status === 'loading' ? 'Checking INCOIS advisories'
    : feed.status === 'unavailable' ? 'INCOIS feed unavailable'
    : advisories.length ? 'Advisories for this coast' : 'No current advisories listed'
  return { feed, advisories, headline, now }
}

export function IncoisAdvisories({ harbour, advisoryData, t, language }: {
  harbour: Harbour
  advisoryData: ReturnType<typeof useIncoisAdvisories>
  t: (text: string) => string
  language: string
}) {
  const { advisories, feed, headline, now } = advisoryData
  const formatter = new Intl.DateTimeFormat(language === 'kn' ? 'kn-IN' : 'en-IN', {
    dateStyle: 'medium', timeStyle: 'short', timeZone: 'Asia/Kolkata',
  })

  return (
    <article className={`advisory-panel incois-panel${advisories.length ? ' incois-panel-alert' : ''}`}>
      <div className="advisory-top"><span className="advisory-icon"><Bell size={17} /></span><span className="eyebrow">{t('OFFICIAL INCOIS ADVISORIES')}</span></div>
      <div role="status"><h3>{t(headline)}</h3><p>{t(harbour.district)}, {t(harbour.state)}{feed.status === 'ready' && ` · ${t('Checked')} ${formatter.format(feed.checkedAt)} IST`}</p></div>
      {advisories.length > 0 && <ul className="incois-advisories">
        {advisories.map((advisory, index) => <li key={`${advisory.title}-${index}`}>
          <strong>{advisory.title}</strong>
          <small>{advisory.startsAt === null ? t('Validity not confirmed') : advisory.startsAt > now ? t('Upcoming') : t('In effect')}{advisory.issued && ` · ${t('Issued')} ${advisory.issued}`}</small>
          <p>{advisory.message}</p>
        </li>)}
      </ul>}
      <p>{t('High waves and swell surge only. Checked every five minutes while open. No notice is not an all-clear.')}</p>
      <a href={incoisAdvisoryUrl} target="_blank" rel="noreferrer">{t('View official INCOIS bulletin')} <ChevronRight size={15} /></a>
    </article>
  )
}
