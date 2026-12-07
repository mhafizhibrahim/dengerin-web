import {
  addDoc,
  collection,
  deleteDoc,
  doc,
  getDoc,
  onSnapshot,
  setDoc,
  type Unsubscribe,
} from 'firebase/firestore'
import type {
  ConnectOutputTarget,
  ConnectRepeatMode,
  ConnectSession,
  ConnectSessionCommand,
  ConnectSessionPlaylist,
  ConnectSessionTrack,
} from '../../../shared/types'
import { getFirestoreDb } from './firebase'

/** Sesi signaling + kontrol yang disimpan di `connect_sessions/{code}`. */
export interface CloudSessionDoc {
  hostName: string
  createdAt: number
  updatedAt: number
  expiresAt: number
  status: 'waiting' | 'connected' | 'fallback' | 'closed'
  offer: { type: 'offer'; sdp: string } | null
  answer: { type: 'answer'; sdp: string } | null
  receiverName: string | null
  hasTurn: boolean
  outputTarget: ConnectOutputTarget
  receiverOutput?: ConnectOutputTarget
  track: ConnectSessionTrack | null
  isPlaying: boolean
  positionSec: number
  queue?: ConnectSessionTrack[]
  playlists?: ConnectSessionPlaylist[]
  shuffle?: boolean
  repeat?: ConnectRepeatMode
  volume?: number
  command?: ConnectSessionCommand | null
  lastSeenAt?: number
  receiverLastSeenAt?: number
}

export type ConnectRole = 'host' | 'receiver'
export type CandidateRole = 'hostCandidates' | 'receiverCandidates'

export const SESSION_COLLECTION = 'connect_sessions'
export const SESSION_TTL_MS = 2 * 60 * 60 * 1000

function db() {
  const instance = getFirestoreDb()
  if (!instance) throw new Error('Firebase belum dikonfigurasi untuk sambung cloud.')
  return instance
}

function sessionRef(code: string) {
  return doc(db(), SESSION_COLLECTION, code)
}

function candidatesRef(code: string, role: CandidateRole) {
  return collection(db(), SESSION_COLLECTION, code, role)
}

function numberOr(value: unknown, fallback: number): number {
  return typeof value === 'number' && Number.isFinite(value) ? value : fallback
}

function isTrack(value: unknown): value is ConnectSessionTrack {
  if (!value || typeof value !== 'object') return false
  const record = value as Record<string, unknown>
  return typeof record.id === 'string' && typeof record.title === 'string'
}

function isPlaylist(value: unknown): value is ConnectSessionPlaylist {
  if (!value || typeof value !== 'object') return false
  const record = value as Record<string, unknown>
  return typeof record.id === 'string' && typeof record.name === 'string'
}

function isCommand(value: unknown): value is ConnectSessionCommand {
  if (!value || typeof value !== 'object') return false
  const record = value as Record<string, unknown>
  return typeof record.id === 'string' && typeof record.type === 'string'
}

/** Normalisasi dokumen Firestore yang datang sebagai `Record<string, unknown>`. */
export function parseCloudSession(code: string, raw: unknown): ConnectSession | null {
  if (!raw || typeof raw !== 'object') return null
  const record = raw as Record<string, unknown>
  const status = record.status
  if (status === 'closed') return null
  if (typeof record.hostName !== 'string' || !record.hostName) return null
  return {
    code,
    hostName: record.hostName,
    receiverName: typeof record.receiverName === 'string' ? record.receiverName : null,
    outputTarget: record.outputTarget === 'phone' ? 'phone' : 'host',
    receiverOutput: record.receiverOutput === 'phone' ? 'phone' : 'host',
    track: isTrack(record.track) ? record.track : null,
    isPlaying: record.isPlaying === true,
    positionSec: numberOr(record.positionSec, 0),
    updatedAt: numberOr(record.updatedAt, Date.now()),
    queue: Array.isArray(record.queue) ? record.queue.filter(isTrack) : [],
    playlists: Array.isArray(record.playlists) ? record.playlists.filter(isPlaylist) : [],
    shuffle: record.shuffle === true,
    repeat: record.repeat === 'all' || record.repeat === 'one' ? record.repeat : 'off',
    volume: numberOr(record.volume, 1),
    command: isCommand(record.command) ? record.command : null,
    lastSeenAt: numberOr(record.lastSeenAt, 0),
    receiverLastSeenAt: numberOr(record.receiverLastSeenAt, 0),
    expiresAt: numberOr(record.expiresAt, 0),
    transport: status === 'fallback' ? 'http' : 'webrtc',
    linkState: status === 'connected'
      ? 'connected'
      : status === 'fallback'
        ? 'fallback'
        : 'connecting',
    hasTurn: record.hasTurn === true,
  }
}

function parseOffer(value: unknown): { type: 'offer'; sdp: string } | null {
  if (!value || typeof value !== 'object') return null
  const record = value as { type?: unknown; sdp?: unknown }
  return record.type === 'offer' && typeof record.sdp === 'string' && record.sdp.includes('v=0')
    ? { type: 'offer', sdp: record.sdp }
    : null
}

export function parseCloudAnswer(value: unknown): { type: 'answer'; sdp: string } | null {
  if (!value || typeof value !== 'object') return null
  const record = value as { type?: unknown; sdp?: unknown }
  return record.type === 'answer' && typeof record.sdp === 'string' && record.sdp.includes('v=0')
    ? { type: 'answer', sdp: record.sdp }
    : null
}

export function parseCloudOffer(value: unknown) {
  return parseOffer(value)
}

/** Hapus `undefined` rekursif: Firestore menolak nilai tersebut. */
function clean<T>(value: T): T {
  if (Array.isArray(value)) return value.map((item) => clean(item)).filter((item) => item !== undefined) as T
  if (value && typeof value === 'object') {
    const output: Record<string, unknown> = {}
    for (const [key, item] of Object.entries(value as Record<string, unknown>)) {
      if (item === undefined) continue
      output[key] = clean(item)
    }
    return output as T
  }
  return value
}

export async function isSessionTaken(code: string): Promise<boolean> {
  const snapshot = await getDoc(sessionRef(code))
  if (!snapshot.exists()) return false
  const data = snapshot.data() as { expiresAt?: unknown }
  const expiresAt = numberOr(data.expiresAt, 0)
  return expiresAt > Date.now()
}

export async function publishHostSession(code: string, input: {
  hostName: string
  offer: { type: 'offer'; sdp: string }
  hasTurn: boolean
}): Promise<void> {
  const now = Date.now()
  await setDoc(sessionRef(code), clean<CloudSessionDoc>({
    hostName: input.hostName,
    createdAt: now,
    updatedAt: now,
    // Margin 5 menit agar jam klien yang sedikit maju tetap lolos aturan Firestore.
    expiresAt: now + SESSION_TTL_MS - 5 * 60_000,
    status: 'waiting',
    offer: input.offer,
    answer: null,
    receiverName: null,
    hasTurn: input.hasTurn,
    outputTarget: 'host',
    receiverOutput: 'host',
    track: null,
    isPlaying: false,
    positionSec: 0,
    queue: [],
    playlists: [],
    shuffle: false,
    repeat: 'off',
    volume: 1,
    command: null,
    lastSeenAt: now,
    receiverLastSeenAt: 0,
  }), { merge: false })
}

export async function updateHostSession(
  code: string,
  patch: Partial<CloudSessionDoc>,
): Promise<void> {
  await setDoc(sessionRef(code), clean({ ...patch, updatedAt: Date.now() }), { merge: true })
}

export async function closeSession(code: string): Promise<void> {
  try {
    await setDoc(sessionRef(code), { status: 'closed', updatedAt: Date.now() }, { merge: true })
  } catch {
    // Sesi bisa sudah kedaluwarsa/dihapus; tidak perlu menggagalkan UI.
  }
  try {
    await deleteDoc(sessionRef(code))
  } catch {
    // Aturan bisa menolak hapus; status `closed` sudah cukup.
  }
}

export async function sendReceiverAnswer(code: string, answer: { type: 'answer'; sdp: string }, receiverName: string): Promise<void> {
  await setDoc(sessionRef(code), clean({
    answer,
    receiverName,
    status: 'connected',
    receiverLastSeenAt: Date.now(),
    updatedAt: Date.now(),
  }), { merge: true })
}

export async function updateReceiverSession(code: string, patch: Partial<CloudSessionDoc>): Promise<void> {
  await setDoc(sessionRef(code), clean({ ...patch, receiverLastSeenAt: Date.now(), updatedAt: Date.now() }), { merge: true })
}

export async function sendReceiverCommand(code: string, command: ConnectSessionCommand): Promise<void> {
  await updateReceiverSession(code, { command })
}

export function subscribeSession(
  code: string,
  callback: (raw: Record<string, unknown> | null) => void,
  onError?: (error: unknown) => void,
): Unsubscribe {
  return onSnapshot(sessionRef(code), (snapshot) => {
    callback(snapshot.exists() ? (snapshot.data() as Record<string, unknown>) : null)
  }, (error) => onError?.(error))
}

export function subscribeSessionWithMeta(
  code: string,
  callback: (raw: Record<string, unknown> | null, exists: boolean) => void,
  onError?: (error: unknown) => void,
): Unsubscribe {
  return onSnapshot(sessionRef(code), (snapshot) => {
    callback(snapshot.exists() ? (snapshot.data() as Record<string, unknown>) : null, snapshot.exists())
  }, (error) => onError?.(error))
}

/** Trickle ICE: setiap kandidat menjadi satu dokumen kecil di subkoleksi. */
export async function appendCandidate(
  code: string,
  role: CandidateRole,
  candidate: RTCIceCandidateInit,
): Promise<void> {
  await addDoc(candidatesRef(code, role), {
    candidate: clean(candidate),
    createdAt: Date.now(),
  })
}

export function subscribeCandidates(
  code: string,
  role: CandidateRole,
  callback: (candidate: RTCIceCandidateInit) => void,
  onError?: (error: unknown) => void,
): Unsubscribe {
  return onSnapshot(candidatesRef(code, role), (snapshot) => {
    for (const change of snapshot.docChanges()) {
      if (change.type !== 'added') continue
      const data = change.doc.data() as { candidate?: unknown }
      const candidate = data.candidate
      if (!candidate || typeof candidate !== 'object') continue
      callback(candidate as RTCIceCandidateInit)
    }
  }, (error) => onError?.(error))
}

export function candidateFromEvent(event: RTCPeerConnectionIceEvent): RTCIceCandidateInit | null {
  if (!event.candidate) return null
  try {
    return event.candidate.toJSON()
  } catch {
    return {
      candidate: event.candidate.candidate,
      sdpMid: event.candidate.sdpMid ?? undefined,
      sdpMLineIndex: event.candidate.sdpMLineIndex ?? undefined,
    }
  }
}
