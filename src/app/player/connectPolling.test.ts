import { describe, expect, it } from 'vitest'
import {
  CONNECT_POLL_BASE_MS,
  CONNECT_POLL_HIDDEN_MS,
  CONNECT_POLL_MAX_MS,
  connectPollBackoffMs,
  connectPollDelayMs,
} from './connectPolling'

describe('connectPollBackoffMs', () => {
  it('memakai interval normal saat tidak ada kegagalan', () => {
    expect(connectPollBackoffMs(0)).toBe(CONNECT_POLL_BASE_MS)
  })

  it('naik eksponensial dan berhenti di batas maksimum', () => {
    expect(connectPollBackoffMs(1)).toBe(2_400)
    expect(connectPollBackoffMs(2)).toBe(4_800)
    expect(connectPollBackoffMs(3)).toBe(9_600)
    expect(connectPollBackoffMs(4)).toBe(19_200)
    expect(connectPollBackoffMs(5)).toBe(CONNECT_POLL_MAX_MS)
    expect(connectPollBackoffMs(99)).toBe(CONNECT_POLL_MAX_MS)
  })
})

describe('connectPollDelayMs', () => {
  it('menambahkan jitter ringan pada fase backoff', () => {
    const low = connectPollDelayMs(1, {}, () => 0)
    const middle = connectPollDelayMs(1, {}, () => 0.5)
    const high = connectPollDelayMs(1, {}, () => 1)
    expect(middle).toBe(2_400)
    expect(low).toBeLessThan(middle)
    expect(high).toBeGreaterThan(middle)
  })

  it('memperlambat polling saat tab hidden tanpa receiver aktif', () => {
    expect(connectPollDelayMs(0, { hidden: true, receiverActive: false })).toBe(CONNECT_POLL_HIDDEN_MS)
    expect(connectPollDelayMs(0, { hidden: true, receiverActive: true })).toBe(CONNECT_POLL_BASE_MS)
    expect(connectPollDelayMs(0, { hidden: false, receiverActive: false })).toBe(CONNECT_POLL_BASE_MS)
  })
})
