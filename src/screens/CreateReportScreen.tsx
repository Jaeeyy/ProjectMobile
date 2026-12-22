import React, { useCallback, useMemo, useRef, useState } from 'react';
import {
  Alert,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  useWindowDimensions,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { router } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import {
  CATEGORY_LIST,
  Coordinates,
  PhotoWatermarkMeta,
  ReportCategory,
  ReportSeverity,
  REPORT_CATEGORIES,
} from '@/types/report';
import { DEFAULT_CITY_CENTER } from '@/data/dummyReports';
import {
  DUPLICATE_RADIUS_METERS,
  findNearbyDuplicateReports,
} from '@/utils/duplicateDetection';
import { useLocationStore } from '@/store/useLocationStore';
import { useReportStore } from '@/store/useReportStore';
import { useSecurityStore } from '@/store/useSecurityStore';
import { useNetworkStore } from '@/store/useNetworkStore';
import {
  getInitialBalancedPosition,
  requestForegroundLocationPermission,
} from '@/services/locationService';
import { WatermarkedPhotoCapture } from '@/components/WatermarkedPhotoCapture';

const SEVERITY_OPTIONS: {
  label: string;
  value: ReportSeverity;
  color: string;
}[] = [
  { label: 'Rendah', value: 'rendah', color: '#15803D' },
  { label: 'Sedang', value: 'sedang', color: '#B45309' },
  { label: 'Tinggi', value: 'tinggi', color: '#C2410C' },
  { label: 'Kritis', value: 'kritis', color: '#B91C1C' },
];

export function CreateReportScreen() {
  const insets = useSafeAreaInsets();
  const { width, height } = useWindowDimensions();
  const isWide = width > height || width >= 700;

  const userCoords = useLocationStore((s) => s.coords);
  const setLocation = useLocationStore((s) => s.setLocation);
  const activateSimulatedCityCenter = useLocationStore(
    (s) => s.activateSimulatedCityCenter
  );

  const reports = useReportStore((s) => s.reports);
  const addReport = useReportStore((s) => s.addReport);

  const credential = useSecurityStore((s) => s.credential);
  const maskedNik = useSecurityStore((s) => s.maskedNik);
  const refreshVaultInventory = useSecurityStore((s) => s.refreshVaultInventory);

  const isEffectiveOnline = useNetworkStore((s) => s.isEffectiveOnline);

  const [category, setCategory] = useState<ReportCategory>('jalan_rusak');
  const [severity, setSeverity] = useState<ReportSeverity>('tinggi');
  const [title, setTitle] = useState<string>('');
  const [description, setDescription] = useState<string>('');
  const [address, setAddress] = useState<string>('');
  const [customReporterName, setCustomReporterName] = useState<string | null>(
    null
  );
  const [customCoords, setCustomCoords] = useState<Coordinates | null>(null);
  const [photoUri, setPhotoUri] = useState<string | null>(null);
  const [watermark, setWatermark] = useState<PhotoWatermarkMeta | null>(null);
  const [formError, setFormError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState<boolean>(false);
  const submittingRef = useRef<boolean>(false);
  const [confirmedDuplicateSignature, setConfirmedDuplicateSignature] =
    useState<string | null>(null);

  const reporterName = customReporterName ?? credential?.fullName ?? '';
  const reportCoords: Coordinates =
    customCoords ?? userCoords ?? DEFAULT_CITY_CENTER;
  const currentLocationCategorySignature = `${category}:${reportCoords.latitude.toFixed(
    6
  )}:${reportCoords.longitude.toFixed(6)}`;
  const duplicateConfirmed =
    confirmedDuplicateSignature === currentLocationCategorySignature;

  // Presentasi Week 9 Slide 6: Deteksi laporan sejenis dalam radius <= 50 m
  const nearbyDuplicates = useMemo(
    () =>
      findNearbyDuplicateReports(
        reports,
        reportCoords,
        category,
        DUPLICATE_RADIUS_METERS
      ),
    [category, reportCoords, reports]
  );

  const handleSelectCategory = useCallback((nextCat: ReportCategory) => {
    setCategory(nextCat);
    setSeverity(REPORT_CATEGORIES[nextCat].defaultSeverity);
  }, []);

  const handleRefreshGps = useCallback(async () => {
    setFormError(null);
    const perm = await requestForegroundLocationPermission();
    if (!perm.granted) {
      setFormError(
        perm.errorMessage ??
          'Izin lokasi ditolak. Menggunakan koordinat pusat kota.'
      );
      return;
    }
    try {
      const latest = await getInitialBalancedPosition();
      setLocation(latest, false);
      setCustomCoords(latest);
    } catch (err) {
      setFormError(
        err instanceof Error ? err.message : 'Gagal mengambil titik GPS.'
      );
    }
  }, [setLocation]);

  const handleSetNearbyNewPoint = useCallback(() => {
    activateSimulatedCityCenter();
    setCustomCoords({
      ...DEFAULT_CITY_CENTER,
      latitude: DEFAULT_CITY_CENTER.latitude + 0.0032,
      longitude: DEFAULT_CITY_CENTER.longitude - 0.0028,
    });
  }, [activateSimulatedCityCenter]);

  const handleSimulateDuplicateTestPoint = useCallback(() => {
    // Menempatkan koordinat ~18 meter dari laporan sejenis pertama untuk menguji deteksi duplikat 50 m
    const sameCategoryReport =
      reports.find((r) => r.category === category && r.status !== 'selesai') ??
      reports[0];
    if (sameCategoryReport) {
      setCategory(sameCategoryReport.category);
      setCustomCoords({
        latitude: Number(
          (sameCategoryReport.coordinates.latitude + 0.00012).toFixed(6)
        ),
        longitude: Number(
          (sameCategoryReport.coordinates.longitude + 0.0001).toFixed(6)
        ),
        accuracy: 8,
      });
    }
  }, [category, reports]);

  const handlePhotoCaptured = useCallback(
    (uri: string, wm: PhotoWatermarkMeta) => {
      setPhotoUri(uri);
      setWatermark(wm);
    },
    []
  );

  const handleClearPhoto = useCallback(() => {
    setPhotoUri(null);
    setWatermark(null);
  }, []);

  const executeSubmit = useCallback(async () => {
    if (submittingRef.current) {
      return;
    }
    submittingRef.current = true;
    setIsSubmitting(true);
    setFormError(null);
    try {
      const created = await addReport({
        title,
        description,
        category,
        severity,
        coordinates: reportCoords,
        address:
          address.trim() ||
          `Titik GPS (${reportCoords.latitude.toFixed(4)}, ${reportCoords.longitude.toFixed(4)})`,
        reporterName:
          reporterName.trim() || credential?.fullName || 'Warga Terverifikasi',
        reporterMaskedNik: maskedNik,
        photoUri: photoUri ?? undefined,
        watermark: watermark ?? undefined,
        isOnline: isEffectiveOnline,
      });

      await refreshVaultInventory();

      setTitle('');
      setDescription('');
      setAddress('');
      setCustomCoords(null);
      setPhotoUri(null);
      setWatermark(null);
      setConfirmedDuplicateSignature(null);

      const syncMessage =
        created.syncStatus === 'pending_sync'
          ? 'Perangkat sedang Offline. Laporan dan foto watermark telah diamankan di Scoped Storage Vault dan akan tersinkron otomatis saat kembali Online.'
          : 'Laporan berhasil dipublikasikan ke peta warga secara real-time.';

      if (Platform.OS === 'web') {
        router.replace('/(tabs)');
      } else {
        Alert.alert('Laporan Tersimpan', syncMessage, [
          {
            text: 'Lihat di Peta',
            onPress: () => router.replace('/(tabs)'),
          },
        ]);
      }
    } catch (err) {
      setFormError(
        err instanceof Error ? err.message : 'Gagal menyimpan laporan.'
      );
    } finally {
      submittingRef.current = false;
      setIsSubmitting(false);
    }
  }, [
    addReport,
    address,
    category,
    credential,
    description,
    isEffectiveOnline,
    maskedNik,
    photoUri,
    refreshVaultInventory,
    reportCoords,
    reporterName,
    severity,
    title,
    watermark,
  ]);

  const handleSubmitPress = useCallback(() => {
    if (title.trim().length < 5) {
      setFormError('Judul laporan minimal 5 karakter agar jelas bagi petugas.');
      return;
    }
    if (description.trim().length < 10) {
      setFormError('Deskripsi kondisi lapangan minimal 10 karakter.');
      return;
    }

    // Pencegahan Duplikat 50m (Presentasi Week 9 Slide 6)
    if (nearbyDuplicates.length > 0 && !duplicateConfirmed) {
      const closest = nearbyDuplicates[0];
      if (Platform.OS === 'web') {
        setConfirmedDuplicateSignature(currentLocationCategorySignature);
        setFormError(
          `Peringatan Duplikat: Terdapat "${closest.report.title}" berjarak ${closest.distanceMeters} m (≤ 50 m). Tekan Kirim sekali lagi jika tetap ingin melapor.`
        );
        return;
      }

      Alert.alert(
        'Peringatan Deteksi Duplikat (≤ 50 m)',
        `Sudah ada laporan "${closest.report.title}" dengan kategori serupa pada jarak ${closest.distanceMeters} m dari posisi ini.\n\nApakah Anda tetap ingin mengirim laporan baru?`,
        [
          { text: 'Batal & Cek Peta', style: 'cancel' },
          {
            text: 'Tetap Kirim',
            style: 'destructive',
            onPress: () => {
              setConfirmedDuplicateSignature(currentLocationCategorySignature);
              void executeSubmit();
            },
          },
        ]
      );
      return;
    }

    void executeSubmit();
  }, [
    currentLocationCategorySignature,
    description,
    duplicateConfirmed,
    executeSubmit,
    nearbyDuplicates,
    title,
  ]);

  return (
    <KeyboardAvoidingView
      style={[styles.root, { paddingTop: insets.top }]}
      behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
      keyboardVerticalOffset={Platform.OS === 'ios' ? 8 : 0}
    >
      <ScrollView
        contentContainerStyle={[
          styles.scrollContent,
          isWide && styles.scrollContentWide,
        ]}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
      >
        <View style={styles.headerBlock}>
          <Text style={styles.screenTitle}>Buat Laporan Warga</Text>
          <Text style={styles.screenSubtitle}>
            Dilengkapi deteksi duplikat 50 m, watermark koordinat & penyimpanan
            aman Offline-First.
          </Text>
        </View>

        {/* Indikator Mode Pengiriman */}
        <View
          style={[
            styles.modeBanner,
            !isEffectiveOnline && styles.modeBannerOffline,
          ]}
        >
          <Ionicons
            name={isEffectiveOnline ? 'cloud-done' : 'archive'}
            size={16}
            color={isEffectiveOnline ? '#0F3D3E' : '#B45309'}
          />
          <Text style={styles.modeBannerText}>
            {isEffectiveOnline
              ? 'Koneksi Online · Laporan langsung dipublikasikan & diarsipkan.'
              : 'Mode Offline Aktif · Laporan tetap dapat dikirim ke Antrean Scoped Vault.'}
          </Text>
        </View>

        {/* Pilihan 6 Kategori */}
        <View style={styles.sectionCard}>
          <Text style={styles.sectionLabel}>1. Pilih Kategori Masalah</Text>
          <View style={styles.categoryGrid}>
            {CATEGORY_LIST.map((cat) => {
              const selected = category === cat.id;
              return (
                <Pressable
                  key={cat.id}
                  onPress={() => handleSelectCategory(cat.id)}
                  style={[
                    styles.catOption,
                    selected && {
                      backgroundColor: cat.softBg,
                      borderColor: cat.color,
                      borderWidth: 2,
                    },
                  ]}
                  accessibilityRole="button"
                  accessibilityLabel={`Pilih kategori ${cat.label}`}
                  accessibilityState={{ selected }}
                >
                  <View
                    style={[styles.catIconWrap, { backgroundColor: cat.color }]}
                  >
                    <Ionicons name={cat.iconName} size={15} color="#FFFFFF" />
                  </View>
                  <Text style={styles.catOptionLabel}>{cat.label}</Text>
                </Pressable>
              );
            })}
          </View>
        </View>

        {/* Koordinat Lokasi & Uji Deteksi Duplikat 50m */}
        <View style={styles.sectionCard}>
          <View style={styles.coordHeader}>
            <Text style={styles.sectionLabel}>2. Titik Koordinat Laporan</Text>
            <Text style={styles.coordValue}>
              {reportCoords.latitude.toFixed(5)},{' '}
              {reportCoords.longitude.toFixed(5)}
            </Text>
          </View>

          <View style={styles.coordButtonsRow}>
            <Pressable
              onPress={handleRefreshGps}
              style={styles.coordBtn}
              accessibilityRole="button"
              accessibilityLabel="Ambil titik koordinat GPS terkini"
            >
              <Ionicons name="locate" size={14} color="#0F3D3E" />
              <Text style={styles.coordBtnText}>Ambil GPS</Text>
            </Pressable>

            <Pressable
              onPress={handleSetNearbyNewPoint}
              style={styles.coordBtn}
              accessibilityRole="button"
              accessibilityLabel="Gunakan koordinat titik baru di dekat pusat kota"
            >
              <Ionicons name="pin" size={14} color="#0F3D3E" />
              <Text style={styles.coordBtnText}>Titik Baru</Text>
            </Pressable>

            <Pressable
              onPress={handleSimulateDuplicateTestPoint}
              style={styles.coordBtnWarn}
              accessibilityRole="button"
              accessibilityLabel="Simulasi koordinat untuk uji deteksi duplikat 50 meter"
            >
              <Ionicons name="alert-circle" size={14} color="#B45309" />
              <Text style={styles.coordBtnWarnText}>Uji Duplikat ≤50m</Text>
            </Pressable>
          </View>

          {/* Kartu Peringatan Deteksi Duplikat Haversine <= 50 m */}
          {nearbyDuplicates.length > 0 && (
            <View style={styles.duplicateAlertBox}>
              <View style={styles.duplicateHeader}>
                <Ionicons name="warning" size={17} color="#B91C1C" />
                <Text style={styles.duplicateTitle}>
                  Deteksi Duplikat ({nearbyDuplicates[0].distanceMeters} m dari
                  titik ini)
                </Text>
              </View>
              <Text style={styles.duplicateDesc}>
                Laporan sejenis &ldquo;{nearbyDuplicates[0].report.title}&rdquo; sudah
                tercatat dalam radius ≤ {DUPLICATE_RADIUS_METERS} m. Pastikan
                tidak melaporkan objek yang sama.
              </Text>
            </View>
          )}
        </View>

        {/* Formulir Rincian Laporan */}
        <View style={styles.sectionCard}>
          <Text style={styles.sectionLabel}>
            3. Rincian Kondisi & Tingkat Darurat
          </Text>

          <View style={styles.severityRow}>
            {SEVERITY_OPTIONS.map((opt) => {
              const active = severity === opt.value;
              return (
                <Pressable
                  key={opt.value}
                  onPress={() => setSeverity(opt.value)}
                  style={[
                    styles.severityChip,
                    active && {
                      backgroundColor: opt.color,
                      borderColor: opt.color,
                    },
                  ]}
                  accessibilityRole="button"
                  accessibilityLabel={`Tingkat urgensi ${opt.label}`}
                  accessibilityState={{ selected: active }}
                >
                  <Text
                    style={[
                      styles.severityChipText,
                      active && { color: '#FFFFFF' },
                    ]}
                  >
                    {opt.label}
                  </Text>
                </Pressable>
              );
            })}
          </View>

          <TextInput
            value={title}
            onChangeText={setTitle}
            placeholder="Judul laporan singkat (cth: Aspal Ambles di Depan Halte)"
            placeholderTextColor="#94A3B8"
            style={styles.input}
            maxLength={100}
          />

          <TextInput
            value={description}
            onChangeText={setDescription}
            placeholder="Jelaskan ukuran kerusakan, dampak bagi warga, atau potensi bahaya..."
            placeholderTextColor="#94A3B8"
            style={[styles.input, styles.textArea]}
            multiline
            textAlignVertical="top"
          />

          <TextInput
            value={address}
            onChangeText={setAddress}
            placeholder="Patokan alamat / nama jalan"
            placeholderTextColor="#94A3B8"
            style={styles.input}
          />

          <TextInput
            value={reporterName}
            onChangeText={setCustomReporterName}
            placeholder="Nama pelapor (otomatis dari Brankas Kredensial)"
            placeholderTextColor="#94A3B8"
            style={styles.input}
          />
        </View>

        {/* Komponen Kamera Just-In-Time + Watermark Koordinat & Waktu */}
        <View style={styles.sectionCard}>
          <WatermarkedPhotoCapture
            coords={reportCoords}
            category={category}
            reporterMaskedNik={maskedNik}
            photoUri={photoUri}
            watermark={watermark}
            onPhotoCaptured={handlePhotoCaptured}
            onClearPhoto={handleClearPhoto}
          />
        </View>

        {formError && (
          <View style={styles.errorBanner}>
            <Ionicons name="alert-circle" size={16} color="#991B1B" />
            <Text style={styles.errorText}>{formError}</Text>
          </View>
        )}

        <Pressable
          onPress={handleSubmitPress}
          disabled={isSubmitting}
          style={[
            styles.submitButton,
            isSubmitting && styles.submitButtonDisabled,
          ]}
          accessibilityRole="button"
          accessibilityLabel="Kirim laporan warga"
        >
          <Ionicons name="send" size={16} color="#FFFFFF" />
          <Text style={styles.submitButtonText}>
            {isSubmitting
              ? 'Menyimpan ke Brankas & Peta...'
              : isEffectiveOnline
              ? 'Kirim Laporan Warga'
              : 'Simpan Laporan ke Antrean Offline'}
          </Text>
        </Pressable>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: '#F1F5F9',
  },
  scrollContent: {
    padding: 14,
    paddingBottom: 38,
    gap: 12,
  },
  scrollContentWide: {
    maxWidth: 760,
    alignSelf: 'center',
    width: '100%',
  },
  headerBlock: {
    gap: 3,
  },
  screenTitle: {
    fontSize: 20,
    fontWeight: '800',
    color: '#0F172A',
  },
  screenSubtitle: {
    fontSize: 12,
    color: '#475569',
  },
  modeBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: '#E6F4F1',
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 9,
    borderWidth: 1,
    borderColor: '#99F6E4',
  },
  modeBannerOffline: {
    backgroundColor: '#FFFBEB',
    borderColor: '#FCD34D',
  },
  modeBannerText: {
    flex: 1,
    fontSize: 11.5,
    fontWeight: '600',
    color: '#1E293B',
  },
  sectionCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 15,
    padding: 13,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    gap: 10,
  },
  sectionLabel: {
    fontSize: 13,
    fontWeight: '700',
    color: '#0F172A',
  },
  categoryGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  catOption: {
    width: '48%',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    padding: 9,
    borderRadius: 11,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    backgroundColor: '#F8FAFC',
  },
  catIconWrap: {
    width: 28,
    height: 28,
    borderRadius: 8,
    alignItems: 'center',
    justifyContent: 'center',
  },
  catOptionLabel: {
    fontSize: 12,
    fontWeight: '700',
    color: '#1E293B',
    flex: 1,
  },
  coordHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: 6,
  },
  coordValue: {
    fontSize: 11.5,
    fontWeight: '700',
    color: '#0F3D3E',
    backgroundColor: '#E6F4F1',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 8,
  },
  coordButtonsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  coordBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: '#F1F5F9',
    paddingHorizontal: 11,
    paddingVertical: 8,
    borderRadius: 10,
  },
  coordBtnText: {
    fontSize: 11.5,
    fontWeight: '700',
    color: '#0F3D3E',
  },
  coordBtnWarn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: '#FEF3C7',
    paddingHorizontal: 11,
    paddingVertical: 8,
    borderRadius: 10,
  },
  coordBtnWarnText: {
    fontSize: 11.5,
    fontWeight: '700',
    color: '#B45309',
  },
  duplicateAlertBox: {
    backgroundColor: '#FEF2F2',
    borderRadius: 11,
    padding: 11,
    borderWidth: 1,
    borderColor: '#FCA5A5',
    gap: 4,
  },
  duplicateHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  duplicateTitle: {
    fontSize: 12,
    fontWeight: '800',
    color: '#991B1B',
    flex: 1,
  },
  duplicateDesc: {
    fontSize: 11.5,
    color: '#7F1D1D',
    lineHeight: 16,
  },
  severityRow: {
    flexDirection: 'row',
    gap: 7,
  },
  severityChip: {
    flex: 1,
    alignItems: 'center',
    paddingVertical: 7,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: '#CBD5E1',
    backgroundColor: '#F8FAFC',
  },
  severityChipText: {
    fontSize: 11.5,
    fontWeight: '700',
    color: '#334155',
  },
  input: {
    borderWidth: 1,
    borderColor: '#CBD5E1',
    borderRadius: 11,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 13,
    color: '#0F172A',
    backgroundColor: '#F8FAFC',
  },
  textArea: {
    minHeight: 88,
  },
  errorBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
    backgroundColor: '#FEF2F2',
    borderColor: '#FECACA',
    borderWidth: 1,
    borderRadius: 11,
    padding: 11,
  },
  errorText: {
    flex: 1,
    fontSize: 12,
    color: '#991B1B',
    fontWeight: '600',
  },
  submitButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    backgroundColor: '#0F3D3E',
    paddingVertical: 14,
    borderRadius: 14,
  },
  submitButtonDisabled: {
    opacity: 0.65,
  },
  submitButtonText: {
    color: '#FFFFFF',
    fontSize: 14,
    fontWeight: '800',
  },
});
