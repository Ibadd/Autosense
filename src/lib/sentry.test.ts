import { afterEach, describe, expect, it, vi } from 'vitest'

const { initMock } = vi.hoisted(() => ({
  initMock: vi.fn(),
}))

vi.mock('@sentry/react', () => ({
  init: initMock,
}))

import {
  initSentry,
  resetSentryInitStateForTests,
  sanitizeSentryEvent,
} from '@/lib/sentry'

afterEach(() => {
  initMock.mockReset()
  resetSentryInitStateForTests()
})

describe('sentry initialization', () => {
  it('is a safe no-op when DSN is empty or missing', () => {
    expect(initSentry({ dsn: '' })).toBe(false)
    expect(initSentry({ dsn: '   ' })).toBe(false)
    expect(initSentry({ dsn: null })).toBe(false)
    expect(initMock).not.toHaveBeenCalled()
  })

  it('initializes with privacy-safe and quota-friendly defaults when DSN is set', () => {
    const initialized = initSentry({
      dsn: 'https://public@example.ingest.sentry.io/123456',
      environment: 'production',
    })

    expect(initialized).toBe(true)
    expect(initMock).toHaveBeenCalledTimes(1)
    expect(initMock).toHaveBeenCalledWith(
      expect.objectContaining({
        dsn: 'https://public@example.ingest.sentry.io/123456',
        environment: 'production',
        tracesSampleRate: 0.1,
        dataCollection: expect.objectContaining({
          userInfo: false,
          cookies: false,
          httpHeaders: false,
          httpBodies: [],
          urlQueryParams: false,
        }),
      }),
    )
  })

  it('strips sensitive user and request fields in sanitizeSentryEvent', () => {
    const sanitized = sanitizeSentryEvent({
      type: undefined,
      user: {
        id: 'user-1',
        email: 'driver@example.com',
        ip_address: '127.0.0.1',
        username: 'driver',
      },
      request: {
        cookies: { sb: 'secret' },
        headers: {
          Authorization: 'Bearer secret',
          apikey: 'anon-key',
          'Content-Type': 'application/json',
        },
      },
    })

    expect(sanitized.user).toEqual({ id: 'user-1' })
    expect(sanitized.request?.cookies).toBeUndefined()
    expect(sanitized.request?.headers).toEqual({
      'Content-Type': 'application/json',
    })
  })
})
