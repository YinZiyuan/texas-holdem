import { brainStatus, chooseTrainingAction, disposeBrains, rememberHand } from './oar-brain.js'

export function registerTrainingBrains(app) {
  app.get('/api/training/brains', async (_req, res) => {
    try {
      res.json({ ok: true, ...(await brainStatus()) })
    } catch (err) {
      res.status(500).json({ ok: false, error: String(err?.message || err) })
    }
  })

  app.post('/api/training/act', async (req, res) => {
    try {
      res.json({ ok: true, ...(await chooseTrainingAction(req.body)) })
    } catch (err) {
      res.status(400).json({ ok: false, error: String(err?.message || err) })
    }
  })

  app.post('/api/training/note', async (req, res) => {
    try {
      res.json({ ok: true, ...(await rememberHand(req.body)) })
    } catch (err) {
      res.status(400).json({ ok: false, error: String(err?.message || err) })
    }
  })

  const shutdown = () => {
    const timer = setTimeout(() => process.exit(0), 2000)
    disposeBrains().finally(() => {
      clearTimeout(timer)
      process.exit(0)
    })
  }
  process.once('SIGINT', shutdown)
  process.once('SIGTERM', shutdown)
}
