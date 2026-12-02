const DEFAULT_GRAPH_VERSION = 'v23.0'
const REQUIRED_PERMISSIONS = ['instagram_basic', 'instagram_content_publish']

export class InstagramApiError extends Error {
  constructor(message, code = 'INSTAGRAM_API_ERROR', status = 502) {
    super(message)
    this.name = 'InstagramApiError'
    this.code = code
    this.status = status
  }
}

function getCredentials(env = process.env) {
  const userId = env.INSTAGRAM_USER_ID?.trim()
  const accessToken = env.INSTAGRAM_ACCESS_TOKEN?.trim()
  const version = env.INSTAGRAM_GRAPH_API_VERSION?.trim() || DEFAULT_GRAPH_VERSION

  if (!userId || !/^\d+$/.test(userId) || !accessToken) {
    throw new InstagramApiError(
      'Instagram publishing is not configured. Check INSTAGRAM_USER_ID and INSTAGRAM_ACCESS_TOKEN in backend/.env.',
      'INSTAGRAM_NOT_CONFIGURED',
      503,
    )
  }
  if (!/^v\d+\.\d+$/.test(version)) {
    throw new InstagramApiError('The configured Instagram Graph API version is invalid.', 'INSTAGRAM_CONFIG_INVALID', 503)
  }

  return { userId, accessToken, version }
}

function createRequestTimeout() {
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), 15000)
  return { signal: controller.signal, clear: () => clearTimeout(timer) }
}

async function graphRequest(path, { method = 'GET', body, fetchImpl = fetch, credentials = getCredentials() } = {}) {
  if (!/^[\w.-]+(?:\/[\w.-]+)?(?:\?[\w=,.-]+)?$/.test(path)) {
    throw new InstagramApiError('Instagram returned an invalid resource identifier.', 'INSTAGRAM_INVALID_ID')
  }
  const url = new URL(`https://graph.facebook.com/${credentials.version}/${path}`)
  const { signal, clear } = createRequestTimeout()
  try {
    const response = await fetchImpl(url, {
      method,
      headers: {
        Authorization: `Bearer ${credentials.accessToken}`,
        ...(body ? { 'Content-Type': 'application/x-www-form-urlencoded' } : {}),
      },
      body,
      signal,
    })
    const result = await response.json().catch(() => ({}))
    if (!response.ok || result.error) {
      const errorCode = result.error?.code
      throw new InstagramApiError(
        'Instagram rejected the request. Check the account, token, permissions, and Meta app configuration.',
        `INSTAGRAM_GRAPH_${errorCode || response.status}`,
        502,
      )
    }
    return result
  } catch (error) {
    if (error instanceof InstagramApiError) throw error
    throw new InstagramApiError(
      'Could not reach Instagram. Check the network and try again.',
      'INSTAGRAM_UNAVAILABLE',
      502,
    )
  } finally {
    clear()
  }
}

export async function verifyInstagramAccount({ fetchImpl = fetch, env = process.env } = {}) {
  const credentials = getCredentials(env)
  const account = await graphRequest(`${credentials.userId}?fields=id,username`, {
    fetchImpl,
    credentials,
  })

  if (String(account.id) !== credentials.userId) {
    throw new InstagramApiError('The configured Instagram account could not be verified.', 'INSTAGRAM_ACCOUNT_MISMATCH', 503)
  }

  const permissionResult = await graphRequest('me/permissions', { fetchImpl, credentials })
  const granted = new Set(
    (Array.isArray(permissionResult.data) ? permissionResult.data : [])
      .filter((permission) => permission.status === 'granted')
      .map((permission) => permission.permission),
  )
  const missing = REQUIRED_PERMISSIONS.filter((permission) => !granted.has(permission))
  if (missing.length) {
    throw new InstagramApiError(
      `The system-user token is missing required Instagram API permissions: ${missing.join(', ')}. Grant these permissions to the system user in Meta Business Settings.`,
      'INSTAGRAM_PERMISSION_MISSING',
      503,
    )
  }

  return { userId: credentials.userId, credentials }
}

export async function createStoryContainer(imageUrl, { credentials, fetchImpl = fetch } = {}) {
  const form = new URLSearchParams({ image_url: imageUrl, media_type: 'STORIES' })
  const result = await graphRequest(`${credentials.userId}/media`, {
    method: 'POST',
    body: form,
    fetchImpl,
    credentials,
  })
  if (!result.id) throw new InstagramApiError('Instagram did not return a media container ID.', 'INSTAGRAM_CONTAINER_FAILED')
  if (!/^[\w.-]+$/.test(String(result.id))) {
    throw new InstagramApiError('Instagram returned an invalid media container ID.', 'INSTAGRAM_CONTAINER_FAILED')
  }
  return result.id
}

export async function waitForStoryContainer(containerId, { credentials, fetchImpl = fetch, timeoutMs = 90000 } = {}) {
  const deadline = Date.now() + timeoutMs
  while (Date.now() < deadline) {
    if (!/^[\w.-]+$/.test(String(containerId))) {
      throw new InstagramApiError('Instagram returned an invalid media container ID.', 'INSTAGRAM_CONTAINER_FAILED')
    }
    const result = await graphRequest(`${containerId}?fields=status_code`, {
      fetchImpl,
      credentials,
    })
    if (result.status_code === 'FINISHED') return
    if (result.status_code === 'ERROR' || result.status_code === 'EXPIRED') {
      throw new InstagramApiError('Instagram could not process the Story image.', 'INSTAGRAM_CONTAINER_FAILED')
    }
    await new Promise((resolve) => setTimeout(resolve, 2000))
  }
  throw new InstagramApiError('Instagram took too long to prepare the Story. It was not published.', 'INSTAGRAM_CONTAINER_TIMEOUT', 504)
}

export async function publishStoryContainer(containerId, { credentials, fetchImpl = fetch } = {}) {
  const form = new URLSearchParams({ creation_id: containerId })
  try {
    const result = await graphRequest(`${credentials.userId}/media_publish`, {
      method: 'POST',
      body: form,
      fetchImpl,
      credentials,
    })
    if (!result.id) {
      throw new InstagramApiError(
        'Instagram accepted the publish request but did not confirm a media ID. Check Instagram before trying again.',
        'INSTAGRAM_PUBLISH_RESULT_UNKNOWN',
        502,
      )
    }
    return result.id
  } catch (error) {
    if (error instanceof InstagramApiError && error.code === 'INSTAGRAM_PUBLISH_RESULT_UNKNOWN') throw error
    if (error instanceof InstagramApiError) {
      throw new InstagramApiError(
        'Instagram did not confirm whether the Story was published. Check Instagram before trying again.',
        'INSTAGRAM_PUBLISH_RESULT_UNKNOWN',
        502,
      )
    }
    throw error
  }
}
