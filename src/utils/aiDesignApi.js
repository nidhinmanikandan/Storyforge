import { apiUrl } from './apiUrl'

const DESIGN_API_URL = apiUrl('/api/design')

export async function requestDesignPlan(payload, signal, onStage) {
  onStage?.('Analyzing topic')

  let response
  try {
    response = await fetch(DESIGN_API_URL, {
      method: 'POST',
      credentials: 'include',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
      signal,
    })
  } catch (error) {
    if (signal?.aborted) throw error
    throw new Error('Cannot reach the design service. Make sure the backend is running.')
  }

  onStage?.('Generating design plan')
  const text = await response.text().catch(() => '')
  let data = null
  try {
    data = text ? JSON.parse(text) : null
  } catch {
    // Keep the raw response below so HTML/plain-text errors are still visible.
  }

  if (!response.ok) {
    if (response.status === 401) {
      window.location.assign('/?instagram=session_expired')
    }
    const backendMessage =
      data?.error || (text && text.length <= 300 ? text.trim() : '')
    throw new Error(
      backendMessage ||
        `Design request failed with status ${response.status} ${response.statusText}.`,
    )
  }
  if (!data || typeof data !== 'object') {
    throw new Error('The server returned an invalid design plan.')
  }
  return data
}
