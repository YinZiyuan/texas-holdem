export function emptyStats() {
  return {
    hands: 0,
    vpip: 0,
    pfr: 0,
    betsRaises: 0,
    calls: 0,
    facedBet: 0,
    foldsToBet: 0,
    cbetFaced: 0,
    cbetFolds: 0,
  }
}

export function normalizeStats(raw) {
  const base = emptyStats()
  if (!raw || typeof raw !== 'object') return base
  for (const key of Object.keys(base)) {
    const n = Number(raw[key])
    base[key] = Number.isFinite(n) && n >= 0 ? Math.floor(n) : 0
  }
  return base
}

function ratio(n, d) {
  return d > 0 ? n / d : null
}

export function projectStats(stats) {
  const s = normalizeStats(stats)
  return {
    hands: s.hands,
    vpip: ratio(s.vpip, s.hands),
    pfr: ratio(s.pfr, s.hands),
    aggression: ratio(s.betsRaises, s.betsRaises + s.calls),
    betsRaises: s.betsRaises,
    calls: s.calls,
    foldToBet: ratio(s.foldsToBet, s.facedBet),
    facedBet: s.facedBet,
    foldToCbet: ratio(s.cbetFolds, s.cbetFaced),
    cbetFaced: s.cbetFaced,
  }
}

/**
 * Update the hero model from one finished hand.
 * Only actions the hero actually took are counted. Blinds are not voluntary.
 */
export function applyHandToStats(stats, review) {
  const next = normalizeStats(stats)
  next.hands += 1
  if (!review || !Array.isArray(review.ledger)) return next

  const hero = review.ledger.filter((e) => e.seatId === 'hero')
  const pre = hero.filter((e) => e.street === 'preflop')
  if (pre.some((e) => e.type === 'call' || e.type === 'bet' || e.type === 'raise')) next.vpip += 1
  if (pre.some((e) => e.type === 'bet' || e.type === 'raise')) next.pfr += 1

  for (const e of hero) {
    if (e.street === 'preflop') continue
    if (e.type === 'bet' || e.type === 'raise') next.betsRaises += 1
    if (e.type === 'call') next.calls += 1
  }

  for (const e of hero) {
    if (e.toCall > 0 && (e.type === 'fold' || e.type === 'call' || e.type === 'raise')) {
      next.facedBet += 1
      if (e.type === 'fold') next.foldsToBet += 1
    }
  }

  const aggressor = review.preflopAggressor
  if (aggressor && aggressor !== 'hero') {
    const flop = review.ledger.filter((e) => e.street === 'flop')
    const cbetAt = flop.findIndex((e) => e.seatId === aggressor && (e.type === 'bet' || e.type === 'raise'))
    if (cbetAt >= 0) {
      const answer = flop.slice(cbetAt + 1).find((e) => e.seatId === 'hero')
      if (answer) {
        next.cbetFaced += 1
        if (answer.type === 'fold') next.cbetFolds += 1
      }
    }
  }

  return next
}
