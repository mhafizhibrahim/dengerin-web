import { afterEach, describe, expect, it, vi } from 'vitest'
import { _resetVisionosClientForTests, getVisionosClient } from './musicApi.js'

describe('musicApi stream helpers', () => {
  afterEach(() => {
    _resetVisionosClientForTests()
    vi.restoreAllMocks()
  })

  it('VisionOS singleton tidak membuat client ganda saat paralel dan reset saat gagal', async () => {
    const fakeClient = { getStreamingData: vi.fn() } as any
    const factory = vi.fn(async () => {
      await Promise.resolve()
      return fakeClient
    })

    const [a, b] = await Promise.all([getVisionosClient(factory), getVisionosClient(factory)])
    expect(a).toBe(fakeClient)
    expect(b).toBe(fakeClient)
    expect(factory).toHaveBeenCalledTimes(1)

    _resetVisionosClientForTests()
    const errFactory = vi.fn(async () => { throw new Error('boom') })
    await expect(getVisionosClient(errFactory)).rejects.toThrow('boom')
    _resetVisionosClientForTests()
    const okFactory = vi.fn(async () => fakeClient)
    await expect(getVisionosClient(okFactory)).resolves.toBe(fakeClient)
    expect(okFactory).toHaveBeenCalledTimes(1)
  })
})
