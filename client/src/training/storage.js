import { emptyStats, normalizeStats } from '@engine/index.js'

const KEY = 'th.training.hero.v1'

export function loadStats() {
  try {
    const raw = localStorage.getItem(KEY)
    if (!raw) return emptyStats()
    return normalizeStats(JSON.parse(raw))
  } catch {
    return emptyStats()
  }
}

export function saveStats(stats) {
  const next = normalizeStats(stats)
  localStorage.setItem(KEY, JSON.stringify(next))
  return next
}

export function clearStats() {
  localStorage.removeItem(KEY)
  return emptyStats()
}
