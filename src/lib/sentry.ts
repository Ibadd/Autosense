import * as Sentry from '@sentry/react'

export interface InitSentryOptions {
  dsn?: string | null
  environment?: string
}

let isInitialized = false

function readDefaultDsn(): string | null {
  const raw = import.meta.env.VITE_SENTRY_DSN
  if (typeof raw !== 'string') return null
  const trimmed = raw.trim()
  return trimmed.length > 0 ? trimmed : null
}

/**
 * Strips sensitive headers, cookies, and PII from outgoing Sentry events.
 */
export function sanitizeSentryEvent<T extends Sentry.ErrorEvent>(event: T): T {
  if (event.user) {
    delete event.user.email
    delete event.user.ip_address
    delete event.user.username
  }

  if (event.request) {
    delete event.request.cookies
    if (event.request.headers) {
      const headers = { ...event.request.headers }
      for (const key of Object.keys(headers)) {
        const lower = key.toLowerCase()
        if (
          lower === 'authorization' ||
          lower === 'apikey' ||
          lower === 'cookie' ||
          lower === 'x-client-info'
        ) {
          delete headers[key]
        }
      }
      event.request.headers = headers
    }
  }

  return event
}

/**
 * Initializes Sentry only when VITE_SENTRY_DSN is configured.
 * Safe no-op when DSN is empty or omitted.
 */
export function initSentry(options?: InitSentryOptions): boolean {
  if (isInitialized) {
    return true
  }

  const dsn =
    options?.dsn !== undefined
      ? typeof options.dsn === 'string' && options.dsn.trim().length > 0
        ? options.dsn.trim()
        : null
      : readDefaultDsn()

  if (!dsn) {
    return false
  }

  Sentry.init({
    dsn,
    environment: options?.environment ?? import.meta.env.MODE,
    tracesSampleRate: 0.1,
    // Sentry v11 replacement for sendDefaultPii: false — disable PII collection explicitly
    dataCollection: {
      userInfo: false,
      cookies: false,
      httpHeaders: false,
      httpBodies: [],
      urlQueryParams: false,
    },
    beforeSend(event) {
      return sanitizeSentryEvent(event)
    },
  })

  isInitialized = true
  return true
}

/** Reset internal guard (for unit tests only). */
export function resetSentryInitStateForTests(): void {
  isInitialized = false
}

export { Sentry }
