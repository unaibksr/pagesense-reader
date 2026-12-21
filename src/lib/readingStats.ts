export interface ReadingStats {
  streakDays: number
  lastReadDate: string // YYYY-MM-DD
  todayDate: string
  todaySeconds: number
  todayWordsLookedUp: number
  totalWordsLookedUp: number
  dailyGoalMinutes: number
  weeklySeconds: Record<string, number> // YYYY-MM-DD -> seconds
}

const STATS_KEY = 'pagesense-stats-v1'

function todayKey(date = new Date()): string {
  const y = date.getFullYear()
  const m = String(date.getMonth() + 1).padStart(2, '0')
  const d = String(date.getDate()).padStart(2, '0')
  return `${y}-${m}-${d}`
}

function yesterdayKey(): string {
  const d = new Date()
  d.setDate(d.getDate() - 1)
  return todayKey(d)
}

export function createDefaultStats(): ReadingStats {
  const today = todayKey()
  return {
    streakDays: 0,
    lastReadDate: '',
    todayDate: today,
    todaySeconds: 0,
    todayWordsLookedUp: 0,
    totalWordsLookedUp: 0,
    dailyGoalMinutes: 10,
    weeklySeconds: {},
  }
}

export function loadReadingStats(): ReadingStats {
  try {
    const raw = localStorage.getItem(STATS_KEY)
    if (!raw) return createDefaultStats()
    const parsed = JSON.parse(raw) as Partial<ReadingStats>
    const base = createDefaultStats()
    const today = todayKey()
    const merged: ReadingStats = {
      ...base,
      ...parsed,
      weeklySeconds: parsed.weeklySeconds ?? {},
    }
    if (merged.todayDate !== today) {
      merged.todayDate = today
      merged.todaySeconds = 0
      merged.todayWordsLookedUp = 0
      // Reset streak if missed more than 1 day
      if (merged.lastReadDate && merged.lastReadDate !== yesterdayKey() && merged.lastReadDate !== today) {
        merged.streakDays = 0
      }
    }
    return merged
  } catch {
    return createDefaultStats()
  }
}

function saveStats(stats: ReadingStats): void {
  try {
    localStorage.setItem(STATS_KEY, JSON.stringify(stats))
  } catch {
    // ignore quota errors
  }
}

export function recordReadingSeconds(seconds: number): ReadingStats {
  const stats = loadReadingStats()
  const today = todayKey()
  const safe = Math.max(0, Math.min(300, Math.round(seconds)))
  if (safe <= 0) return stats

  if (stats.lastReadDate !== today) {
    if (stats.lastReadDate === yesterdayKey()) {
      stats.streakDays = Math.max(1, stats.streakDays + 1)
    } else {
      stats.streakDays = 1
    }
    stats.lastReadDate = today
  }

  stats.todaySeconds += safe
  stats.weeklySeconds[today] = (stats.weeklySeconds[today] ?? 0) + safe

  // Keep only last 14 days
  const keys = Object.keys(stats.weeklySeconds).sort()
  while (keys.length > 14) {
    const old = keys.shift()
    if (old) delete stats.weeklySeconds[old]
  }

  saveStats(stats)
  return stats
}

export function recordWordLookup(): ReadingStats {
  const stats = loadReadingStats()
  const today = todayKey()
  if (stats.lastReadDate !== today) {
    if (stats.lastReadDate === yesterdayKey()) {
      stats.streakDays = Math.max(1, stats.streakDays + 1)
    } else {
      stats.streakDays = 1
    }
    stats.lastReadDate = today
  }
  stats.todayWordsLookedUp += 1
  stats.totalWordsLookedUp += 1
  saveStats(stats)
  return stats
}

export function updateDailyGoal(minutes: number): ReadingStats {
  const stats = loadReadingStats()
  stats.dailyGoalMinutes = Math.max(5, Math.min(120, Math.round(minutes)))
  saveStats(stats)
  return stats
}

export function estimateReadingMinutes(text: string, wpm = 190): number {
  const words = (text.match(/\S+/g) ?? []).length
  return Math.max(1, Math.round(words / wpm))
}

export function getLast7Days(stats: ReadingStats): Array<{ key: string; label: string; minutes: number }> {
  const labels = ['S', 'M', 'T', 'W', 'T', 'F', 'S']
  const out: Array<{ key: string; label: string; minutes: number }> = []
  for (let i = 6; i >= 0; i--) {
    const d = new Date()
    d.setDate(d.getDate() - i)
    const k = todayKey(d)
    const secs = k === stats.todayDate ? stats.todaySeconds : (stats.weeklySeconds[k] ?? 0)
    out.push({
      key: k,
      label: labels[d.getDay()],
      minutes: Math.round(secs / 60),
    })
  }
  return out
}
