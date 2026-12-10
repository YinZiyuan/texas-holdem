import { describe, it, expect } from 'vitest'
import { evaluateHand, compareHands, getBestHand } from '../../src/game/hand-evaluator.js'
import { card } from '../../src/training/cards.js'
import { handTitle } from '../../src/training/hand.js'

const c = card

describe('evaluateHand', () => {
  it('scores a wheel below a six-high straight', () => {
    const wheel = evaluateHand([c('A', 'spades'), c('2', 'hearts'), c('3', 'diamonds'), c('4', 'clubs'), c('5', 'hearts')])
    const six = evaluateHand([c('6', 'spades'), c('5', 'hearts'), c('4', 'diamonds'), c('3', 'clubs'), c('2', 'spades')])
    expect(wheel.rank).toBe('straight')
    expect(wheel.tiebreakers[0]).toBe(5)
    expect(compareHands(six, wheel)).toBeGreaterThan(0)
  })

  it('scores a wheel straight flush below a steel wheel', () => {
    const wheel = evaluateHand([c('A', 'hearts'), c('2', 'hearts'), c('3', 'hearts'), c('4', 'hearts'), c('5', 'hearts')])
    const higher = evaluateHand([c('9', 'spades'), c('8', 'spades'), c('7', 'spades'), c('6', 'spades'), c('5', 'spades')])
    expect(wheel.rank).toBe('straight_flush')
    expect(wheel.rank).not.toBe('royal_flush')
    expect(compareHands(higher, wheel)).toBeGreaterThan(0)
  })

  it('uses the kicker when pairs tie', () => {
    const aceKing = evaluateHand([c('A', 'spades'), c('A', 'hearts'), c('K', 'diamonds'), c('7', 'clubs'), c('3', 'spades')])
    const aceQueen = evaluateHand([c('A', 'diamonds'), c('A', 'clubs'), c('Q', 'hearts'), c('7', 'diamonds'), c('3', 'hearts')])
    expect(compareHands(aceKing, aceQueen)).toBeGreaterThan(0)
    expect(handTitle(aceKing)).toBe('一对 A')
  })

  it('picks trips over two pair from seven cards', () => {
    const best = getBestHand(
      [c('9', 'spades'), c('9', 'hearts')],
      [c('9', 'diamonds'), c('A', 'clubs'), c('A', 'spades'), c('4', 'hearts'), c('2', 'clubs')],
    )
    expect(best.rank).toBe('full_house')
  })

  it('splits when both players play the same board straight', () => {
    const board = [c('A', 'spades'), c('K', 'diamonds'), c('Q', 'hearts'), c('J', 'clubs'), c('10', 'spades')]
    const a = getBestHand([c('2', 'hearts'), c('3', 'clubs')], board)
    const b = getBestHand([c('4', 'diamonds'), c('5', 'hearts')], board)
    expect(a.rank).toBe('straight')
    expect(compareHands(a, b)).toBe(0)
  })
})
