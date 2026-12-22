import React, { useCallback, useMemo, useState } from 'react';
import {
  Image,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
} from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { REPORT_CATEGORIES } from '@/types/report';
import { DISASTER_HAZARD_ZONES } from '@/data/dummyReports';
import {
  calculateHaversineDistanceKm,
  formatDistance,
} from '@/utils/haversine';
import { evaluateHazardGeofences } from '@/utils/geofencing';
import { ReportStoreState, useReportStore } from '@/store/useReportStore';
import { useLocationStore } from '@/store/useLocationStore';
import { useSecurityStore } from '@/store/useSecurityStore';

export function ReportDetailScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const insets = useSafeAreaInsets();
  const { width, height } = useWindowDimensions();
  const isWide = width > height || width >= 700;

  // Precision Selector (Zustand UDF): hanya berlangganan laporan dengan ID terkait
  const selectReportById = useCallback(
    (s: ReportStoreState) => s.reports.find((item) => item.id === id) ?? null,
    [id]
  );
  const report = useReportStore(selectReportById);
  const upvoteReport = useReportStore((s) => s.upvoteReport);
  const userCoords = useLocationStore((s) => s.coords);
  const exportReportToScopedVault = useSecurityStore(
    (s) => s.exportReportToScopedVault
  );

  const [exportFeedback, setExportFeedback] = useState<string | null>(null);

  const handleBack = useCallback(() => {
    router.back();
  }, []);

  const handleUpvote = useCallback(() => {
    if (!report) return;
    void upvoteReport(report.id);
  }, [report, upvoteReport]);

  const distanceText = useMemo(() => {
    if (!report || !userCoords) return 'Lokasi GPS belum aktif';
    try {
      const km = calculateHaversineDistanceKm(userCoords, report.coordinates);
      return formatDistance(km);
    } catch {
      return 'Koordinat tidak valid';
    }
  }, [report, userCoords]);

  const overlappingHazards = useMemo(() => {
    if (!report) return [];
    return evaluateHazardGeofences(report.coordinates, DISASTER_HAZARD_ZONES);
  }, [report]);

  const handleExportVault = useCallback(async () => {
    if (!report) return;
    const saved = await exportReportToScopedVault(report);
    setExportFeedback(`Tersimpan di Scoped Vault: ${saved.fileName}`);
  }, [exportReportToScopedVault, report]);

  if (!report) {
    return (
      <View style={styles.notFoundBox}>
        <Ionicons name="alert-circle-outline" size={38} color="#94A3B8" />
        <Text style={styles.notFoundText}>Laporan tidak ditemukan.</Text>
        <Pressable
          onPress={handleBack}
          style={styles.backBtn}
          accessibilityRole="button"
          accessibilityLabel="Kembali ke halaman sebelumnya"
        >
          <Text style={styles.backBtnText}>Kembali</Text>
        </Pressable>
      </View>
    );
  }

  const meta = REPORT_CATEGORIES[report.category];

  return (
    <ScrollView
      style={styles.root}
      contentContainerStyle={[
        styles.content,
        { paddingBottom: Math.max(36, insets.bottom + 20) },
        isWide && styles.contentWide,
      ]}
      showsVerticalScrollIndicator={false}
    >
      {/* Header Kategori & Jarak */}
      <View style={[styles.heroCard, { borderLeftColor: meta.color }]}>
        <View style={styles.heroTopRow}>
          <View style={[styles.catBadge, { backgroundColor: meta.softBg }]}>
            <Ionicons name={meta.iconName} size={15} color={meta.color} />
            <Text style={[styles.catBadgeText, { color: meta.color }]}>
              {meta.label}
            </Text>
          </View>

          <View style={styles.distanceChip}>
            <Ionicons name="navigate" size={13} color="#0F3D3E" />
            <Text style={styles.distanceChipText}>{distanceText}</Text>
          </View>
        </View>

        <Text style={styles.title}>{report.title}</Text>
        <Text style={styles.description}>{report.description}</Text>

        <View style={styles.metaGrid}>
          <View style={styles.metaItem}>
            <Text style={styles.metaKey}>Status Penanganan</Text>
            <Text style={styles.metaVal}>{report.status.toUpperCase()}</Text>
          </View>
          <View style={styles.metaItem}>
            <Text style={styles.metaKey}>Tingkat Urgensi</Text>
            <Text style={styles.metaVal}>{report.severity.toUpperCase()}</Text>
          </View>
          <View style={styles.metaItem}>
            <Text style={styles.metaKey}>Sinkronisasi</Text>
            <Text style={styles.metaVal}>
              {report.syncStatus === 'pending_sync'
                ? 'Vault Offline'
                : 'Tersinkron'}
            </Text>
          </View>
        </View>
      </View>

      {/* Geofencing Konteks Risiko Bencana pada Titik Laporan */}
      {overlappingHazards.length > 0 && (
        <View style={styles.hazardContextCard}>
          <Ionicons name="warning" size={18} color="#B91C1C" />
          <View style={{ flex: 1 }}>
            <Text style={styles.hazardContextTitle}>
              Berada di Area Geofence: {overlappingHazards[0].zone.name}
            </Text>
            <Text style={styles.hazardContextDesc}>
              {overlappingHazards[0].zone.advisory}
            </Text>
          </View>
        </View>
      )}

      {/* Foto Bukti & Metadata Watermark Forensik */}
      {report.photoUri && (
        <View style={styles.sectionCard}>
          <Text style={styles.sectionTitle}>
            Bukti Foto & Watermark Koordinat
          </Text>
          {report.photoUri.startsWith('data:image/svg+xml') ? (
            <View
              style={[
                styles.simPhotoBox,
                { backgroundColor: meta.color },
              ]}
            >
              <Ionicons name={meta.iconName} size={36} color="#FFFFFF" />
              <Text style={styles.simPhotoTitle}>
                BUKTI VISUAL TERVERIFIKASI · {meta.label.toUpperCase()}
              </Text>
            </View>
          ) : (
            <Image
              source={{ uri: report.photoUri }}
              style={styles.photo}
              resizeMode="cover"
            />
          )}

          {report.watermark && (
            <View style={styles.watermarkMetaBox}>
              <Text style={styles.wmMetaLine}>
                Koordinat Watermark: {report.watermark.latitude.toFixed(6)},{' '}
                {report.watermark.longitude.toFixed(6)}
              </Text>
              <Text style={styles.wmMetaLine}>
                Cap Waktu: {report.watermark.capturedAtDisplay}
              </Text>
              <Text style={styles.wmMetaLine}>
                ID Pelapor Tersamar: {report.watermark.reporterMaskedNik}
              </Text>
            </View>
          )}
        </View>
      )}

      {/* Lokasi & Informasi Pelapor */}
      <View style={styles.sectionCard}>
        <Text style={styles.sectionTitle}>Rincian Spasial & Pelapor</Text>
        <Text style={styles.detailRow}>Alamat: {report.address}</Text>
        <Text style={styles.detailRow}>
          Koordinat: {report.coordinates.latitude.toFixed(6)},{' '}
          {report.coordinates.longitude.toFixed(6)}
        </Text>
        <Text style={styles.detailRow}>
          Pelapor: {report.reporterName}{' '}
          {report.reporterMaskedNik ? `(${report.reporterMaskedNik})` : ''}
        </Text>
        <Text style={styles.detailRow}>
          Dilaporkan: {new Date(report.createdAt).toLocaleString('id-ID')}
        </Text>
      </View>

      {exportFeedback && (
        <View style={styles.feedbackBanner}>
          <Ionicons name="checkmark-circle" size={16} color="#15803D" />
          <Text style={styles.feedbackText}>{exportFeedback}</Text>
        </View>
      )}

      {/* Aksi Dukungan & Ekspor ke Scoped Storage Document Vault */}
      <View style={styles.actionsRow}>
        <Pressable
          onPress={handleUpvote}
          style={styles.upvoteBtn}
          accessibilityRole="button"
          accessibilityLabel={`Dukung laporan ini, ${report.upvotes} dukungan`}
        >
          <Ionicons name="arrow-up-circle" size={18} color="#0F3D3E" />
          <Text style={styles.upvoteBtnText}>
            Dukung ({report.upvotes})
          </Text>
        </Pressable>

        <Pressable
          onPress={() => void handleExportVault()}
          style={styles.vaultBtn}
          accessibilityRole="button"
          accessibilityLabel="Simpan laporan ke Document Vault"
        >
          <Ionicons name="archive-outline" size={17} color="#FFFFFF" />
          <Text style={styles.vaultBtnText}>Simpan ke Document Vault</Text>
        </Pressable>
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: '#F1F5F9',
  },
  content: {
    padding: 14,
    paddingBottom: 36,
    gap: 12,
  },
  contentWide: {
    maxWidth: 740,
    width: '100%',
    alignSelf: 'center',
  },
  notFoundBox: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 10,
    backgroundColor: '#F1F5F9',
  },
  notFoundText: {
    fontSize: 14,
    color: '#475569',
    fontWeight: '600',
  },
  backBtn: {
    backgroundColor: '#0F3D3E',
    paddingHorizontal: 16,
    paddingVertical: 9,
    borderRadius: 10,
  },
  backBtnText: {
    color: '#FFFFFF',
    fontWeight: '700',
  },
  heroCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 15,
    padding: 14,
    borderLeftWidth: 5,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    gap: 9,
  },
  heroTopRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  catBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 10,
  },
  catBadgeText: {
    fontSize: 12,
    fontWeight: '800',
  },
  distanceChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: '#E6F4F1',
    paddingHorizontal: 9,
    paddingVertical: 5,
    borderRadius: 10,
  },
  distanceChipText: {
    fontSize: 12,
    fontWeight: '800',
    color: '#0F3D3E',
  },
  title: {
    fontSize: 17,
    fontWeight: '800',
    color: '#0F172A',
    lineHeight: 23,
  },
  description: {
    fontSize: 13,
    color: '#334155',
    lineHeight: 19,
  },
  metaGrid: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    borderTopWidth: 1,
    borderTopColor: '#F1F5F9',
    paddingTop: 10,
    marginTop: 2,
  },
  metaItem: {
    gap: 2,
  },
  metaKey: {
    fontSize: 10.5,
    color: '#64748B',
  },
  metaVal: {
    fontSize: 12,
    fontWeight: '800',
    color: '#0F172A',
  },
  hazardContextCard: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 9,
    backgroundColor: '#FEF2F2',
    borderRadius: 13,
    padding: 12,
    borderWidth: 1,
    borderColor: '#FCA5A5',
  },
  hazardContextTitle: {
    fontSize: 12,
    fontWeight: '800',
    color: '#991B1B',
  },
  hazardContextDesc: {
    fontSize: 11.5,
    color: '#7F1D1D',
    marginTop: 2,
  },
  sectionCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 15,
    padding: 13,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    gap: 8,
  },
  sectionTitle: {
    fontSize: 13.5,
    fontWeight: '800',
    color: '#0F172A',
  },
  photo: {
    width: '100%',
    height: 210,
    borderRadius: 11,
    backgroundColor: '#0F172A',
  },
  simPhotoBox: {
    height: 150,
    borderRadius: 11,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    padding: 16,
  },
  simPhotoTitle: {
    color: '#FFFFFF',
    fontSize: 12.5,
    fontWeight: '800',
    textAlign: 'center',
  },
  watermarkMetaBox: {
    backgroundColor: '#0F172A',
    borderRadius: 10,
    padding: 10,
    gap: 3,
  },
  wmMetaLine: {
    color: '#E2E8F0',
    fontSize: 11,
  },
  detailRow: {
    fontSize: 12.5,
    color: '#334155',
    lineHeight: 18,
  },
  feedbackBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: '#DCFCE7',
    padding: 10,
    borderRadius: 10,
  },
  feedbackText: {
    fontSize: 12,
    fontWeight: '700',
    color: '#15803D',
  },
  actionsRow: {
    flexDirection: 'row',
    gap: 10,
  },
  upvoteBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    backgroundColor: '#E6F4F1',
    paddingHorizontal: 16,
    paddingVertical: 13,
    borderRadius: 13,
  },
  upvoteBtnText: {
    fontSize: 13,
    fontWeight: '800',
    color: '#0F3D3E',
  },
  vaultBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 7,
    backgroundColor: '#0F3D3E',
    paddingVertical: 13,
    borderRadius: 13,
  },
  vaultBtnText: {
    fontSize: 13,
    fontWeight: '800',
    color: '#FFFFFF',
  },
});
