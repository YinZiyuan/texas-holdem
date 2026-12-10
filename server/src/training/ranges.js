const ORDER = 'AKQJT98765432'
const VALUE = Object.fromEntries([...ORDER].map((r, i) => [r, 14 - i]))
const POINTS = { 14: 10, 13: 8, 12: 7, 11: 6, 10: 5, 9: 4.5, 8: 4, 7: 3.5, 6: 3, 5: 2.5, 4: 2, 3: 1.5, 2: 1 }

export function chenScore(v1, v2, suited) {
  const hi = Math.max(v1, v2)
  const lo = Math.min(v1, v2)
  if (v1 === v2) return Math.max(5, POINTS[hi] * 2) + (hi - 2) * 0.01
  let score = POINTS[hi]
  if (suited) score += 2
  const gap = hi - lo - 1
  if (gap === 0) score += 1
  else if (gap === 2) score -= 1
  else if (gap === 3) score -= 2
  else if (gap >= 4) score -= 4
  if (hi < 12 && gap === 0) score += 1
  return score
}

function allClasses() {
  const list = []
  for (let i = 0; i < ORDER.length; i++) {
    for (let j = i; j < ORDER.length; j++) {
      const hi = ORDER[i]
      const lo = ORDER[j]
      if (i === j) {
        list.push({ label: hi + lo, score: chenScore(VALUE[hi], VALUE[lo], false) })
      } else {
        list.push({ label: hi + lo + 's', score: chenScore(VALUE[hi], VALUE[lo], true) })
        list.push({ label: hi + lo + 'o', score: chenScore(VALUE[hi], VALUE[lo], false) })
      }
    }
  }
  list.sort((a, b) => b.score - a.score || a.label.localeCompare(b.label))
  return list
}

const RANKED = allClasses()
const RANK_OF = Object.fromEntries(RANKED.map((c, i) => [c.label, i + 1]))

export function handClassFromCards(c1, c2) {
  const r = (rank) => (rank === '10' ? 'T' : rank)
  const a = r(c1.rank)
  const b = r(c2.rank)
  const ia = ORDER.indexOf(a)
  const ib = ORDER.indexOf(b)
  const hi = ia < ib ? a : b
  const lo = ia < ib ? b : a
  if (hi === lo) return hi + lo
  return hi + lo + (c1.suit === c2.suit ? 's' : 'o')
}

/** 1 is the best starting hand, 169 the worst. */
export function handRank(cls) {
  const rank = RANK_OF[cls]
  if (!rank) throw new Error(`unknown hand class ${cls}`)
  return rank
}

export function handRankOfCards(c1, c2) {
  return handRank(handClassFromCards(c1, c2))
}
