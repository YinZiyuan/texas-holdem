import { useEffect, useRef, useState } from 'react'
import './training.css'
import { clearStats, loadStats, saveStats } from './storage.js'
import {
  STREET_LABEL,
  ROLE_LABEL,
  STYLES,
  STYLE_ORDER,
  applyAction,
  applyHandToStats,
  beginNextHand,
  buildPots,
  cardLabel,
  createTable,
  decideAction,
  legalActions,
  potAmount,
  projectStats,
  roleOf,
  startHand,
  styleAdjustment,
} from '@engine/index.js'

function openingSeed() {
  return (Date.now() ^ Math.floor(Math.random() * 0xffffffff)) >>> 0
}

function chips(n) {
  return Math.round(n || 0).toLocaleString('zh-CN')
}

function pct(n) {
  if (n == null) return '—'
  return `${Math.round(n * 100)}%`
}

function brainLabel(brains, styleId) {
  if (brains === undefined) return '正在查看本机大脑'
  if (!brains) return '服务器没开，这一席用规则'
  const info = brains.seats?.[styleId]
  if (!info) return '未配置大脑，这一席用规则'
  if (info.status === 'ready') {
    return `大脑 ${info.runtime}${info.model ? ` / ${info.model}` : ''} 已就绪`
  }
  return `大脑 ${info.runtime} 不可用（${info.reason || info.status}），退回规则`
}

async function askBrain(state, seatIndex, stats) {
  try {
    const res = await fetch('/api/training/act', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ state, seatIndex, stats }),
    })
    const data = await res.json()
    if (data?.ok && data.action?.type) return data
    const decided = decideAction(state, seatIndex, stats)
    return { source: 'rules', action: decided.action, seed: decided.seed, reason: data?.error || data?.reason }
  } catch (err) {
    const decided = decideAction(state, seatIndex, stats)
    return { source: 'rules', action: decided.action, seed: decided.seed, reason: err.message }
  }
}

function CardFace({ card, large, hidden }) {
  if (hidden || !card) {
    return <div className={`pcard back${large ? ' lg' : ''}`} aria-hidden="true" />
  }
  const red = card.suit === 'hearts' || card.suit === 'diamonds'
  return <div className={`pcard${red ? ' red' : ''}${large ? ' lg' : ''}`}>{cardLabel(card)}</div>
}

export default function TrainingTable({ onExit }) {
  const [stats, setStats] = useState(() => loadStats())
  const [fifth, setFifth] = useState('maniac')
  const [state, setState] = useState(() => startHand(createTable({ fifthStyle: 'maniac', seed: openingSeed() })))
  const [raiseTo, setRaiseTo] = useState(null)
  const [error, setError] = useState('')
  const [brains, setBrains] = useState(undefined)
  const [brainLine, setBrainLine] = useState('')
  const recordedHand = useRef(0)

  useEffect(() => {
    let cancelled = false
    fetch('/api/training/brains')
      .then((res) => res.json())
      .then((data) => {
        if (!cancelled && data?.ok) setBrains(data)
      })
      .catch(() => { if (!cancelled) setBrains(null) })
    return () => { cancelled = true }
  }, [])

  useEffect(() => {
    if (state.phase !== 'between' || !state.review) return
    if (recordedHand.current === state.handNumber) return
    recordedHand.current = state.handNumber
    setStats((prev) => saveStats(applyHandToStats(prev, state.review)))
    const seats = state.seats.map((seat) => ({ id: seat.id, name: seat.name, styleId: seat.styleId }))
    const result = state.result
      ? { type: state.result.type, hands: state.result.hands, awards: state.result.awards }
      : null
    fetch('/api/training/note', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ review: state.review, seats, result }),
    }).catch(() => {})
  }, [state.phase, state.handNumber, state.review, state.seats, state.result])

  useEffect(() => {
    if (state.phase !== 'betting') return undefined
    const seat = state.seats[state.toAct]
    if (!seat || seat.isHuman) return undefined
    let cancelled = false
    const snapshot = state
    const timer = setTimeout(async () => {
      setBrainLine(`${seat.name} 的大脑在想`)
      const decided = await askBrain(snapshot, snapshot.toAct, stats)
      if (cancelled) return
      setBrainLine(decided.source === 'oar'
        ? `${seat.name} 用 ${decided.runtime} 出牌`
        : `${seat.name} 用规则出牌${decided.reason ? `：${decided.reason}` : ''}`)
      setState((current) => {
        if (current.phase !== 'betting') return current
        if (current.toAct !== snapshot.toAct) return current
        if (current.handNumber !== snapshot.handNumber) return current
        if (current.street !== snapshot.street) return current
        if (current.ledger.length !== snapshot.ledger.length) return current
        const actor = current.seats[current.toAct]
        if (!actor || actor.isHuman) return current
        try {
          return applyAction(
            { ...current, seed: decided.seed ?? current.seed },
            { seatId: actor.id, ...decided.action },
          )
        } catch (err) {
          queueMicrotask(() => setError(err.message))
          return current
        }
      })
    }, 520)
    return () => {
      cancelled = true
      clearTimeout(timer)
    }
  }, [state, stats])

  const legal = legalActions(state)
  useEffect(() => {
    if (legal.minTo == null) return
    const preferred = legal.presets.find((preset) => preset.id === 'twoThirds')
      || legal.presets.find((preset) => preset.id === 'min')
    setRaiseTo(preferred ? preferred.to : legal.minTo)
  }, [state.toAct, state.street, state.handNumber, state.currentBet, legal.minTo, legal.maxTo])

  const heroTurn = state.phase === 'betting' && state.seats[state.toAct]?.isHuman
  const actor = state.phase === 'betting' ? state.seats[state.toAct] : null
  const total = potAmount(state)
  const inFront = state.seats.reduce((sum, seat) => sum + seat.streetCommit, 0)
  const pulled = total - inFront
  const pots = buildPots(
    Object.fromEntries(state.seats.map((seat) => [seat.id, seat.handCommit])),
    state.seats.filter((seat) => seat.folded).map((seat) => seat.id),
  )
  const someoneAllIn = state.seats.some((seat) => seat.allIn)
  const view = projectStats(stats)
  const seatedStyles = new Set(state.seats.map((seat) => seat.styleId).filter(Boolean))

  function act(type, amount) {
    setError('')
    let message = ''
    setState((current) => {
      try {
        return applyAction(current, { seatId: 'hero', type, amount })
      } catch (err) {
        message = err.message
        return current
      }
    })
    if (message) setError(message)
  }

  function nextHand() {
    setError('')
    setState((current) => beginNextHand(current, { fifthStyle: fifth }))
  }

  function resetModel() {
    if (!window.confirm('清除这些对手对你的记录？牌局本身会留下。')) return
    setStats(clearStats())
  }

  const awardLines = state.result
    ? state.seats
      .filter((seat) => state.result.awards[seat.id] > 0)
      .map((seat) => {
        const title = state.result.hands[seat.id]
        return title
          ? `${seat.name} ${title}，赢得 ${chips(state.result.awards[seat.id])}`
          : `${seat.name} 赢得 ${chips(state.result.awards[seat.id])}`
      })
    : []

  return (
    <div className="train">
      <header className="train-header">
        <div>
          <h1 className="train-title">训练桌</h1>
          <p className="train-sub">
            无限注 · 6 人 · 盲注 {state.sb}/{state.bb} · 训练筹码，不涉及真钱
          </p>
        </div>
        <div className="train-actions">
          <button type="button" className="ghost" onClick={resetModel}>重置印象</button>
          <button type="button" className="ghost" onClick={onExit}>返回大厅</button>
        </div>
      </header>

      <div className="train-body">
        <aside className="panel">
          <h2>对手怎么看你</h2>
          <ul className="metrics">
            <li>VPIP {pct(view.vpip)}</li>
            <li>PFR {pct(view.pfr)}</li>
            <li>激进度 {pct(view.aggression)}</li>
            <li>面对下注弃牌 {pct(view.foldToBet)}{view.facedBet ? `（${view.facedBet}）` : ''}</li>
            <li>持续下注弃牌 {pct(view.foldToCbet)}{view.cbetFaced ? `（${view.cbetFaced}）` : ''}</li>
            <li>样本 {view.hands} 手</li>
          </ul>
          {state.seats.filter((seat) => seat.styleId).map((seat) => {
            const style = STYLES[seat.styleId]
            const adj = styleAdjustment(seat.styleId, stats)
            return (
              <div className="belief" key={seat.id}>
                <div className="belief-name" style={{ color: style.color }}>{style.name}</div>
                <div className="belief-line">{style.line}</div>
                <div className="belief-read">
                  认为你 VPIP {pct(view.vpip)} · PFR {pct(view.pfr)} · 激进度 {pct(view.aggression)} · 持续下注弃牌 {pct(view.foldToCbet)}
                </div>
                <div className="belief-note">{brainLabel(brains, seat.styleId)}</div>
                <div className="belief-note">{adj.summary}</div>
              </div>
            )
          })}
          {STYLE_ORDER.filter((id) => !seatedStyles.has(id)).map((id) => {
            const style = STYLES[id]
            const adj = styleAdjustment(id, stats)
            return (
              <div className="belief away" key={id}>
                <div className="belief-name" style={{ color: style.color }}>{style.name} · 本手未入座</div>
                <div className="belief-line">{style.line}</div>
                <div className="belief-note">{adj.summary}</div>
              </div>
            )
          })}
          <label className="fifth">
            第五席，下一手生效
            <select value={fifth} onChange={(event) => setFifth(event.target.value)}>
              <option value="maniac">疯子</option>
              <option value="trappy">陷阱型</option>
            </select>
            <span className="hint">六人桌只有五个对手位。紧凶、松凶、岩石、跟注站固定入座，疯子和陷阱型轮换这一席。</span>
          </label>
        </aside>

        <section className="table-col">
          <div className="felt-wrap">
            <div className="felt" />
            <div className="pot">
              {state.phase !== 'between' && someoneAllIn && pots.length > 1 ? (
                <div className="side-pots">
                  {pots.map((pot, index) => (
                    <div key={index}>{index === 0 ? '主池' : `边池 ${index}`} {chips(pot.amount)}</div>
                  ))}
                </div>
              ) : (
                <>
                  <div className="pot-main">
                    底池 {chips(state.phase === 'between' ? (state.result?.pot || 0) : (pulled > 0 ? pulled : total))}
                  </div>
                  {state.phase !== 'between' && pulled > 0 && inFront > 0 && (
                    <div className="pot-street">本街 {chips(inFront)}</div>
                  )}
                </>
              )}
            </div>
            <div className="board">
              {Array.from({ length: 5 }, (_, index) => (
                state.board[index]
                  ? <CardFace key={state.board[index].id} card={state.board[index]} />
                  : <div key={`empty-${index}`} className="pcard empty" />
              ))}
            </div>
            {state.seats.map((seat, index) => {
              const style = seat.styleId ? STYLES[seat.styleId] : null
              const adj = style ? styleAdjustment(seat.styleId, stats) : null
              const reveal = state.result?.type === 'showdown' && !seat.folded
              const showFace = seat.isHuman || reveal
              const won = state.result?.awards?.[seat.id] > 0
              return (
                <article
                  key={seat.id}
                  data-pos={index}
                  className={`seat${actor?.id === seat.id ? ' turn' : ''}${seat.folded ? ' folded' : ''}${won ? ' win' : ''}`}
                  style={{ borderColor: actor?.id === seat.id ? '#f5d77a' : style?.color }}
                >
                  <div className="seat-top">
                    <span className="seat-name">
                      {seat.name}
                      {adj?.summary?.includes('偷鸡') && <span className="badge">偷鸡↑</span>}
                    </span>
                    <span className="seat-role">{ROLE_LABEL[roleOf(state, index)]}</span>
                  </div>
                  <div className="cards">
                    {(seat.hole.length ? seat.hole : [null, null]).map((card, cardIndex) => (
                      <CardFace key={card?.id || cardIndex} card={card} hidden={!showFace} />
                    ))}
                  </div>
                  <div className="seat-stack">{chips(seat.stack)}</div>
                  <div className="seat-bet">
                    {seat.folded ? '已弃牌' : seat.allIn ? '全下' : seat.streetCommit > 0 ? `下注 ${chips(seat.streetCommit)}` : ''}
                  </div>
                  <div className="seat-hand">{reveal ? state.result.hands[seat.id] : ''}</div>
                </article>
              )
            })}
          </div>

          <div className="dock">
            <div className="hero-cards">
              {(state.seats.find((seat) => seat.isHuman)?.hole || []).map((card) => (
                <CardFace key={card.id} card={card} large />
              ))}
            </div>
            <div>
              <div className="turn-line">
                第 {state.handNumber} 手 · {state.phase === 'between' ? '结算' : STREET_LABEL[state.street]}
                {heroTurn ? ' · 轮到你' : actor ? ` · ${brainLine || `${actor.name} 思考中`}` : ''}
              </div>
              {state.phase === 'between' ? (
                <div className="result">
                  {awardLines.map((line) => <p key={line}>{line}</p>)}
                  {someoneAllIn && state.result?.pots?.length > 1 && (
                    <p className="hint">
                      {state.result.pots.map((pot, index) => `${index === 0 ? '主池' : `边池${index}`} ${chips(pot.amount)}`).join(' · ')}
                    </p>
                  )}
                  <button type="button" className="primary" onClick={nextHand}>下一手</button>
                </div>
              ) : heroTurn ? (
                <div className="buttons">
                  {legal.canFold && (
                    <button type="button" className="danger" onClick={() => act('fold')}>弃牌</button>
                  )}
                  {legal.canCheck && (
                    <button type="button" onClick={() => act('check')}>过牌</button>
                  )}
                  {legal.canCall && (
                    <button type="button" className="call" onClick={() => act('call')}>
                      {legal.callAllIn ? `全下 ${chips(legal.toCall)}` : `跟注 ${chips(legal.toCall)}`}
                    </button>
                  )}
                  {(legal.canBet || legal.canRaise) && (
                    <>
                      {legal.presets.map((preset) => (
                        <button
                          key={preset.id}
                          type="button"
                          className="preset"
                          onClick={() => setRaiseTo(preset.to)}
                        >
                          {preset.label} {chips(preset.to)}
                        </button>
                      ))}
                      <label className="slider">
                        <input
                          type="range"
                          min={legal.minTo}
                          max={legal.maxTo}
                          step={1}
                          value={Math.min(legal.maxTo, Math.max(legal.minTo, raiseTo ?? legal.minTo))}
                          onChange={(event) => setRaiseTo(Number(event.target.value))}
                        />
                        <input
                          type="number"
                          min={legal.minTo}
                          max={legal.maxTo}
                          value={raiseTo ?? legal.minTo}
                          onChange={(event) => setRaiseTo(Number(event.target.value))}
                        />
                      </label>
                      <button
                        type="button"
                        className="primary"
                        disabled={raiseTo == null}
                        onClick={() => act(legal.canBet ? 'bet' : 'raise', raiseTo)}
                      >
                        {raiseTo === legal.maxTo ? `全下 ${chips(raiseTo)}` : legal.canBet ? `下注 ${chips(raiseTo)}` : `加注到 ${chips(raiseTo)}`}
                      </button>
                    </>
                  )}
                </div>
              ) : (
                <p className="turn-line">等待其他玩家行动</p>
              )}
              {error && <p className="err">{error}</p>}
            </div>
          </div>
        </section>

        <aside className="log-col">
          <h2>牌局记录</h2>
          <ul className="log-list">
            {state.log.map((entry, index) => (
              <li key={`${entry.hand}-${index}`}>
                <span className="hand-no">{entry.hand}</span>
                {entry.text}
              </li>
            ))}
          </ul>
        </aside>
      </div>
    </div>
  )
}
