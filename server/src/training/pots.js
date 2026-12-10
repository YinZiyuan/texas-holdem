import { compareHands } from '../game/hand-evaluator.js'

/**
 * Split a hand's contributions into main pot and side pots.
 * Folded players' chips stay in the amounts, but they are never eligible.
 * A level with no eligible player (dead money) is pushed into the previous pot.
 */
export function buildPots(contributions, foldedIds = []) {
  const folded = new Set(foldedIds)
  const entries = Object.entries(contributions).filter(([, n]) => n > 0)
  if (entries.length === 0) return []

  const levels = [...new Set(entries.map(([, n]) => n))].sort((a, b) => a - b)
  const pots = []
  let prev = 0

  for (const level of levels) {
    const contributors = entries.filter(([, n]) => n >= level)
    const slice = (level - prev) * contributors.length
    const eligible = contributors.map(([id]) => id).filter((id) => !folded.has(id))
    if (slice > 0) {
      if (eligible.length === 0 && pots.length > 0) {
        pots[pots.length - 1].amount += slice
      } else if (eligible.length > 0) {
        pots.push({ amount: slice, eligible })
      } else {
        pots.push({ amount: slice, eligible: [] })
      }
    }
    prev = level
  }

  return pots.filter((p) => p.amount > 0)
}

/** Odd chips go to winners in seat order, starting left of the button. */
export function splitChips(amount, winnerIds, seatIds, button) {
  const n = winnerIds.length
  const base = Math.floor(amount / n)
  let rem = amount - base * n
  const awards = Object.fromEntries(winnerIds.map((id) => [id, base]))
  if (rem === 0) return awards

  const start = (button + 1) % seatIds.length
  for (let i = 0; i < seatIds.length && rem > 0; i++) {
    const id = seatIds[(start + i) % seatIds.length]
    if (awards[id] != null) {
      awards[id] += 1
      rem -= 1
    }
  }
  return awards
}

export function awardShowdown({ contributions, foldedIds, hands, seatIds, button }) {
  const pots = buildPots(contributions, foldedIds)
  const awards = Object.fromEntries(seatIds.map((id) => [id, 0]))
  const potResults = []

  for (const pot of pots) {
    const contenders = pot.eligible.filter((id) => hands[id])
    if (contenders.length === 0) {
      potResults.push({ amount: pot.amount, eligible: pot.eligible, winners: [] })
      continue
    }
    let bestId = contenders[0]
    const winners = [bestId]
    for (const id of contenders.slice(1)) {
      const cmp = compareHands(hands[id], hands[bestId])
      if (cmp > 0) {
        bestId = id
        winners.length = 0
        winners.push(id)
      } else if (cmp === 0) {
        winners.push(id)
      }
    }
    const split = splitChips(pot.amount, winners, seatIds, button)
    for (const [id, n] of Object.entries(split)) awards[id] += n
    potResults.push({
      amount: pot.amount,
      eligible: [...pot.eligible],
      winners: Object.entries(split).map(([id, amount]) => ({ id, amount })),
    })
  }

  const pot = Object.values(contributions).reduce((sum, n) => sum + n, 0)
  const given = Object.values(awards).reduce((sum, n) => sum + n, 0)
  if (given !== pot) {
    throw new Error(`奖池分配不一致：底池 ${pot}，发出 ${given}`)
  }
  return { pots: potResults, awards, pot }
}
