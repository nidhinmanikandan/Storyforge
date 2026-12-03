const DEFAULT_GRAPH_VERSION = 'v27.0'
const REQUIRED_PERMISSIONS = ['instagram_basic', 'instagram_content_publish']

export class InstagramApiError extends Error {
  constructor(message, code = 'INSTAGRAM_API_ERROR', status = 502, options = {}) {
    super(message, options)
    this.name = 'InstagramApiError'
    this.code = code
    this.status = status
    if (options.reconnectRequired) this.reconnectRequired = true
  }
}

function normalizeCredentials(credentials) {
  const userId = String(credentials?.userId || '').trim()
  const accessToken = String(credentials?.accessToken || '').trim()
  const version = String(credentials?.version || '').trim() || DEFAULT_GRAPH_VERSION

  if (!/^\d+$/.test(userId) || !accessToken) {
    throw new InstagramApiError(
      'No Instagram account is connected. Connect an Instagram account before publishing.',
      'INSTAGRAM_NOT_CONNECTED',
      401,
      { reconnectRequired: true },
    )
  }
  if (!/^v\d+\.\d+$/.test(version)) {
    throw new InstagramApiError(
      'The connected Instagram Graph API version is invalid.',
      'INSTAGRAM_CONFIG_INVALID',
      503,
    )
  }

  return { userId, accessToken, version }
}

function createRequestTimeout() {
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), 15000)
  return { signal: controller.signal, clear: () => clearTimeout(timer) }
}

function metaErrorCode(result) {
  const code = Number(result?.error?.code)
  return Number.isFinite(code) ? code : null
}

async function graphRequest(path, { method = 'GET', body, fetchImpl = fetch, credentials } = {}) {
  const auth = normalizeCredentials(credentials)
  if (!/^[\w.-]+(?:\/[\w.-]+)?(?:\?[\w=,.-]+)?$/.test(path)) {
    throw new InstagramApiError('Instagram returned an invalid resource identifier.', 'INSTAGRAM_INVALID_ID')
  }
  const url = new URL(`https://graph.facebook.com/${auth.version}/${path}`)
  const { signal, clear } = createRequestTimeout()
  try {
    const response = await fetchImpl(url, {
      method,
      headers: {
        Authorization: `Bearer ${auth.accessToken}`,
        ...(body ? { 'Content-Type': 'application/x-www-form-urlencoded' } : {}),
      },
      body,
      signal,
    })
    const result = await response.json().catch(() => ({}))
    if (!response.ok || result.error) {
      const errorCode = metaErrorCode(result)
      if (errorCode === 190 || errorCode === 102 || errorCode === 463 || errorCode === 467) {
        throw new InstagramApiError(
          'The Instagram authorization is no longer valid. Reconnect your Instagram account and try again.',
          'INSTAGRAM_AUTH_EXPIRED',
          401,
          { reconnectRequired: true },
        )
      }
      if (errorCode === 4 || errorCode === 17 || errorCode === 32 || errorCode === 613) {
        throw new InstagramApiError(
          'Instagram is rate-limiting StoryStudio. Wait a few minutes and try again.',
          'INSTAGRAM_RATE_LIMITED',
          429,
        )
      }
      throw new InstagramApiError(
        'Instagram rejected the request. Check the account, permissions, and Meta app configuration.',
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

export async function verifyInstagramAccount({ credentials, fetchImpl = fetch } = {}) {
  const auth = normalizeCredentials(credentials)
  const account = await graphRequest(`${auth.userId}?fields=id,username,profile_picture_url`, {
    fetchImpl,
    credentials: auth,
  })

  if (String(account.id) !== auth.userId) {
    throw new InstagramApiError(
      'The connected Instagram account could not be verified.',
      'INSTAGRAM_ACCOUNT_MISMATCH',
      503,
      { reconnectRequired: true },
    )
  }

  const permissionResult = await graphRequest('me/permissions', { fetchImpl, credentials: auth })
  const granted = new Set(
    (Array.isArray(permissionResult.data) ? permissionResult.data : [])
      .filter((permission) => permission.status === 'granted')
      .map((permission) => permission.permission),
  )
  const missing = REQUIRED_PERMISSIONS.filter((permission) => !granted.has(permission))
  if (missing.length) {
    throw new InstagramApiError(
      `The connected Instagram account is missing required permissions: ${missing.join(', ')}. Reconnect Instagram and approve content publishing.`,
      'INSTAGRAM_PERMISSION_MISSING',
      403,
      { reconnectRequired: true },
    )
  }

  return {
    userId: auth.userId,
    credentials: auth,
    account: {
      id: auth.userId,
      username: typeof account.username === 'string' ? account.username : '',
      profilePictureUrl:
        typeof account.profile_picture_url === 'string' ? account.profile_picture_url : null,
    },
  }
}

export async function createStoryContainer(imageUrl, { credentials, fetchImpl = fetch } = {}) {
  const auth = normalizeCredentials(credentials)
  const form = new URLSearchParams({ image_url: imageUrl, media_type: 'STORIES' })
  const result = await graphRequest(`${auth.userId}/media`, {
    method: 'POST',
    body: form,
    fetchImpl,
    credentials: auth,
  })
  if (!result.id) {
    throw new InstagramApiError('Instagram did not return a media container ID.', 'INSTAGRAM_CONTAINER_FAILED')
  }
  if (!/^[\w.-]+$/.test(String(result.id))) {
    throw new InstagramApiError('Instagram returned an invalid media container ID.', 'INSTAGRAM_CONTAINER_FAILED')
  }
  return result.id
}

export async function waitForStoryContainer(
  containerId,
  { credentials, fetchImpl = fetch, timeoutMs = 90000 } = {},
) {
  const auth = normalizeCredentials(credentials)
  const deadline = Date.now() + timeoutMs
  while (Date.now() < deadline) {
    if (!/^[\w.-]+$/.test(String(containerId))) {
      throw new InstagramApiError('Instagram returned an invalid media container ID.', 'INSTAGRAM_CONTAINER_FAILED')
    }
    const result = await graphRequest(`${containerId}?fields=status_code`, {
      fetchImpl,
      credentials: auth,
    })
    if (result.status_code === 'FINISHED') return
    if (result.status_code === 'ERROR' || result.status_code === 'EXPIRED') {
      throw new InstagramApiError('Instagram could not process the Story image.', 'INSTAGRAM_CONTAINER_FAILED')
    }
    await new Promise((resolve) => setTimeout(resolve, 2000))
  }
  throw new InstagramApiError(
    'Instagram took too long to prepare the Story. It was not published.',
    'INSTAGRAM_CONTAINER_TIMEOUT',
    504,
  )
}

export async function publishStoryContainer(containerId, { credentials, fetchImpl = fetch } = {}) {
  const auth = normalizeCredentials(credentials)
  const form = new URLSearchParams({ creation_id: containerId })
  try {
    const result = await graphRequest(`${auth.userId}/media_publish`, {
      method: 'POST',
      body: form,
      fetchImpl,
      credentials: auth,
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
        { cause: error },
      )
    }
    throw error
  }
}
