import { projectStats } from './stats.js'

const seats = (utg, hj, co, btn, sb, bb) => ({ utg, hj, co, btn, sb, bb })

export const STYLES = {
  tag: {
    id: 'tag',
    name: '紧凶',
    line: '牌少，但有牌就加注，没牌通常弃',
    color: '#60a5fa',
    limp: false,
    openBb: 2.5,
    threeBetFreq: 0.7,
    threeBetMult: 3,
    open: seats(20, 28, 40, 55, 34, 46),
    threeBet: seats(10, 12, 14, 16, 12, 10),
    call: seats(16, 22, 30, 36, 24, 40),
    valueAt: 0.58,
    raiseAt: 0.74,
    valueRaiseFreq: 0.75,
    valueFrac: 0.66,
    callAt: 0.48,
    bluff: 0.08,
    bluffFrac: 0.66,
    cbet: 0.5,
    cbetFrac: 0.55,
    trap: 0.04,
    semiBluff: 0.35,
  },
  lag: {
    id: 'lag',
    name: '松凶',
    line: '手牌很宽，靠加注给别人施压',
    color: '#fbbf24',
    limp: false,
    openBb: 3,
    threeBetFreq: 0.62,
    threeBetMult: 3.2,
    open: seats(36, 50, 70, 95, 64, 80),
    threeBet: seats(22, 28, 34, 40, 30, 24),
    call: seats(40, 55, 70, 90, 60, 85),
    valueAt: 0.5,
    raiseAt: 0.66,
    valueRaiseFreq: 0.7,
    valueFrac: 0.75,
    callAt: 0.36,
    bluff: 0.22,
    bluffFrac: 0.75,
    cbet: 0.72,
    cbetFrac: 0.66,
    trap: 0,
    semiBluff: 0.55,
  },
  nit: {
    id: 'nit',
    name: '岩石',
    line: '只玩最强的牌，很少诈唬',
    color: '#cbd5e1',
    limp: false,
    openBb: 2.5,
    threeBetFreq: 0.85,
    threeBetMult: 3,
    open: seats(12, 16, 22, 28, 18, 24),
    threeBet: seats(6, 6, 8, 8, 6, 6),
    call: seats(10, 12, 16, 20, 14, 22),
    valueAt: 0.7,
    raiseAt: 0.84,
    valueRaiseFreq: 0.8,
    valueFrac: 0.55,
    callAt: 0.62,
    bluff: 0.02,
    bluffFrac: 0.5,
    cbet: 0.22,
    cbetFrac: 0.5,
    trap: 0.05,
    semiBluff: 0.08,
  },
  station: {
    id: 'station',
    name: '跟注站',
    line: '爱跟注，很少自己加注',
    color: '#4ade80',
    limp: true,
    openBb: 2.5,
    threeBetFreq: 0.9,
    threeBetMult: 3,
    open: seats(8, 10, 12, 16, 10, 12),
    threeBet: seats(4, 4, 6, 6, 4, 4),
    call: seats(55, 70, 90, 120, 80, 130),
    valueAt: 0.86,
    raiseAt: 0.92,
    valueRaiseFreq: 0.15,
    valueFrac: 0.5,
    callAt: 0.28,
    bluff: 0,
    bluffFrac: 0.5,
    cbet: 0.08,
    cbetFrac: 0.45,
    trap: 0.05,
    semiBluff: 0.05,
  },
  maniac: {
    id: 'maniac',
    name: '疯子',
    line: '几乎什么牌都玩，下注很大',
    color: '#f87171',
    limp: false,
    openBb: 4,
    threeBetFreq: 0.75,
    threeBetMult: 3.5,
    open: seats(90, 120, 145, 169, 140, 169),
    threeBet: seats(70, 90, 110, 140, 100, 80),
    call: seats(140, 150, 160, 169, 160, 169),
    valueAt: 0.4,
    raiseAt: 0.55,
    valueRaiseFreq: 0.8,
    valueFrac: 1,
    callAt: 0.18,
    bluff: 0.55,
    bluffFrac: 1,
    cbet: 0.88,
    cbetFrac: 0.85,
    trap: 0,
    semiBluff: 0.8,
  },
  trappy: {
    id: 'trappy',
    name: '陷阱型',
    line: '强牌先慢打，后面的街再加注',
    color: '#c084fc',
    limp: true,
    openBb: 2.5,
    threeBetFreq: 0.35,
    threeBetMult: 2.8,
    open: seats(16, 22, 32, 46, 28, 36),
    threeBet: seats(20, 24, 28, 30, 22, 18),
    call: seats(28, 36, 48, 60, 40, 55),
    valueAt: 0.8,
    raiseAt: 0.86,
    valueRaiseFreq: 0.85,
    valueFrac: 0.8,
    callAt: 0.5,
    bluff: 0.06,
    bluffFrac: 0.55,
    cbet: 0.2,
    cbetFrac: 0.45,
    trap: 0.82,
    semiBluff: 0.18,
  },
}

export const STYLE_ORDER = ['tag', 'lag', 'nit', 'station', 'maniac', 'trappy']

function clamp(n, lo, hi) {
  return Math.max(lo, Math.min(hi, n))
}

/**
 * How a style shifts once it has seen enough of the hero.
 * Deltas are added to that style's base frequencies. The calling station
 * never gains a bluff.
 */
export function styleAdjustment(styleId, stats) {
  const view = projectStats(stats)
  let bluff = 0
  let trap = 0
  let valueThin = 0
  const bits = []
  const cbetKnown = view.cbetFaced >= 4 && view.foldToCbet != null
  const enough = view.hands >= 8

  if (cbetKnown && view.foldToCbet >= 0.6) {
    if (styleId === 'tag') {
      bluff += 0.28
      bits.push('你对持续下注弃得太多，会更多偷鸡')
    } else if (styleId === 'lag') {
      bluff += 0.22
      bits.push('你对持续下注弃得太多，会更多偷鸡')
    } else if (styleId === 'maniac') {
      bluff += 0.12
      bits.push('你经常弃牌，下注会更大胆')
    } else if (styleId === 'nit') {
      bluff += 0.06
      bits.push('你弃得很多，偶尔会多偷一次')
    } else if (styleId === 'trappy') {
      bluff += 0.12
      trap -= 0.25
      bits.push('你容易弃牌，会少慢打、多直接下注')
    } else if (styleId === 'station') {
      bits.push('你弃得再多，跟注站也还是爱跟')
    }
  } else if (cbetKnown && view.foldToCbet <= 0.35) {
    if (styleId === 'tag' || styleId === 'lag' || styleId === 'maniac') {
      bluff -= 0.1
      valueThin += 0.08
      bits.push('你不太弃牌，会减少诈唬')
    } else if (styleId === 'station') {
      bits.push('你跟注很多，跟注站依旧照跟')
    } else if (styleId === 'trappy') {
      trap += 0.1
      bits.push('你舍不得弃牌，强牌会更想慢打')
    } else if (styleId === 'nit') {
      bits.push('你不太弃牌，岩石会打得更紧')
    }
  }

  if (enough && view.vpip != null && view.vpip >= 0.45 && (view.pfr == null || view.pfr <= 0.18)) {
    if (styleId === 'station') bits.push('你入池很松，跟注站不会因此收紧')
    else {
      valueThin += 0.06
      bluff -= 0.06
      bits.push('你入池松但很少加注，会更偏向价值下注')
    }
  } else if (enough && view.vpip != null && view.vpip <= 0.15) {
    if (styleId === 'tag' || styleId === 'lag' || styleId === 'maniac') {
      bluff += 0.08
      bits.push('你打得很紧，会更多施压')
    }
  }

  if (!bits.length) {
    bits.push(enough ? '样本已够，暂时按默认风格打' : '样本不足，尚未针对你调整')
  }

  return {
    bluff: styleId === 'station' ? 0 : bluff,
    trap,
    valueThin: styleId === 'station' ? 0 : valueThin,
    summary: bits[0],
    detail: bits.join('；'),
    ready: enough || cbetKnown,
  }
}

export function clamp01(n) {
  return clamp(n, 0, 0.92)
}
