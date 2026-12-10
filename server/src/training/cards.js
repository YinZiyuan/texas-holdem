import { createDeck } from '../game/deck.js'

const RANK_VALUE = {
  2: 2, 3: 3, 4: 4, 5: 5, 6: 6, 7: 7, 8: 8, 9: 9, 10: 10,
  J: 11, Q: 12, K: 13, A: 14,
}

const SUIT_SYMBOL = {
  spades: '♠',
  hearts: '♥',
  diamonds: '♦',
  clubs: '♣',
}

export function card(rank, suit) {
  const value = RANK_VALUE[rank]
  if (!value || !SUIT_SYMBOL[suit]) throw new Error(`bad card ${rank} ${suit}`)
  return {
    rank: String(rank),
    suit,
    id: `${rank}${suit[0].toUpperCase()}`,
    value,
  }
}

export function cardLabel(c) {
  if (!c) return ''
  const rank = c.rank === '10' ? '10' : c.rank
  return `${rank}${SUIT_SYMBOL[c.suit] || ''}`
}

export function cardsLabel(cards) {
  return (cards || []).map(cardLabel).join(' ')
}

export { createDeck }

/** Deterministic LCG step. Same seed always yields the same value. */
export function nextRand(seed) {
  const s = (Math.imul(seed >>> 0, 1664525) + 1013904223) >>> 0
  return { value: s / 4294967296, seed: s }
}

export function shuffleSeeded(deck, seed) {
  const arr = [...deck]
  let s = seed >>> 0
  for (let i = arr.length - 1; i > 0; i--) {
    const rolled = nextRand(s)
    s = rolled.seed
    const j = Math.floor(rolled.value * (i + 1))
    ;[arr[i], arr[j]] = [arr[j], arr[i]]
  }
  return { deck: arr, seed: s }
}

/**
 * Build a deck in deal order (two passes from the small blind, then
 * burn/flop/burn/turn/burn/river) so tests can name hole cards and the board.
 */
export function scriptDeck({ seats, button = 0, holes, board, burns }) {
  const n = seats
  const sb = n === 2 ? button : (button + 1) % n
  const deck = []
  for (let pass = 0; pass < 2; pass++) {
    for (let i = 0; i < n; i++) {
      deck.push(holes[(sb + i) % n][pass])
    }
  }
  const [b0, b1, b2] = burns
  deck.push(b0, board[0], board[1], board[2], b1, board[3], b2, board[4])
  return deck
}
