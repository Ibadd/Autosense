import { describe, expect, it } from 'vitest'
import { getErrorMessage, toError } from '@/lib/errors'

describe('errors helpers', () => {
  it('extracts message and details from plain PostgrestError-shaped objects', () => {
    const pgError = {
      code: '42501',
      message: 'permission denied for table vehicles',
      details: 'missing GRANT for authenticated role',
      hint: null,
    }

    expect(getErrorMessage(pgError, 'Fallback')).toBe(
      'permission denied for table vehicles (missing GRANT for authenticated role)',
    )
    const wrapped = toError(pgError, 'Fallback')
    expect(wrapped).toBeInstanceOf(Error)
    expect(wrapped.message).toContain('permission denied for table vehicles')
  })

  it('preserves standard Error instances and falls back on empty values', () => {
    const nativeError = new Error('Network failed')
    expect(toError(nativeError)).toBe(nativeError)
    expect(getErrorMessage(null, 'Fallback message')).toBe('Fallback message')
  })
})
