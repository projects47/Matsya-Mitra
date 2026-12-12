import { describe, expect, it } from 'vitest'
import { calculateCatchSummary, calculateProfitLoss, groupCatchEntriesByMonth, summarizeCatchBySpecies } from './catchTracker'

describe('catch tracker helpers', () => {
  it('calculates total catch, revenue and profit from a roster of entries', () => {
    const summary = calculateCatchSummary([
      { id: '1', date: '2026-10-01', species: 'Mackerel', catchKg: 42, revenue: 6300, expenses: 2200 },
      { id: '2', date: '2026-10-02', species: 'Prawns', catchKg: 28, revenue: 7100, expenses: 2800 },
      { id: '3', date: '2026-10-03', species: 'Pomfret', catchKg: 31, revenue: 8600, expenses: 3400 },
    ])

    expect(summary.totalCatchKg).toBe(101)
    expect(summary.totalRevenue).toBe(22000)
    expect(summary.totalProfit).toBe(13600)
    expect(summary.avgRevenuePerKg).toBe(217.82)
  })

  it('flags a loss when expenses exceed revenue', () => {
    const status = calculateProfitLoss(4800, 6100)

    expect(status.net).toBe(-1300)
    expect(status.label).toBe('Loss')
  })

  it('groups daily catch records into monthly totals', () => {
    const monthly = groupCatchEntriesByMonth([
      { id: '1', date: '2026-10-01', species: 'Mackerel', catchKg: 42, revenue: 6300, expenses: 2200 },
      { id: '2', date: '2026-10-18', species: 'Prawns', catchKg: 28, revenue: 7100, expenses: 2800 },
      { id: '3', date: '2026-11-03', species: 'Pomfret', catchKg: 31, revenue: 8600, expenses: 3400 },
    ])

    expect(monthly).toHaveLength(2)
    expect(monthly[0]).toMatchObject({ date: '2026-10-01', catchKg: 70, revenue: 13400, expenses: 5000, species: '2 trips' })
    expect(monthly[1]).toMatchObject({ date: '2026-11-01', catchKg: 31, revenue: 8600, expenses: 3400, species: '1 trip' })
  })

  it('ranks species by recorded revenue and combines repeated species', () => {
    const rankedSpecies = summarizeCatchBySpecies([
      { id: '1', date: '2026-10-01', species: 'Mackerel', catchKg: 42, revenue: 6300, expenses: 2200 },
      { id: '2', date: '2026-10-02', species: 'mackerel', catchKg: 28, revenue: 7100, expenses: 2800 },
      { id: '3', date: '2026-10-03', species: 'Prawns', catchKg: 31, revenue: 8600, expenses: 3400 },
    ])

    expect(rankedSpecies[0]).toMatchObject({ species: 'Mackerel', catchKg: 70, revenue: 13400, tripCount: 2 })
    expect(rankedSpecies[1]).toMatchObject({ species: 'Prawns', revenue: 8600, tripCount: 1 })
  })
})
