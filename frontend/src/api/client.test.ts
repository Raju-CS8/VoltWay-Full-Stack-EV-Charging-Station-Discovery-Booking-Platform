import { beforeEach, describe, expect, it, vi } from 'vitest'

const SESSION = { access_token: 'new-token', token_type: 'bearer', user: { id: 1 } }

const reply = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status })

const fetchMock = vi.fn<typeof fetch>()

const sentToken = (call: number) =>
  (fetchMock.mock.calls[call][1]?.headers as Headers).get('Authorization')

// A fresh copy for each test, because the client keeps the token in memory.
let client: typeof import('./client')

beforeEach(async () => {
  fetchMock.mockReset()
  vi.stubGlobal('fetch', fetchMock)
  vi.stubGlobal('navigator', {
    locks: { request: (_name: string, task: () => unknown) => task() },
  })
  vi.resetModules()
  client = await import('./client')
})

describe('API client', () => {
  it('sends the access token', async () => {
    client.setAccessToken('abc')
    fetchMock.mockResolvedValue(reply(200, {}))

    await client.apiRequest('/users/me')

    expect(sentToken(0)).toBe('Bearer abc')
  })

  it('renews an expired token once and repeats the request', async () => {
    client.setAccessToken('old-token')
    fetchMock
      .mockResolvedValueOnce(reply(401, {}))
      .mockResolvedValueOnce(reply(200, SESSION))
      .mockResolvedValueOnce(reply(200, { ok: true }))

    await expect(client.apiRequest('/bookings')).resolves.toEqual({ ok: true })

    expect(fetchMock).toHaveBeenCalledTimes(3)
    expect(sentToken(2)).toBe('Bearer new-token')
  })

  it('runs only one refresh for simultaneous callers', async () => {
    fetchMock.mockResolvedValue(reply(200, SESSION))

    await Promise.all([client.refreshSession(), client.refreshSession()])

    expect(fetchMock).toHaveBeenCalledTimes(1)
  })

  it('keeps the server’s field errors', async () => {
    const body = { code: 'VALIDATION_ERROR', message: 'Check.', fields: { email: 'Invalid' } }
    fetchMock.mockResolvedValue(reply(422, body))

    await expect(client.apiRequest('/auth/signup')).rejects.toMatchObject({
      status: 422,
      code: 'VALIDATION_ERROR',
      fields: { email: 'Invalid' },
    })
  })

  it('reports a network failure clearly', async () => {
    fetchMock.mockRejectedValue(new TypeError('offline'))

    await expect(client.apiRequest('/stations')).rejects.toMatchObject({
      code: 'NETWORK_ERROR',
    })
  })
})