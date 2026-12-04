interface ErrorLike {
  message?: unknown
  details?: unknown
  hint?: unknown
  code?: unknown
}

export function getErrorMessage(error: unknown, fallback = 'An unexpected error occurred.'): string {
  if (error instanceof Error && error.message.trim().length > 0) {
    return error.message
  }

  if (typeof error === 'object' && error !== null) {
    const candidate = error as ErrorLike
    if (typeof candidate.message === 'string' && candidate.message.trim().length > 0) {
      const details =
        typeof candidate.details === 'string' && candidate.details.trim().length > 0
          ? ` (${candidate.details.trim()})`
          : ''
      return `${candidate.message.trim()}${details}`
    }
  }

  if (typeof error === 'string' && error.trim().length > 0) {
    return error.trim()
  }

  return fallback
}

export function toError(error: unknown, fallback = 'An unexpected error occurred.'): Error {
  if (error instanceof Error) {
    return error
  }
  return new Error(getErrorMessage(error, fallback))
}
