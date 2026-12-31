/** The single entry point for calls to the backend. */

const API_PREFIX = '/api/v1'

export interface User {
  id: number
  name: string
  email: string
  role: 'DRIVER' | 'OWNER' | 'ADMIN'
  verified: boolean
}

export interface AuthSession {
  access_token: string
  token_type: 'bearer'
  user: User
}

interface ErrorBody {
  code?: string
  message?: string
  fields?: Record<string, string>
}

export class ApiError extends Error {
  readonly status: number
  readonly code: string
  readonly fields: Record<string, string>

  constructor(status: number, body: ErrorBody = {}) {
    super(body.message ?? 'Something went wrong. Please try again.')
    this.name = 'ApiError'
    this.status = status
    this.code = body.code ?? 'UNKNOWN_ERROR'
    this.fields = body.fields ?? {}
  }
}

interface RequestOptions {
  method?: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE'
  body?: unknown
  signal?: AbortSignal
}

// Held in memory on purpose: never written to browser storage.
let accessToken: string | null = null
let pendingRefresh: Promise<AuthSession | null> | null = null

export function setAccessToken(token: string | null): void {
  accessToken = token
}

async function send(path: string, options: RequestOptions): Promise<Response> {
  const headers = new Headers()
  if (options.body !== undefined) headers.set('Content-Type', 'application/json')
  if (accessToken) headers.set('Authorization', `Bearer ${accessToken}`)

  try {
    return await fetch(`${API_PREFIX}${path}`, {
      method: options.method ?? 'GET',
      headers,
      body: options.body === undefined ? undefined : JSON.stringify(options.body),
      credentials: 'same-origin',
      signal: options.signal,
    })
  } catch (error) {
    if (options.signal?.aborted) throw error
    throw new ApiError(0, {
      code: 'NETWORK_ERROR',
      message: 'Cannot reach the server. Check your connection.',
    })
  }
}

async function parse<T>(response: Response): Promise<T> {
  if (response.status === 204) return undefined as T
  const body: unknown = await response.json().catch(() => null)
  if (!response.ok) throw new ApiError(response.status, (body ?? {}) as ErrorBody)
  return body as T
}

async function requestNewSession(): Promise<AuthSession | null> {
  const response = await send('/auth/refresh', { method: 'POST' })
  if (response.status === 401 || response.status === 403) {
    setAccessToken(null)
    return null
  }
  const session = await parse<AuthSession>(response)
  setAccessToken(session.access_token)
  return session
}

/**
 * Refresh tokens work once, so only one refresh may run at a time:
 * the promise covers this tab, and the Web Lock covers other tabs.
 */
export function refreshSession(): Promise<AuthSession | null> {
  pendingRefresh ??= navigator.locks
    .request('auth-refresh', requestNewSession)
    .finally(() => {
      pendingRefresh = null
    })
  return pendingRefresh
}

export async function apiRequest<T>(path: string, options: RequestOptions = {}): Promise<T> {
  const hadToken = accessToken !== null
  let response = await send(path, options)

  // An expired access token is renewed once, then the request is repeated.
  if (response.status === 401 && hadToken && (await refreshSession())) {
    response = await send(path, options)
  }
  return parse<T>(response)
}

export function getAccessToken(): string | null {
  return accessToken
}
