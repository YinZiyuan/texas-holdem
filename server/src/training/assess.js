import { getBestHand } from '../game/hand-evaluator.js'

const BASE = {
  royal_flush: 0.99,
  straight_flush: 0.97,
  four_of_a_kind: 0.94,
  full_house: 0.9,
  flush: 0.84,
  straight: 0.76,
  three_of_a_kind: 0.68,
  two_pair: 0.6,
  one_pair: 0.4,
  high_card: 0.12,
}

function madeScore(hole, board) {
  const best = getBestHand(hole, board)
  let score = BASE[best.rank] ?? 0.12
  if (best.rank === 'one_pair') {
    const pair = best.tiebreakers[0]
    const top = Math.max(...board.map((c) => c.value))
    const pocket = hole[0].value === hole[1].value
    const kicker = best.tiebreakers[1] || 0
    if (pair > top) score = 0.64
    else if (pair === top) score = kicker >= 12 ? 0.56 : 0.5
    else if (pocket) score = 0.42
    else score = 0.34
  }
  return { score, rank: best.rank, tiebreakers: best.tiebreakers }
}

function drawKind(hole, board) {
  if (board.length < 3) return null
  const set = new Set([...hole, ...board].map((c) => c.value))
  if (set.has(14)) set.add(1)
  const holeSet = new Set(hole.flatMap((c) => (c.value === 14 ? [14, 1] : [c.value])))

  let oesd = false
  let gut = false
  for (let start = 1; start <= 10; start++) {
    const seq = [start, start + 1, start + 2, start + 3]
    if (!seq.every((v) => set.has(v))) continue
    if (!seq.some((v) => holeSet.has(v))) continue
    const outs = [start - 1, start + 4].filter((v) => v >= 1 && v <= 14)
    if (outs.length >= 2) oesd = true
    else if (outs.length === 1) gut = true
  }
  for (let start = 1; start <= 10; start++) {
    const seq = [0, 1, 2, 3, 4].map((d) => start + d)
    const missing = seq.filter((v) => !set.has(v))
    if (missing.length !== 1) continue
    if (missing[0] === seq[0] || missing[0] === seq[4]) continue
    if (!seq.some((v) => set.has(v) && holeSet.has(v))) continue
    gut = true
  }
  if (oesd) return 'oesd'
  if (gut) return 'gutshot'
  return null
}

function flushDraw(hole, board) {
  if (board.length < 3) return false
  const counts = {}
  for (const c of [...hole, ...board]) counts[c.suit] = (counts[c.suit] || 0) + 1
  return Object.entries(counts).some(([suit, n]) => n === 4 && hole.some((c) => c.suit === suit))
}

/** Rough made-hand and draw strength in 0..1. Preflop returns a neutral made score. */
export function assessHand(hole, board) {
  if (!board || board.length < 3) {
    return { made: 0.4, draw: 0, rank: null, drawKind: null }
  }
  const made = madeScore(hole, board)
  const kind = made.score >= 0.76 ? null : drawKind(hole, board)
  const flush = made.score >= 0.84 ? false : flushDraw(hole, board)
  let draw = 0
  if (kind === 'oesd') draw += 0.16
  if (kind === 'gutshot') draw += 0.07
  if (flush) draw += 0.18
  return { made: made.score, draw, rank: made.rank, drawKind: kind }
}
