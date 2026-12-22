import { create } from 'zustand';
import { isSupabaseConfigured } from '@/services/realtimeService';

export type RealtimeBackendMode = 'supabase' | 'simulated_stream';

export interface NetworkState {
  isDeviceConnected: boolean;
  isSimulatedOffline: boolean;
  isEffectiveOnline: boolean;
  realtimeBackendMode: RealtimeBackendMode;
  lastSyncedAt: string | null;

  // UDF Actions
  setDeviceConnected: (connected: boolean) => void;
  setSimulatedOffline: (offline: boolean) => void;
  toggleSimulatedOffline: () => void;
  markSyncedNow: () => void;
}

export const useNetworkStore = create<NetworkState>((set) => ({
  isDeviceConnected: true,
  isSimulatedOffline: false,
  isEffectiveOnline: true,
  realtimeBackendMode: isSupabaseConfigured() ? 'supabase' : 'simulated_stream',
  lastSyncedAt: null,

  setDeviceConnected: (connected) =>
    set((state) => ({
      isDeviceConnected: connected,
      isEffectiveOnline: connected && !state.isSimulatedOffline,
    })),

  setSimulatedOffline: (offline) =>
    set((state) => ({
      isSimulatedOffline: offline,
      isEffectiveOnline: state.isDeviceConnected && !offline,
    })),

  toggleSimulatedOffline: () =>
    set((state) => {
      const nextSimulated = !state.isSimulatedOffline;
      return {
        isSimulatedOffline: nextSimulated,
        isEffectiveOnline: state.isDeviceConnected && !nextSimulated,
      };
    }),

  markSyncedNow: () =>
    set(() => ({
      lastSyncedAt: new Date().toISOString(),
    })),
}));
