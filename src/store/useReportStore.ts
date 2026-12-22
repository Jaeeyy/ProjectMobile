import { create } from 'zustand';
import {
  CivicReport,
  Coordinates,
  PhotoWatermarkMeta,
  RadiusFilterKm,
  RealtimeReportEvent,
  ReportCategory,
  ReportSeverity,
  ReportStatus,
  REPORT_CATEGORIES,
} from '@/types/report';
import { INITIAL_DUMMY_REPORTS } from '@/data/dummyReports';
import { vaultService } from '@/services/vaultService';
import { realtimeController } from '@/services/realtimeService';
import { useNetworkStore } from '@/store/useNetworkStore';

export function mergeRemoteReportsWithPending(
  remoteReports: CivicReport[],
  localReports: CivicReport[],
  preFetchSyncedIds?: ReadonlySet<string>
): CivicReport[] {
  const pendingMap = new Map<string, CivicReport>();
  const newlyAddedOrSyncedMap = new Map<string, CivicReport>();

  for (const item of localReports) {
    if (item.syncStatus === 'pending_sync') {
      if (!pendingMap.has(item.id)) {
        pendingMap.set(item.id, item);
      }
    } else if (
      preFetchSyncedIds &&
      !preFetchSyncedIds.has(item.id) &&
      !newlyAddedOrSyncedMap.has(item.id)
    ) {
      newlyAddedOrSyncedMap.set(item.id, item);
    }
  }

  const mergedFromRemote = remoteReports.map((remoteItem) => {
    newlyAddedOrSyncedMap.delete(remoteItem.id);
    const pendingLocal = pendingMap.get(remoteItem.id);
    if (pendingLocal) {
      pendingMap.delete(remoteItem.id);
      return pendingLocal;
    }
    return remoteItem;
  });

  const remainingPending = Array.from(pendingMap.values());
  const remainingNewlySynced = Array.from(newlyAddedOrSyncedMap.values()).filter(
    (item) => !pendingMap.has(item.id)
  );
  return [...remainingPending, ...remainingNewlySynced, ...mergedFromRemote];
}

export interface CreateReportPayload {
  title: string;
  description: string;
  category: ReportCategory;
  severity?: ReportSeverity;
  coordinates: Coordinates;
  address: string;
  reporterName: string;
  reporterMaskedNik?: string;
  photoUri?: string;
  watermark?: PhotoWatermarkMeta;
  isOnline: boolean;
}

export interface ReportStoreState {
  reports: CivicReport[];
  selectedReportId: string | null;
  searchQuery: string;
  selectedCategory: ReportCategory | 'semua';
  radiusFilterKm: RadiusFilterKm;
  statusFilter: ReportStatus | 'semua';
  isHydrating: boolean;
  isSyncingQueue: boolean;
  pendingQueueCount: number;
  lastRealtimeEvent: RealtimeReportEvent | null;

  // UDF Actions
  hydrateReportsFromVault: () => Promise<void>;
  syncRemoteReports: () => Promise<boolean>;
  selectReport: (reportId: string | null) => void;
  setSearchQuery: (query: string) => void;
  setSelectedCategory: (category: ReportCategory | 'semua') => void;
  setRadiusFilterKm: (radius: RadiusFilterKm) => void;
  setStatusFilter: (status: ReportStatus | 'semua') => void;
  resetFilters: () => void;
  addReport: (payload: CreateReportPayload) => Promise<CivicReport>;
  upvoteReport: (reportId: string) => Promise<void>;
  applyRealtimeEvent: (event: RealtimeReportEvent) => void;
  flushOfflineQueue: () => Promise<number>;
  resetReportStoreForTest: (seedReports?: CivicReport[]) => void;
}

let inFlightRemoteSyncPromise: Promise<boolean> | null = null;
let inFlightFlushPromise: Promise<number> | null = null;

export const useReportStore = create<ReportStoreState>((set, get) => ({
  reports: INITIAL_DUMMY_REPORTS,
  selectedReportId: null,
  searchQuery: '',
  selectedCategory: 'semua',
  radiusFilterKm: null,
  statusFilter: 'semua',
  isHydrating: true,
  isSyncingQueue: false,
  pendingQueueCount: 0,
  lastRealtimeEvent: null,

  hydrateReportsFromVault: async () => {
    const initialInMemorySyncedIds = new Set(
      get()
        .reports.filter((r) => r.syncStatus === 'synced')
        .map((r) => r.id)
    );
    set(() => ({ isHydrating: true }));
    try {
      await vaultService.initializeVault();
      const [cachedReports, offlineQueue] = await Promise.all([
        vaultService.loadReportsCache(),
        vaultService.loadOfflineQueue(),
      ]);

      const baseReports =
        cachedReports && cachedReports.length > 0
          ? cachedReports
          : INITIAL_DUMMY_REPORTS;

      // Pastikan seluruh item antrean offline tetap ada di state utama dengan status pending_sync
      const queuedById = new Map(offlineQueue.map((q) => [q.id, q]));
      const normalizedBase = baseReports.map((r) => queuedById.get(r.id) ?? r);
      const existingIds = new Set(normalizedBase.map((r) => r.id));
      const missingQueued = offlineQueue.filter((q) => !existingIds.has(q.id));
      let merged = [...missingQueued, ...normalizedBase];

      const preFetchSyncedIds = new Set([
        ...initialInMemorySyncedIds,
        ...merged.filter((r) => r.syncStatus === 'synced').map((r) => r.id),
      ]);

      let loadedFromRemote = false;
      if (useNetworkStore.getState().isEffectiveOnline) {
        if (inFlightFlushPromise) {
          await inFlightFlushPromise;
        }
        const remoteReports =
          await realtimeController.fetchRemoteReportsIfConfigured();
        if (remoteReports && remoteReports.length > 0) {
          merged = mergeRemoteReportsWithPending(
            remoteReports,
            [...get().reports, ...merged],
            preFetchSyncedIds
          );
          loadedFromRemote = true;
        }
      }

      if (!loadedFromRemote) {
        const mergedIds = new Set(merged.map((r) => r.id));
        const concurrentAdditions = get().reports.filter(
          (r) =>
            !mergedIds.has(r.id) &&
            (r.syncStatus === 'pending_sync' ||
              !initialInMemorySyncedIds.has(r.id))
        );
        if (concurrentAdditions.length > 0) {
          merged = [...concurrentAdditions, ...merged];
        }
      }

      if (loadedFromRemote || !cachedReports || cachedReports.length === 0) {
        await vaultService.saveReportsCache(merged);
      }

      set((state) => ({
        reports: merged,
        selectedReportId:
          state.selectedReportId &&
          merged.some((r) => r.id === state.selectedReportId)
            ? state.selectedReportId
            : null,
        pendingQueueCount: merged.filter((r) => r.syncStatus === 'pending_sync')
          .length,
        isHydrating: false,
      }));
    } catch {
      set(() => ({
        reports: INITIAL_DUMMY_REPORTS,
        isHydrating: false,
      }));
    }
  },

  syncRemoteReports: async () => {
    if (!useNetworkStore.getState().isEffectiveOnline) {
      return false;
    }
    if (inFlightRemoteSyncPromise) {
      return inFlightRemoteSyncPromise;
    }

    inFlightRemoteSyncPromise = (async () => {
      try {
        if (inFlightFlushPromise) {
          await inFlightFlushPromise;
        }
        if (!useNetworkStore.getState().isEffectiveOnline) {
          return false;
        }

        const preFetchSyncedIds = new Set(
          get()
            .reports.filter((r) => r.syncStatus === 'synced')
            .map((r) => r.id)
        );

        const remoteReports =
          await realtimeController.fetchRemoteReportsIfConfigured();
        if (!remoteReports || remoteReports.length === 0) {
          return false;
        }

        const nextReports = mergeRemoteReportsWithPending(
          remoteReports,
          get().reports,
          preFetchSyncedIds
        );
        await vaultService.saveReportsCache(nextReports);

        set((state) => ({
          reports: nextReports,
          selectedReportId:
            state.selectedReportId &&
            nextReports.some((r) => r.id === state.selectedReportId)
              ? state.selectedReportId
              : null,
          pendingQueueCount: nextReports.filter(
            (r) => r.syncStatus === 'pending_sync'
          ).length,
        }));

        return true;
      } catch {
        return false;
      } finally {
        inFlightRemoteSyncPromise = null;
      }
    })();

    return inFlightRemoteSyncPromise;
  },

  selectReport: (reportId) =>
    set(() => ({
      selectedReportId: reportId,
    })),

  setSearchQuery: (query) =>
    set(() => ({
      searchQuery: query,
    })),

  setSelectedCategory: (category) =>
    set(() => ({
      selectedCategory: category,
    })),

  setRadiusFilterKm: (radius) =>
    set(() => ({
      radiusFilterKm: radius,
    })),

  setStatusFilter: (status) =>
    set(() => ({
      statusFilter: status,
    })),

  resetFilters: () =>
    set(() => ({
      searchQuery: '',
      selectedCategory: 'semua',
      radiusFilterKm: null,
      statusFilter: 'semua',
    })),

  addReport: async (payload) => {
    const id = `rpt-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    const nowIso = new Date().toISOString();
    const categoryMeta = REPORT_CATEGORIES[payload.category];

    let finalPhotoUri = payload.photoUri;
    let finalWatermark = payload.watermark;

    if (payload.photoUri && payload.watermark) {
      try {
        const savedMedia = await vaultService.saveWatermarkedPhotoToVault(
          payload.photoUri,
          id,
          payload.watermark
        );
        finalPhotoUri = savedMedia.vaultPhotoUri;
        finalWatermark = {
          ...payload.watermark,
          watermarkedUri: savedMedia.vaultPhotoUri,
        };
      } catch {
        // Pertahankan URI lokal sementara jika penyimpanan file gagal
      }
    }

    let syncStatus: CivicReport['syncStatus'] = payload.isOnline
      ? 'synced'
      : 'pending_sync';

    const newReport: CivicReport = {
      id,
      title: payload.title.trim(),
      description: payload.description.trim(),
      category: payload.category,
      severity: payload.severity ?? categoryMeta.defaultSeverity,
      status: 'dilaporkan',
      syncStatus,
      coordinates: { ...payload.coordinates },
      address: payload.address.trim() || 'Koordinat GPS Lapangan',
      createdAt: nowIso,
      reporterName: payload.reporterName.trim() || 'Warga Peduli',
      reporterMaskedNik: payload.reporterMaskedNik,
      upvotes: 1,
      photoUri: finalPhotoUri,
      watermark: finalWatermark,
    };

    if (payload.isOnline) {
      const pushed = await realtimeController.pushReportToRemoteIfConfigured(
        newReport
      );
      if (!pushed) {
        syncStatus = 'pending_sync';
        newReport.syncStatus = 'pending_sync';
      }
    }

    if (newReport.syncStatus === 'pending_sync') {
      await vaultService.enqueueOfflineReport(newReport);
    }

    const updatedReports = [newReport, ...get().reports];
    await vaultService.saveReportsCache(updatedReports);

    set(() => ({
      reports: updatedReports,
      selectedReportId: newReport.id,
      pendingQueueCount: updatedReports.filter(
        (r) => r.syncStatus === 'pending_sync'
      ).length,
    }));

    return newReport;
  },

  upvoteReport: async (reportId) => {
    const isOnline = useNetworkStore.getState().isEffectiveOnline;
    let targetUpdated: CivicReport | null = null;
    const updated = get().reports.map((report) => {
      if (report.id !== reportId) return report;
      const nextSyncStatus: CivicReport['syncStatus'] =
        !isOnline || report.syncStatus === 'pending_sync'
          ? 'pending_sync'
          : report.syncStatus;
      targetUpdated = {
        ...report,
        upvotes: report.upvotes + 1,
        syncStatus: nextSyncStatus,
      };
      return targetUpdated;
    });

    if (!targetUpdated) {
      return;
    }

    const pendingAfterUpdate = updated.filter(
      (r) => r.syncStatus === 'pending_sync'
    );
    set(() => ({
      reports: updated,
      pendingQueueCount: pendingAfterUpdate.length,
    }));
    await vaultService.saveReportsCache(updated);

    const currentReport: CivicReport = targetUpdated;
    if (currentReport.syncStatus === 'pending_sync') {
      await vaultService.replaceOfflineQueue(pendingAfterUpdate);
      return;
    }

    const pushed = await realtimeController.pushReportToRemoteIfConfigured(
      currentReport
    );
    if (!pushed) {
      const downgraded = get().reports.map((report) =>
        report.id === reportId
          ? { ...report, syncStatus: 'pending_sync' as const }
          : report
      );
      const remainingPending = downgraded.filter(
        (r) => r.syncStatus === 'pending_sync'
      );
      set(() => ({
        reports: downgraded,
        pendingQueueCount: remainingPending.length,
      }));
      await vaultService.replaceOfflineQueue(remainingPending);
      await vaultService.saveReportsCache(downgraded);
    }
  },

  applyRealtimeEvent: (event) => {
    set((state) => {
      const prevPendingCount = state.reports.filter(
        (r) => r.syncStatus === 'pending_sync'
      ).length;

      if (event.type === 'REPORT_DELETED') {
        const nextReports = state.reports.filter(
          (r) => r.id !== event.report.id
        );
        const remainingPending = nextReports.filter(
          (r) => r.syncStatus === 'pending_sync'
        );
        void vaultService.saveReportsCache(nextReports);
        if (remainingPending.length !== prevPendingCount) {
          void vaultService.replaceOfflineQueue(remainingPending);
        }
        return {
          reports: nextReports,
          selectedReportId:
            state.selectedReportId === event.report.id
              ? null
              : state.selectedReportId,
          pendingQueueCount: remainingPending.length,
          lastRealtimeEvent: event,
        };
      }

      const exists = state.reports.some((r) => r.id === event.report.id);
      const nextReports = exists
        ? state.reports.map((r) =>
            r.id === event.report.id ? { ...event.report } : r
          )
        : [{ ...event.report }, ...state.reports];

      const remainingPending = nextReports.filter(
        (r) => r.syncStatus === 'pending_sync'
      );
      void vaultService.saveReportsCache(nextReports);
      if (remainingPending.length !== prevPendingCount) {
        void vaultService.replaceOfflineQueue(remainingPending);
      }

      return {
        reports: nextReports,
        pendingQueueCount: remainingPending.length,
        lastRealtimeEvent: event,
      };
    });
  },

  flushOfflineQueue: async () => {
    if (inFlightFlushPromise) {
      await inFlightFlushPromise;
      return 0;
    }
    if (get().isSyncingQueue) {
      return 0;
    }

    const pending = get().reports.filter(
      (r) => r.syncStatus === 'pending_sync'
    );
    if (pending.length === 0) {
      await vaultService.clearOfflineQueue();
      set(() => ({ pendingQueueCount: 0 }));
      return 0;
    }

    set(() => ({ isSyncingQueue: true }));
    inFlightFlushPromise = (async () => {
      try {
        let syncedCount = 0;
        const syncedIds = new Set<string>();

        for (const report of pending) {
          const ok = await realtimeController.pushReportToRemoteIfConfigured({
            ...report,
            syncStatus: 'synced',
          });
          if (ok) {
            syncedIds.add(report.id);
            syncedCount += 1;
          }
        }

        const nextReports = get().reports.map((report) =>
          syncedIds.has(report.id)
            ? { ...report, syncStatus: 'synced' as const }
            : report
        );

        const remainingPending = nextReports.filter(
          (r) => r.syncStatus === 'pending_sync'
        );
        await vaultService.replaceOfflineQueue(remainingPending);
        await vaultService.saveReportsCache(nextReports);

        set(() => ({
          reports: nextReports,
          pendingQueueCount: remainingPending.length,
          isSyncingQueue: false,
        }));

        return syncedCount;
      } catch {
        set(() => ({ isSyncingQueue: false }));
        return 0;
      } finally {
        inFlightFlushPromise = null;
      }
    })();

    return inFlightFlushPromise;
  },

  resetReportStoreForTest: (seedReports = INITIAL_DUMMY_REPORTS) => {
    inFlightRemoteSyncPromise = null;
    inFlightFlushPromise = null;
    set(() => ({
      reports: seedReports.map((r) => ({
        ...r,
        coordinates: { ...r.coordinates },
      })),
      selectedReportId: null,
      searchQuery: '',
      selectedCategory: 'semua',
      radiusFilterKm: null,
      statusFilter: 'semua',
      isHydrating: false,
      isSyncingQueue: false,
      pendingQueueCount: seedReports.filter(
        (r) => r.syncStatus === 'pending_sync'
      ).length,
      lastRealtimeEvent: null,
    }));
  },
}));
