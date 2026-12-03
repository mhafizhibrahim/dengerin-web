import { create } from 'zustand'
import { createJSONStorage, persist } from 'zustand/middleware'

export type WrappedPersonaId =
  | 'night-explorer'
  | 'loyalist'
  | 'repeater'
  | 'marathoner'
  | 'lossless-collector'
  | 'mood-traveler'

export interface DevState {
  nowOverrideIso: string
  forceWrappedBanner: boolean
  wrappedPersonaOverride: WrappedPersonaId | ''
  wrappedOpenSlide: number
  mockRatioPc: number
  allowCloudMocks: boolean
  setNowOverrideIso: (value: string) => void
  resetNowOverride: () => void
  setForceWrappedBanner: (value: boolean) => void
  setWrappedPersonaOverride: (value: WrappedPersonaId | '') => void
  setWrappedOpenSlide: (value: number) => void
  setMockRatioPc: (value: number) => void
  setAllowCloudMocks: (value: boolean) => void
}

export const useDevStore = create<DevState>()(
  persist(
    (set) => ({
      nowOverrideIso: '',
      forceWrappedBanner: false,
      wrappedPersonaOverride: '',
      wrappedOpenSlide: 0,
      mockRatioPc: 60,
      allowCloudMocks: false,
      setNowOverrideIso: (value) => set({ nowOverrideIso: value }),
      resetNowOverride: () => set({ nowOverrideIso: '' }),
      setForceWrappedBanner: (value) => set({ forceWrappedBanner: value }),
      setWrappedPersonaOverride: (value) => set({ wrappedPersonaOverride: value }),
      setWrappedOpenSlide: (value) => set({ wrappedOpenSlide: Math.max(0, Math.min(7, Math.round(value))) }),
      setMockRatioPc: (value) => set({ mockRatioPc: Math.max(0, Math.min(100, Math.round(value))) }),
      setAllowCloudMocks: (value) => set({ allowCloudMocks: value }),
    }),
    {
      name: 'soniv-dev-store-v1',
      storage: createJSONStorage(() => localStorage),
    },
  ),
)

export function getAppNow(): Date {
  const iso = useDevStore.getState().nowOverrideIso
  if (!iso) return new Date()
  const parsed = new Date(iso)
  return Number.isFinite(parsed.getTime()) ? parsed : new Date()
}
