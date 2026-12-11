import { nextRand } from './cards.js'
import { assessHand } from './assess.js'
import { handRankOfCards } from './ranges.js'
import { emptyStats } from './stats.js'
import { STYLES, styleAdjustment, clamp01 } from './styles.js'
import { legalActions, roleOf, sizeTo } from './hand.js'

function raiseTo(state, seatIndex, raw) {
  const legal = legalActions(state, seatIndex)
  const fullMin = state.currentBet === 0 ? state.bb : state.currentBet + state.minRaise
  let to = Math.round(raw / 10) * 10
  if (to < fullMin) to = fullMin
  if (to > legal.maxTo) to = legal.maxTo
  const type = state.currentBet === 0 ? 'bet' : 'raise'
  return { type, amount: to }
}

function forceLegal(state, legal, action) {
  if ((action.type === 'bet' || action.type === 'raise') && (legal.canBet || legal.canRaise)) {
    const fullMin = state.currentBet === 0 ? state.bb : state.currentBet + state.minRaise
    let amount = action.amount
    if (!Number.isFinite(amount)) amount = legal.maxTo
    if (amount > legal.maxTo) amount = legal.maxTo
    if (amount < fullMin) amount = Math.min(fullMin, legal.maxTo)
    if (amount > state.currentBet) {
      return { type: state.currentBet === 0 ? 'bet' : 'raise', amount }
    }
  }
  if (action.type === 'call' && legal.canCall) return { type: 'call' }
  if (action.type === 'check' && legal.canCheck) return { type: 'check' }
  if (action.type === 'fold' && legal.canFold) return { type: 'fold' }
  if (legal.canCheck) return { type: 'check' }
  if (legal.canFold) return { type: 'fold' }
  if (legal.canCall) return { type: 'call' }
  return { type: 'check' }
}

function preflop(state, seatIndex, style, adj, random, legal) {
  const seat = state.seats[seatIndex]
  const rank = handRankOfCards(seat.hole[0], seat.hole[1])
  const pos = roleOf(state, seatIndex)
  const openTo = style.open[pos] ?? style.open.utg
  const callTo = style.call[pos] ?? style.call.utg
  const threeTo = style.threeBet[pos] ?? style.threeBet.utg
  const facingRaise = state.currentBet > state.bb

  if (style.id === 'trappy' && facingRaise && rank <= 12 && legal.canCall) {
    if (random() < clamp01(0.72 + Math.max(0, adj.trap))) return { type: 'call' }
  }

  if (facingRaise) {
    const premium = rank <= 8
    if (rank <= threeTo && legal.canRaise && (premium || random() < clamp01(style.threeBetFreq + adj.bluff * 0.4))) {
      return raiseTo(state, seatIndex, state.currentBet * style.threeBetMult)
    }
    if (style.id === 'maniac' && rank <= callTo && legal.canRaise && random() < clamp01(0.5 + adj.bluff)) {
      return raiseTo(state, seatIndex, state.currentBet * style.threeBetMult)
    }
    if (rank <= callTo && legal.canCall) {
      if (style.id === 'station' || style.id === 'maniac' || rank <= openTo || random() < 0.45) {
        return { type: 'call' }
      }
    }
    if (legal.canCheck) return { type: 'check' }
    return { type: 'fold' }
  }

  if (rank <= openTo && (legal.canBet || legal.canRaise)) {
    const target = Math.max(legal.minTo ?? 0, Math.round(style.openBb * state.bb))
    return { type: state.currentBet === 0 ? 'bet' : 'raise', amount: Math.min(legal.maxTo, target) }
  }
  if (style.limp && rank <= callTo && legal.canCall) return { type: 'call' }
  if (legal.canCheck) return { type: 'check' }
  return { type: 'fold' }
}

function postflop(state, seatIndex, style, adj, random, legal) {
  const seat = state.seats[seatIndex]
  const view = assessHand(seat.hole, state.board)
  const facing = legal.toCall > 0
  const bluffP = clamp01(style.bluff + adj.bluff)
  const valueAt = Math.max(0.3, style.valueAt - adj.valueThin)

  if (!facing && view.made >= 0.72 && state.street !== 'river' && style.trap + adj.trap > 0) {
    if (random() < clamp01(style.trap + adj.trap)) return { type: 'check' }
  }

  if (view.made >= valueAt) {
    if (!facing && legal.canBet) return raiseTo(state, seatIndex, sizeTo(state, seatIndex, style.valueFrac))
    if (facing && view.made >= style.raiseAt && legal.canRaise && random() < style.valueRaiseFreq) {
      return raiseTo(state, seatIndex, sizeTo(state, seatIndex, style.valueFrac))
    }
    if (facing && legal.canCall) return { type: 'call' }
    if (legal.canCheck) return { type: 'check' }
  }

  if (!facing && state.street === 'flop' && state.preflopAggressor === seat.id && legal.canBet && view.made < valueAt) {
    if (random() < clamp01(style.cbet + adj.bluff)) {
      return raiseTo(state, seatIndex, sizeTo(state, seatIndex, style.cbetFrac))
    }
  }

  if (!facing && legal.canBet && view.made < 0.34 && view.draw < 0.1 && random() < bluffP) {
    return raiseTo(state, seatIndex, sizeTo(state, seatIndex, style.bluffFrac))
  }

  if (facing && style.id === 'station' && view.made >= 0.3 && legal.canCall) return { type: 'call' }

  if (facing && view.draw >= 0.14 && legal.canCall && style.id !== 'nit') {
    const price = legal.toCall / (legal.pot + legal.toCall)
    if (view.draw + 0.05 >= price || style.id === 'maniac' || style.id === 'station') return { type: 'call' }
  }

  if (facing && view.made >= style.callAt && legal.canCall) return { type: 'call' }

  if (facing && style.id === 'maniac' && legal.canCall && random() < clamp01(0.65 + adj.bluff)) {
    return { type: 'call' }
  }

  if (!facing && view.draw >= 0.14 && legal.canBet && random() < clamp01(style.semiBluff + adj.bluff)) {
    return raiseTo(state, seatIndex, sizeTo(state, seatIndex, 0.66))
  }

  if (legal.canCheck) return { type: 'check' }
  if (legal.canFold) return { type: 'fold' }
  if (legal.canCall) return { type: 'call' }
  return { type: 'check' }
}

/**
 * Pick one legal action for a seat. Pass `options.random` to force rolls in tests.
 * Otherwise the table seed advances and the same seed repeats the same choice.
 */
export function decideAction(state, seatIndex, stats = emptyStats(), options = {}) {
  let seed = state.seed >>> 0
  const random = options.random || (() => {
    const rolled = nextRand(seed)
    seed = rolled.seed
    return rolled.value
  })
  const seat = state.seats[seatIndex]
  const style = STYLES[seat.styleId] || STYLES.tag
  const adj = styleAdjustment(style.id, stats)
  const legal = legalActions(state, seatIndex)
  const chosen = state.street === 'preflop'
    ? preflop(state, seatIndex, style, adj, random, legal)
    : postflop(state, seatIndex, style, adj, random, legal)
  return { action: forceLegal(state, legal, chosen), seed, adjustment: adj }
}

/** Turn a model reply into an action this seat is allowed to take. */
export function coerceAction(state, seatIndex, action) {
  const legal = legalActions(state, seatIndex)
  return forceLegal(state, legal, action || {})
}
