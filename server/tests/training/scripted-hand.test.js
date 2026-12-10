import { describe, it, expect } from 'vitest'
import { card, scriptDeck } from '../../src/training/cards.js'
import {
  applyAction,
  beginNextHand,
  chipTotal,
  createTable,
  legalActions,
  startHand,
} from '../../src/training/hand.js'
import { decideAction } from '../../src/training/decide.js'
import { emptyStats } from '../../src/training/stats.js'

const c = card

function play(state, actions) {
  return actions.reduce((current, action) => applyAction(current, action), state)
}

describe('scripted hands', () => {
  it('awards the blinds when everyone folds to the big blind', () => {
    const table = createTable({
      seats: [
        { id: 'A', name: '甲', stack: 1000 },
        { id: 'B', name: '乙', stack: 1000 },
        { id: 'C', name: '丙', stack: 1000 },
      ],
      button: 0,
      sb: 10,
      bb: 20,
    })
    const start = chipTotal(table)
    let state = startHand(table, {
      deck: scriptDeck({
        seats: 3,
        button: 0,
        holes: [
          [c('A', 'spades'), c('K', 'spades')],
          [c('7', 'hearts'), c('2', 'diamonds')],
          [c('9', 'clubs'), c('8', 'clubs')],
        ],
        board: [c('Q', 'hearts'), c('J', 'diamonds'), c('4', 'spades'), c('3', 'hearts'), c('2', 'clubs')],
        burns: [c('5', 'spades'), c('5', 'hearts'), c('5', 'diamonds')],
      }),
    })
    state = play(state, [
      { seatId: 'A', type: 'fold' },
      { seatId: 'B', type: 'fold' },
    ])
    expect(state.phase).toBe('between')
    expect(state.result.type).toBe('fold')
    expect(state.result.pot).toBe(30)
    expect(state.seats.find((s) => s.id === 'C').stack).toBe(1010)
    expect(state.seats.find((s) => s.id === 'B').stack).toBe(990)
    expect(state.seats.find((s) => s.id === 'A').stack).toBe(1000)
    expect(chipTotal(state)).toBe(start)
    expect(chipTotal(state)).toBe(state.chipsInPlay)
  })

  it('pays a side pot to the covering hand and the main pot to the short stack', () => {
    const holes = [
      [c('A', 'spades'), c('A', 'hearts')],
      [c('K', 'spades'), c('K', 'hearts')],
      [c('Q', 'spades'), c('Q', 'hearts')],
    ]
    const table = createTable({
      seats: [
        { id: 'A', name: '甲', stack: 100 },
        { id: 'B', name: '乙', stack: 500 },
        { id: 'C', name: '丙', stack: 500 },
      ],
      button: 0,
      sb: 10,
      bb: 20,
    })
    let state = startHand(table, {
      deck: scriptDeck({
        seats: 3,
        button: 0,
        holes,
        board: [c('2', 'clubs'), c('7', 'diamonds'), c('9', 'hearts'), c('J', 'spades'), c('3', 'clubs')],
        burns: [c('4', 'clubs'), c('5', 'diamonds'), c('6', 'hearts')],
      }),
    })
    const before = chipTotal(state)
    state = play(state, [
      { seatId: 'A', type: 'raise', amount: 100 },
      { seatId: 'B', type: 'call' },
      { seatId: 'C', type: 'raise', amount: 300 },
      { seatId: 'B', type: 'call' },
      { seatId: 'B', type: 'check' },
      { seatId: 'C', type: 'check' },
      { seatId: 'B', type: 'check' },
      { seatId: 'C', type: 'check' },
      { seatId: 'B', type: 'check' },
      { seatId: 'C', type: 'check' },
    ])
    expect(state.phase).toBe('between')
    expect(state.result.type).toBe('showdown')
    expect(state.board).toHaveLength(5)
    expect(state.result.awards.A).toBe(300)
    expect(state.result.awards.B).toBe(400)
    expect(state.result.awards.C).toBe(0)
    expect(state.seats.find((s) => s.id === 'A').stack).toBe(300)
    expect(state.seats.find((s) => s.id === 'B').stack).toBe(600)
    expect(state.seats.find((s) => s.id === 'C').stack).toBe(200)
    expect(chipTotal(state)).toBe(before)
    expect(state.result.hands.A).toContain('一对 A')
    expect(state.result.hands.B).toContain('一对 K')
  })

  it('does not let a short all-in reopen raising for a player who already acted', () => {
    const table = createTable({
      seats: [
        { id: 'A', name: '甲', stack: 1000 },
        { id: 'B', name: '乙', stack: 70 },
        { id: 'C', name: '丙', stack: 1000 },
      ],
      button: 0,
      sb: 10,
      bb: 20,
    })
    let state = startHand(table, {
      deck: scriptDeck({
        seats: 3,
        button: 0,
        holes: [
          [c('A', 'spades'), c('K', 'spades')],
          [c('Q', 'hearts'), c('J', 'hearts')],
          [c('9', 'clubs'), c('8', 'clubs')],
        ],
        board: [c('2', 'clubs'), c('7', 'diamonds'), c('4', 'hearts'), c('3', 'spades'), c('5', 'clubs')],
        burns: [c('6', 'spades'), c('6', 'hearts'), c('6', 'diamonds')],
      }),
    })
    state = applyAction(state, { seatId: 'A', type: 'raise', amount: 60 })
    state = applyAction(state, { seatId: 'B', type: 'raise', amount: 70 })
    const forC = legalActions(state)
    expect(state.seats[state.toAct].id).toBe('C')
    expect(forC.canRaise).toBe(true)
    state = applyAction(state, { seatId: 'C', type: 'call' })
    const forA = legalActions(state)
    expect(state.seats[state.toAct].id).toBe('A')
    expect(forA.canRaise).toBe(false)
    expect(forA.canCall).toBe(true)
    expect(forA.toCall).toBe(10)
  })

  it('runs the board out when two players are all-in and the rest fold', () => {
    const table = createTable({
      seats: [
        { id: 'A', name: '甲', stack: 100 },
        { id: 'B', name: '乙', stack: 150 },
        { id: 'C', name: '丙', stack: 1000 },
      ],
      button: 0,
      sb: 10,
      bb: 20,
    })
    let state = startHand(table, {
      deck: scriptDeck({
        seats: 3,
        button: 0,
        holes: [
          [c('A', 'spades'), c('A', 'hearts')],
          [c('7', 'diamonds'), c('6', 'clubs')],
          [c('K', 'clubs'), c('Q', 'diamonds')],
        ],
        board: [c('K', 'spades'), c('Q', 'hearts'), c('8', 'diamonds'), c('3', 'spades'), c('2', 'clubs')],
        burns: [c('4', 'hearts'), c('5', 'hearts'), c('9', 'clubs')],
      }),
    })
    const before = chipTotal(state)
    state = play(state, [
      { seatId: 'A', type: 'raise', amount: 100 },
      { seatId: 'B', type: 'raise', amount: 150 },
      { seatId: 'C', type: 'fold' },
    ])
    expect(state.phase).toBe('between')
    expect(state.board).toHaveLength(5)
    expect(state.result.type).toBe('showdown')
    expect(state.result.awards.A).toBe(220)
    expect(state.result.awards.B).toBe(50)
    expect(chipTotal(state)).toBe(before)
  })

  it('keeps the chip total stable across a full six-max orbit', () => {
    let state = startHand(createTable({ seed: 7 }))
    const stats = emptyStats()
    for (let hand = 0; hand < 12; hand++) {
      let guard = 0
      while (state.phase === 'betting' && guard < 48) {
        guard += 1
        const seat = state.seats[state.toAct]
        let action
        if (seat.isHuman) {
          const legal = legalActions(state)
          action = legal.canCheck
            ? { type: 'check', seatId: seat.id }
            : { type: 'fold', seatId: seat.id }
        } else {
          const decided = decideAction(state, state.toAct, stats, { random: () => 0.4 })
          action = { ...decided.action, seatId: seat.id }
        }
        state = applyAction(state, action)
        expect(chipTotal(state)).toBe(state.chipsInPlay)
      }
      expect(state.phase).toBe('between')
      expect(chipTotal(state)).toBe(state.chipsInPlay)
      state = beginNextHand(state)
      expect(chipTotal(state)).toBe(state.chipsInPlay)
    }
  })
})
