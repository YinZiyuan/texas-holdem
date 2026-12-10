import { describe, it, expect } from 'vitest'
import { buildPots, splitChips } from '../../src/training/pots.js'

describe('buildPots', () => {
  it('puts a short all-in in the main pot and the extra in a side pot', () => {
    const pots = buildPots({ A: 100, B: 300, C: 300 }, [])
    expect(pots).toEqual([
      { amount: 300, eligible: ['A', 'B', 'C'] },
      { amount: 400, eligible: ['B', 'C'] },
    ])
    expect(pots.reduce((sum, pot) => sum + pot.amount, 0)).toBe(700)
  })

  it('keeps a folded player\'s chips but drops them from eligibility', () => {
    const pots = buildPots({ A: 100, B: 100, C: 300 }, ['B'])
    expect(pots).toEqual([
      { amount: 300, eligible: ['A', 'C'] },
      { amount: 200, eligible: ['C'] },
    ])
  })

  it('returns the uncalled blind when everyone folds to the big blind', () => {
    const pots = buildPots({ sb: 10, bb: 20 }, ['sb'])
    expect(pots.reduce((sum, pot) => sum + pot.amount, 0)).toBe(30)
    expect(pots.every((pot) => pot.eligible.length === 1 && pot.eligible[0] === 'bb')).toBe(true)
  })

  it('gives the odd chip to the winner closest to the left of the button', () => {
    const seats = ['A', 'B', 'C']
    const split = splitChips(101, ['A', 'C'], seats, 0)
    expect(split.A + split.C).toBe(101)
    expect(split.B).toBeUndefined()
    // Left of button 0 is B, then C, then A. C is the first winner.
    expect(split.C).toBe(51)
    expect(split.A).toBe(50)
  })
})
