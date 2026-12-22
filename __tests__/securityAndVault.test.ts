import {
  createSecureIdentityService,
  isValidNik,
  maskNik,
  SecureKeyValueDriver,
} from '@/services/secureIdentityService';
import {
  classifyVaultFile,
  createMemoryVaultAdapter,
  createVaultService,
  formatBytes,
  isRenderableVaultPhotoUri,
  normalizeNativeFileUri,
} from '@/services/vaultService';
import { buildPhotoWatermarkMeta } from '@/services/photoWatermarkService';
import { INITIAL_DUMMY_REPORTS } from '@/data/dummyReports';
import { useSecurityStore } from '@/store/useSecurityStore';
import { CivicReport } from '@/types/report';

describe('Milestone 2 — expo-secure-store Enkripsi NIK & Kredensial Pelapor', () => {
  function createMockHardwareKeystore() {
    const encryptedMap = new Map<string, string>();
    const driver: SecureKeyValueDriver = {
      isHardwareBacked: async () => true,
      getItem: async (k) => encryptedMap.get(k) ?? null,
      setItem: async (k, v) => {
        encryptedMap.set(k, v);
      },
      deleteItem: async (k) => {
        encryptedMap.delete(k);
      },
    };
    return { driver, encryptedMap };
  }

  it('memvalidasi format 16 digit NIK secara ketat dan menyamarkan tampilan NIK', () => {
    expect(isValidNik('3273011508990004')).toBe(true);
    expect(isValidNik('327301150899000')).toBe(false); // 15 digit
    expect(isValidNik('32730115089900045')).toBe(false); // 17 digit
    expect(isValidNik('32730115ABCD0004')).toBe(false); // huruf

    expect(maskNik('3273011508990004')).toBe('3273********0004');
    expect(maskNik(null)).toBe('Anonim Terlindungi');
    expect(maskNik('123')).toBe('****');
  });

  it('menyimpan, memuat, dan menghapus NIK serta Session Token di Keystore terenkripsi', async () => {
    const { driver, encryptedMap } = createMockHardwareKeystore();
    const service = createSecureIdentityService(driver);

    expect(await service.isHardwareEncryptionAvailable()).toBe(true);
    expect(await service.loadCredential()).toBeNull();

    const saved = await service.saveCredential({
      fullName: 'Rizky Pratama',
      nik: '3273011508990004',
      phone: '081234567890',
    });

    expect(saved.authToken).toMatch(/^cvr_/);
    expect(encryptedMap.size).toBe(5);

    const loaded = await service.loadCredential();
    expect(loaded).not.toBeNull();
    expect(loaded?.fullName).toBe('Rizky Pratama');
    expect(loaded?.nik).toBe('3273011508990004');
    expect(loaded?.authToken).toBe(saved.authToken);

    await service.clearCredential();
    expect(encryptedMap.size).toBe(0);
    expect(await service.loadCredential()).toBeNull();
  });

  it('menolak penyimpanan jika nama, NIK, atau nomor telepon tidak valid', async () => {
    const { driver } = createMockHardwareKeystore();
    const service = createSecureIdentityService(driver);

    await expect(
      service.saveCredential({
        fullName: 'A',
        nik: '3273011508990004',
        phone: '08123456789',
      })
    ).rejects.toThrow(/minimal 3 karakter/);

    await expect(
      service.saveCredential({
        fullName: 'Budi Santoso',
        nik: '12345',
        phone: '08123456789',
      })
    ).rejects.toThrow(/16 digit/);
  });
});

describe('Milestone 2 — Scoped Storage Document Vault & Watermark Foto', () => {
  it('menginisialisasi sandbox vault, menyimpan foto ber-watermark, antrean offline, dan arsip laporan', async () => {
    const adapter = createMemoryVaultAdapter();
    const vault = createVaultService(adapter);

    await vault.initializeVault();

    const initialDocs = await vault.listVaultDocuments();
    expect(
      initialDocs.items.some((doc) => doc.kind === 'disaster_sop')
    ).toBe(true);

    // Uji Watermark Metadata Builder
    const wm = buildPhotoWatermarkMeta({
      coords: { latitude: -6.9212345, longitude: 107.6085678, accuracy: 9.4 },
      reporterMaskedNik: '3273********0004',
      watermarkedUri: 'file:///tmp/captured.jpg',
      now: new Date('2026-12-08T07:30:00.000Z'),
    });
    expect(wm.latitude).toBeCloseTo(-6.921235, 5);
    expect(wm.accuracyMeters).toBe(9);
    expect(wm.reporterMaskedNik).toBe('3273********0004');

    // Simpan foto ber-watermark ke Scoped Storage
    const savedPhoto = await vault.saveWatermarkedPhotoToVault(
      'file:///tmp/captured.jpg',
      'rpt-test-1',
      wm
    );
    expect(savedPhoto.vaultPhotoUri).toContain('civic_vault/photos/');
    expect(savedPhoto.metadataUri).toContain('.meta.json');

    // Uji Antrean Offline idempoten
    const sampleOfflineReport: CivicReport = {
      ...INITIAL_DUMMY_REPORTS[0],
      id: 'rpt-offline-99',
      syncStatus: 'pending_sync',
    };
    await vault.enqueueOfflineReport(sampleOfflineReport);
    await vault.enqueueOfflineReport(sampleOfflineReport); // tidak boleh ganda
    const queued = await vault.loadOfflineQueue();
    expect(queued).toHaveLength(1);
    expect(queued[0].id).toBe('rpt-offline-99');

    // Uji Ekspor Bukti Laporan & Hapus Dokumen
    const receipt = await vault.exportReportReceipt(sampleOfflineReport);
    expect(receipt.kind).toBe('exported_report');

    const afterExport = await vault.listVaultDocuments();
    expect(afterExport.totalBytes).toBeGreaterThan(0);

    await vault.deleteDocument(receipt.uri);
    const afterDelete = await vault.listVaultDocuments();
    expect(afterDelete.items.some((d) => d.uri === receipt.uri)).toBe(false);
  });

  it('memisahkan klasifikasi foto watermark vs sidecar .meta.json, menjaga relativePath subdirektori, dan menormalisasi path POSIX iOS', async () => {
    expect(normalizeNativeFileUri('/var/mobile/Containers/tmp/shot.jpg')).toBe(
      'file:///var/mobile/Containers/tmp/shot.jpg'
    );
    expect(normalizeNativeFileUri('file:///data/user/0/shot.jpg')).toBe(
      'file:///data/user/0/shot.jpg'
    );
    expect(normalizeNativeFileUri('content://media/external/images/12')).toBe(
      'content://media/external/images/12'
    );

    expect(classifyVaultFile('wm_rpt-1_123.jpg')).toBe('watermarked_photo');
    expect(classifyVaultFile('WM_RPT-1_123.PNG')).toBe('watermarked_photo');
    expect(classifyVaultFile('wm_rpt-1_123.jpg.meta.json')).toBe(
      'photo_metadata'
    );
    expect(classifyVaultFile('wm_rpt-1_123.jpg.txt')).toBe('photo_metadata');
    expect(classifyVaultFile('sop_mitigasi_bencana_sdg11.txt')).toBe(
      'disaster_sop'
    );

    expect(
      isRenderableVaultPhotoUri(
        'file:///data/user/0/id.ac.civicreport.sdg11/files/civic_vault/photos/wm_1.jpg',
        'wm_1.jpg'
      )
    ).toBe(true);
    expect(
      isRenderableVaultPhotoUri(
        'file:///var/mobile/Containers/Data/Application/123/Documents/civic_vault/photos/wm_1.jpg',
        'wm_1.jpg'
      )
    ).toBe(true);
    expect(
      isRenderableVaultPhotoUri(
        'file:///data/user/0/id.ac.civicreport.sdg11/files/civic_vault/photos/wm_1.jpg.txt',
        'wm_1.jpg.txt'
      )
    ).toBe(false);
    expect(
      isRenderableVaultPhotoUri(
        'data:image/svg+xml;utf8,%3Csvg%3E%3C/svg%3E',
        'wm_1.jpg'
      )
    ).toBe(false);
    expect(
      isRenderableVaultPhotoUri(
        'file:///web_sandbox/documentDirectory/civic_vault/photos/wm_1.jpg',
        'wm_1.jpg'
      )
    ).toBe(false);
    expect(
      isRenderableVaultPhotoUri(
        'file:///scoped_sandbox/documentDirectory/civic_vault/photos/wm_1.jpg',
        'wm_1.jpg'
      )
    ).toBe(false);

    const adapter = createMemoryVaultAdapter();
    const vault = createVaultService(adapter);
    await vault.initializeVault();

    const wm = buildPhotoWatermarkMeta({
      coords: { latitude: -6.9212, longitude: 107.6085, accuracy: 6 },
      reporterMaskedNik: '3273********0004',
      watermarkedUri: '/var/mobile/tmp/captured.jpg',
    });

    await vault.saveWatermarkedPhotoToVault(
      '/var/mobile/tmp/captured.jpg',
      'rpt-sub-1',
      wm
    );
    const receipt = await vault.exportReportReceipt(INITIAL_DUMMY_REPORTS[0]);

    const { items } = await vault.listVaultDocuments();
    const metaDoc = items.find((i) => i.kind === 'photo_metadata');
    const photoDoc = items.find((i) => i.kind === 'watermarked_photo');
    const receiptDoc = items.find((i) => i.uri === receipt.uri);

    expect(metaDoc).toBeDefined();
    expect(photoDoc).toBeDefined();
    expect(receiptDoc?.relativePath).toMatch(/^exports\//);
    expect(metaDoc?.relativePath).toMatch(/^photos\/.+\.meta\.json$/);

    // Inspeksi konten via relativePath wajib berhasil membaca isi JSON di dalam subdirektori
    const metaText = await vault.readDocumentPreviewText(metaDoc!.relativePath);
    const receiptText = await vault.readDocumentPreviewText(
      receiptDoc!.relativePath
    );
    expect(metaText).toContain('rpt-sub-1');
    expect(receiptText).toContain(INITIAL_DUMMY_REPORTS[0].id);
  });

  it('menangani berkas JSON rusak secara aman tanpa crash (Graceful Fallback)', async () => {
    const adapter = createMemoryVaultAdapter();
    await adapter.writeTextFile('reports_cache.json', '{corrupted_json');
    const vault = createVaultService(adapter);

    expect(await vault.loadReportsCache()).toBeNull();
    expect(formatBytes(0)).toBe('0 B');
    expect(formatBytes(2048)).toBe('2.0 KB');
  });
});

describe('Milestone 2 & 6 — Zustand useSecurityStore End-to-End', () => {
  beforeEach(async () => {
    await useSecurityStore.getState().clearCitizenCredential();
    useSecurityStore.getState().clearSecurityError();
  });

  it('menginisialisasi brankas, menyimpan NIK terenkripsi, toggle penyamaran, ekspor, dan hapus dokumen', async () => {
    await useSecurityStore.getState().initializeSecurityAndVault();
    expect(useSecurityStore.getState().isSecurityHydrated).toBe(true);
    expect(useSecurityStore.getState().vaultDocuments.length).toBeGreaterThan(
      0
    );

    // Uji error validasi tersimpan di securityError
    await expect(
      useSecurityStore.getState().saveCitizenCredential({
        fullName: 'Al',
        nik: '123',
        phone: '0812',
      })
    ).rejects.toThrow();
    expect(useSecurityStore.getState().securityError).not.toBeNull();

    // Simpan kredensial valid
    const saved = await useSecurityStore.getState().saveCitizenCredential({
      fullName: 'Ahmad Fauzan',
      nik: '3573011508990004',
      phone: '081234567890',
    });
    expect(saved.authToken).toMatch(/^cvr_/);
    expect(useSecurityStore.getState().maskedNik).toBe('3573********0004');
    expect(useSecurityStore.getState().isNikRevealed).toBe(false);
    expect(useSecurityStore.getState().securityError).toBeNull();

    // Toggle tampil/samarkan NIK
    useSecurityStore.getState().toggleRevealNik();
    expect(useSecurityStore.getState().isNikRevealed).toBe(true);

    // Ekspor laporan ke Scoped Vault dan hapus kembali
    const exported = await useSecurityStore
      .getState()
      .exportReportToScopedVault(INITIAL_DUMMY_REPORTS[0]);
    expect(
      useSecurityStore
        .getState()
        .vaultDocuments.some((d) => d.uri === exported.uri)
    ).toBe(true);

    await useSecurityStore.getState().deleteVaultDocumentByUri(exported.uri);
    expect(
      useSecurityStore
        .getState()
        .vaultDocuments.some((d) => d.uri === exported.uri)
    ).toBe(false);

    // Bersihkan kredensial
    await useSecurityStore.getState().clearCitizenCredential();
    expect(useSecurityStore.getState().credential).toBeNull();
    expect(useSecurityStore.getState().maskedNik).toBe('Anonim Terlindungi');
  });
});
