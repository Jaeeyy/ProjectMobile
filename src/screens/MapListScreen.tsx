import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  FlatList,
  ListRenderItemInfo,
  Pressable,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { router } from 'expo-router';
import Animated, {
  useAnimatedStyle,
  useSharedValue,
  withSpring,
} from 'react-native-reanimated';
import { Ionicons } from '@expo/vector-icons';
import {
  CityPresetId,
  CivicReportWithDistance,
} from '@/types/report';
import {
  CITY_PRESETS,
  DISASTER_HAZARD_ZONES,
} from '@/data/dummyReports';
import { evaluateHazardGeofences } from '@/utils/geofencing';
import { useLocationTracking } from '@/hooks/useLocationTracking';
import { useReactiveReportFilter } from '@/hooks/useReactiveReportFilter';
import {
  CreateReportPayload,
  useReportStore,
} from '@/store/useReportStore';
import { useNetworkStore } from '@/store/useNetworkStore';
import { useSecurityStore } from '@/store/useSecurityStore';
import { realtimeController } from '@/services/realtimeService';
import { CivicMapView } from '@/components/CivicMapView';
import { FilterBar } from '@/components/FilterBar';
import { NetworkAndGeofenceBanner } from '@/components/NetworkAndGeofenceBanner';
import { ReportCard } from '@/components/ReportCard';
import { ReportFormModal } from '@/components/ReportFormModal';
import { SkeletonLoader } from '@/components/SkeletonLoader';

export function MapListScreen() {
  const { width, height } = useWindowDimensions();
  const insets = useSafeAreaInsets();

  // Milestone 4 Deliverable 1: Tata letak Flexbox responsif mendukung rotasi layar
  const isSplitLandscape = width > height || width >= 700;

  const {
    coords,
    canAskAgain,
    isLoading: isLocationLoading,
    isSimulatedLocation,
    adaptiveIntervalMeters,
    errorMessage: locationError,
    requestAndStartTracking,
    refreshSinglePosition,
    activateSimulatedLocation,
  } = useLocationTracking({ autoStart: true });

  const { filteredReports, isFiltering } = useReactiveReportFilter();

  // Precision Selectors (Zustand UDF)
  const reports = useReportStore((s) => s.reports);
  const isHydrating = useReportStore((s) => s.isHydrating);
  const selectedReportId = useReportStore((s) => s.selectedReportId);
  const searchQuery = useReportStore((s) => s.searchQuery);
  const selectedCategory = useReportStore((s) => s.selectedCategory);
  const radiusFilterKm = useReportStore((s) => s.radiusFilterKm);
  const statusFilter = useReportStore((s) => s.statusFilter);
  const pendingQueueCount = useReportStore((s) => s.pendingQueueCount);
  const isSyncingQueue = useReportStore((s) => s.isSyncingQueue);

  const selectReport = useReportStore((s) => s.selectReport);
  const setSearchQuery = useReportStore((s) => s.setSearchQuery);
  const setSelectedCategory = useReportStore((s) => s.setSelectedCategory);
  const setRadiusFilterKm = useReportStore((s) => s.setRadiusFilterKm);
  const setStatusFilter = useReportStore((s) => s.setStatusFilter);
  const resetFilters = useReportStore((s) => s.resetFilters);
  const addReport = useReportStore((s) => s.addReport);
  const upvoteReport = useReportStore((s) => s.upvoteReport);
  const flushOfflineQueue = useReportStore((s) => s.flushOfflineQueue);

  const isEffectiveOnline = useNetworkStore((s) => s.isEffectiveOnline);
  const isSimulatedOffline = useNetworkStore((s) => s.isSimulatedOffline);
  const toggleSimulatedOffline = useNetworkStore(
    (s) => s.toggleSimulatedOffline
  );
  const credential = useSecurityStore((s) => s.credential);
  const maskedNik = useSecurityStore((s) => s.maskedNik);
  const refreshVaultInventory = useSecurityStore((s) => s.refreshVaultInventory);

  const [showHazardZones, setShowHazardZones] = useState<boolean>(true);
  const [isMapCompact, setIsMapCompact] = useState<boolean>(false);
  const [quickModalOpen, setQuickModalOpen] = useState<boolean>(false);
  const [activeCityPreset, setActiveCityPreset] =
    useState<CityPresetId>('malang');

  const flatListRef = useRef<FlatList<CivicReportWithDistance> | null>(null);
  const lastScrolledSelectionKeyRef = useRef<string | null>(null);
  const fabScale = useSharedValue(1);

  // Evaluasi Geofencing Area Rawan Bencana secara ter-memoisasi
  const geofenceAlerts = useMemo(
    () => evaluateHazardGeofences(coords, DISASTER_HAZARD_ZONES),
    [coords]
  );

  // Sinkronisasi dua arah: saat marker dipilih (atau orientasi layar berubah), gulir daftar ke kartu terkait satu kali
  useEffect(() => {
    if (!selectedReportId || filteredReports.length === 0) {
      if (!selectedReportId) {
        lastScrolledSelectionKeyRef.current = null;
      }
      return;
    }
    const selectionKey = `${selectedReportId}:${isSplitLandscape ? 'L' : 'P'}`;
    if (lastScrolledSelectionKeyRef.current === selectionKey) {
      return;
    }
    const idx = filteredReports.findIndex((r) => r.id === selectedReportId);
    if (idx >= 0) {
      lastScrolledSelectionKeyRef.current = selectionKey;
      try {
        flatListRef.current?.scrollToIndex({
          index: idx,
          animated: true,
          viewPosition: 0.2,
        });
      } catch {
        // Ditangani aman oleh onScrollToIndexFailed
      }
    }
  }, [filteredReports, isSplitLandscape, selectedReportId]);

  const handleSelectReport = useCallback(
    (reportId: string | null) => {
      selectReport(reportId);
    },
    [selectReport]
  );

  const handleOpenDetail = useCallback((reportId: string) => {
    router.push(`/report/${reportId}`);
  }, []);

  const handleUpvote = useCallback(
    (reportId: string) => {
      void upvoteReport(reportId);
    },
    [upvoteReport]
  );

  const handleToggleHazardZones = useCallback(() => {
    setShowHazardZones((prev) => !prev);
  }, []);

  const handleRecenterUser = useCallback(() => {
    if (!coords) {
      activateSimulatedLocation();
      return;
    }
    if (!isSimulatedLocation) {
      void refreshSinglePosition();
    }
  }, [activateSimulatedLocation, coords, isSimulatedLocation, refreshSinglePosition]);

  const handleSimulateIncomingRealtime = useCallback(() => {
    const evt = realtimeController.emitSimulatedIncomingReport(coords);
    selectReport(evt.report.id);
  }, [coords, selectReport]);

  const handleManualSyncQueue = useCallback(() => {
    void flushOfflineQueue().then(() => {
      void refreshVaultInventory();
    });
  }, [flushOfflineQueue, refreshVaultInventory]);

  const handleRequestLocation = useCallback(() => {
    void requestAndStartTracking();
  }, [requestAndStartTracking]);

  const handleUseSimulatedLocation = useCallback(() => {
    activateSimulatedLocation(CITY_PRESETS[activeCityPreset].coords);
  }, [activateSimulatedLocation, activeCityPreset]);

  const handleToggleSimulatedOrGps = useCallback(() => {
    if (isSimulatedLocation) {
      void requestAndStartTracking();
    } else {
      activateSimulatedLocation(CITY_PRESETS[activeCityPreset].coords);
    }
  }, [
    activateSimulatedLocation,
    activeCityPreset,
    isSimulatedLocation,
    requestAndStartTracking,
  ]);

  const handleSelectCityPreset = useCallback(
    (presetId: CityPresetId) => {
      setActiveCityPreset(presetId);
      activateSimulatedLocation(CITY_PRESETS[presetId].coords);
    },
    [activateSimulatedLocation]
  );

  const handleToggleMapCompact = useCallback(() => {
    setIsMapCompact((p) => !p);
  }, []);

  const handleOpenQuickModal = useCallback(() => {
    setQuickModalOpen(true);
  }, []);

  const handleCloseQuickModal = useCallback(() => {
    setQuickModalOpen(false);
  }, []);

  const handleOpenFullCreate = useCallback(() => {
    router.push('/(tabs)/create');
  }, []);

  const handleQuickModalSubmit = useCallback(
    async (payload: CreateReportPayload) => {
      const created = await addReport(payload);
      await refreshVaultInventory();
      return created;
    },
    [addReport, refreshVaultInventory]
  );

  const handleFabPressIn = useCallback(() => {
    fabScale.set(withSpring(0.92));
  }, [fabScale]);

  const handleFabPressOut = useCallback(() => {
    fabScale.set(withSpring(1));
  }, [fabScale]);

  const handleScrollToIndexFailed = useCallback(
    (info: {
      index: number;
      highestMeasuredFrameIndex: number;
      averageItemLength: number;
    }) => {
      flatListRef.current?.scrollToOffset({
        offset: info.averageItemLength * info.index,
        animated: true,
      });
    },
    []
  );

  const listEmptyComponent = useMemo(
    () => (
      <View style={styles.emptyBox}>
        <Ionicons name="filter-outline" size={28} color="#94A3B8" />
        <Text style={styles.emptyTitle}>Tidak ada laporan sesuai filter</Text>
        <Text style={styles.emptyDesc}>
          Perluas filter radius (1 / 3 / 5 km → Semua) atau ubah kata kunci
          pencarian.
        </Text>
        <Pressable
          onPress={resetFilters}
          style={styles.emptyResetBtn}
          accessibilityRole="button"
          accessibilityLabel="Tampilkan semua laporan"
        >
          <Text style={styles.emptyResetText}>Tampilkan Semua</Text>
        </Pressable>
      </View>
    ),
    [resetFilters]
  );

  const keyExtractor = useCallback(
    (item: CivicReportWithDistance) => item.id,
    []
  );

  const renderReportItem = useCallback(
    ({ item }: ListRenderItemInfo<CivicReportWithDistance>) => (
      <ReportCard
        report={item}
        isSelected={item.id === selectedReportId}
        onSelect={handleSelectReport}
        onOpenDetail={handleOpenDetail}
        onUpvote={handleUpvote}
      />
    ),
    [handleOpenDetail, handleSelectReport, handleUpvote, selectedReportId]
  );

  const fabAnimatedStyle = useAnimatedStyle(() => ({
    transform: [{ scale: fabScale.get() }],
  }));

  if (isHydrating) {
    return (
      <View style={[styles.safeRoot, { paddingTop: insets.top }]}>
        <SkeletonLoader showMapPlaceholder={!isSplitLandscape} cardCount={3} />
      </View>
    );
  }

  return (
    <View style={[styles.safeRoot, { paddingTop: insets.top }]}>
      {/* Header Utama CivicReport */}
      <View style={styles.topHeader}>
        <View style={styles.brandBlock}>
          <View style={styles.brandBadge}>
            <Ionicons name="shield-half" size={17} color="#FFFFFF" />
          </View>
          <View>
            <Text style={styles.appTitle}>CivicReport · SDG 11</Text>
            <Text style={styles.appSubtitle}>
              {coords
                ? `${isSimulatedLocation ? 'Simulasi Kota' : 'GPS Aktif'}: ${coords.latitude.toFixed(
                    4
                  )}, ${coords.longitude.toFixed(4)}`
                : isLocationLoading
                ? 'Mencari sinyal GPS seimbang...'
                : 'Mode Tanpa GPS · Ketuk Simulasi Kota'}
            </Text>
          </View>
        </View>

        <View style={styles.headerRight}>
          <Pressable
            onPress={handleToggleSimulatedOrGps}
            style={styles.simQuickBtn}
            accessibilityRole="button"
            accessibilityLabel={
              isSimulatedLocation
                ? 'Kembali gunakan sinyal GPS perangkat asli'
                : `Gunakan simulasi posisi ${CITY_PRESETS[activeCityPreset].label}`
            }
          >
            <Ionicons
              name={isSimulatedLocation ? 'locate' : 'navigate-circle'}
              size={14}
              color="#0F3D3E"
            />
            <Text style={styles.simQuickText}>
              {isSimulatedLocation ? 'Pakai GPS' : 'Simulasi Kota'}
            </Text>
          </Pressable>

          {!isSplitLandscape && (
            <Pressable
              onPress={handleToggleMapCompact}
              style={styles.mapSizeBtn}
              accessibilityRole="button"
              accessibilityLabel="Ubah ukuran tinggi peta"
            >
              <Ionicons
                name={isMapCompact ? 'expand' : 'contract'}
                size={15}
                color="#0F172A"
              />
            </Pressable>
          )}
        </View>
      </View>

      {/* Preset Kota Simulasi (Integrasi Kota Malang dari initial & Kota Bandung) */}
      <View style={styles.presetRow}>
        <Text style={styles.presetLabel}>Preset Kota:</Text>
        <Pressable
          onPress={() => handleSelectCityPreset('malang')}
          style={[
            styles.presetChip,
            activeCityPreset === 'malang' &&
              isSimulatedLocation &&
              styles.presetChipActive,
          ]}
          accessibilityRole="button"
          accessibilityLabel="Simulasi pusat Kota Malang"
        >
          <Text
            style={[
              styles.presetChipText,
              activeCityPreset === 'malang' &&
                isSimulatedLocation &&
                styles.presetChipTextActive,
            ]}
          >
            Malang
          </Text>
        </Pressable>
        <Pressable
          onPress={() => handleSelectCityPreset('bandung')}
          style={[
            styles.presetChip,
            activeCityPreset === 'bandung' &&
              isSimulatedLocation &&
              styles.presetChipActive,
          ]}
          accessibilityRole="button"
          accessibilityLabel="Simulasi pusat Kota Bandung"
        >
          <Text
            style={[
              styles.presetChipText,
              activeCityPreset === 'bandung' &&
                isSimulatedLocation &&
                styles.presetChipTextActive,
            ]}
          >
            Bandung
          </Text>
        </Pressable>
      </View>

      {/* Banner Status Jaringan, Offline Fallback & Peringatan Dini Geofencing */}
      <View style={styles.bannerContainer}>
        <NetworkAndGeofenceBanner
          isEffectiveOnline={isEffectiveOnline}
          isSimulatedOffline={isSimulatedOffline}
          pendingQueueCount={pendingQueueCount}
          isSyncingQueue={isSyncingQueue}
          locationError={locationError}
          canAskLocationAgain={canAskAgain}
          isSimulatedLocation={isSimulatedLocation}
          adaptiveIntervalMeters={adaptiveIntervalMeters}
          geofenceAlerts={geofenceAlerts}
          onToggleOfflineDemo={toggleSimulatedOffline}
          onSimulateIncomingRealtime={handleSimulateIncomingRealtime}
          onManualSyncQueue={handleManualSyncQueue}
          onRequestLocation={handleRequestLocation}
          onUseSimulatedLocation={handleUseSimulatedLocation}
        />
      </View>

      {/* Kontainer Utama Responsif (Portrait Stack vs Landscape Split-View) */}
      <View
        style={[
          styles.mainBody,
          isSplitLandscape ? styles.mainBodyLandscape : styles.mainBodyPortrait,
        ]}
      >
        {/* Panel Peta Interaktif */}
        <View
          style={[
            isSplitLandscape
              ? styles.mapPaneLandscape
              : [
                  styles.mapPanePortrait,
                  { height: isMapCompact ? 155 : Math.min(255, height * 0.31) },
                ],
          ]}
        >
          <CivicMapView
            reports={filteredReports}
            userLocation={coords}
            isSimulatedLocation={isSimulatedLocation}
            selectedReportId={selectedReportId}
            radiusFilterKm={radiusFilterKm}
            hazardZones={DISASTER_HAZARD_ZONES}
            showHazardZones={showHazardZones}
            onSelectReport={handleSelectReport}
            onToggleHazardZones={handleToggleHazardZones}
            onRecenterUser={handleRecenterUser}
          />
        </View>

        {/* Panel Filter RxJS & Daftar Laporan Terdekat */}
        <View
          style={
            isSplitLandscape ? styles.listPaneLandscape : styles.listPanePortrait
          }
        >
          <FilterBar
            searchQuery={searchQuery}
            selectedCategory={selectedCategory}
            radiusFilterKm={radiusFilterKm}
            statusFilter={statusFilter}
            isFiltering={isFiltering}
            onChangeSearch={setSearchQuery}
            onSelectCategory={setSelectedCategory}
            onSelectRadius={setRadiusFilterKm}
            onSelectStatus={setStatusFilter}
            onResetFilters={resetFilters}
          />

          <FlatList
            ref={flatListRef}
            data={filteredReports}
            keyExtractor={keyExtractor}
            renderItem={renderReportItem}
            contentContainerStyle={styles.listContent}
            showsVerticalScrollIndicator={false}
            keyboardShouldPersistTaps="handled"
            initialNumToRender={6}
            maxToRenderPerBatch={8}
            windowSize={7}
            onScrollToIndexFailed={handleScrollToIndexFailed}
            ListEmptyComponent={listEmptyComponent}
          />
        </View>
      </View>

      {/* Tombol Aksi Mengambang (FAB) Mikro-interaksi Reanimated -> Modal Lapor Cepat */}
      <Animated.View style={[styles.fabContainer, fabAnimatedStyle]}>
        <Pressable
          onPress={handleOpenQuickModal}
          onPressIn={handleFabPressIn}
          onPressOut={handleFabPressOut}
          style={styles.fabButton}
          accessibilityRole="button"
          accessibilityLabel="Buat laporan cepat"
        >
          <Ionicons name="add" size={21} color="#FFFFFF" />
          <Text style={styles.fabText}>Lapor</Text>
        </Pressable>
      </Animated.View>

      {/* Modal Lapor Cepat (integrasi dari folder initial) */}
      <ReportFormModal
        visible={quickModalOpen}
        coords={coords}
        existingReports={reports}
        defaultReporterName={credential?.fullName ?? ''}
        reporterMaskedNik={maskedNik}
        isOnline={isEffectiveOnline}
        onClose={handleCloseQuickModal}
        onSubmit={handleQuickModalSubmit}
        onOpenFullForm={handleOpenFullCreate}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  safeRoot: {
    flex: 1,
    backgroundColor: '#F1F5F9',
  },
  topHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 14,
    paddingTop: 6,
    paddingBottom: 6,
  },
  brandBlock: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 9,
  },
  brandBadge: {
    width: 34,
    height: 34,
    borderRadius: 10,
    backgroundColor: '#0F3D3E',
    alignItems: 'center',
    justifyContent: 'center',
  },
  appTitle: {
    fontSize: 16,
    fontWeight: '800',
    color: '#0F172A',
  },
  appSubtitle: {
    fontSize: 11,
    color: '#475569',
  },
  headerRight: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  simQuickBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: '#E6F4F1',
    paddingHorizontal: 9,
    paddingVertical: 6,
    borderRadius: 12,
  },
  simQuickText: {
    fontSize: 11,
    fontWeight: '700',
    color: '#0F3D3E',
  },
  mapSizeBtn: {
    width: 32,
    height: 32,
    borderRadius: 10,
    backgroundColor: '#FFFFFF',
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  bannerContainer: {
    paddingHorizontal: 14,
    paddingBottom: 6,
  },
  presetRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 14,
    paddingBottom: 6,
  },
  presetLabel: {
    fontSize: 11,
    fontWeight: '700',
    color: '#475569',
  },
  presetChip: {
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 12,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#CBD5E1',
  },
  presetChipActive: {
    backgroundColor: '#0F3D3E',
    borderColor: '#0F3D3E',
  },
  presetChipText: {
    fontSize: 11,
    fontWeight: '700',
    color: '#334155',
  },
  presetChipTextActive: {
    color: '#FFFFFF',
  },
  mainBody: {
    flex: 1,
    paddingHorizontal: 14,
  },
  mainBodyPortrait: {
    flexDirection: 'column',
    gap: 6,
  },
  mainBodyLandscape: {
    flexDirection: 'row',
    gap: 12,
    paddingBottom: 8,
  },
  mapPanePortrait: {
    width: '100%',
  },
  mapPaneLandscape: {
    flex: 1.08,
  },
  listPanePortrait: {
    flex: 1,
  },
  listPaneLandscape: {
    flex: 1,
  },
  listContent: {
    paddingTop: 4,
    paddingBottom: 76,
  },
  emptyBox: {
    backgroundColor: '#FFFFFF',
    borderRadius: 14,
    padding: 22,
    alignItems: 'center',
    gap: 6,
    marginTop: 8,
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  emptyTitle: {
    fontSize: 14,
    fontWeight: '700',
    color: '#1E293B',
  },
  emptyDesc: {
    fontSize: 12,
    color: '#64748B',
    textAlign: 'center',
    lineHeight: 17,
  },
  emptyResetBtn: {
    marginTop: 6,
    backgroundColor: '#0F3D3E',
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 10,
  },
  emptyResetText: {
    color: '#FFFFFF',
    fontSize: 12,
    fontWeight: '700',
  },
  fabContainer: {
    position: 'absolute',
    right: 18,
    bottom: 16,
  },
  fabButton: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: '#0F3D3E',
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderRadius: 26,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 3 },
    shadowOpacity: 0.24,
    shadowRadius: 5,
    elevation: 6,
  },
  fabText: {
    color: '#FFFFFF',
    fontSize: 13,
    fontWeight: '800',
  },
});
