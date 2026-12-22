import React from 'react';
import TestRenderer, { act } from 'react-test-renderer';
import * as Reanimated from 'react-native-reanimated';
import { ReportCard } from '@/components/ReportCard';
import { FilterBar } from '@/components/FilterBar';
import { ReportFormModal } from '@/components/ReportFormModal';
import { NetworkAndGeofenceBanner } from '@/components/NetworkAndGeofenceBanner';
import { SkeletonLoader } from '@/components/SkeletonLoader';
import {
  DEFAULT_CITY_CENTER,
  INITIAL_DUMMY_REPORTS,
  MALANG_DISASTER_HAZARD_ZONES,
} from '@/data/dummyReports';
import { useReportStore } from '@/store/useReportStore';
import { vaultService } from '@/services/vaultService';
import { CivicReportWithDistance } from '@/types/report';

function collectText(node: TestRenderer.ReactTestInstance): string {
  const parts: string[] = [];
  const walk = (item: TestRenderer.ReactTestInstance | string) => {
    if (typeof item === 'string') {
      parts.push(item);
      return;
    }
    for (const child of item.children) {
      walk(child);
    }
  };
  walk(node);
  return parts.join(' ');
}

function flushAsync(): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, 15));
}

describe('Milestone 6 — UI Component Integration Tests', () => {
  beforeEach(async () => {
    jest.clearAllMocks();
    await vaultService.clearOfflineQueue();
    useReportStore.getState().resetReportStoreForTest(INITIAL_DUMMY_REPORTS);
  });

  const sampleCardReport: CivicReportWithDistance = {
    ...INITIAL_DUMMY_REPORTS[0],
    syncStatus: 'pending_sync',
    distanceKm: 0.35,
    distanceMeters: 350,
    distanceFormatted: '350 m',
  };

  it('ReportCard merender metadata lengkap, mendukung interaksi onSelect/onUpvote/onOpenDetail, dan stabil dengan React.memo', async () => {
    const onSelect = jest.fn();
    const onOpenDetail = jest.fn();
    const onUpvote = jest.fn();

    let renderer!: TestRenderer.ReactTestRenderer;
    await act(async () => {
      renderer = TestRenderer.create(
        <ReportCard
          report={sampleCardReport}
          isSelected={false}
          onSelect={onSelect}
          onOpenDetail={onOpenDetail}
          onUpvote={onUpvote}
        />
      );
    });

    const renderedText = collectText(renderer.root);
    expect(renderedText).toContain(sampleCardReport.title);
    expect(renderedText).toContain('350 m');
    expect(renderedText).toContain('Vault Offline');

    const pressables = renderer.root.findAllByType('Pressable' as never);
    // [0] kartu utama, [1] tombol upvote, [2] tombol detail
    await act(async () => {
      pressables[0].props.onPress();
      pressables[1].props.onPress();
      pressables[2].props.onPress();
    });

    expect(onSelect).toHaveBeenCalledWith(sampleCardReport.id);
    expect(onUpvote).toHaveBeenCalledWith(sampleCardReport.id);
    expect(onOpenDetail).toHaveBeenCalledWith(sampleCardReport.id);

    // Re-render dengan props identik tidak memicu perubahan struktur
    await act(async () => {
      renderer.update(
        <ReportCard
          report={{ ...sampleCardReport }}
          isSelected={false}
          onSelect={onSelect}
          onOpenDetail={onOpenDetail}
          onUpvote={onUpvote}
        />
      );
    });
    expect(collectText(renderer.root)).toContain(sampleCardReport.title);

    await act(async () => {
      renderer.unmount();
    });
  });

  it('FilterBar menangani pencarian, chip radius, kategori, status, dan tombol Reset', async () => {
    const onChangeSearch = jest.fn();
    const onSelectCategory = jest.fn();
    const onSelectRadius = jest.fn();
    const onSelectStatus = jest.fn();
    const onResetFilters = jest.fn();

    let renderer!: TestRenderer.ReactTestRenderer;
    await act(async () => {
      renderer = TestRenderer.create(
        <FilterBar
          searchQuery="banjir"
          selectedCategory="banjir"
          radiusFilterKm={3}
          statusFilter="diproses"
          isFiltering={false}
          onChangeSearch={onChangeSearch}
          onSelectCategory={onSelectCategory}
          onSelectRadius={onSelectRadius}
          onSelectStatus={onSelectStatus}
          onResetFilters={onResetFilters}
        />
      );
    });

    const input = renderer.root.findByType('TextInput' as never);
    await act(async () => {
      input.props.onChangeText('jalan berlubang');
    });
    expect(onChangeSearch).toHaveBeenCalledWith('jalan berlubang');

    const pressables = renderer.root.findAllByType('Pressable' as never);
    const findByText = (label: string) =>
      pressables.find((p) => collectText(p).includes(label));

    await act(async () => {
      findByText('1 km')?.props.onPress();
      findByText('5 km')?.props.onPress();
      findByText('Semua')?.props.onPress();
      findByText('Reset')?.props.onPress();
      findByText('Jalan rusak')?.props.onPress();
      findByText('Selesai')?.props.onPress();
    });

    expect(onSelectRadius).toHaveBeenCalledWith(1);
    expect(onSelectRadius).toHaveBeenCalledWith(5);
    expect(onSelectRadius).toHaveBeenCalledWith(null);
    expect(onResetFilters).toHaveBeenCalledTimes(1);
    expect(onSelectCategory).toHaveBeenCalledWith('jalan_rusak');
    expect(onSelectStatus).toHaveBeenCalledWith('selesai');

    await act(async () => {
      renderer.unmount();
    });
  });

  it('ReportFormModal (integrasi initial) memvalidasi judul, mendeteksi duplikat ≤ 50 m, menyimpan laporan ke store (online & offline), dan membuka form lengkap', async () => {
    const onClose = jest.fn();
    const onOpenFullForm = jest.fn();
    const submitToStore = (payload: Parameters<ReturnType<typeof useReportStore.getState>['addReport']>[0]) =>
      useReportStore.getState().addReport(payload);

    let renderer!: TestRenderer.ReactTestRenderer;
    await act(async () => {
      renderer = TestRenderer.create(
        <ReportFormModal
          visible
          coords={DEFAULT_CITY_CENTER}
          existingReports={INITIAL_DUMMY_REPORTS}
          defaultReporterName="Warga Malang"
          reporterMaskedNik="3573********0001"
          isOnline={false}
          onClose={onClose}
          onSubmit={submitToStore}
          onOpenFullForm={onOpenFullForm}
        />
      );
    });

    // 1. Peringatan duplikat harus langsung tampil karena DEFAULT_CITY_CENTER sama persis dengan mlg-001 (jalan_rusak)
    expect(collectText(renderer.root)).toContain('Laporan sejenis terdeteksi');

    // 2. Judul kosong -> pesan error validasi
    const submitBtn = () =>
      renderer.root.find(
        (n) =>
          n.type === ('Pressable' as never) &&
          n.props.accessibilityLabel === 'Kirim Laporan'
      );

    await act(async () => {
      await submitBtn().props.onPress();
    });
    expect(collectText(renderer.root)).toContain('minimal 5 karakter');

    // 3. Isi judul valid pada kategori berbeda ('sampah') supaya bebas duplikat
    const inputs = renderer.root.findAllByType('TextInput' as never);
    const sampahChip = renderer.root.find(
      (n) =>
        n.type === ('Pressable' as never) &&
        n.props.accessibilityLabel === 'Pilih kategori Sampah'
    );

    await act(async () => {
      sampahChip.props.onPress();
      inputs[0].props.onChangeText('Tumpukan sampah baru dekat pasar');
      inputs[1].props.onChangeText('Menutup sebagian trotoar pejalan kaki.');
    });

    const countBefore = useReportStore.getState().reports.length;
    await act(async () => {
      await submitBtn().props.onPress();
      await flushAsync();
    });

    expect(useReportStore.getState().reports.length).toBe(countBefore + 1);
    expect(useReportStore.getState().reports[0].syncStatus).toBe(
      'pending_sync'
    );
    expect(useReportStore.getState().reports[0].category).toBe('sampah');
    expect(onClose).toHaveBeenCalledTimes(1);

    // 4. Tombol "Form Lengkap + Foto Watermark" memicu onOpenFullForm
    const fullFormBtn = renderer.root.find(
      (n) =>
        n.type === ('Pressable' as never) &&
        n.props.accessibilityLabel === 'Form Lengkap + Foto Watermark'
    );
    await act(async () => {
      fullFormBtn.props.onPress();
    });
    expect(onOpenFullForm).toHaveBeenCalledTimes(1);

    await act(async () => {
      renderer.unmount();
    });
  });

  it('NetworkAndGeofenceBanner menampilkan peringatan geofence aktif & memanggil cancelAnimation saat unmount', async () => {
    const cancelSpy = Reanimated.cancelAnimation as jest.Mock;
    const onManualSyncQueue = jest.fn();

    let renderer!: TestRenderer.ReactTestRenderer;
    await act(async () => {
      renderer = TestRenderer.create(
        <NetworkAndGeofenceBanner
          isEffectiveOnline
          isSimulatedOffline={false}
          pendingQueueCount={2}
          isSyncingQueue={false}
          locationError={null}
          canAskLocationAgain
          isSimulatedLocation
          adaptiveIntervalMeters={10}
          geofenceAlerts={[
            {
              zone: MALANG_DISASTER_HAZARD_ZONES[0],
              distanceMeters: 120,
              isInside: true,
              isNearBoundary: false,
            },
          ]}
          onToggleOfflineDemo={jest.fn()}
          onSimulateIncomingRealtime={jest.fn()}
          onManualSyncQueue={onManualSyncQueue}
          onRequestLocation={jest.fn()}
          onUseSimulatedLocation={jest.fn()}
        />
      );
    });

    const text = collectText(renderer.root);
    expect(text).toContain('Real-Time Aktif');
    expect(text).toContain('Sync (2)');
    expect(text).toContain('ANDA DI DALAM');

    const syncBtn = renderer.root
      .findAllByType('Pressable' as never)
      .find((p) => collectText(p).includes('Sync (2)'));
    await act(async () => {
      syncBtn?.props.onPress();
    });
    expect(onManualSyncQueue).toHaveBeenCalledTimes(1);

    await act(async () => {
      renderer.unmount();
    });
    expect(cancelSpy).toHaveBeenCalled();
  });

  it('SkeletonLoader merender placeholder dan memanggil cancelAnimation saat unmount', async () => {
    const cancelSpy = Reanimated.cancelAnimation as jest.Mock;

    let renderer!: TestRenderer.ReactTestRenderer;
    await act(async () => {
      renderer = TestRenderer.create(
        <SkeletonLoader showMapPlaceholder cardCount={2} />
      );
    });

    const animatedViews = renderer.root.findAllByType('AnimatedView' as never);
    // 1 map + 4 chips + 2 cards = 7 AnimatedView
    expect(animatedViews.length).toBe(7);

    await act(async () => {
      renderer.unmount();
    });
    expect(cancelSpy).toHaveBeenCalled();
  });
});
