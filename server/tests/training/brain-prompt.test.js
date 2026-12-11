import { describe, expect, it } from 'vitest'
import { buildSpot, noteFromHand, parseActionText } from '../../src/training/brain-prompt.js'
import { cardsLabel } from '../../src/training/cards.js'
import { createTable, startHand } from '../../src/training/hand.js'
import { emptyStats } from '../../src/training/stats.js'

describe('brain prompt', () => {
  it('reads one json action out of surrounding text', () => {
    expect(parseActionText('想了想 {"type":"raise","amount":80}')).toEqual({ type: 'raise', amount: 80 })
    expect(parseActionText('{"type":"check"}')).toEqual({ type: 'check', amount: undefined })
    expect(parseActionText('没有动作')).toBeNull()
    expect(parseActionText('{"type":"allin"}')).toBeNull()
  })

  it('records public actions without hole cards', () => {
    const note = noteFromHand({
      review: { handNumber: 2, ledger: [{ seatId: 'lag', street: 'preflop', type: 'raise' }] },
      seats: [{ id: 'lag', name: '松凶', styleId: 'lag' }],
      result: { type: 'fold' },
    })
    expect(note).toBe('第2手：翻牌前松凶加注。无人摊牌')
  })

  it('shows only the acting seat hole cards', () => {
    const state = startHand(createTable({ seed: 3 }))
    const seatIndex = state.seats.findIndex((seat) => !seat.isHuman)
    const text = buildSpot({
      state,
      seatIndex,
      stats: emptyStats(),
      memoryLines: ['松凶爱加注'],
    })
    const seat = state.seats[seatIndex]
    expect(text).toContain(cardsLabel(seat.hole))
    expect(text).toContain('松凶爱加注')
    for (const other of state.seats) {
      if (other.id === seat.id) continue
      expect(text).not.toContain(cardsLabel(other.hole))
    }
  })
})
