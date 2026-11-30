const DESIGN_API_URL = '/api/design'

export async function requestDesignPlan(payload, signal, onStage) {
  onStage?.('Analyzing topic')

  let response
  try {
    response = await fetch(DESIGN_API_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
      signal,
    })
  } catch (error) {
    if (signal?.aborted) throw error
    throw new Error('Cannot reach the design service. Make sure the backend is running.')
  }

  onStage?.('Generating design plan')
  const data = await response.json().catch(() => null)
  if (!response.ok) {
    throw new Error(data?.error || `Design request failed with status ${response.status}.`)
  }
  if (!data || typeof data !== 'object') {
    throw new Error('The server returned an invalid design plan.')
  }
  return data
}
