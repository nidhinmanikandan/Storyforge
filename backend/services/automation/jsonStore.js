import { randomUUID } from 'node:crypto'
import fs from 'node:fs/promises'
import path from 'node:path'

const FILE_DEFAULTS = {
  automations: { version: 1, automations: [] },
  jobs: { version: 1, jobs: [] },
  history: { version: 1, entries: [] },
}

function clone(value) {
  return structuredClone(value)
}

function isPlainObject(value) {
  return Boolean(value) && typeof value === 'object' && !Array.isArray(value)
}

function validateFile(name, value) {
  if (!isPlainObject(value)) throw new Error(`${name} storage must contain a JSON object.`)
  if (name === 'automations' && !Array.isArray(value.automations)) {
    throw new Error('automations.json must contain an "automations" array.')
  }
  if (name === 'jobs' && !Array.isArray(value.jobs)) {
    throw new Error('scheduled-jobs.json must contain a "jobs" array.')
  }
  if (name === 'history' && !Array.isArray(value.entries)) {
    throw new Error('publishing-history.json must contain an "entries" array.')
  }
  return value
}

async function writeAtomically(filePath, value) {
  const directory = path.dirname(filePath)
  const temporary = `${filePath}.${process.pid}.${randomUUID()}.tmp`
  const payload = `${JSON.stringify(value, null, 2)}\n`
  await fs.mkdir(directory, { recursive: true })
  await fs.writeFile(temporary, payload, 'utf8')
  await fs.rename(temporary, filePath)
}

export class JsonFileStore {
  constructor(filePath, defaultValue, { name = path.basename(filePath) } = {}) {
    this.filePath = filePath
    this.name = name
    this.defaultValue = clone(defaultValue)
    this.value = null
    this.queue = Promise.resolve()
  }

  async init() {
    await fs.mkdir(path.dirname(this.filePath), { recursive: true })
    try {
      const raw = await fs.readFile(this.filePath, 'utf8')
      this.value = validateFile(this.name, JSON.parse(raw))
    } catch (error) {
      if (error?.code !== 'ENOENT') {
        const corruptPath = `${this.filePath}.corrupt-${Date.now()}`
        await fs.rename(this.filePath, corruptPath).catch(() => {})
        console.error(
          `[automation-storage] ${this.name} was unreadable (${error.message}); ` +
            `moved it to ${path.basename(corruptPath)} and started with an empty store.`,
        )
      }
      this.value = clone(this.defaultValue)
      await writeAtomically(this.filePath, this.value)
    }
    return this
  }

  current() {
    if (!this.value) throw new Error(`${this.name} storage has not been initialized.`)
    return clone(this.value)
  }

  mutate(mutator) {
    const operation = this.queue.then(async () => {
      const draft = this.current()
      const result = await mutator(draft)
      const next = result === undefined ? draft : result
      validateFile(this.name, next)
      const committed = clone(next)
      await writeAtomically(this.filePath, committed)
      this.value = committed
      return clone(committed)
    })
    this.queue = operation.catch(() => {})
    return operation
  }
}

export class AutomationStorage {
  constructor({ dataDir }) {
    this.dataDir = dataDir
    this.automations = new JsonFileStore(
      path.join(dataDir, 'automations.json'),
      FILE_DEFAULTS.automations,
      { name: 'automations' },
    )
    this.jobs = new JsonFileStore(path.join(dataDir, 'scheduled-jobs.json'), FILE_DEFAULTS.jobs, {
      name: 'jobs',
    })
    this.history = new JsonFileStore(
      path.join(dataDir, 'publishing-history.json'),
      FILE_DEFAULTS.history,
      { name: 'history' },
    )
    this.queue = Promise.resolve()
    this.initialized = false
  }

  async init() {
    if (this.initialized) return this
    await fs.mkdir(this.dataDir, { recursive: true })
    await Promise.all([this.automations.init(), this.jobs.init(), this.history.init()])
    this.initialized = true
    return this
  }

  async read() {
    await this.init()
    return {
      automations: this.automations.current().automations,
      jobs: this.jobs.current().jobs,
      history: this.history.current().entries,
    }
  }

  /**
   * Serialize every multi-file mutation so two Node callbacks can never write
   * the same automation/job concurrently. Each individual file is replaced with
   * a temp-file rename after the complete draft is validated.
   */
  mutate(mutator) {
    const operation = this.queue.then(async () => {
      await this.init()
      const draft = {
        automations: this.automations.current().automations,
        jobs: this.jobs.current().jobs,
        history: this.history.current().entries,
      }
      const before = {
        automations: JSON.stringify(draft.automations),
        jobs: JSON.stringify(draft.jobs),
        history: JSON.stringify(draft.history),
      }
      const result = await mutator(draft)
      const next = result === undefined ? draft : result
      const writes = []
      if (JSON.stringify(next.automations) !== before.automations) {
        writes.push(this.automations.mutate(() => ({ version: 1, automations: next.automations })))
      }
      if (JSON.stringify(next.jobs) !== before.jobs) {
        writes.push(this.jobs.mutate(() => ({ version: 1, jobs: next.jobs })))
      }
      if (JSON.stringify(next.history) !== before.history) {
        writes.push(this.history.mutate(() => ({ version: 1, entries: next.history })))
      }
      await Promise.all(writes)
      return clone(next)
    })
    this.queue = operation.catch(() => {})
    return operation
  }
}

export function createAutomationStorage(options) {
  return new AutomationStorage(options)
}

export { writeAtomically }
