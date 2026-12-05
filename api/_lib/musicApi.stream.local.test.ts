import { Writable } from 'node:stream'
import type { IncomingMessage, ServerResponse } from 'node:http'
import { afterEach, describe, expect, it } from 'vitest'
import {
  _drainTailProbesForTests,
  _resetStreamStateForTests,
  _seedResolvedStreamForTests,
  _setStreamMetadataForTests,
  _streamLocalForTests,
  toStreamMetadata,
  type ResolvedStream,
  type StreamMetadata,
} from './musicApi.js'

const ID = 'dQw4w9WgXcQ'
const FIRST_CHUNK_BYTES = 256 * 1024

class FakeServerResponse extends Writable {
  statusCode = 200
  headers: Record<string, string> = {}
  chunks: Buffer[] = []
  destroyedByCode = false

  setHeader(name: string, value: string | number): void {
    this.headers[name.toLowerCase()] = String(value)
  }

  _write(chunk: Buffer | string, _encoding: BufferEncoding, callback: () => void): void {
    this.chunks.push(Buffer.from(chunk))
    callback()
  }

  destroy(error?: Error): this {
    this.destroyedByCode = true
    return super.destroy(error)
  }

  get body(): Buffer {
    return Buffer.concat(this.chunks)
  }
}

function bytes(length: number, seed = 0): Uint8Array {
  const data = new Uint8Array(length)
  for (let index = 0; index < length; index += 1) data[index] = (index + seed) % 256
  return data
}

function webStream(data: Uint8Array, onCancel?: () => void): ReadableStream<Uint8Array> {
  return new ReadableStream<Uint8Array>({
    start(controller) {
      controller.enqueue(data)
      controller.close()
    },
    cancel() {
      onCancel?.()
    },
  })
}

/** Aliran yang sengaja belum ditutup agar pembatalan hulu benar-benar terpanggil. */
function pendingStream(data: Uint8Array, onCancel?: () => void): ReadableStream<Uint8Array> {
  return new ReadableStream<Uint8Array>({
    start(controller) {
      controller.enqueue(data)
    },
    cancel() {
      onCancel?.()
    },
  })
}

function metadata(totalSize: number, url = 'https://direct.example/audio'): StreamMetadata {
  return {
    url,
    quality: 'standard',
    codec: 'AAC',
    contentType: 'audio/mp4',
    totalSize,
    bitrateKbps: 128,
    itag: 140,
    expiresAt: Date.now() + 60_000,
    source: 'googlevideo',
  }
}

function resolved(url: string, estimatedBytes = 1000): ResolvedStream {
  return {
    url,
    quality: 'standard',
    codec: 'AAC',
    mimeType: 'audio/mp4',
    bitrate: 128_000,
    estimatedBytes,
    itag: 140,
    expiresAt: Date.now() + 60_000,
    source: 'googlevideo',
  }
}

function rangeOf(init?: RequestInit): { start: number; end: number } | null {
  const headers = init?.headers as Record<string, string> | undefined
  const value = headers?.Range ?? headers?.range ?? ''
  const match = /^bytes=(\d+)-(\d+)$/.exec(value)
  if (!match) return null
  return { start: Number(match[1]), end: Number(match[2]) }
}

async function invoke(options: {
  range?: string
  method?: string
  query?: string
}): Promise<FakeServerResponse> {
  const request = {
    headers: options.range ? { range: options.range } : {},
    method: options.method ?? 'GET',
  } as unknown as IncomingMessage
  const response = new FakeServerResponse()
  const url = new URL(`http://127.0.0.1:3001/api/stream?id=${ID}&quality=standard${options.query ?? ''}`)
  const done = new Promise<void>((resolve) => {
    response.once('finish', resolve)
    response.once('close', resolve)
  })
  await _streamLocalForTests(request, response as unknown as ServerResponse, url)
  await done
  return response
}

function probeResponse(total: number, status = 206): Response {
  return new Response(null, {
    status,
    headers: {
      'content-range': `bytes ${total - 1}-${total - 1}/${total}`,
      'content-length': '1',
    },
  })
}

afterEach(async () => {
  await _drainTailProbesForTests()
  _resetStreamStateForTests()
})

describe('streamLocal chunking', () => {
  it('membatasi chunk pertama ke FIRST_CHUNK_BYTES', async () => {
    const total = 1_000_000
    const ranges: Array<{ start: number; end: number }> = []
    _setStreamMetadataForTests(() => metadata(total), async (_input, init) => {
      const range = rangeOf(init)
      expect(range).not.toBeNull()
      if (!range) return new Response(null, { status: 400 })
      if (range.start === total - 1 && range.end === total - 1) return probeResponse(total)
      ranges.push(range)
      const length = range.end - range.start + 1
      return new Response(webStream(bytes(length, range.start)), {
        status: 206,
        headers: {
          'content-range': `bytes ${range.start}-${range.end}/${total}`,
          'content-length': String(length),
          'content-type': 'audio/mp4',
        },
      })
    })

    const response = await invoke({ range: 'bytes=0-' })

    expect(response.statusCode).toBe(206)
    expect(response.headers['content-range']).toBe(`bytes 0-${FIRST_CHUNK_BYTES - 1}/${total}`)
    expect(response.headers['content-length']).toBe(String(FIRST_CHUNK_BYTES))
    expect(response.body).toHaveLength(FIRST_CHUNK_BYTES)
    expect(ranges[0]).toEqual({ start: 0, end: FIRST_CHUNK_BYTES - 1 })
  })

  it('mengecilkan chunk adaptif saat hulu menolak ukuran besar', async () => {
    const total = 1_000_000
    const ranges: Array<{ start: number; end: number }> = []
    _setStreamMetadataForTests(() => metadata(total), async (_input, init) => {
      const range = rangeOf(init)
      if (!range) return new Response(null, { status: 400 })
      if (range.start === total - 1 && range.end === total - 1) return probeResponse(total)
      ranges.push(range)
      const length = range.end - range.start + 1
      if (length > 200_000) return new Response(null, { status: 403 })
      return new Response(webStream(bytes(length, range.start)), {
        status: 206,
        headers: {
          'content-range': `bytes ${range.start}-${range.end}/${total}`,
          'content-length': String(length),
          'content-type': 'audio/mp4',
        },
      })
    })

    const response = await invoke({ range: 'bytes=0-' })

    expect(response.statusCode).toBe(206)
    expect(response.body).toHaveLength(128 * 1024)
    expect(ranges).toEqual([
      { start: 0, end: FIRST_CHUNK_BYTES - 1 },
      { start: 0, end: 128 * 1024 - 1 },
    ])
  })

  it('menghancurkan respons saat hulu memotong aliran sebelum Content-Length', async () => {
    const total = 1000
    _setStreamMetadataForTests(() => metadata(total), async (_input, init) => {
      const range = rangeOf(init)
      if (!range) return new Response(null, { status: 400 })
      if (range.start === total - 1 && range.end === total - 1) return probeResponse(total)
      return new Response(webStream(bytes(100)), {
        status: 206,
        headers: {
          'content-range': `bytes ${range.start}-${range.end}/${total}`,
          'content-length': '1000',
          'content-type': 'audio/mp4',
        },
      })
    })

    const response = await invoke({ range: 'bytes=0-' })

    expect(response.destroyedByCode).toBe(true)
  })

  it('memotong upstream 200 yang mengabaikan Range lewat sliceUpstreamBody', async () => {
    const total = 1000
    const upstream = bytes(total)
    _setStreamMetadataForTests(() => metadata(total), async (_input, init) => {
      const range = rangeOf(init)
      if (!range) return new Response(null, { status: 400 })
      if (range.start === total - 1 && range.end === total - 1) {
        return new Response(webStream(upstream), { status: 200, headers: { 'content-length': String(total) } })
      }
      return new Response(webStream(upstream), {
        status: 200,
        headers: { 'content-length': String(total), 'content-type': 'audio/mp4' },
      })
    })

    const response = await invoke({ range: 'bytes=500-999' })

    expect(response.statusCode).toBe(206)
    expect(response.headers['content-range']).toBe('bytes 500-999/1000')
    expect(response.headers['content-length']).toBe('500')
    expect(response.body).toEqual(Buffer.from(upstream.subarray(500, 1000)))
  })

  it('mengoreksi totalSize dari Content-Range hulu dan menyimpannya ke cache', async () => {
    const advertised = 1000
    const actual = 800
    _setStreamMetadataForTests(() => metadata(advertised), async (_input, init) => {
      const range = rangeOf(init)
      if (!range) return new Response(null, { status: 400 })
      if (range.start === advertised - 1 && range.end === advertised - 1) return probeResponse(actual)
      return new Response(webStream(bytes(500)), {
        status: 206,
        headers: {
          'content-range': `bytes 0-499/${actual}`,
          'content-length': '500',
          'content-type': 'audio/mp4',
        },
      })
    })

    const response = await invoke({ range: 'bytes=0-' })

    expect(response.headers['content-range']).toBe('bytes 0-499/800')
    expect(response.headers['content-length']).toBe('500')
    expect(toStreamMetadata(ID, 'standard', resolved('https://direct.example/audio', advertised)).totalSize).toBe(actual)
  })
})

describe('streamLocal headers and guards', () => {
  it('HEAD hanya mengirim header dan membatalkan body hulu', async () => {
    const total = 1000
    let mainCancelled = false
    _setStreamMetadataForTests(() => metadata(total), async (_input, init) => {
      const range = rangeOf(init)
      if (!range) return new Response(null, { status: 400 })
      if (range.start === total - 1 && range.end === total - 1) return probeResponse(total)
      const length = range.end - range.start + 1
      return new Response(pendingStream(bytes(length), () => { mainCancelled = true }), {
        status: 206,
        headers: {
          'content-range': `bytes ${range.start}-${range.end}/${total}`,
          'content-length': String(length),
          'content-type': 'audio/mp4',
        },
      })
    })

    const response = await invoke({ range: 'bytes=0-', method: 'HEAD' })

    expect(response.statusCode).toBe(206)
    expect(response.headers['content-length']).toBe('1000')
    expect(response.body).toHaveLength(0)
    expect(mainCancelled).toBe(true)
  })

  it('mengembalikan 416 untuk Range di luar totalSize tanpa fetch utama', async () => {
    const total = 1000
    let mainFetches = 0
    _setStreamMetadataForTests(() => metadata(total), async (_input, init) => {
      const range = rangeOf(init)
      if (!range) return new Response(null, { status: 400 })
      if (range.start === total - 1 && range.end === total - 1) return probeResponse(total)
      mainFetches += 1
      return probeResponse(total)
    })

    const response = await invoke({ range: 'bytes=1200-1300' })

    expect(response.statusCode).toBe(416)
    expect(response.headers['content-range']).toBe('bytes */1000')
    expect(response.body).toHaveLength(0)
    expect(mainFetches).toBe(0)
  })

  it('retry=1 membatalkan cache metadata lama sebelum meminta sumber baru', async () => {
    const calls: Array<{ force: boolean; preferRelay: boolean }> = []
    toStreamMetadata(ID, 'standard', resolved('https://old.example/audio', 1234))
    _setStreamMetadataForTests((_id, _quality, force, preferRelay) => {
      calls.push({ force, preferRelay })
      return metadata(1000, 'https://new.example/audio')
    }, async (_input, init) => {
      const range = rangeOf(init)
      if (!range) return new Response(null, { status: 400 })
      if (range.start === 999 && range.end === 999) return probeResponse(1000)
      return new Response(webStream(bytes(1000)), {
        status: 206,
        headers: {
          'content-range': 'bytes 0-999/1000',
          'content-length': '1000',
          'content-type': 'audio/mp4',
        },
      })
    })

    await invoke({ range: 'bytes=0-', query: '&retry=1' })

    expect(calls[0]).toEqual({ force: true, preferRelay: true })
    expect(toStreamMetadata(ID, 'standard', resolved('https://other.example/audio', 5000)).url)
      .toBe('https://new.example/audio')
  })
})

describe('streamLocal tail probe', () => {
  it('probe 403 memilih relay pada request berikutnya tanpa menghukum URL sehat baru', async () => {
    const total = 1000
    const calls: Array<{ force: boolean; preferRelay: boolean }> = []
    _setStreamMetadataForTests((_id, _quality, force, preferRelay) => {
      calls.push({ force, preferRelay })
      return metadata(total, preferRelay ? 'https://relay.example/audio' : 'https://direct.example/audio')
    }, async (_input, init) => {
      const range = rangeOf(init)
      if (!range) return new Response(null, { status: 400 })
      if (range.start === total - 1 && range.end === total - 1) return new Response(null, { status: 403 })
      return new Response(webStream(bytes(range.end - range.start + 1)), {
        status: 206,
        headers: {
          'content-range': `bytes ${range.start}-${range.end}/${total}`,
          'content-length': String(range.end - range.start + 1),
          'content-type': 'audio/mp4',
        },
      })
    })

    await invoke({ range: 'bytes=0-' })
    await _drainTailProbesForTests()

    await invoke({ range: 'bytes=0-' })
    await _drainTailProbesForTests()

    _seedResolvedStreamForTests(ID, 'standard', resolved('https://healthy.example/audio'))
    await invoke({ range: 'bytes=0-' })
    await _drainTailProbesForTests()

    expect(calls.map((call) => call.preferRelay)).toEqual([false, true, false])
  })
})
