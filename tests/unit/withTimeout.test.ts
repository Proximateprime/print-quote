import { describe, expect, it, vi } from 'vitest'
import { withTimeout } from '../../src/lib/withTimeout'

describe('withTimeout', () => {
  it('resolves with the original value when the promise settles before the deadline', async () => {
    const result = await withTimeout(Promise.resolve('ok'), 1000)
    expect(result).toBe('ok')
  })

  it('rejects with the original error when the promise rejects before the deadline', async () => {
    await expect(withTimeout(Promise.reject(new Error('boom')), 1000)).rejects.toThrow('boom')
  })

  it('rejects with a timeout error if the promise never settles within the deadline', async () => {
    vi.useFakeTimers()
    try {
      const never = new Promise(() => {})
      const race = withTimeout(never, 10_000, 'Timed out.')
      const assertion = expect(race).rejects.toThrow('Timed out.')
      await vi.advanceTimersByTimeAsync(10_000)
      await assertion
    } finally {
      vi.useRealTimers()
    }
  })
})
