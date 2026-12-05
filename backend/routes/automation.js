import express from 'express'
import { automationError, TEMPLATE_IDS } from '../services/automation/config.js'
import { registerAutomationCredentialsAsync } from '../services/automation/credentials.js'
import {
  createAutomationService,
  PREPARE_LEAD_MS,
} from '../services/automation/service.js'

function errorStatus(error) {
  return Number.isInteger(error?.status) && error.status >= 400 && error.status < 600
    ? error.status
    : 502
}

function readAccount(req) {
  const instagram = req.instagram
  if (!instagram?.account?.id || !instagram?.credentials?.accessToken) return null
  return {
    id: String(instagram.account.id),
    username: instagram.account.username || '',
    credentials: instagram.credentials,
  }
}

export function createAutomationRouter({
  service = createAutomationService(),
  defaultTimeZone,
  requireAuth,
  requireSameOrigin,
} = {}) {
  const router = express.Router()
  const guard = requireAuth
  const sameOrigin = requireSameOrigin
  const tz = defaultTimeZone || Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC'

  router.use(guard)
  router.use((req, _res, next) => {
    // Persist credentials server-side (without tokens in automation JSON) so the
    // background scheduler can publish after restarts/browser close.
    void registerAutomationCredentialsAsync(req.instagram)
      .catch(() => {})
      .finally(() => next())
  })

  router.get('/context', (_req, res) => {
    return res.json({
      timezone: tz,
      prepareLeadMinutes: Math.round(PREPARE_LEAD_MS / 60000),
      templateIds: [...TEMPLATE_IDS],
    })
  })

  router.get('/posters/:jobId', async (req, res) => {
    try {
      const image = await service.getPoster(req.params.jobId)
      res.set({
        'Cache-Control': 'private, no-store',
        'Content-Type': 'image/jpeg',
        'Content-Length': String(image.length),
        'X-Content-Type-Options': 'nosniff',
      })
      return res.status(200).send(image)
    } catch (error) {
      return res.status(errorStatus(error)).json({
        error: error.message || 'Could not load this poster.',
        code: error.code || 'POSTER_LOAD_FAILED',
      })
    }
  })

  router.get('/dashboard', async (_req, res) => {
    try {
      const dashboard = await service.getDashboard()
      return res.json(dashboard)
    } catch (error) {
      return res.status(errorStatus(error)).json({
        error: error.message || 'Could not load automation data.',
        code: error.code || 'AUTOMATION_DASHBOARD_FAILED',
      })
    }
  })

  router.post('/plan', async (req, res) => {
    try {
      const account = readAccount(req)
      if (!account) {
        throw automationError('Connect an Instagram account first.', 401, 'AUTH_REQUIRED')
      }
      const { config, topics } = await service.planTopics(req.body || {}, {})
      return res.json({ config, topics, account: { id: account.id, username: account.username } })
    } catch (error) {
      return res.status(errorStatus(error)).json({
        error: error.message || 'Could not generate the content plan.',
        code: error.code || 'AUTOMATION_PLAN_FAILED',
      })
    }
  })

  router.post('/automations', sameOrigin, async (req, res) => {
    try {
      const account = readAccount(req)
      if (!account) {
        throw automationError('Connect an Instagram account first.', 401, 'AUTH_REQUIRED')
      }
      const result = await service.createAutomation(req.body || {}, {
        account: { id: account.id, username: account.username },
        activate: req.body?.activate !== false,
        topics: req.body?.topics,
      })
      return res.status(201).json(result)
    } catch (error) {
      return res.status(errorStatus(error)).json({
        error: error.message || 'Could not create the automation.',
        code: error.code || 'AUTOMATION_CREATE_FAILED',
      })
    }
  })

  router.get('/automations/:id', async (req, res) => {
    try {
      const result = await service.getAutomation(req.params.id)
      return res.json(result)
    } catch (error) {
      return res.status(errorStatus(error)).json({
        error: error.message || 'Could not load this automation.',
        code: error.code || 'AUTOMATION_GET_FAILED',
      })
    }
  })

  router.put('/automations/:id', sameOrigin, async (req, res) => {
    try {
      const account = readAccount(req)
      if (!account) {
        throw automationError('Connect an Instagram account first.', 401, 'AUTH_REQUIRED')
      }
      const result = await service.updateAutomation(req.params.id, req.body || {}, {
        account: { id: account.id, username: account.username },
        topics: req.body?.topics,
        activate: req.body?.activate,
      })
      return res.json(result)
    } catch (error) {
      return res.status(errorStatus(error)).json({
        error: error.message || 'Could not update the automation.',
        code: error.code || 'AUTOMATION_UPDATE_FAILED',
      })
    }
  })

  router.post('/automations/:id/pause', sameOrigin, async (req, res) => {
    try {
      const automation = await service.pauseAutomation(req.params.id)
      return res.json({ automation })
    } catch (error) {
      return res.status(errorStatus(error)).json({
        error: error.message || 'Could not pause the automation.',
        code: error.code || 'AUTOMATION_PAUSE_FAILED',
      })
    }
  })

  router.post('/automations/:id/resume', sameOrigin, async (req, res) => {
    try {
      const automation = await service.resumeAutomation(req.params.id)
      return res.json({ automation })
    } catch (error) {
      return res.status(errorStatus(error)).json({
        error: error.message || 'Could not resume the automation.',
        code: error.code || 'AUTOMATION_RESUME_FAILED',
      })
    }
  })

  router.post('/automations/:id/run-now', sameOrigin, async (req, res) => {
    try {
      const result = await service.runNow(req.params.id, {
        dryRun: req.body?.dryRun === true,
      })
      return res.json(result)
    } catch (error) {
      return res.status(errorStatus(error)).json({
        error: error.message || 'Could not run this automation now.',
        code: error.code || 'AUTOMATION_RUN_NOW_FAILED',
      })
    }
  })

  router.delete('/automations/:id', sameOrigin, async (req, res) => {
    try {
      const result = await service.deleteAutomation(req.params.id)
      return res.json(result)
    } catch (error) {
      return res.status(errorStatus(error)).json({
        error: error.message || 'Could not delete the automation.',
        code: error.code || 'AUTOMATION_DELETE_FAILED',
      })
    }
  })

  return { router, service }
}
