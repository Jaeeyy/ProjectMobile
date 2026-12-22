import React, { memo, useCallback, useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Image,
  LayoutChangeEvent,
  Linking,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import ViewShot, { ViewShotRef } from 'react-native-view-shot';
import { Ionicons } from '@expo/vector-icons';
import {
  Coordinates,
  PhotoWatermarkMeta,
  ReportCategory,
  REPORT_CATEGORIES,
} from '@/types/report';
import { DEFAULT_CITY_CENTER } from '@/data/dummyReports';
import {
  buildPhotoWatermarkMeta,
  capturePhotoWithCamera,
  createSimulatedFieldPhotoDataUri,
  pickPhotoFromLibrary,
  requestCameraJustInTime,
  requestMediaLibraryJustInTime,
} from '@/services/photoWatermarkService';
import { normalizeNativeFileUri } from '@/services/vaultService';

export interface WatermarkedPhotoCaptureProps {
  coords: Coordinates | null;
  category: ReportCategory;
  reporterMaskedNik: string;
  photoUri: string | null;
  watermark: PhotoWatermarkMeta | null;
  onPhotoCaptured: (uri: string, watermark: PhotoWatermarkMeta) => void;
  onClearPhoto: () => void;
}

/**
 * Topik B SDG 11 & Milestone 2 Deliverable 3:
 * Pengambilan Foto Laporan dengan Watermark Koordinat & Waktu + Izin Runtime Just-In-Time.
 */
function WatermarkedPhotoCaptureComponent({
  coords,
  category,
  reporterMaskedNik,
  photoUri,
  watermark,
  onPhotoCaptured,
  onClearPhoto,
}: WatermarkedPhotoCaptureProps) {
  const viewShotRef = useRef<ViewShotRef | null>(null);
  const mountedRef = useRef<boolean>(true);
  const captureGenRef = useRef<number>(0);
  const rafIdRef = useRef<number | null>(null);
  const viewShotLayoutReadyRef = useRef<boolean>(false);
  const loadedImageUriRef = useRef<string | null>(null);
  const failedImageUriRef = useRef<string | null>(null);
  const lastBakedKeyRef = useRef<string | null>(null);

  const [isCapturing, setIsCapturing] = useState<boolean>(false);
  const [permissionNotice, setPermissionNotice] = useState<{
    message: string;
    canAskAgain: boolean;
  } | null>(null);

  // Gunakan selalu URI asli di dalam ViewShot agar watermark tidak pernah terbakar dua kali
  const sourceDisplayUri = watermark?.originalUri ?? photoUri;
  const isSimulatedBanner = Boolean(
    sourceDisplayUri?.startsWith('data:image/svg+xml')
  );

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      captureGenRef.current += 1;
      if (rafIdRef.current !== null) {
        cancelAnimationFrame(rafIdRef.current);
        rafIdRef.current = null;
      }
    };
  }, []);

  const triggerNativeRasterize = useCallback(
    (originUri: string, activeMeta: PhotoWatermarkMeta, activeCategory: ReportCategory) => {
      if (Platform.OS === 'web' || !viewShotLayoutReadyRef.current) return;

      const bakeKey = `${originUri}|${activeCategory}|${activeMeta.latitude}|${activeMeta.longitude}|${
        activeMeta.accuracyMeters ?? 'na'
      }|${activeMeta.capturedAtDisplay}|${activeMeta.reporterMaskedNik}`;
      if (lastBakedKeyRef.current === bakeKey) {
        return;
      }
      lastBakedKeyRef.current = bakeKey;

      captureGenRef.current += 1;
      const expectedGen = captureGenRef.current;
      if (rafIdRef.current !== null) {
        cancelAnimationFrame(rafIdRef.current);
      }

      rafIdRef.current = requestAnimationFrame(() => {
        rafIdRef.current = null;
        if (
          !mountedRef.current ||
          !viewShotLayoutReadyRef.current ||
          expectedGen !== captureGenRef.current
        ) {
          return;
        }
        const shotNode = viewShotRef.current;
        if (!shotNode || typeof shotNode.capture !== 'function') {
          if (lastBakedKeyRef.current === bakeKey) {
            lastBakedKeyRef.current = null;
          }
          return;
        }

        void shotNode
          .capture()
          .then((capturedUri) => {
            if (
              !capturedUri ||
              !mountedRef.current ||
              expectedGen !== captureGenRef.current
            ) {
              return;
            }
            const normalizedUri = normalizeNativeFileUri(capturedUri);
            onPhotoCaptured(normalizedUri, {
              ...activeMeta,
              watermarkedUri: normalizedUri,
              originalUri: originUri,
            });
          })
          .catch(() => {
            // Jika snapshot gagal (mis. transisi layout/GPU surface), izinkan percobaan ulang dan pertahankan rawUri + metadata JSON
            if (lastBakedKeyRef.current === bakeKey) {
              lastBakedKeyRef.current = null;
            }
          });
      });
    },
    [onPhotoCaptured]
  );

  const attachNewRawPhoto = useCallback(
    (rawInputUri: string) => {
      const normalizedRaw = rawInputUri.startsWith('data:')
        ? rawInputUri
        : normalizeNativeFileUri(rawInputUri);

      captureGenRef.current += 1;
      loadedImageUriRef.current = null;
      failedImageUriRef.current = null;
      lastBakedKeyRef.current = null;

      const initialMeta = buildPhotoWatermarkMeta({
        coords,
        reporterMaskedNik,
        watermarkedUri: normalizedRaw,
        originalUri: normalizedRaw,
      });

      onPhotoCaptured(normalizedRaw, initialMeta);
    },
    [coords, onPhotoCaptured, reporterMaskedNik]
  );

  const handleViewShotLayout = useCallback(
    (event: LayoutChangeEvent) => {
      const { width, height } = event.nativeEvent.layout;
      const hasNonZeroLayout = width > 0 && height > 0;
      viewShotLayoutReadyRef.current = hasNonZeroLayout;

      if (!hasNonZeroLayout || !sourceDisplayUri || !watermark) {
        return;
      }

      if (isSimulatedBanner || loadedImageUriRef.current === sourceDisplayUri) {
        triggerNativeRasterize(sourceDisplayUri, watermark, category);
      }
    },
    [category, isSimulatedBanner, sourceDisplayUri, triggerNativeRasterize, watermark]
  );

  const handleImageError = useCallback(() => {
    if (!sourceDisplayUri) return;
    failedImageUriRef.current = sourceDisplayUri;
    if (loadedImageUriRef.current === sourceDisplayUri) {
      loadedImageUriRef.current = null;
    }
  }, [sourceDisplayUri]);

  const handleImageLoadEnd = useCallback(() => {
    if (
      !sourceDisplayUri ||
      !watermark ||
      failedImageUriRef.current === sourceDisplayUri
    ) {
      return;
    }
    loadedImageUriRef.current = sourceDisplayUri;
    if (viewShotLayoutReadyRef.current) {
      triggerNativeRasterize(sourceDisplayUri, watermark, category);
    }
  }, [category, sourceDisplayUri, triggerNativeRasterize, watermark]);

  // Sinkronkan ulang metadata & bakar ulang watermark jika kategori / koordinat GPS berubah setelah foto dipilih
  useEffect(() => {
    if (!sourceDisplayUri || !watermark || !photoUri) {
      viewShotLayoutReadyRef.current = false;
      loadedImageUriRef.current = null;
      failedImageUriRef.current = null;
      lastBakedKeyRef.current = null;
      return;
    }

    const effectiveCoords = coords ?? DEFAULT_CITY_CENTER;
    const nextLat = Number(effectiveCoords.latitude.toFixed(6));
    const nextLon = Number(effectiveCoords.longitude.toFixed(6));
    const nextAcc =
      effectiveCoords.accuracy !== undefined && effectiveCoords.accuracy !== null
        ? Math.round(effectiveCoords.accuracy)
        : null;

    const metaChanged =
      watermark.latitude !== nextLat ||
      watermark.longitude !== nextLon ||
      watermark.accuracyMeters !== nextAcc ||
      watermark.reporterMaskedNik !== reporterMaskedNik;

    const effectiveMeta: PhotoWatermarkMeta = metaChanged
      ? {
          ...watermark,
          latitude: nextLat,
          longitude: nextLon,
          accuracyMeters: nextAcc,
          reporterMaskedNik,
          originalUri: sourceDisplayUri,
        }
      : watermark;

    if (metaChanged) {
      onPhotoCaptured(photoUri, effectiveMeta);
      return;
    }

    if (
      viewShotLayoutReadyRef.current &&
      (isSimulatedBanner || loadedImageUriRef.current === sourceDisplayUri)
    ) {
      triggerNativeRasterize(sourceDisplayUri, effectiveMeta, category);
    }
  }, [
    category,
    coords,
    isSimulatedBanner,
    onPhotoCaptured,
    photoUri,
    reporterMaskedNik,
    sourceDisplayUri,
    triggerNativeRasterize,
    watermark,
  ]);

  const handleCameraCapture = useCallback(async () => {
    setPermissionNotice(null);
    setIsCapturing(true);
    try {
      const perm = await requestCameraJustInTime();
      if (!perm.granted) {
        if (mountedRef.current) {
          setPermissionNotice({
            message: perm.errorMessage ?? 'Izin kamera belum diaktifkan.',
            canAskAgain: perm.canAskAgain,
          });
        }
        return;
      }

      const captured = await capturePhotoWithCamera();
      if (captured && mountedRef.current) {
        attachNewRawPhoto(captured.uri);
      }
    } catch {
      if (mountedRef.current) {
        setPermissionNotice({
          message:
            'Kamera tidak dapat dijalankan pada emulator ini. Gunakan tombol Galeri atau Bukti Simulasi.',
          canAskAgain: true,
        });
      }
    } finally {
      if (mountedRef.current) {
        setIsCapturing(false);
      }
    }
  }, [attachNewRawPhoto]);

  const handleGalleryPick = useCallback(async () => {
    setPermissionNotice(null);
    setIsCapturing(true);
    try {
      const perm = await requestMediaLibraryJustInTime();
      if (!perm.granted) {
        if (mountedRef.current) {
          setPermissionNotice({
            message: perm.errorMessage ?? 'Izin galeri belum diaktifkan.',
            canAskAgain: perm.canAskAgain,
          });
        }
        return;
      }

      const picked = await pickPhotoFromLibrary();
      if (picked && mountedRef.current) {
        attachNewRawPhoto(picked.uri);
      }
    } catch {
      if (mountedRef.current) {
        setPermissionNotice({
          message: 'Gagal memuat foto dari galeri perangkat.',
          canAskAgain: true,
        });
      }
    } finally {
      if (mountedRef.current) {
        setIsCapturing(false);
      }
    }
  }, [attachNewRawPhoto]);

  const handleSimulatedPhoto = useCallback(() => {
    setPermissionNotice(null);
    const dataUri = createSimulatedFieldPhotoDataUri(category);
    attachNewRawPhoto(dataUri);
  }, [attachNewRawPhoto, category]);

  const handleClearAttachment = useCallback(() => {
    captureGenRef.current += 1;
    viewShotLayoutReadyRef.current = false;
    loadedImageUriRef.current = null;
    failedImageUriRef.current = null;
    lastBakedKeyRef.current = null;
    if (rafIdRef.current !== null) {
      cancelAnimationFrame(rafIdRef.current);
      rafIdRef.current = null;
    }
    onClearPhoto();
  }, [onClearPhoto]);

  const categoryMeta = REPORT_CATEGORIES[category];

  return (
    <View style={styles.container}>
      <View style={styles.headerRow}>
        <Text style={styles.label}>
          Foto Bukti Lapangan + Watermark Koordinat & Waktu
        </Text>
        {isCapturing && <ActivityIndicator size="small" color="#0F3D3E" />}
      </View>

      {/* Tombol Aksi Just-In-Time Runtime Permissions */}
      <View style={styles.buttonRow}>
        <Pressable
          onPress={handleCameraCapture}
          style={styles.primaryAction}
          disabled={isCapturing}
          accessibilityRole="button"
          accessibilityLabel="Ambil foto dengan kamera"
        >
          <Ionicons name="camera" size={16} color="#FFFFFF" />
          <Text style={styles.primaryActionText}>Kamera</Text>
        </Pressable>

        <Pressable
          onPress={handleGalleryPick}
          style={styles.secondaryAction}
          disabled={isCapturing}
          accessibilityRole="button"
          accessibilityLabel="Pilih foto dari galeri"
        >
          <Ionicons name="images-outline" size={16} color="#0F3D3E" />
          <Text style={styles.secondaryActionText}>Galeri</Text>
        </Pressable>

        <Pressable
          onPress={handleSimulatedPhoto}
          style={styles.secondaryAction}
          disabled={isCapturing}
          accessibilityRole="button"
          accessibilityLabel="Gunakan bukti visual simulasi ber-watermark"
        >
          <Ionicons name="sparkles-outline" size={15} color="#0F3D3E" />
          <Text style={styles.secondaryActionText}>Simulasi</Text>
        </Pressable>
      </View>

      {/* Pesan Izin Runtime Just-In-Time jika ditolak */}
      {permissionNotice && (
        <View style={styles.permissionBox}>
          <Text style={styles.permissionText}>{permissionNotice.message}</Text>
          {!permissionNotice.canAskAgain && (
            <Pressable
              onPress={() => void Linking.openSettings()}
              style={styles.settingsLink}
            >
              <Text style={styles.settingsLinkText}>Buka Pengaturan Izin</Text>
            </Pressable>
          )}
        </View>
      )}

      {/* Pratinjau Foto dengan Overlay Watermark Koordinat, Waktu & Identitas Tersamar */}
      {sourceDisplayUri && watermark && (
        <View style={styles.previewContainer}>
          <ViewShot
            ref={viewShotRef}
            onLayout={handleViewShotLayout}
            options={{ format: 'jpg', quality: 0.85, result: 'tmpfile' }}
            style={styles.viewShotBox}
          >
            {isSimulatedBanner ? (
              <View
                style={[
                  styles.simulatedBannerPreview,
                  { backgroundColor: categoryMeta.color },
                ]}
              >
                <Ionicons
                  name={categoryMeta.iconName}
                  size={38}
                  color="#FFFFFF"
                />
                <Text style={styles.simulatedBannerTitle}>
                  DOKUMENTASI LAPANGAN · {categoryMeta.label.toUpperCase()}
                </Text>
                <Text style={styles.simulatedBannerSub}>
                  Bukti Visual Simulasi untuk Pengujian Scoped Storage Vault
                </Text>
              </View>
            ) : (
              <Image
                key={sourceDisplayUri}
                source={{ uri: sourceDisplayUri }}
                style={styles.photoImage}
                resizeMode="cover"
                onError={handleImageError}
                onLoadEnd={handleImageLoadEnd}
              />
            )}

            {/* Overlay Watermark Forensik SDG 11 */}
            <View style={styles.watermarkOverlay}>
              <View style={styles.wmTopRow}>
                <Text style={styles.wmBrand}>
                  CIVICREPORT · SDG 11 VERIFIED
                </Text>
                <Text style={styles.wmCategory}>
                  {categoryMeta.label.toUpperCase()}
                </Text>
              </View>
              <Text style={styles.wmLine}>
                GPS: {watermark.latitude.toFixed(6)},{' '}
                {watermark.longitude.toFixed(6)}
                {watermark.accuracyMeters !== null
                  ? ` (±${watermark.accuracyMeters}m)`
                  : ''}
              </Text>
              <Text style={styles.wmLine}>
                WAKTU: {watermark.capturedAtDisplay} · ID:{' '}
                {watermark.reporterMaskedNik}
              </Text>
            </View>
          </ViewShot>

          <Pressable onPress={handleClearAttachment} style={styles.removePhotoBtn}>
            <Ionicons name="trash-outline" size={14} color="#B91C1C" />
            <Text style={styles.removePhotoText}>Hapus Lampiran Foto</Text>
          </Pressable>
        </View>
      )}
    </View>
  );
}

export const WatermarkedPhotoCapture = memo(WatermarkedPhotoCaptureComponent);

const styles = StyleSheet.create({
  container: {
    gap: 8,
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  label: {
    fontSize: 12.5,
    fontWeight: '700',
    color: '#1E293B',
  },
  buttonRow: {
    flexDirection: 'row',
    gap: 8,
  },
  primaryAction: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    backgroundColor: '#0F3D3E',
    paddingVertical: 10,
    borderRadius: 11,
  },
  primaryActionText: {
    color: '#FFFFFF',
    fontSize: 12,
    fontWeight: '700',
  },
  secondaryAction: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 5,
    backgroundColor: '#E6F4F1',
    paddingVertical: 10,
    borderRadius: 11,
    borderWidth: 1,
    borderColor: '#99F6E4',
  },
  secondaryActionText: {
    color: '#0F3D3E',
    fontSize: 12,
    fontWeight: '700',
  },
  permissionBox: {
    backgroundColor: '#FEF2F2',
    borderRadius: 10,
    padding: 10,
    borderWidth: 1,
    borderColor: '#FECACA',
    gap: 6,
  },
  permissionText: {
    fontSize: 11.5,
    color: '#991B1B',
  },
  settingsLink: {
    alignSelf: 'flex-start',
    backgroundColor: '#991B1B',
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 8,
  },
  settingsLinkText: {
    color: '#FFFFFF',
    fontSize: 11,
    fontWeight: '700',
  },
  previewContainer: {
    gap: 6,
  },
  viewShotBox: {
    height: 196,
    borderRadius: 13,
    overflow: 'hidden',
    backgroundColor: '#0F172A',
    justifyContent: 'flex-end',
  },
  photoImage: {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    width: '100%',
    height: '100%',
  },
  simulatedBannerPreview: {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 18,
    paddingBottom: 56,
    gap: 6,
  },
  simulatedBannerTitle: {
    color: '#FFFFFF',
    fontSize: 13,
    fontWeight: '800',
    textAlign: 'center',
  },
  simulatedBannerSub: {
    color: 'rgba(255,255,255,0.85)',
    fontSize: 11,
    textAlign: 'center',
  },
  watermarkOverlay: {
    backgroundColor: 'rgba(15, 23, 42, 0.82)',
    paddingHorizontal: 10,
    paddingVertical: 7,
    gap: 2,
  },
  wmTopRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  wmBrand: {
    color: '#38BDF8',
    fontSize: 10,
    fontWeight: '800',
    letterSpacing: 0.4,
  },
  wmCategory: {
    color: '#FCD34D',
    fontSize: 10,
    fontWeight: '800',
  },
  wmLine: {
    color: '#F8FAFC',
    fontSize: 10.5,
    fontFamily: Platform.OS === 'ios' ? 'Menlo' : 'monospace',
  },
  removePhotoBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-end',
    gap: 4,
    paddingVertical: 4,
  },
  removePhotoText: {
    fontSize: 11.5,
    fontWeight: '700',
    color: '#B91C1C',
  },
});
