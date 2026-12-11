import { mkdir, readFile, appendFile } from 'node:fs/promises'
import { readFileSync, mkdirSync } from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { decideAction, coerceAction } from './decide.js'
import { buildSpot, noteFromHand, parseActionText } from './brain-prompt.js'
import { STYLES } from './styles.js'

const serverRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..')
const configPath = path.join(serverRoot, 'training-brains.json')
const dataDir = path.join(serverRoot, 'data', 'brains')
const sandbox = path.join(dataDir, 'sandbox')

const sessions = new Map()
const chains = new Map()
const probes = new Map()
let oarModule

async function loadOar() {
  if (!oarModule) oarModule = await import('@botiverse/oar')
  return oarModule
}
const DECISION_TIMEOUT_MS = 50_000
const PROBE_TTL_MS = 30_000

const PERSONA = [
  '你在无限注德州训练桌打牌。',
  '每轮只回复一个 JSON 对象，不要解释，不要调用工具，不要读写文件。',
  '{"type":"fold"|"check"|"call"|"bet"|"raise","amount":加注到的总额}',
].join('\n')

function loadSeats() {
  let file = {}
  try {
    file = JSON.parse(readFileSync(configPath, 'utf8'))
  } catch {
    file = {}
  }
  const runtimeOverride = process.env.TRAINING_RUNTIME || ''
  const modelOverride = process.env.TRAINING_MODEL || ''
  const seats = {}
  for (const id of Object.keys(STYLES)) {
    const spec = file[id] && typeof file[id] === 'object' ? file[id] : {}
    const model = modelOverride || spec.model || null
    seats[id] = {
      runtime: runtimeOverride || spec.runtime || 'grok',
      model: model || null,
    }
  }
  return seats
}

function memoryPath(styleId) {
  return path.join(dataDir, `${styleId}.txt`)
}

async function readMemory(styleId) {
  try {
    const text = await readFile(memoryPath(styleId), 'utf8')
    return text.split('\n').map((line) => line.trim()).filter(Boolean).slice(-20)
  } catch {
    return []
  }
}

function exclusive(styleId, fn) {
  const prev = chains.get(styleId) || Promise.resolve()
  const run = prev.catch(() => {}).then(fn)
  chains.set(styleId, run)
  return run
}

async function probeRuntime(runtimeId) {
  const cached = probes.get(runtimeId)
  if (cached && Date.now() - cached.at < PROBE_TTL_MS) return cached.value
  const { defaultRuntimes } = await loadOar()
  const runtime = defaultRuntimes.get(runtimeId)
  let value
  if (!runtime) {
    value = { status: 'unknown' }
  } else if (!runtime.installation) {
    value = { status: 'unsupported' }
  } else {
    try {
      const installation = await runtime.installation()
      value = { status: installation?.kind || 'missing', installation }
    } catch (err) {
      value = { status: 'error', reason: String(err?.message || err).slice(0, 180) }
    }
  }
  probes.set(runtimeId, { at: Date.now(), value })
  return value
}

function sessionOptions(runtime, spec) {
  const refused = new Set(Object.keys(runtime.refusedSessionOptions || {}))
  const options = { cwd: sandbox }
  const wanted = {
    model: spec.model,
    name: STYLES[spec.styleId]?.name,
    appendSystemPrompt: PERSONA,
    nativePermissions: 'inherit',
  }
  for (const [key, value] of Object.entries(wanted)) {
    if (value == null || value === '' || refused.has(key)) continue
    options[key] = value
  }
  return options
}

async function openSession(runtime, installation, spec) {
  const { UnsupportedOptionError, ModelConfirmationError } = await loadOar()
  const placed = runtime.execution === 'process' ? runtime.withPlacement('isolated') : runtime
  let options = sessionOptions(runtime, spec)
  for (let attempt = 0; attempt < 6; attempt++) {
    try {
      return await placed.session(installation, options)
    } catch (err) {
      if (err instanceof ModelConfirmationError && options.model) {
        options = { ...options }
        delete options.model
        continue
      }
      if (err instanceof UnsupportedOptionError && options[err.option] != null) {
        options = { ...options }
        delete options[err.option]
        continue
      }
      throw err
    }
  }
  throw new Error(`${spec.runtime} 打不开会话`)
}

async function ensureSession(styleId) {
  const spec = { ...loadSeats()[styleId], styleId }
  const current = sessions.get(styleId)
  if (current && current.runtimeId === spec.runtime && current.model === spec.model) {
    return current
  }
  if (current) {
    await current.session.dispose().catch(() => {})
    sessions.delete(styleId)
  }
  const { defaultRuntimes } = await loadOar()
  const runtime = defaultRuntimes.get(spec.runtime)
  if (!runtime) throw new Error(`没有这个运行时：${spec.runtime}`)
  const probed = await probeRuntime(spec.runtime)
  if (probed.status !== 'available') {
    throw new Error(probed.reason || `${spec.runtime} 不可用（${probed.status}）`)
  }
  mkdirSync(sandbox, { recursive: true })
  const session = await openSession(runtime, probed.installation, spec)
  const held = { session, runtimeId: spec.runtime, model: spec.model }
  sessions.set(styleId, held)
  return held
}

async function ask(state, seatIndex, stats, seat) {
  const held = await ensureSession(seat.styleId)
  const memoryLines = await readMemory(seat.styleId)
  const prompt = buildSpot({ state, seatIndex, stats, memoryLines })
  const { promptAndWait } = await loadOar()
  const run = await promptAndWait(held.session, prompt, { timeoutMs: DECISION_TIMEOUT_MS })
  const parsed = parseActionText(run.text || '')
  if (!parsed) {
    const why = run.kind === 'rejected' ? run.reason : run.kind
    throw new Error(`大脑没有给出动作（${why}）`)
  }
  return {
    source: 'oar',
    runtime: held.runtimeId,
    model: held.model,
    action: coerceAction(state, seatIndex, parsed),
  }
}

export async function chooseTrainingAction(body) {
  const state = body?.state
  const seatIndex = body?.seatIndex
  if (!state || !Array.isArray(state.seats) || !Number.isInteger(seatIndex)) {
    throw new Error('牌局无效')
  }
  const seat = state.seats[seatIndex]
  if (!seat || seat.isHuman || !seat.styleId || !STYLES[seat.styleId]) {
    throw new Error('这个座位不用大脑')
  }
  const stats = body.stats || {}
  try {
    return await exclusive(seat.styleId, () => ask(state, seatIndex, stats, seat))
  } catch (err) {
    console.error(`[training] ${seat.styleId} 退回规则: ${err?.message || err}`)
    const decided = decideAction(state, seatIndex, stats)
    return {
      source: 'rules',
      action: decided.action,
      seed: decided.seed,
      reason: String(err?.message || err).slice(0, 180),
    }
  }
}

export async function rememberHand(body) {
  const note = noteFromHand(body)
  if (!note) return { noted: 0 }
  const styles = [...new Set((body.seats || []).map((seat) => seat.styleId).filter((id) => STYLES[id]))]
  await mkdir(dataDir, { recursive: true })
  await Promise.all(styles.map((id) => appendFile(memoryPath(id), `${note}\n`, 'utf8')))
  return { noted: styles.length }
}

export async function brainStatus() {
  const seats = loadSeats()
  const reported = {}
  for (const [styleId, spec] of Object.entries(seats)) {
    const probed = await probeRuntime(spec.runtime)
    reported[styleId] = {
      runtime: spec.runtime,
      model: spec.model,
      status: probed.status === 'available' ? 'ready' : probed.status,
      reason: probed.reason || null,
    }
  }
  return { seats: reported }
}

export async function disposeBrains() {
  const held = [...sessions.values()]
  sessions.clear()
  await Promise.all(held.map((item) => item.session.dispose().catch(() => {})))
}
