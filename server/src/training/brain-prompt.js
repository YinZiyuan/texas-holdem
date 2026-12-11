import { cardsLabel } from './cards.js'
import { legalActions, potAmount, roleOf, ROLE_LABEL, STREET_LABEL } from './hand.js'
import { projectStats } from './stats.js'
import { STYLES, styleAdjustment } from './styles.js'

const TYPES = new Set(['fold', 'check', 'call', 'bet', 'raise'])

export function parseActionText(text) {
  if (!text || typeof text !== 'string') return null
  const match = text.match(/\{[\s\S]*\}/)
  if (!match) return null
  let obj
  try {
    obj = JSON.parse(match[0])
  } catch {
    return null
  }
  if (!obj || typeof obj !== 'object') return null
  const type = String(obj.type || '').toLowerCase()
  if (!TYPES.has(type)) return null
  const amount = Number(obj.amount)
  return { type, amount: Number.isFinite(amount) ? amount : undefined }
}

function seatName(seats, id) {
  const seat = (seats || []).find((item) => item.id === id)
  return String(seat?.name || id || '').slice(0, 40)
}

export function noteFromHand({ review, seats, result } = {}) {
  if (!review || !Array.isArray(review.ledger)) return ''
  const bits = review.ledger.slice(0, 200).map((entry) => {
    const who = seatName(seats, entry.seatId)
    const street = STREET_LABEL[entry.street] || entry.street || ''
    if (entry.type === 'fold') return `${street}${who}弃牌`
    if (entry.type === 'check') return `${street}${who}过牌`
    if (entry.type === 'call') return `${street}${who}跟注`
    if (entry.type === 'bet') return `${street}${who}下注`
    if (entry.type === 'raise') return `${street}${who}加注`
    return `${street}${who}${entry.type || ''}`
  })
  let ending = '这手结束'
  if (result?.type === 'showdown' && result.hands && typeof result.hands === 'object') {
    const shown = Object.entries(result.hands).map(([id, title]) => `${seatName(seats, id)}${title}`)
    ending = `摊牌 ${shown.join('，')}`
  } else if (result?.type === 'fold') {
    ending = '无人摊牌'
  }
  return `第${review.handNumber}手：${bits.join('；')}。${ending}`
}

function pct(n) {
  if (n == null) return '样本不足'
  return `${Math.round(n * 100)}%`
}

/**
 * One decision prompt for a single seat. Other players' hole cards and the
 * deck are left out; only this seat's cards and public actions go in.
 */
export function buildSpot({ state, seatIndex, stats, memoryLines = [] }) {
  const seat = state.seats[seatIndex]
  const style = STYLES[seat.styleId] || STYLES.tag
  const legal = legalActions(state, seatIndex)
  const view = projectStats(stats)
  const adj = styleAdjustment(style.id, stats)
  const board = state.board?.length ? cardsLabel(state.board) : '无'
  const publicActions = (state.ledger || []).map((entry) => {
    const who = state.seats.find((item) => item.id === entry.seatId)?.name || entry.seatId
    const street = STREET_LABEL[entry.street] || entry.street
    return `${street} ${who} ${entry.type}`
  })
  const legalBits = []
  if (legal.canFold) legalBits.push('fold 弃牌')
  if (legal.canCheck) legalBits.push('check 过牌')
  if (legal.canCall) legalBits.push(`call 跟注 ${legal.toCall}`)
  if (legal.canBet || legal.canRaise) {
    legalBits.push(`${legal.canBet ? 'bet 下注' : 'raise 加注'}到 ${legal.minTo}–${legal.maxTo}`)
  }
  const memory = memoryLines.length ? memoryLines.join('\n') : '还没有记下别人的习惯'
  return [
    `你是「${style.name}」。${style.line}`,
    '只回复一个 JSON，不要解释，不要使用工具，不要读写文件。',
    '{"type":"fold"|"check"|"call"|"bet"|"raise","amount":加注到的总额}',
    `amount 是本街加注到的总筹码。跟注、过牌、弃牌可以不写 amount。`,
    '',
    `第 ${state.handNumber} 手，${STREET_LABEL[state.street] || state.street}，你的位置是${ROLE_LABEL[roleOf(state, seatIndex)] || '未知'}。`,
    `你的底牌：${cardsLabel(seat.hole) || '无'}`,
    `公共牌：${board}`,
    `底池 ${potAmount(state)}，当前注 ${state.currentBet}，你本街已投入 ${seat.streetCommit}，你的剩余筹码 ${seat.stack}。`,
    `合法行动：${legalBits.join('，') || '无'}`,
    `对人类玩家的印象：VPIP ${pct(view.vpip)}，PFR ${pct(view.pfr)}，激进度 ${pct(view.aggression)}，面对持续下注弃牌 ${pct(view.foldToCbet)}。${adj.summary}`,
    `本手公开行动：${publicActions.join('；') || '还没有'}`,
    '你记下的牌桌习惯：',
    memory,
  ].join('\n')
}
