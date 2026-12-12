// The only place that talks to the server: JSON in, JSON out, errors normalised.
// A failed call throws an ApiError { code, message, fields, status }; `code` is translated by the UI.

export class ApiError extends Error {
  constructor({ code, message, fields, status, retryAfter }) {
    super(message || code)
    this.name = 'ApiError'
    this.code = code
    this.fields = fields || null
    this.status = status
    this.retryAfter = retryAfter || 0
  }
}

let onUnauthorized = null

/** Called (once per session) when the server says the login is no longer valid. */
export const setUnauthorizedHandler = (handler) => {
  onUnauthorized = handler
}

export const isAbort = (error) => error?.name === 'AbortError'

/**
 * `body` may be an object (sent as JSON) or an already serialised JSON string.
 * `keepalive` lets a request finish while the page is closing.
 */
export async function api(path, { method = 'GET', body, signal, keepalive = false } = {}) {
  const init = { method, signal, keepalive, credentials: 'same-origin', headers: { Accept: 'application/json' } }
  if (body !== undefined) {
    init.headers['Content-Type'] = 'application/json'
    init.body = typeof body === 'string' ? body : JSON.stringify(body)
  }

  let response
  try {
    response = await fetch(`/api${path}`, init)
  } catch (error) {
    if (isAbort(error)) throw error
    throw new ApiError({ code: 'network', status: 0 })
  }

  if (response.status === 204) return null
  let data = null
  try {
    data = await response.json()
  } catch {
    // An empty or non-JSON body is handled below.
  }
  if (response.ok) return data

  const detail = data?.error
  const error = new ApiError({
    code: detail?.code || (response.status >= 500 ? 'server_error' : 'unknown'),
    message: detail?.message,
    fields: detail?.fields,
    status: response.status,
    retryAfter: Number(response.headers.get('Retry-After')) || 0,
  })
  if (response.status === 401 && error.code === 'unauthorized') onUnauthorized?.()
  throw error
}
