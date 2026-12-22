import { useEffect, useRef } from 'react';
import { AppState, AppStateStatus } from 'react-native';
import {
  checkNetworkConnectivity,
  realtimeController,
  subscribeNetworkConnectivity,
} from '@/services/realtimeService';
import { useNetworkStore } from '@/store/useNetworkStore';
import { useReportStore } from '@/store/useReportStore';
import { useSecurityStore } from '@/store/useSecurityStore';

export interface AppLifecycleSyncDependencies {
  checkConnectivity: () => Promise<boolean>;
  setDeviceConnected: (connected: boolean) => void;
  isEffectiveOnline: () => boolean;
  isHydrating: () => boolean;
  getPendingQueueCount: () => number;
  startRealtime: () => void;
  stopRealtime: () => void;
  flushOfflineQueue: () => Promise<number>;
  syncRemoteReports: () => Promise<boolean>;
  markSyncedNow: () => void;
  refreshVaultInventory: () => Promise<void>;
}

/**
 * Milestone 3 (Sub-CPMK 9 — Penanganan Event Background):
 * Mengelola transisi siklus hidup aplikasi (foreground <-> background) secara deterministik
 * dengan penghentian kanal saat background dan pemulihan konektivitas + sinkronisasi saat kembali aktif.
 */
export function createAppStateLifecycleHandler(
  deps: AppLifecycleSyncDependencies,
  initialState: AppStateStatus = 'active'
) {
  let currentAppState: AppStateStatus = initialState;
  let isDisposed = false;
  let isResuming = false;

  const handleAppStateChange = async (
    nextAppState: AppStateStatus
  ): Promise<void> => {
    if (isDisposed) return;

    const prevAppState = currentAppState;
    currentAppState = nextAppState;

    if (nextAppState === 'background') {
      deps.stopRealtime();
      return;
    }

    const returnedToForeground =
      (prevAppState === 'background' || prevAppState === 'inactive') &&
      nextAppState === 'active';

    if (!returnedToForeground || isResuming) {
      return;
    }

    isResuming = true;
    try {
      const connected = await deps.checkConnectivity();
      if (isDisposed) return;
      deps.setDeviceConnected(connected);

      if (deps.isEffectiveOnline()) {
        deps.startRealtime();

        if (!deps.isHydrating()) {
          let didSync = false;
          if (deps.getPendingQueueCount() > 0) {
            const syncedCount = await deps.flushOfflineQueue();
            if (isDisposed) return;
            if (syncedCount > 0) {
              didSync = true;
            }
          }

          const remoteUpdated = await deps.syncRemoteReports();
          if (isDisposed) return;
          if (remoteUpdated) {
            didSync = true;
          }

          if (didSync) {
            deps.markSyncedNow();
          }
        }
      } else {
        deps.stopRealtime();
      }

      if (!isDisposed) {
        await deps.refreshVaultInventory();
      }
    } finally {
      isResuming = false;
    }
  };

  return {
    handleAppStateChange,
    getCurrentState: () => currentAppState,
    dispose: () => {
      isDisposed = true;
    },
  };
}

/**
 * Milestone 3 Deliverables 2 & 3 + Background Lifecycle Handling:
 * Menginisialisasi pemantauan koneksi perangkat, siklus hidup AppState (background/foreground),
 * berlangganan event laporan real-time, serta memproses sinkronisasi antrean offline secara otomatis.
 */
export function useRealtimeSync() {
  const isEffectiveOnline = useNetworkStore((s) => s.isEffectiveOnline);
  const setDeviceConnected = useNetworkStore((s) => s.setDeviceConnected);
  const markSyncedNow = useNetworkStore((s) => s.markSyncedNow);

  const isHydrating = useReportStore((s) => s.isHydrating);
  const pendingQueueCount = useReportStore((s) => s.pendingQueueCount);
  const applyRealtimeEvent = useReportStore((s) => s.applyRealtimeEvent);
  const flushOfflineQueue = useReportStore((s) => s.flushOfflineQueue);
  const syncRemoteReports = useReportStore((s) => s.syncRemoteReports);
  const refreshVaultInventory = useSecurityStore((s) => s.refreshVaultInventory);

  const wasOnlineRef = useRef<boolean>(isEffectiveOnline);
  const hasAttemptedHydrationSyncRef = useRef<boolean>(false);
  const appStateRef = useRef<AppStateStatus>(
    typeof AppState?.currentState === 'string'
      ? (AppState.currentState as AppStateStatus)
      : 'active'
  );

  useEffect(() => {
    const unsubscribeNetInfo = subscribeNetworkConnectivity((connected) => {
      setDeviceConnected(connected);
    });

    if (
      useNetworkStore.getState().isEffectiveOnline &&
      appStateRef.current !== 'background'
    ) {
      realtimeController.start();
    }

    const realtimeSub = realtimeController.events$.subscribe((event) => {
      // Abaikan event masuk jika pengguna sedang menyalakan mode simulasi offline
      if (!useNetworkStore.getState().isEffectiveOnline) {
        return;
      }
      applyRealtimeEvent(event);
      markSyncedNow();
    });

    const initialAppState: AppStateStatus = appStateRef.current;

    const lifecycleHandler = createAppStateLifecycleHandler(
      {
        checkConnectivity: checkNetworkConnectivity,
        setDeviceConnected,
        isEffectiveOnline: () => useNetworkStore.getState().isEffectiveOnline,
        isHydrating: () => useReportStore.getState().isHydrating,
        getPendingQueueCount: () => useReportStore.getState().pendingQueueCount,
        startRealtime: () => realtimeController.start(),
        stopRealtime: () => realtimeController.stop(),
        flushOfflineQueue,
        syncRemoteReports,
        markSyncedNow,
        refreshVaultInventory,
      },
      initialAppState
    );

    const appStateSubscription =
      typeof AppState?.addEventListener === 'function'
        ? AppState.addEventListener('change', (nextAppState) => {
            appStateRef.current = nextAppState;
            void lifecycleHandler.handleAppStateChange(nextAppState);
          })
        : null;

    return () => {
      lifecycleHandler.dispose();
      appStateSubscription?.remove();
      unsubscribeNetInfo();
      realtimeSub.unsubscribe();
      realtimeController.stop();
    };
  }, [
    applyRealtimeEvent,
    flushOfflineQueue,
    markSyncedNow,
    refreshVaultInventory,
    setDeviceConnected,
    syncRemoteReports,
  ]);

  useEffect(() => {
    if (!isEffectiveOnline) {
      realtimeController.stop();
    } else if (appStateRef.current !== 'background') {
      realtimeController.start();
    }

    if (isHydrating) {
      hasAttemptedHydrationSyncRef.current = false;
      wasOnlineRef.current = isEffectiveOnline;
      return;
    }

    const becameOnline = !wasOnlineRef.current && isEffectiveOnline;
    wasOnlineRef.current = isEffectiveOnline;

    const shouldSyncAfterColdStart =
      !hasAttemptedHydrationSyncRef.current &&
      isEffectiveOnline &&
      pendingQueueCount > 0;

    if (shouldSyncAfterColdStart) {
      hasAttemptedHydrationSyncRef.current = true;
    } else if (!isHydrating && !hasAttemptedHydrationSyncRef.current) {
      hasAttemptedHydrationSyncRef.current = true;
    }

    if (becameOnline || shouldSyncAfterColdStart) {
      void (async () => {
        let didSync = false;
        if (useReportStore.getState().pendingQueueCount > 0) {
          const syncedCount = await flushOfflineQueue();
          if (syncedCount > 0) {
            didSync = true;
          }
        }
        if (becameOnline) {
          const remoteUpdated = await syncRemoteReports();
          if (remoteUpdated) {
            didSync = true;
          }
        }
        if (didSync) {
          markSyncedNow();
          void refreshVaultInventory();
        }
      })();
    }
  }, [
    flushOfflineQueue,
    isEffectiveOnline,
    isHydrating,
    markSyncedNow,
    pendingQueueCount,
    refreshVaultInventory,
    syncRemoteReports,
  ]);
}
