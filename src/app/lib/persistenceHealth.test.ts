import { beforeEach, describe, expect, it } from 'vitest'
import {
  describePersistenceError,
  dismissPersistenceNotice,
  getPersistenceHealth,
  markPersistenceDegraded,
  resetPersistenceHealth,
  shouldShowPersistenceNotice,
  subscribePersistenceHealth,
} from './persistenceHealth'

describe('persistenceHealth', () => {
  beforeEach(() => resetPersistenceHealth())

  it('classifies quota errors separately from generic write errors', () => {
    const quota = Object.assign(new Error('penuh'), { name: 'QuotaExceededError' })
    expect(describePersistenceError(quota).reason).toBe('quota')
    expect(describePersistenceError(new Error('ditolak')).reason).toBe('write')
  })

  it('notifies once and exposes one dismissible notice', () => {
    let calls = 0
    const unsubscribe = subscribePersistenceHealth(() => { calls += 1 })
    markPersistenceDegraded('quota', 'penuh')
    markPersistenceDegraded('quota', 'masih penuh')
    expect(calls).toBe(1)
    expect(getPersistenceHealth().persistenceDegraded).toBe(true)
    expect(getPersistenceHealth().lastAt).not.toBeNull()
    expect(shouldShowPersistenceNotice()).toBe(true)
    dismissPersistenceNotice()
    expect(shouldShowPersistenceNotice()).toBe(false)
    unsubscribe()
  })
})
