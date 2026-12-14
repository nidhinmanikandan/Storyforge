import { apiUrl } from './apiUrl'

const BASE = apiUrl('/api/automation')

async function request(path, { method = 'GET', body, signal } = {}) {
  let response
  try {
    response = await fetch(`${BASE}${path}`, {
      method,
      credentials: 'include',
      headers: body ? { 'Content-Type': 'application/json' } : undefined,
      body: body ? JSON.stringify(body) : undefined,
      signal,
      cache: 'no-store',
    })
  } catch (error) {
    if (signal?.aborted) throw error
    throw new Error('Cannot reach the automation service. Make sure the backend is running.')
  }

  const text = await response.text().catch(() => '')
  let data = null
  try {
    data = text ? JSON.parse(text) : null
  } catch {
    // Preserve non-JSON errors below.
  }

  if (!response.ok) {
    if (response.status === 401) {
      const error = new Error(
        data?.error || 'Connect an Instagram account before using Automation Studio.',
      )
      error.code = data?.code || 'AUTH_REQUIRED'
      error.status = 401
      throw error
    }
    const error = new Error(data?.error || text.slice(0, 300) || 'The automation request failed.')
    error.code = data?.code || 'AUTOMATION_REQUEST_FAILED'
    error.status = response.status
    throw error
  }

  return data
}

export const automationApi = {
  context: (options) => request('/context', options),
  dashboard: (options) => request('/dashboard', options),
  get: (id, options) => request(`/automations/${encodeURIComponent(id)}`, options),
  plan: (payload, options) => request('/plan', { ...options, method: 'POST', body: payload }),
  create: (payload, options) =>
    request('/automations', { ...options, method: 'POST', body: payload }),
  update: (id, payload, options) =>
    request(`/automations/${encodeURIComponent(id)}`, {
      ...options,
      method: 'PUT',
      body: payload,
    }),
  pause: (id, options) =>
    request(`/automations/${encodeURIComponent(id)}/pause`, { ...options, method: 'POST' }),
  resume: (id, options) =>
    request(`/automations/${encodeURIComponent(id)}/resume`, { ...options, method: 'POST' }),
  runNow: (id, dryRun, options) =>
    request(`/automations/${encodeURIComponent(id)}/run-now`, {
      ...options,
      method: 'POST',
      body: { dryRun: Boolean(dryRun) },
    }),
  remove: (id, options) =>
    request(`/automations/${encodeURIComponent(id)}`, { ...options, method: 'DELETE' }),
}
