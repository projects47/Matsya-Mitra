export type CatchEntry = {
  id: string
  date: string
  species: string
  catchKg: number
  revenue: number
  expenses: number
}

export type CatchSummary = {
  totalCatchKg: number
  totalRevenue: number
  totalProfit: number
  avgRevenuePerKg: number
}

export type SpeciesCatchSummary = {
  species: string
  catchKg: number
  revenue: number
  expenses: number
  tripCount: number
}

export function summarizeCatchBySpecies(entries: CatchEntry[]): SpeciesCatchSummary[] {
  const speciesTotals = new Map<string, SpeciesCatchSummary>()

  entries.forEach((entry) => {
    const key = entry.species.trim().toLocaleLowerCase()
    const summary = speciesTotals.get(key) ?? {
      species: entry.species.trim(),
      catchKg: 0,
      revenue: 0,
      expenses: 0,
      tripCount: 0,
    }

    summary.catchKg += Number(entry.catchKg || 0)
    summary.revenue += Number(entry.revenue || 0)
    summary.expenses += Number(entry.expenses || 0)
    summary.tripCount += 1
    speciesTotals.set(key, summary)
  })

  return [...speciesTotals.values()].sort((a, b) => b.revenue - a.revenue)
}

export function groupCatchEntriesByMonth(entries: CatchEntry[]): CatchEntry[] {
  const monthlyEntries = new Map<string, CatchEntry & { tripCount: number }>()

  entries.forEach((entry) => {
    const month = entry.date.slice(0, 7)
    const monthly = monthlyEntries.get(month) ?? {
      id: month,
      date: `${month}-01`,
      species: '',
      catchKg: 0,
      revenue: 0,
      expenses: 0,
      tripCount: 0,
    }

    monthly.catchKg += Number(entry.catchKg || 0)
    monthly.revenue += Number(entry.revenue || 0)
    monthly.expenses += Number(entry.expenses || 0)
    monthly.tripCount += 1
    monthlyEntries.set(month, monthly)
  })

  return [...monthlyEntries.values()]
    .sort((a, b) => a.date.localeCompare(b.date))
    .map(({ tripCount, ...entry }) => ({ ...entry, species: `${tripCount} ${tripCount === 1 ? 'trip' : 'trips'}` }))
}

export function calculateCatchSummary(entries: CatchEntry[]): CatchSummary {
  const totalCatchKg = entries.reduce((sum, entry) => sum + Number(entry.catchKg || 0), 0)
  const totalRevenue = entries.reduce((sum, entry) => sum + Number(entry.revenue || 0), 0)
  const totalExpenses = entries.reduce((sum, entry) => sum + Number(entry.expenses || 0), 0)
  const totalProfit = totalRevenue - totalExpenses
  const avgRevenuePerKg = totalCatchKg > 0 ? Number(((totalRevenue / totalCatchKg) * 100) / 100) : 0

  return {
    totalCatchKg,
    totalRevenue,
    totalProfit,
    avgRevenuePerKg: Number(avgRevenuePerKg.toFixed(2)),
  }
}

export function calculateProfitLoss(revenue: number, expenses: number) {
  const net = revenue - expenses
  return {
    net,
    label: net >= 0 ? 'Profit' : 'Loss',
  }
}
