import { describe, it, expect } from 'vitest'
import { card } from '../../src/training/cards.js'
import { decideAction } from '../../src/training/decide.js'
import { legalActions } from '../../src/training/hand.js'
import { applyHandToStats, emptyStats, projectStats } from '../../src/training/stats.js'
import { styleAdjustment } from '../../src/training/styles.js'

const c = card

function spot(overrides) {
  const seats = overrides.seats.map((seat) => ({
    folded: false,
    allIn: false,
    acted: false,
    streetCommit: 0,
    handCommit: 0,
    hole: [],
    isHuman: false,
    styleId: null,
    stack: 1800,
    ...seat,
  }))
  return {
    street: 'turn',
    board: [],
    button: 0,
    toAct: 1,
    currentBet: 0,
    minRaise: 20,
    bb: 20,
    sb: 10,
    phase: 'betting',
    preflopAggressor: 'hero',
    seed: 1,
    handNumber: 1,
    log: [],
    ledger: [],
    deck: [],
    result: null,
    startingStack: 2000,
    seats,
    ...overrides,
    seats,
  }
}

const airBoard = [c('K', 'hearts'), c('9', 'diamonds'), c('3', 'spades'), c('8', 'clubs')]
const air = [c('7', 'clubs'), c('2', 'diamonds')]

const overfolder = {
  hands: 20,
  vpip: 6,
  pfr: 3,
  betsRaises: 1,
  calls: 4,
  facedBet: 12,
  foldsToBet: 9,
  cbetFaced: 8,
  cbetFolds: 6,
}

describe('hero model', () => {
  it('counts VPIP, PFR and a fold to a flop c-bet', () => {
    const stats = applyHandToStats(emptyStats(), {
      preflopAggressor: 'lag',
      ledger: [
        { seatId: 'lag', street: 'preflop', type: 'raise', toCall: 20, currentBet: 20 },
        { seatId: 'hero', street: 'preflop', type: 'call', toCall: 40, currentBet: 60 },
        { seatId: 'lag', street: 'flop', type: 'bet', toCall: 0, currentBet: 0 },
        { seatId: 'hero', street: 'flop', type: 'fold', toCall: 40, currentBet: 40 },
      ],
    })
    const view = projectStats(stats)
    expect(stats.vpip).toBe(1)
    expect(stats.pfr).toBe(0)
    expect(stats.cbetFaced).toBe(1)
    expect(stats.cbetFolds).toBe(1)
    expect(stats.foldsToBet).toBe(1)
    expect(view.vpip).toBe(1)
    expect(view.foldToCbet).toBe(1)
  })
})

describe('style adjustments', () => {
  it('has a tight player raise and a rock fold the same trash hand', () => {
    const preflop = spot({
      street: 'preflop',
      board: [],
      button: 1,
      toAct: 0,
      currentBet: 20,
      seats: [
        { id: 'nit', name: '岩石', styleId: 'nit', stack: 2000, hole: [c('7', 'clubs'), c('2', 'diamonds')] },
        { id: 'sb', name: '小盲', stack: 1990, streetCommit: 10, handCommit: 10 },
        { id: 'bb', name: '大盲', stack: 1980, streetCommit: 20, handCommit: 20 },
      ],
    })
    expect(decideAction(preflop, 0, emptyStats(), { random: () => 0.99 }).action.type).toBe('fold')

    const aces = spot({
      ...preflop,
      seats: [
        { ...preflop.seats[0], hole: [c('A', 'spades'), c('A', 'hearts')] },
        preflop.seats[1],
        preflop.seats[2],
      ],
    })
    const open = decideAction(aces, 0, emptyStats(), { random: () => 0.99 }).action
    expect(open.type).toBe('raise')
    expect(open.amount).toBeGreaterThanOrEqual(40)

    const maniac = spot({
      street: 'preflop',
      board: [],
      button: 0,
      toAct: 0,
      currentBet: 20,
      seats: [
        { id: 'maniac', name: '疯子', styleId: 'maniac', stack: 2000, hole: air },
        { id: 'sb', name: '小盲', stack: 1990, streetCommit: 10, handCommit: 10, acted: true },
        { id: 'bb', name: '大盲', stack: 1980, streetCommit: 20, handCommit: 20 },
        { id: 'utg', name: '枪口', stack: 2000, folded: true },
        { id: 'hj', name: '中位', stack: 2000, folded: true },
        { id: 'co', name: '关位', stack: 2000, folded: true },
      ],
    })
    expect(decideAction(maniac, 0, emptyStats(), { random: () => 0.99 }).action.type).toBe('raise')
  })

  it('makes a TAG bluff more once the hero over-folds, and leaves the station calling', () => {
    const tag = spot({
      board: airBoard,
      preflopAggressor: 'hero',
      seats: [
        { id: 'hero', name: '你', isHuman: true, stack: 1700, handCommit: 80 },
        { id: 'tag', name: '紧凶', styleId: 'tag', stack: 1700, handCommit: 80, hole: air },
      ],
    })
    expect(decideAction(tag, 1, emptyStats(), { random: () => 0.2 }).action.type).toBe('check')
    const learned = decideAction(tag, 1, overfolder, { random: () => 0.2 })
    expect(learned.action.type).toBe('bet')
    expect(learned.adjustment.summary).toContain('偷鸡')

    const station = spot({
      toAct: 1,
      currentBet: 80,
      minRaise: 40,
      board: [c('K', 'hearts'), c('9', 'diamonds'), c('3', 'clubs'), c('2', 'hearts')],
      seats: [
        { id: 'hero', name: '你', isHuman: true, stack: 1600, handCommit: 80, streetCommit: 80, acted: true },
        {
          id: 'station',
          name: '跟注站',
          styleId: 'station',
          stack: 1600,
          handCommit: 40,
          streetCommit: 0,
          hole: [c('9', 'spades'), c('8', 'spades')],
        },
      ],
    })
    expect(legalActions(station).canCall).toBe(true)
    expect(decideAction(station, 1, emptyStats(), { random: () => 0.99 }).action.type).toBe('call')
    const stationLearned = decideAction(station, 1, overfolder, { random: () => 0.01 })
    expect(stationLearned.action.type).toBe('call')
    expect(stationLearned.adjustment.bluff).toBe(0)
    expect(stationLearned.adjustment.summary).toContain('跟')

    const stationAir = spot({
      board: airBoard,
      seats: [
        { id: 'hero', name: '你', isHuman: true, stack: 1700, handCommit: 80 },
        { id: 'station', name: '跟注站', styleId: 'station', stack: 1700, handCommit: 80, hole: air },
      ],
    })
    expect(decideAction(stationAir, 1, overfolder, { random: () => 0.2 }).action.type).toBe('check')
  })
})
