import { getBestHand } from '../game/hand-evaluator.js'
import { createDeck, cardsLabel, shuffleSeeded } from './cards.js'
import { awardShowdown } from './pots.js'
import { STYLES } from './styles.js'

export const STREET_LABEL = {
  preflop: '翻牌前',
  flop: '翻牌',
  turn: '转牌',
  river: '河牌',
}

export const ROLE_LABEL = {
  btn: '庄',
  sb: '小盲',
  bb: '大盲',
  utg: '枪口',
  hj: '中位',
  co: '关位',
}

const FACE = { 14: 'A', 13: 'K', 12: 'Q', 11: 'J', 10: '10' }

export function handTitle(hand) {
  const face = (v) => FACE[v] || String(v)
  switch (hand.rank) {
    case 'royal_flush': return '皇家同花顺'
    case 'straight_flush': return '同花顺'
    case 'four_of_a_kind': return `四条 ${face(hand.tiebreakers[0])}`
    case 'full_house': return `葫芦 ${face(hand.tiebreakers[0])} 带 ${face(hand.tiebreakers[1])}`
    case 'flush': return '同花'
    case 'straight': return '顺子'
    case 'three_of_a_kind': return `三条 ${face(hand.tiebreakers[0])}`
    case 'two_pair': return `两对 ${face(hand.tiebreakers[0])} 和 ${face(hand.tiebreakers[1])}`
    case 'one_pair': return `一对 ${face(hand.tiebreakers[0])}`
    default: return `高牌 ${face(hand.tiebreakers[0])}`
  }
}

export function roleOf(state, index) {
  const n = state.seats.length
  const dist = (index - state.button + n) % n
  if (n === 2) return dist === 0 ? 'btn' : 'bb'
  if (n === 3) return ['btn', 'sb', 'bb'][dist]
  if (n === 4) return ['btn', 'sb', 'bb', 'utg'][dist]
  if (n === 5) return ['btn', 'sb', 'bb', 'utg', 'co'][dist]
  return ['btn', 'sb', 'bb', 'utg', 'hj', 'co'][dist] || 'utg'
}

function defaultSeats(fifth) {
  const style = STYLES[fifth] || STYLES.maniac
  return [
    { id: 'hero', name: '你', isHuman: true, styleId: null },
    { id: 'tag', name: '紧凶', styleId: 'tag' },
    { id: 'lag', name: '松凶', styleId: 'lag' },
    { id: 'nit', name: '岩石', styleId: 'nit' },
    { id: 'station', name: '跟注站', styleId: 'station' },
    { id: style.id, name: style.name, styleId: style.id },
  ]
}

function blankSeat(spec, stack) {
  return {
    id: spec.id,
    name: spec.name,
    styleId: spec.styleId ?? null,
    isHuman: !!spec.isHuman,
    stack,
    hole: [],
    folded: false,
    allIn: false,
    streetCommit: 0,
    handCommit: 0,
    acted: false,
  }
}

export function potAmount(state) {
  return state.seats.reduce((sum, s) => sum + s.handCommit, 0)
}

export function chipTotal(state) {
  return state.seats.reduce((sum, s) => sum + s.stack + s.handCommit, 0)
}

export function createTable(options = {}) {
  const startingStack = options.startingStack ?? 2000
  const specs = options.seats ?? defaultSeats(options.fifthStyle || 'maniac')
  const seats = specs.map((spec) => blankSeat(spec, spec.stack ?? startingStack))
  return {
    seats,
    button: options.button ?? 0,
    sb: options.sb ?? 10,
    bb: options.bb ?? 20,
    startingStack,
    seed: options.seed ?? 0xC0FFEE,
    handNumber: options.handNumber ?? 1,
    phase: 'idle',
    street: 'preflop',
    board: [],
    deck: [],
    toAct: null,
    currentBet: 0,
    minRaise: options.bb ?? 20,
    preflopAggressor: null,
    ledger: [],
    log: [],
    result: null,
    review: null,
    chipsInPlay: seats.reduce((sum, s) => sum + s.stack, 0),
  }
}

function pushLog(state, text) {
  state.log = [...state.log, { hand: state.handNumber, text }]
  if (state.log.length > 180) state.log = state.log.slice(-180)
}

function firstToAct(seats, button, street) {
  const n = seats.length
  const start = street === 'preflop'
    ? (n === 2 ? button : (button + 3) % n)
    : (button + 1) % n
  for (let i = 0; i < n; i++) {
    const idx = (start + i) % n
    if (!seats[idx].folded && !seats[idx].allIn) return idx
  }
  return null
}

function nextLive(seats, from) {
  const n = seats.length
  for (let i = 1; i <= n; i++) {
    const idx = (from + i) % n
    if (!seats[idx].folded && !seats[idx].allIn) return idx
  }
  return null
}

function postBlind(state, index, amount, label) {
  const seat = state.seats[index]
  const paid = Math.min(amount, seat.stack)
  state.seats[index] = {
    ...seat,
    stack: seat.stack - paid,
    streetCommit: paid,
    handCommit: paid,
    allIn: seat.stack - paid === 0,
  }
  pushLog(state, `${seat.name} 下${label} ${paid}${state.seats[index].allIn ? '（全下）' : ''}`)
}

export function startHand(state, options = {}) {
  const handNumber = state.handNumber || 1
  const log = [...(state.log || [])]
  let chipsInPlay = state.chipsInPlay
  const seats = state.seats.map((seat) => {
    if (seat.stack > 0) return blankSeat(seat, seat.stack)
    chipsInPlay += state.startingStack
    log.push({ hand: handNumber, text: `${seat.name} 筹码用尽，已补充训练筹码 ${state.startingStack}` })
    return blankSeat(seat, state.startingStack)
  })

  let deck
  let seed = state.seed >>> 0
  if (options.deck) {
    deck = [...options.deck]
  } else {
    const shuffled = shuffleSeeded(createDeck(), seed)
    deck = shuffled.deck
    seed = shuffled.seed
  }

  const next = {
    ...state,
    seats,
    deck,
    seed,
    log,
    chipsInPlay,
    handNumber,
    board: [],
    street: 'preflop',
    phase: 'betting',
    ledger: [],
    result: null,
    review: null,
    preflopAggressor: null,
    currentBet: 0,
    minRaise: state.bb,
    toAct: null,
  }

  pushLog(next, `第 ${handNumber} 手`)
  const n = seats.length
  const sbIndex = n === 2 ? next.button : (next.button + 1) % n
  const bbIndex = n === 2 ? (next.button + 1) % n : (next.button + 2) % n
  postBlind(next, sbIndex, next.sb, '小盲')
  postBlind(next, bbIndex, next.bb, '大盲')

  for (let pass = 0; pass < 2; pass++) {
    for (let i = 0; i < n; i++) {
      const idx = (sbIndex + i) % n
      const dealt = next.deck.shift()
      const seat = next.seats[idx]
      next.seats[idx] = { ...seat, hole: [...seat.hole, dealt] }
    }
  }

  next.currentBet = Math.max(...next.seats.map((s) => s.streetCommit))
  next.toAct = firstToAct(next.seats, next.button, 'preflop')
  if (next.toAct == null) return settleNoMoreBets(next)
  return next
}

function sized(state, seat, fraction) {
  const toCall = Math.max(0, state.currentBet - seat.streetCommit)
  const pot = potAmount(state)
  const raw = state.currentBet === 0
    ? pot * fraction
    : state.currentBet + (pot + toCall) * fraction
  return Math.round(raw / 10) * 10
}

export function sizeTo(state, seatIndex, fraction) {
  const seat = state.seats[seatIndex]
  const legal = legalActions(state, seatIndex)
  const fullMin = state.currentBet === 0 ? state.bb : state.currentBet + state.minRaise
  let to = sized(state, seat, fraction)
  if (to < fullMin) to = fullMin
  if (to > legal.maxTo) to = legal.maxTo
  return to
}

export function legalActions(state, seatIndex = state.toAct) {
  const pot = state?.seats ? potAmount(state) : 0
  const empty = {
    seatId: null, toCall: 0, canFold: false, canCheck: false, canCall: false,
    canBet: false, canRaise: false, minTo: null, maxTo: 0, pot, presets: [], callAllIn: false,
  }
  if (!state || state.phase !== 'betting' || seatIndex == null || seatIndex < 0) return empty
  const seat = state.seats[seatIndex]
  if (!seat || seat.folded || seat.allIn) return { ...empty, seatId: seat?.id ?? null, pot }

  const gap = Math.max(0, state.currentBet - seat.streetCommit)
  const toCall = Math.min(gap, seat.stack)
  const maxTo = seat.streetCommit + seat.stack
  const facing = state.currentBet > 0
  const fullMin = facing ? state.currentBet + state.minRaise : state.bb
  const reopened = !seat.acted
  const canCheck = gap === 0
  const canFold = gap > 0
  const canCall = gap > 0 && seat.stack > 0
  const canFullRaise = reopened && maxTo >= fullMin && maxTo > state.currentBet
  const canShort = reopened && maxTo > state.currentBet && maxTo < fullMin
  const canBet = !facing && reopened && seat.stack > 0
  const canRaise = facing && (canFullRaise || canShort)

  const presets = []
  if (canBet || canRaise) {
    const candidates = [
      { id: 'min', label: '最小', to: fullMin },
      { id: 'half', label: '1/2 池', to: sized(state, seat, 0.5) },
      { id: 'twoThirds', label: '2/3 池', to: sized(state, seat, 2 / 3) },
      { id: 'pot', label: '满池', to: sized(state, seat, 1) },
      { id: 'allin', label: '全下', to: maxTo },
    ]
    const seen = new Set()
    for (const candidate of candidates) {
      if (candidate.id === 'allin') {
        if (candidate.to <= state.currentBet) continue
      } else if (candidate.to < fullMin || candidate.to > maxTo) {
        continue
      }
      if (seen.has(candidate.to)) continue
      seen.add(candidate.to)
      presets.push(candidate)
    }
  }

  return {
    seatId: seat.id,
    toCall,
    canFold,
    canCheck,
    canCall,
    canBet,
    canRaise,
    minTo: canFullRaise ? fullMin : (canShort || canBet ? Math.min(fullMin, maxTo) : null),
    maxTo,
    pot,
    presets,
    callAllIn: canCall && seat.stack <= gap,
  }
}

function actionText(name, type, paid, target, allIn) {
  const tail = allIn ? '（全下）' : ''
  if (type === 'fold') return `${name} 弃牌`
  if (type === 'check') return `${name} 过牌`
  if (type === 'call') return `${name} 跟注 ${paid}${tail}`
  if (type === 'bet') return `${name} 下注 ${target}${tail}`
  return `${name} 加注到 ${target}${tail}`
}

export function applyAction(state, action) {
  if (state.phase !== 'betting') throw new Error('现在不能行动')
  const idx = state.seats.findIndex((s) => s.id === action.seatId)
  if (idx < 0) throw new Error('没有这个座位')
  if (idx !== state.toAct) throw new Error('还没轮到这个座位')

  const legal = legalActions(state, idx)
  let type = action.type
  if (type === 'bet' && state.currentBet > 0) type = 'raise'
  if (type === 'raise' && state.currentBet === 0) type = 'bet'

  const next = structuredClone(state)
  const seat = next.seats[idx]
  const toCall = Math.max(0, next.currentBet - seat.streetCommit)
  next.ledger = [...next.ledger, {
    seatId: seat.id,
    street: next.street,
    type,
    toCall,
    currentBet: next.currentBet,
    aggressive: type === 'bet' || type === 'raise',
  }]

  if (type === 'fold') {
    if (!legal.canFold) throw new Error('现在不能弃牌')
    seat.folded = true
    seat.acted = true
    pushLog(next, actionText(seat.name, 'fold'))
  } else if (type === 'check') {
    if (!legal.canCheck) throw new Error('现在不能过牌')
    seat.acted = true
    pushLog(next, actionText(seat.name, 'check'))
  } else if (type === 'call') {
    if (!legal.canCall) throw new Error('现在不能跟注')
    const paid = Math.min(toCall, seat.stack)
    seat.stack -= paid
    seat.streetCommit += paid
    seat.handCommit += paid
    seat.allIn = seat.stack === 0
    seat.acted = true
    pushLog(next, actionText(seat.name, 'call', paid, seat.streetCommit, seat.allIn))
  } else if (type === 'bet' || type === 'raise') {
    if (type === 'bet' && !legal.canBet) throw new Error('现在不能下注')
    if (type === 'raise' && !legal.canRaise) throw new Error('现在不能加注')
    let target = Math.floor(Number(action.amount))
    if (!Number.isFinite(target)) throw new Error('加注额无效')
    if (target > legal.maxTo) target = legal.maxTo
    const fullMin = next.currentBet === 0 ? next.bb : next.currentBet + next.minRaise
    const allInTarget = target === seat.streetCommit + seat.stack
    if (target <= next.currentBet) throw new Error('这不是加注')
    if (target < fullMin && !allInTarget) throw new Error('未到最小加注')
    const paid = target - seat.streetCommit
    const previousBet = next.currentBet
    const increment = target - previousBet
    seat.stack -= paid
    seat.handCommit += paid
    seat.streetCommit = target
    seat.allIn = seat.stack === 0
    if (increment >= next.minRaise) {
      next.minRaise = increment
      for (let i = 0; i < next.seats.length; i++) {
        if (i === idx) continue
        const other = next.seats[i]
        if (!other.folded && !other.allIn) other.acted = false
      }
    }
    next.currentBet = target
    seat.acted = true
    if (next.street === 'preflop') next.preflopAggressor = seat.id
    pushLog(next, actionText(seat.name, type, paid, target, seat.allIn))
  } else {
    throw new Error(`未知行动 ${type}`)
  }

  return closeOrContinue(next)
}

function roundSettled(state) {
  const contenders = state.seats.filter((s) => !s.folded)
  if (contenders.length <= 1) return true
  const pending = state.seats.filter((s) => !s.folded && !s.allIn)
  if (pending.length === 0) return true
  return pending.every((s) => s.acted && s.streetCommit === state.currentBet)
}

function closeOrContinue(state) {
  if (state.seats.filter((s) => !s.folded).length <= 1) return finishFold(state)
  if (!roundSettled(state)) {
    state.toAct = nextLive(state.seats, state.toAct)
    return state
  }
  return openNext(state)
}

function settleNoMoreBets(state) {
  if (state.seats.filter((s) => !s.folded).length <= 1) return finishFold(state)
  return runout(state)
}

function openNext(state) {
  const live = state.seats.filter((s) => !s.folded && !s.allIn).length
  if (state.seats.filter((s) => !s.folded).length <= 1) return finishFold(state)
  if (state.street === 'river' || live < 2) return runout(state)
  dealStreet(state)
  for (const seat of state.seats) {
    seat.streetCommit = 0
    seat.acted = false
  }
  state.currentBet = 0
  state.minRaise = state.bb
  state.toAct = firstToAct(state.seats, state.button, state.street)
  if (state.toAct == null) return runout(state)
  return state
}

function dealStreet(state) {
  const burn = () => state.deck.shift()
  const take = () => state.deck.shift()
  if (state.street === 'preflop') {
    burn()
    state.board = [take(), take(), take()]
    state.street = 'flop'
  } else if (state.street === 'flop') {
    burn()
    state.board = [...state.board, take()]
    state.street = 'turn'
  } else if (state.street === 'turn') {
    burn()
    state.board = [...state.board, take()]
    state.street = 'river'
  } else {
    return
  }
  pushLog(state, `${STREET_LABEL[state.street]} ${cardsLabel(state.board)}`)
}

function runout(state) {
  let guard = 0
  while (state.board.length < 5 && guard < 4) {
    const before = state.board.length
    dealStreet(state)
    if (state.board.length === before) break
    guard += 1
  }
  return showdown(state)
}

function payAwards(state, awards) {
  for (const seat of state.seats) {
    seat.stack += awards[seat.id] || 0
    seat.streetCommit = 0
    seat.handCommit = 0
  }
  state.currentBet = 0
}

function makeReview(state) {
  const hero = state.seats.find((s) => s.id === 'hero')
  return {
    handNumber: state.handNumber,
    ledger: state.ledger.map((entry) => ({ ...entry })),
    preflopAggressor: state.preflopAggressor,
    bb: state.bb,
    heroFolded: hero ? hero.folded : false,
    heroSawShowdown: !!(hero && !hero.folded && state.result?.type === 'showdown'),
  }
}

function finishFold(state) {
  const winner = state.seats.find((s) => !s.folded)
  if (!winner) throw new Error('没有赢家')
  const pot = potAmount(state)
  const awards = Object.fromEntries(state.seats.map((s) => [s.id, s.id === winner.id ? pot : 0]))
  payAwards(state, awards)
  state.phase = 'between'
  state.toAct = null
  state.result = {
    type: 'fold',
    pot,
    awards,
    pots: [{ amount: pot, eligible: [winner.id], winners: [{ id: winner.id, amount: pot }] }],
    hands: {},
  }
  state.review = makeReview(state)
  pushLog(state, `${winner.name} 收走底池 ${pot}`)
  return state
}

function showdown(state) {
  const contributions = Object.fromEntries(state.seats.map((s) => [s.id, s.handCommit]))
  const foldedIds = state.seats.filter((s) => s.folded).map((s) => s.id)
  const hands = {}
  const labels = {}
  for (const seat of state.seats) {
    if (seat.folded) continue
    if (state.board.length < 3) throw new Error('公共牌不够，无法摊牌')
    const best = getBestHand(seat.hole, state.board)
    hands[seat.id] = best
    labels[seat.id] = handTitle(best)
  }
  const awarded = awardShowdown({
    contributions,
    foldedIds,
    hands,
    seatIds: state.seats.map((s) => s.id),
    button: state.button,
  })
  payAwards(state, awarded.awards)
  state.phase = 'between'
  state.toAct = null
  state.result = {
    type: 'showdown',
    pot: awarded.pot,
    awards: awarded.awards,
    pots: awarded.pots,
    hands: labels,
  }
  state.review = makeReview(state)
  const shown = state.seats.filter((s) => !s.folded).map((s) => `${s.name} ${labels[s.id]}`)
  pushLog(state, `摊牌：${shown.join('，')}`)
  const won = state.seats
    .filter((s) => awarded.awards[s.id] > 0)
    .map((s) => `${s.name} 赢得 ${awarded.awards[s.id]}`)
  pushLog(state, won.join('，'))
  return state
}

export function beginNextHand(state, options = {}) {
  let seats = state.seats
  if (options.fifthStyle && seats[5] && STYLES[options.fifthStyle] && seats[5].styleId !== options.fifthStyle) {
    const style = STYLES[options.fifthStyle]
    seats = seats.map((seat, index) => (index === 5
      ? { ...seat, id: style.id, name: style.name, styleId: style.id }
      : seat))
  }
  return startHand({
    ...state,
    seats,
    button: (state.button + 1) % seats.length,
    handNumber: state.handNumber + 1,
  }, options)
}
