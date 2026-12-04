import 'dotenv/config'
import { createApp } from './app.js'
import { shutdownInstagramPublishing } from './services/instagramPublishing.js'
import { createAutomationService } from './services/automation/service.js'
import { createAutomationScheduler } from './services/automation/scheduler.js'
import { shutdownAutomationRenderer } from './services/automation/render.js'

const automationService = createAutomationService()
const scheduler = createAutomationScheduler({ service: automationService })
const app = createApp({ automationService })

const port = Number(process.env.PORT) || 5000
const server = app.listen(port)

server.on('listening', () => {
  console.log(`StoryStudio backend running on http://localhost:${port}`)
  void scheduler.start()
})

server.on('error', (error) => {
  if (error?.code === 'EADDRINUSE') {
    console.error(
      `StoryStudio backend cannot start: port ${port} is already in use. ` +
        `Stop the process listening on port ${port} and try again.`,
    )
  } else {
    console.error('StoryStudio backend server error:', error?.message || error)
  }
  process.exitCode = 1
})

let isShuttingDown = false
async function shutdown() {
  if (isShuttingDown) return
  isShuttingDown = true
  server.close()
  server.closeAllConnections?.()
  await Promise.allSettled([
    scheduler.stop(),
    shutdownInstagramPublishing(),
    shutdownAutomationRenderer(),
  ])
}

process.once('SIGINT', () => void shutdown())
process.once('SIGTERM', () => void shutdown())
