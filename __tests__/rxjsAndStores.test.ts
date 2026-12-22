import { DEFAULT_CITY_CENTER, INITIAL_DUMMY_REPORTS } from '@/data/dummyReports';
import { createAppStateLifecycleHandler } from '@/hooks/useRealtimeSync';
import {
  checkNetworkConnectivity,
  createRealtimePipelineController,
  mapSupabaseRowToReport,
  parseSupabasePostgresChange,
  realtimeController,
} from '@/services/realtimeService';
import { createReportFilterPipeline } from '@/services/searchPipeline';
import { vaultService } from '@/services/vaultService';
import { useLocationStore } from '@/store/useLocationStore';
import { useNetworkStore } from '@/store/useNetworkStore';
import { useReportStore } from '@/store/useReportStore';
import { CivicReportWithDistance } from '@/types/report';
import { SupabaseClient } from '@supabase/supabase-js';

function waitMs(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

describe('Milestone 3 — RxJS Reactive Pipeline (debounceTime, distinctUntilChanged, switchMap)', () => {
  it('melakukan debounce pada pengetikan cepat sehingga hanya kriteria terakhir yang diproses', async () => {
    const pipeline = createReportFilterPipeline({ debounceMs: 45 });
    const emissions: CivicReportWithDistance[][] = [];

    // Lewati emisi nilai awal BehaviorSubject ([])
    let skipInitial = true;
    const sub = pipeline.results$.subscribe((res) => {
      if (skipInitial) {
        skipInitial = false;
        return;
      }
      emissions.push(res);
    });

    const baseCriteria = {
      category: 'semua' as const,
      radiusKm: null,
      statusFilter: 'semua' as const,
      reports: INITIAL_DUMMY_REPORTS,
      userLocation: DEFAULT_CITY_CENTER,
    };

    pipeline.pushCriteria({ ...baseCriteria, query: 'b' });
    pipeline.pushCriteria({ ...baseCriteria, query: 'ba' });
    pipeline.pushCriteria({ ...baseCriteria, query: 'ban' });
    pipeline.pushCriteria({ ...baseCriteria, query: 'banjir' });

    await waitMs(110);

    expect(emissions).toHaveLength(1);
    expect(emissions[0].length).toBeGreaterThan(0);
    expect(
      emissions[0].every(
        (r) =>
          r.category === 'banjir' ||
          r.title.toLowerCase().includes('banjir')
      )
    ).toBe(true);

    // distinctUntilChanged: mendorong query identik (termasuk spasi tambahan) tidak memicu emisi ulang
    pipeline.pushCriteria({ ...baseCriteria, query: '  BANJIR  ' });
    await waitMs(90);
    expect(emissions).toHaveLength(1);

    sub.unsubscribe();
    pipeline.dispose();
  });

  it('membatalkan proses lama via switchMap dan menghentikan seluruh stream setelah dispose()', async () => {
    const pipeline = createReportFilterPipeline({
      debounceMs: 15,
      asyncDelayMs: 50,
    });
    const receivedQueriesCount: number[] = [];

    let skipInitial = true;
    const sub = pipeline.results$.subscribe((res) => {
      if (skipInitial) {
        skipInitial = false;
        return;
      }
      receivedQueriesCount.push(res.length);
    });

    const base = {
      category: 'semua' as const,
      radiusKm: null,
      statusFilter: 'semua' as const,
      reports: INITIAL_DUMMY_REPORTS,
      userLocation: DEFAULT_CITY_CENTER,
    };

    // Dorong pencarian pertama; sebelum asyncDelayMs (50ms) selesai, dorong pencarian kedua yang spesifik
    pipeline.pushCriteria({ ...base, query: '' });
    await waitMs(25); // debounce pertama lewat, timer switchMap 50ms sedang berjalan
    pipeline.pushCriteria({ ...base, query: 'Dago Atas' });

    await waitMs(120);

    // Karena switchMap membatalkan timer pertama, hanya hasil "Dago Atas" (1 laporan) yang keluar
    expect(receivedQueriesCount).toEqual([1]);

    // Uji Zero Memory Leak setelah dispose()
    pipeline.dispose();
    pipeline.pushCriteria({ ...base, query: '' });
    await waitMs(90);
    expect(receivedQueriesCount).toEqual([1]);

    sub.unsubscribe();
  });

  it('mereset isFiltering$ kembali ke false saat kriteria duplikat/spasi atau jitter GPS sub-meter didorong', async () => {
    const pipeline = createReportFilterPipeline({ debounceMs: 30 });
    const filteringStates: boolean[] = [];
    const emissions: CivicReportWithDistance[][] = [];

    let skipInitialResult = true;
    const resSub = pipeline.results$.subscribe((res) => {
      if (skipInitialResult) {
        skipInitialResult = false;
        return;
      }
      emissions.push(res);
    });
    const filterSub = pipeline.isFiltering$.subscribe((busy) => {
      filteringStates.push(busy);
    });

    const baseCriteria = {
      category: 'semua' as const,
      radiusKm: null,
      statusFilter: 'semua' as const,
      reports: INITIAL_DUMMY_REPORTS,
      userLocation: DEFAULT_CITY_CENTER,
    };

    // 1. Pencarian awal 'banjir' -> isFiltering$ naik ke true lalu turun ke false
    pipeline.pushCriteria({ ...baseCriteria, query: 'banjir' });
    await waitMs(70);
    expect(emissions).toHaveLength(1);
    expect(filteringStates[filteringStates.length - 1]).toBe(false);

    // 2. Dorong query identik dengan padding spasi -> tidak boleh membuat isFiltering$ macet di true
    pipeline.pushCriteria({ ...baseCriteria, query: '   banjir   ' });
    await waitMs(70);
    expect(emissions).toHaveLength(1);
    expect(filteringStates[filteringStates.length - 1]).toBe(false);

    // 3. Ketik karakter baru ('banjirx' -> isFiltering$ jadi true) lalu hapus kembali ke 'banjir ' sebelum debounce selesai
    const countBeforeTypeDelete = filteringStates.length;
    pipeline.pushCriteria({ ...baseCriteria, query: 'banjirx' });
    expect(filteringStates[filteringStates.length - 1]).toBe(true);
    await waitMs(10);
    pipeline.pushCriteria({ ...baseCriteria, query: 'banjir ' });
    await waitMs(70);
    expect(filteringStates.slice(countBeforeTypeDelete)).toEqual([true, false]);
    expect(emissions).toHaveLength(1);

    // 4. Jitter GPS sub-meter (< 0.00001 derajat) -> tidak memicu emisi ulang & isFiltering$ tetap false
    pipeline.pushCriteria({
      ...baseCriteria,
      query: 'banjir',
      userLocation: {
        latitude: DEFAULT_CITY_CENTER.latitude + 0.000002,
        longitude: DEFAULT_CITY_CENTER.longitude - 0.000002,
      },
    });
    await waitMs(70);
    expect(emissions).toHaveLength(1);
    expect(filteringStates[filteringStates.length - 1]).toBe(false);

    resSub.unsubscribe();
    filterSub.unsubscribe();
    pipeline.dispose();
  });

  it('memicu emisi ulang saat field konten laporan (title, description, address, photoUri, watermark, coordinates) diperbarui serta pulih dari koordinat tidak valid', async () => {
    const pipeline = createReportFilterPipeline({ debounceMs: 20 });
    const emissions: CivicReportWithDistance[][] = [];
    let latestBusy = false;

    let skipInitial = true;
    const resSub = pipeline.results$.subscribe((res) => {
      if (skipInitial) {
        skipInitial = false;
        return;
      }
      emissions.push(res);
    });
    const busySub = pipeline.isFiltering$.subscribe((busy) => {
      latestBusy = busy;
    });

    const seedReport = {
      ...INITIAL_DUMMY_REPORTS[0],
      coordinates: { ...INITIAL_DUMMY_REPORTS[0].coordinates },
    };

    const pushWithReport = (reportOverride: typeof seedReport) => {
      pipeline.pushCriteria({
        query: '',
        category: 'semua',
        radiusKm: null,
        statusFilter: 'semua',
        reports: [reportOverride],
        userLocation: DEFAULT_CITY_CENTER,
      });
    };

    pushWithReport(seedReport);
    await waitMs(55);
    expect(emissions).toHaveLength(1);

    // Update title
    pushWithReport({ ...seedReport, title: 'Judul Diperbarui Petugas' });
    await waitMs(55);
    expect(emissions).toHaveLength(2);
    expect(emissions[1][0].title).toBe('Judul Diperbarui Petugas');

    // Update description & address
    pushWithReport({
      ...seedReport,
      title: 'Judul Diperbarui Petugas',
      description: 'Deskripsi lapangan terbaru pasca inspeksi.',
      address: 'Jl. Asia Afrika No. 99',
    });
    await waitMs(55);
    expect(emissions).toHaveLength(3);
    expect(emissions[2][0].address).toBe('Jl. Asia Afrika No. 99');

    // Update photoUri & watermark.watermarkedUri
    pushWithReport({
      ...seedReport,
      title: 'Judul Diperbarui Petugas',
      description: 'Deskripsi lapangan terbaru pasca inspeksi.',
      address: 'Jl. Asia Afrika No. 99',
      photoUri: 'file:///vault/photos/wm_updated.jpg',
      watermark: {
        capturedAtIso: '2026-12-09T03:00:00.000Z',
        capturedAtDisplay: '2026-12-09 10:00:00 WIB',
        latitude: -6.9212,
        longitude: 107.6085,
        accuracyMeters: 5,
        reporterMaskedNik: '3273********0004',
        watermarkedUri: 'file:///vault/photos/wm_updated.jpg',
      },
    });
    await waitMs(55);
    expect(emissions).toHaveLength(4);
    expect(emissions[3][0].photoUri).toBe('file:///vault/photos/wm_updated.jpg');

    // Update coordinates
    pushWithReport({
      ...seedReport,
      title: 'Judul Diperbarui Petugas',
      description: 'Deskripsi lapangan terbaru pasca inspeksi.',
      address: 'Jl. Asia Afrika No. 99',
      coordinates: { latitude: -6.915, longitude: 107.612 },
    });
    await waitMs(55);
    expect(emissions).toHaveLength(5);

    // Uji ketahanan koordinat tidak valid: enrichAndSortReportsByDistance mendegradasi distanceKm ke null tanpa crash
    pushWithReport({
      ...seedReport,
      coordinates: { latitude: 99, longitude: 107.612 },
    });
    await waitMs(55);
    expect(emissions).toHaveLength(6);
    expect(emissions[5]).toHaveLength(1);
    expect(emissions[5][0].distanceKm).toBeNull();
    expect(latestBusy).toBe(false);

    // Stream tetap hidup untuk emisi valid berikutnya
    pushWithReport(seedReport);
    await waitMs(55);
    expect(emissions).toHaveLength(7);
    expect(emissions[6]).toHaveLength(1);
    expect(emissions[6][0].distanceKm).not.toBeNull();
    expect(latestBusy).toBe(false);

    resSub.unsubscribe();
    busySub.unsubscribe();
    pipeline.dispose();
  });

  it('menginisialisasi results$ secara sinkron tanpa flash kosong atau spinner palsu saat initialCriteria diberikan', async () => {
    const initialCriteria = {
      query: '',
      category: 'semua' as const,
      radiusKm: null,
      statusFilter: 'semua' as const,
      reports: INITIAL_DUMMY_REPORTS,
      userLocation: DEFAULT_CITY_CENTER,
    };

    const pipeline = createReportFilterPipeline({
      debounceMs: 25,
      initialCriteria,
    });

    const emissions: CivicReportWithDistance[][] = [];
    const filteringStates: boolean[] = [];

    const resSub = pipeline.results$.subscribe((res) => {
      emissions.push(res);
    });
    const busySub = pipeline.isFiltering$.subscribe((busy) => {
      filteringStates.push(busy);
    });

    // Langganan pertama langsung menerima seluruh laporan terhitung (bukan array kosong [])
    expect(emissions).toHaveLength(1);
    expect(emissions[0]).toHaveLength(INITIAL_DUMMY_REPORTS.length);
    expect(filteringStates).toEqual([false]);

    // Mendorong initialCriteria yang sama (termasuk spasi) tidak menyalakan spinner atau mengemisi ulang
    pipeline.pushCriteria(initialCriteria);
    pipeline.pushCriteria({ ...initialCriteria, query: '   ' });
    await waitMs(65);
    expect(emissions).toHaveLength(1);
    expect(filteringStates).toEqual([false]);

    // Perubahan query nyata tetap memicu debounce + emisi hasil baru
    pipeline.pushCriteria({ ...initialCriteria, query: 'Dago Atas' });
    expect(filteringStates[filteringStates.length - 1]).toBe(true);
    await waitMs(65);
    expect(emissions).toHaveLength(2);
    expect(emissions[1]).toHaveLength(1);
    expect(filteringStates[filteringStates.length - 1]).toBe(false);

    resSub.unsubscribe();
    busySub.unsubscribe();
    pipeline.dispose();
  });
});

describe('Milestone 1, 2, 3 — Zustand UDF Stores, Offline Queue & Auto-Sync', () => {
  beforeEach(async () => {
    jest.restoreAllMocks();
    await vaultService.clearOfflineQueue();
    useLocationStore.getState().resetLocationStore();
    useNetworkStore.getState().setDeviceConnected(true);
    useNetworkStore.getState().setSimulatedOffline(false);
    useReportStore.getState().resetReportStoreForTest(INITIAL_DUMMY_REPORTS);
  });

  it('memperbarui state lokasi secara immutable dengan adaptiveIntervalMeters yang tepat', () => {
    const before = useLocationStore.getState().coords;
    expect(before).toBeNull();

    useLocationStore.getState().setLocation({
      latitude: -6.921,
      longitude: 107.607,
      speed: 1.5, // jalan kaki -> 10m
    });

    const after = useLocationStore.getState();
    expect(after.coords?.latitude).toBe(-6.921);
    expect(after.adaptiveIntervalMeters).toBe(10);
  });

  it('menyimpan laporan ke antrean offline saat terputus dan menyinkronkannya saat kembali online', async () => {
    const initialSnapshot = useReportStore.getState().reports;

    // Simulasikan perangkat kehilangan jaringan
    useNetworkStore.getState().setSimulatedOffline(true);
    expect(useNetworkStore.getState().isEffectiveOnline).toBe(false);

    const created = await useReportStore.getState().addReport({
      title: 'Jembatan Penyeberangan Retak',
      description: 'Anak tangga besi korosi dan bergoyang saat diinjak warga.',
      category: 'fasilitas_rusak',
      coordinates: DEFAULT_CITY_CENTER,
      address: 'Jl. Merdeka',
      reporterName: 'Warga Offline',
      isOnline: useNetworkStore.getState().isEffectiveOnline,
    });

    expect(created.syncStatus).toBe('pending_sync');
    expect(useReportStore.getState().pendingQueueCount).toBe(1);
    // Pastikan array awal tidak dimutasi langsung (Immutability UDF)
    expect(initialSnapshot).toHaveLength(INITIAL_DUMMY_REPORTS.length);

    // Kembali online dan jalankan flushOfflineQueue
    useNetworkStore.getState().setSimulatedOffline(false);
    const syncedCount = await useReportStore.getState().flushOfflineQueue();

    expect(syncedCount).toBe(1);
    expect(useReportStore.getState().pendingQueueCount).toBe(0);
    const syncedReport = useReportStore
      .getState()
      .reports.find((r) => r.id === created.id);
    expect(syncedReport?.syncStatus).toBe('synced');
  });

  it('memproses event real-time masuk tanpa menggandakan ID laporan yang sama', () => {
    const incomingReport = {
      ...INITIAL_DUMMY_REPORTS[0],
      id: 'rt-live-777',
      title: 'Laporan Banjir Real-Time',
      upvotes: 1,
    };

    useReportStore.getState().applyRealtimeEvent({
      type: 'NEW_REPORT',
      report: incomingReport,
      receivedAt: new Date().toISOString(),
      source: 'simulated_stream',
    });

    const countAfterInsert = useReportStore.getState().reports.length;
    expect(countAfterInsert).toBe(INITIAL_DUMMY_REPORTS.length + 1);

    // Pembaruan status untuk ID yang sama harus memperbarui item, bukan menambah duplikat
    useReportStore.getState().applyRealtimeEvent({
      type: 'STATUS_UPDATED',
      report: { ...incomingReport, status: 'diproses', upvotes: 8 },
      receivedAt: new Date().toISOString(),
      source: 'simulated_stream',
    });

    expect(useReportStore.getState().reports.length).toBe(countAfterInsert);
    expect(
      useReportStore.getState().reports.find((r) => r.id === 'rt-live-777')
        ?.status
    ).toBe('diproses');
  });

  it('memangkas hanya item yang sukses pada kegagalan sinkronisasi parsial dan mencegah double-flush konkuren', async () => {
    useNetworkStore.getState().setSimulatedOffline(true);

    const r1 = await useReportStore.getState().addReport({
      title: 'Drainase Tersumbat Sektor A',
      description: 'Saluran air penuh lumpur pasca hujan deras semalam.',
      category: 'banjir',
      coordinates: DEFAULT_CITY_CENTER,
      address: 'Jl. Braga Utara',
      reporterName: 'Warga 1',
      isOnline: false,
    });

    const r2 = await useReportStore.getState().addReport({
      title: 'Lampu Jalan Mati Sektor B',
      description: 'Tiga lampu jalan padam dekat tikungan tajam.',
      category: 'lampu_mati',
      coordinates: DEFAULT_CITY_CENTER,
      address: 'Jl. Braga Selatan',
      reporterName: 'Warga 2',
      isOnline: false,
    });

    // Upvote laporan offline sebelum sinkronisasi wajib memperbarui offline_queue.json
    await useReportStore.getState().upvoteReport(r1.id);
    const queueBeforeFlush = await vaultService.loadOfflineQueue();
    expect(queueBeforeFlush).toHaveLength(2);
    expect(queueBeforeFlush.find((q) => q.id === r1.id)?.upvotes).toBe(2);

    // Simulasikan kegagalan parsial: r2 gagal dikirim, r1 berhasil dikirim
    const pushSpy = jest
      .spyOn(realtimeController, 'pushReportToRemoteIfConfigured')
      .mockImplementation(async (report) => {
        await waitMs(25);
        return report.id === r1.id;
      });

    useNetworkStore.getState().setSimulatedOffline(false);

    // Panggil dua kali secara bersamaan untuk menguji re-entrancy lock isSyncingQueue
    const [firstFlushCount, concurrentFlushCount] = await Promise.all([
      useReportStore.getState().flushOfflineQueue(),
      useReportStore.getState().flushOfflineQueue(),
    ]);

    expect(firstFlushCount).toBe(1);
    expect(concurrentFlushCount).toBe(0);
    // Hanya dieksekusi sekali untuk masing-masing dari 2 item (bukan 4 kali)
    expect(pushSpy).toHaveBeenCalledTimes(2);

    expect(useReportStore.getState().pendingQueueCount).toBe(1);
    const remainingOnDisk = await vaultService.loadOfflineQueue();
    expect(remainingOnDisk).toHaveLength(1);
    expect(remainingOnDisk[0].id).toBe(r2.id);

    // Percobaan berikutnya saat server pulih menyinkronkan sisa antrean hingga bersih
    pushSpy.mockResolvedValue(true);
    const secondFlushCount = await useReportStore.getState().flushOfflineQueue();
    expect(secondFlushCount).toBe(1);
    expect(useReportStore.getState().pendingQueueCount).toBe(0);
    expect(await vaultService.loadOfflineQueue()).toHaveLength(0);
  });

  it('menangani event DELETE Supabase tanpa membuat laporan hantu serta memulihkan watermark_json', () => {
    // Event DELETE Supabase mengirim payload.new = {} dan payload.old = { id: 'rpt-001' }
    const deleteEvt = parseSupabasePostgresChange({
      eventType: 'DELETE',
      new: {},
      old: { id: 'rpt-001' },
    });

    expect(deleteEvt).not.toBeNull();
    expect(deleteEvt?.type).toBe('REPORT_DELETED');
    expect(deleteEvt?.report.id).toBe('rpt-001');

    useReportStore.getState().selectReport('rpt-001');
    useReportStore.getState().applyRealtimeEvent(deleteEvt!);

    expect(
      useReportStore.getState().reports.some((r) => r.id === 'rpt-001')
    ).toBe(false);
    expect(useReportStore.getState().selectedReportId).toBeNull();

    // Payload kosong tanpa ID valid wajib diabaikan
    expect(
      parseSupabasePostgresChange({ eventType: 'DELETE', new: {}, old: {} })
    ).toBeNull();
    expect(
      parseSupabasePostgresChange({ eventType: 'UPDATE', new: {}, old: {} })
    ).toBeNull();

    // Pemulihan watermark_json dari baris Supabase
    const hydrated = mapSupabaseRowToReport({
      id: 'sup-wm-1',
      title: 'Banjir Kanal Timur',
      description: 'Air meluap ke jalan utama',
      category: 'banjir',
      severity: 'tinggi',
      status: 'dilaporkan',
      latitude: -6.92,
      longitude: 107.61,
      address: 'Jl. Kanal Timur',
      reporter_name: 'Sari',
      photo_uri: 'file:///vault/photos/wm_1.jpg',
      watermark_json: {
        capturedAtIso: '2026-12-08T07:00:00.000Z',
        capturedAtDisplay: '2026-12-08 14:00:00 WIB',
        latitude: -6.92,
        longitude: 107.61,
        accuracyMeters: 7,
        reporterMaskedNik: '3273********7788',
        watermarkedUri: 'file:///vault/photos/wm_1.jpg',
      },
      upvotes: 4,
      created_at: '2026-12-08T07:00:00.000Z',
    });

    expect(hydrated.watermark).toBeDefined();
    expect(hydrated.watermark?.accuracyMeters).toBe(7);
    expect(hydrated.reporterMaskedNik).toBe('3273********7788');
  });

  it('mengambil laporan remote Supabase saat terkonfigurasi sambil mempertahankan antrean offline, serta fallback aman saat gagal', async () => {
    // 1. Tambahkan 1 laporan offline ke brankas sebelum hidrasi
    const offlineReport = await useReportStore.getState().addReport({
      title: 'Tanggul Sungai Retak Offline',
      description: 'Retakan 2 meter belum sempat terkirim karena sinyal hilang.',
      category: 'bencana',
      coordinates: DEFAULT_CITY_CENTER,
      address: 'Bantaran Cikapundung',
      reporterName: 'Relawan Offline',
      isOnline: false,
    });
    expect(offlineReport.syncStatus).toBe('pending_sync');

    const remoteMockReports = [
      mapSupabaseRowToReport({
        id: 'sup-remote-101',
        title: 'Pohon Tumbang Dago',
        description: 'Menutup separuh badan jalan arah utara.',
        category: 'bencana',
        severity: 'kritis',
        status: 'diproses',
        latitude: -6.89,
        longitude: 107.61,
        address: 'Jl. Ir. H. Juanda',
        reporter_name: 'Petugas BPBD',
        upvotes: 12,
        created_at: '2026-12-09T02:00:00.000Z',
      }),
    ];

    const fetchSpy = jest
      .spyOn(realtimeController, 'fetchRemoteReportsIfConfigured')
      .mockResolvedValueOnce(remoteMockReports);

    await useReportStore.getState().hydrateReportsFromVault();

    const stateAfterHydrate = useReportStore.getState();
    expect(fetchSpy).toHaveBeenCalledTimes(1);
    expect(stateAfterHydrate.isHydrating).toBe(false);
    // Laporan antrean offline lokal dan laporan remote Supabase keduanya wajib ada
    expect(
      stateAfterHydrate.reports.some((r) => r.id === offlineReport.id)
    ).toBe(true);
    expect(
      stateAfterHydrate.reports.some((r) => r.id === 'sup-remote-101')
    ).toBe(true);
    expect(stateAfterHydrate.pendingQueueCount).toBe(1);

    // 2. Uji syncRemoteReports menghapus selectedReportId jika laporan tersebut telah dihapus di server
    useReportStore.getState().selectReport('sup-remote-101');
    const replacementRemote = [
      mapSupabaseRowToReport({
        id: 'sup-remote-102',
        title: 'Drainase Baru Dibersihkan',
        description: 'Aliran air kembali normal.',
        category: 'banjir',
        severity: 'rendah',
        status: 'selesai',
        latitude: -6.91,
        longitude: 107.6,
        address: 'Jl. Merdeka',
        reporter_name: 'Dinas PU',
        upvotes: 5,
        created_at: '2026-12-09T02:30:00.000Z',
      }),
    ];
    fetchSpy.mockResolvedValueOnce(replacementRemote);

    const syncedOk = await useReportStore.getState().syncRemoteReports();
    expect(syncedOk).toBe(true);
    expect(useReportStore.getState().selectedReportId).toBeNull();
    expect(
      useReportStore.getState().reports.some((r) => r.id === offlineReport.id)
    ).toBe(true);
    expect(
      useReportStore.getState().reports.some((r) => r.id === 'sup-remote-102')
    ).toBe(true);

    // 3. Fallback aman saat fetchRemoteReportsIfConfigured mengembalikan null (offline / tidak terkonfigurasi)
    fetchSpy.mockResolvedValueOnce(null);
    const fallbackResult = await useReportStore.getState().syncRemoteReports();
    expect(fallbackResult).toBe(false);
    expect(
      useReportStore.getState().reports.some((r) => r.id === 'sup-remote-102')
    ).toBe(true);
  });

  it('menjalankan createRealtimePipelineController dengan mock Supabase client secara aman saat sukses maupun gagal jaringan', async () => {
    const removeChannelMock = jest.fn();
    const subscribeMock = jest.fn().mockReturnThis();
    const onMock = jest.fn().mockReturnValue({ subscribe: subscribeMock });
    const channelMock = jest.fn().mockReturnValue({ on: onMock });

    const limitMock = jest.fn().mockResolvedValue({
      data: [
        {
          id: 'sup-row-1',
          title: 'Lampu PJU Padam Total',
          description: 'Gelap sepanjang 200m',
          category: 'lampu_mati',
          severity: 'sedang',
          status: 'dilaporkan',
          latitude: -6.92,
          longitude: 107.61,
          address: 'Jl. Tamblong',
          reporter_name: 'Warga',
          upvotes: 3,
          created_at: '2026-12-09T01:00:00.000Z',
        },
      ],
      error: null,
    });
    const orderMock = jest.fn().mockReturnValue({ limit: limitMock });
    const selectMock = jest.fn().mockReturnValue({ order: orderMock });
    const upsertMock = jest.fn().mockRejectedValueOnce(new Error('Socket closed'));

    const mockClient = {
      channel: channelMock,
      removeChannel: removeChannelMock,
      from: jest.fn().mockReturnValue({
        select: selectMock,
        upsert: upsertMock,
      }),
    } as unknown as SupabaseClient;

    const controller = createRealtimePipelineController(() => mockClient);
    expect(controller.isActive()).toBe(false);

    controller.start();
    expect(controller.isActive()).toBe(true);
    expect(channelMock).toHaveBeenCalledWith('public:reports:feed');

    const fetched = await controller.fetchRemoteReportsIfConfigured();
    expect(fetched).toHaveLength(1);
    expect(fetched?.[0].id).toBe('sup-row-1');

    // Jika jaringan melempar exception saat upsert, harus mengembalikan false tanpa crash
    const pushedOnException = await controller.pushReportToRemoteIfConfigured(
      INITIAL_DUMMY_REPORTS[0]
    );
    expect(pushedOnException).toBe(false);

    // Jika query select melempar exception, fetchRemoteReportsIfConfigured mengembalikan null (Graceful Fallback)
    limitMock.mockRejectedValueOnce(new Error('Network timeout'));
    expect(await controller.fetchRemoteReportsIfConfigured()).toBeNull();

    controller.stop();
    expect(controller.isActive()).toBe(false);
    expect(removeChannelMock).toHaveBeenCalledTimes(1);
  });

  it('menangani siklus hidup AppState background <-> foreground (Milestone 3 Background Event Handling)', async () => {
    expect(await checkNetworkConnectivity()).toBe(true);

    let effectiveOnline = true;
    let pendingCount = 2;
    const calls: string[] = [];

    const handler = createAppStateLifecycleHandler(
      {
        checkConnectivity: async () => {
          calls.push('checkConnectivity');
          return effectiveOnline;
        },
        setDeviceConnected: (connected) => {
          calls.push(`setDeviceConnected:${String(connected)}`);
        },
        isEffectiveOnline: () => effectiveOnline,
        isHydrating: () => false,
        getPendingQueueCount: () => pendingCount,
        startRealtime: () => {
          calls.push('startRealtime');
        },
        stopRealtime: () => {
          calls.push('stopRealtime');
        },
        flushOfflineQueue: async () => {
          calls.push('flushOfflineQueue');
          const flushed = pendingCount;
          pendingCount = 0;
          return flushed;
        },
        syncRemoteReports: async () => {
          calls.push('syncRemoteReports');
          return true;
        },
        markSyncedNow: () => {
          calls.push('markSyncedNow');
        },
        refreshVaultInventory: async () => {
          calls.push('refreshVaultInventory');
        },
      },
      'active'
    );

    // 1. Masuk ke background -> menghentikan stream aktif
    await handler.handleAppStateChange('background');
    expect(handler.getCurrentState()).toBe('background');
    expect(calls).toEqual(['stopRealtime']);

    // 2. Kembali ke foreground (active) saat online & ada antrean offline -> verifikasi koneksi, nyalakan kanal, flush antrean, tarik remote, segarkan vault
    calls.length = 0;
    await handler.handleAppStateChange('active');
    expect(handler.getCurrentState()).toBe('active');
    expect(calls).toEqual([
      'checkConnectivity',
      'setDeviceConnected:true',
      'startRealtime',
      'flushOfflineQueue',
      'syncRemoteReports',
      'markSyncedNow',
      'refreshVaultInventory',
    ]);

    // 3. Transisi inactive -> active saat perangkat kehilangan jaringan di tengah jalan
    calls.length = 0;
    effectiveOnline = false;
    await handler.handleAppStateChange('inactive');
    await handler.handleAppStateChange('active');
    expect(calls).toEqual([
      'checkConnectivity',
      'setDeviceConnected:false',
      'stopRealtime',
      'refreshVaultInventory',
    ]);

    // 4. Setelah dispose() (unmount), perubahan AppState tidak boleh mengeksekusi efek samping apa pun
    calls.length = 0;
    handler.dispose();
    await handler.handleAppStateChange('background');
    await handler.handleAppStateChange('active');
    expect(calls).toEqual([]);
  });

  it('mencegah race condition kehilangan laporan baru saat flushOfflineQueue dan syncRemoteReports dipicu bersamaan ketika reconnect', async () => {
    useNetworkStore.getState().setSimulatedOffline(true);

    const offlineCreated = await useReportStore.getState().addReport({
      title: 'Tanggul Kritis Saat Offline',
      description: 'Air sungai merembes cepat melalui celah beton bawah.',
      category: 'bencana',
      coordinates: DEFAULT_CITY_CENTER,
      address: 'Bantaran Sungai Sektor 3',
      reporterName: 'Relawan Lapangan',
      isOnline: false,
    });
    expect(offlineCreated.syncStatus).toBe('pending_sync');

    const callTimeline: string[] = [];
    const remoteDatabase: Record<string, unknown>[] = [
      {
        id: 'sup-existing-1',
        title: 'Laporan Lama Server',
        description: 'Sudah ada di database Supabase.',
        category: 'jalan_rusak',
        severity: 'sedang',
        status: 'dilaporkan',
        latitude: -6.92,
        longitude: 107.61,
        address: 'Jl. Merdeka',
        reporter_name: 'Warga Lama',
        upvotes: 2,
        created_at: '2026-12-08T01:00:00.000Z',
      },
    ];

    jest
      .spyOn(realtimeController, 'pushReportToRemoteIfConfigured')
      .mockImplementation(async (report) => {
        callTimeline.push(`push:start:${report.id}`);
        await waitMs(50);
        remoteDatabase.unshift({
          id: report.id,
          title: report.title,
          description: report.description,
          category: report.category,
          severity: report.severity,
          status: report.status,
          latitude: report.coordinates.latitude,
          longitude: report.coordinates.longitude,
          address: report.address,
          reporter_name: report.reporterName,
          upvotes: report.upvotes,
          created_at: report.createdAt,
        });
        callTimeline.push(`push:done:${report.id}`);
        return true;
      });

    let concurrentOnlineReportId = '';
    jest
      .spyOn(realtimeController, 'fetchRemoteReportsIfConfigured')
      .mockImplementation(async () => {
        callTimeline.push('fetch:start');
        // Snapshot server diambil tepat saat fetch dimulai
        const snapshot = remoteDatabase.map((row) => mapSupabaseRowToReport(row));
        // Simulasikan laporan baru dikirim pengguna selagi HTTP SELECT masih berlangsung
        if (!concurrentOnlineReportId) {
          const addedDuringFetch = await useReportStore.getState().addReport({
            title: 'Laporan Baru Saat Fetch Berjalan',
            description: 'Dikirim tepat ketika sinkronisasi remote sedang berlangsung.',
            category: 'sampah',
            coordinates: DEFAULT_CITY_CENTER,
            address: 'Jl. Asia Afrika',
            reporterName: 'Warga Cepat',
            isOnline: true,
          });
          concurrentOnlineReportId = addedDuringFetch.id;
        }
        await waitMs(30);
        callTimeline.push('fetch:done');
        return snapshot;
      });

    // Kembali online: Coroutine 1 (AppState resume) dan Coroutine 2 (useEffect becameOnline) berjalan bersamaan
    useNetworkStore.getState().setSimulatedOffline(false);

    const coroutine1 = (async () => {
      await useReportStore.getState().flushOfflineQueue();
      await useReportStore.getState().syncRemoteReports();
    })();

    const coroutine2 = (async () => {
      await waitMs(5);
      await useReportStore.getState().flushOfflineQueue();
      await useReportStore.getState().syncRemoteReports();
    })();

    await Promise.all([coroutine1, coroutine2]);

    // fetch:start tidak boleh mendahului push:done dari laporan offline awal
    const firstOfflinePushDoneIdx = callTimeline.indexOf(
      `push:done:${offlineCreated.id}`
    );
    const fetchStartIdx = callTimeline.indexOf('fetch:start');
    expect(firstOfflinePushDoneIdx).toBeGreaterThanOrEqual(0);
    expect(fetchStartIdx).toBeGreaterThan(firstOfflinePushDoneIdx);

    const finalReports = useReportStore.getState().reports;
    expect(finalReports.some((r) => r.id === offlineCreated.id)).toBe(true);
    expect(
      finalReports.find((r) => r.id === offlineCreated.id)?.syncStatus
    ).toBe('synced');
    expect(finalReports.some((r) => r.id === concurrentOnlineReportId)).toBe(
      true
    );
    expect(finalReports.some((r) => r.id === 'sup-existing-1')).toBe(true);
    expect(useReportStore.getState().pendingQueueCount).toBe(0);
  });

  it('mengantrekan upvote offline pada laporan synced serta membersihkan offline_queue.json saat laporan dihapus via event real-time', async () => {
    const pushSpy = jest
      .spyOn(realtimeController, 'pushReportToRemoteIfConfigured')
      .mockResolvedValue(true);

    const targetId = INITIAL_DUMMY_REPORTS[0].id;
    const initialUpvotes = INITIAL_DUMMY_REPORTS[0].upvotes;

    // 1. Masuk mode offline lalu upvote laporan yang sebelumnya berstatus 'synced'
    useNetworkStore.getState().setSimulatedOffline(true);
    await useReportStore.getState().upvoteReport(targetId);

    // Tidak boleh mengirim request jaringan saat mode offline aktif
    expect(pushSpy).not.toHaveBeenCalled();

    const upvotedOffline = useReportStore
      .getState()
      .reports.find((r) => r.id === targetId);
    expect(upvotedOffline?.upvotes).toBe(initialUpvotes + 1);
    expect(upvotedOffline?.syncStatus).toBe('pending_sync');
    expect(useReportStore.getState().pendingQueueCount).toBe(1);

    const diskQueueAfterUpvote = await vaultService.loadOfflineQueue();
    expect(diskQueueAfterUpvote).toHaveLength(1);
    expect(diskQueueAfterUpvote[0].id).toBe(targetId);
    expect(diskQueueAfterUpvote[0].upvotes).toBe(initialUpvotes + 1);

    // 2. Kembali online -> flushOfflineQueue menyinkronkan upvote ke server
    useNetworkStore.getState().setSimulatedOffline(false);
    const flushed = await useReportStore.getState().flushOfflineQueue();
    expect(flushed).toBe(1);
    expect(pushSpy).toHaveBeenCalledWith(
      expect.objectContaining({
        id: targetId,
        upvotes: initialUpvotes + 1,
        syncStatus: 'synced',
      })
    );
    expect(useReportStore.getState().pendingQueueCount).toBe(0);

    // 3. Buat 1 laporan pending_sync lalu hapus melalui event REPORT_DELETED -> offline_queue.json di disk wajib ikut bersih
    useNetworkStore.getState().setSimulatedOffline(true);
    const doomedOffline = await useReportStore.getState().addReport({
      title: 'Laporan Akan Dihapus Admin',
      description: 'Laporan duplikat yang dihapus moderator dari server.',
      category: 'jalan_rusak',
      coordinates: DEFAULT_CITY_CENTER,
      address: 'Jl. Braga',
      reporterName: 'Warga Uji',
      isOnline: false,
    });
    expect(await vaultService.loadOfflineQueue()).toHaveLength(1);

    useNetworkStore.getState().setSimulatedOffline(false);
    useReportStore.getState().applyRealtimeEvent({
      type: 'REPORT_DELETED',
      report: doomedOffline,
      receivedAt: new Date().toISOString(),
      source: 'supabase',
    });

    await waitMs(15);
    expect(useReportStore.getState().pendingQueueCount).toBe(0);
    expect(await vaultService.loadOfflineQueue()).toHaveLength(0);
  });
});
