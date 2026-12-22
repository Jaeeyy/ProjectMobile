import React, { memo, useCallback, useMemo, useRef, useState } from 'react';
import {
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import {
  CATEGORY_LIST,
  CivicReport,
  Coordinates,
  ReportCategory,
  REPORT_CATEGORIES,
} from '@/types/report';
import { DEFAULT_CITY_CENTER } from '@/data/dummyReports';
import {
  DUPLICATE_RADIUS_METERS,
  findNearbyDuplicateReports,
} from '@/utils/duplicateDetection';
import type { CreateReportPayload } from '@/store/useReportStore';

export interface ReportFormModalProps {
  visible: boolean;
  coords: Coordinates | null;
  existingReports: CivicReport[];
  defaultReporterName: string;
  reporterMaskedNik?: string;
  isOnline: boolean;
  onClose: () => void;
  onSubmit: (payload: CreateReportPayload) => Promise<CivicReport>;
  onOpenFullForm: () => void;
}

/**
 * Modal lapor cepat yang diintegrasikan dari `initial/src/components/ReportFormModal.tsx`
 * dan ditingkatkan dengan deteksi duplikat Haversine <= 50 m, dukungan Offline-First,
 * SafeArea, KeyboardAvoidingView, serta aksesibilitas penuh.
 */
function ReportFormModalComponent({
  visible,
  coords,
  existingReports,
  defaultReporterName,
  reporterMaskedNik,
  isOnline,
  onClose,
  onSubmit,
  onOpenFullForm,
}: ReportFormModalProps) {
  const insets = useSafeAreaInsets();

  const [title, setTitle] = useState<string>('');
  const [description, setDescription] = useState<string>('');
  const [category, setCategory] = useState<ReportCategory>('jalan_rusak');
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [confirmedDupSignature, setConfirmedDupSignature] = useState<
    string | null
  >(null);
  const [isSubmitting, setIsSubmitting] = useState<boolean>(false);
  const submittingRef = useRef<boolean>(false);

  const activeCoords = coords ?? DEFAULT_CITY_CENTER;
  const isUsingFallbackCoords = coords === null;

  const duplicateSignature = `${category}:${activeCoords.latitude.toFixed(
    6
  )}:${activeCoords.longitude.toFixed(6)}`;
  const duplicateConfirmed = confirmedDupSignature === duplicateSignature;

  const nearbyDuplicates = useMemo(
    () =>
      findNearbyDuplicateReports(
        existingReports,
        activeCoords,
        category,
        DUPLICATE_RADIUS_METERS
      ),
    [activeCoords, category, existingReports]
  );

  const resetFormState = useCallback(() => {
    setTitle('');
    setDescription('');
    setCategory('jalan_rusak');
    setErrorMessage(null);
    setConfirmedDupSignature(null);
  }, []);

  const handleClose = useCallback(() => {
    setErrorMessage(null);
    setConfirmedDupSignature(null);
    onClose();
  }, [onClose]);

  const handleOpenFull = useCallback(() => {
    handleClose();
    onOpenFullForm();
  }, [handleClose, onOpenFullForm]);

  const handleSubmit = useCallback(async () => {
    if (submittingRef.current) return;

    const trimmedTitle = title.trim();
    if (trimmedTitle.length < 5) {
      setErrorMessage(
        'Judul laporan minimal 5 karakter agar mudah dipahami petugas.'
      );
      return;
    }

    if (nearbyDuplicates.length > 0 && !duplicateConfirmed) {
      const closest = nearbyDuplicates[0];
      setConfirmedDupSignature(duplicateSignature);
      setErrorMessage(
        `Peringatan duplikat: "${closest.report.title}" berjarak ${closest.distanceMeters} m (≤ ${DUPLICATE_RADIUS_METERS} m). Ketuk "Kirim Laporan" sekali lagi jika tetap ingin melapor.`
      );
      return;
    }

    const trimmedDescription =
      description.trim() ||
      `Laporan cepat warga (${REPORT_CATEGORIES[category].label}): ${trimmedTitle}`;

    submittingRef.current = true;
    setIsSubmitting(true);
    setErrorMessage(null);

    try {
      await onSubmit({
        title: trimmedTitle,
        description: trimmedDescription,
        category,
        severity: REPORT_CATEGORIES[category].defaultSeverity,
        coordinates: activeCoords,
        address: `Titik GPS (${activeCoords.latitude.toFixed(
          4
        )}, ${activeCoords.longitude.toFixed(4)})`,
        reporterName: defaultReporterName.trim() || 'Warga Peduli',
        reporterMaskedNik,
        isOnline,
      });

      resetFormState();
      onClose();
    } catch (err) {
      setErrorMessage(
        err instanceof Error ? err.message : 'Gagal mengirim laporan cepat.'
      );
    } finally {
      submittingRef.current = false;
      setIsSubmitting(false);
    }
  }, [
    activeCoords,
    category,
    defaultReporterName,
    description,
    duplicateConfirmed,
    duplicateSignature,
    isOnline,
    nearbyDuplicates,
    onClose,
    onSubmit,
    reporterMaskedNik,
    resetFormState,
    title,
  ]);

  return (
    <Modal
      visible={visible}
      animationType="slide"
      onRequestClose={handleClose}
    >
      <KeyboardAvoidingView
        style={[
          styles.root,
          { paddingTop: insets.top, paddingBottom: insets.bottom },
        ]}
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
      >
        <View style={styles.topBar}>
          <View style={styles.topTitleWrap}>
            <Text style={styles.heading}>Lapor Cepat</Text>
            <Text style={styles.subHeading}>
              {isOnline
                ? 'Langsung dipublikasikan ke peta warga'
                : 'Mode Offline · Disimpan ke Scoped Vault'}
            </Text>
          </View>
          <Pressable
            onPress={handleClose}
            style={styles.closeBtn}
            accessibilityRole="button"
            accessibilityLabel="Tutup modal lapor cepat"
          >
            <Ionicons name="close" size={20} color="#0F172A" />
          </Pressable>
        </View>

        <ScrollView
          contentContainerStyle={styles.scrollContent}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
        >
          <Text style={styles.label}>Judul Laporan</Text>
          <TextInput
            style={styles.input}
            value={title}
            onChangeText={(val) => {
              setTitle(val);
              if (errorMessage) setErrorMessage(null);
            }}
            placeholder="Contoh: Jalan berlubang dekat perempatan"
            placeholderTextColor="#94A3B8"
            maxLength={100}
            accessibilityLabel="Input judul laporan"
          />

          <Text style={styles.label}>Deskripsi (opsional)</Text>
          <TextInput
            style={[styles.input, styles.multiline]}
            value={description}
            onChangeText={setDescription}
            placeholder="Ceritakan kondisi singkat atau dampak bagi warga..."
            placeholderTextColor="#94A3B8"
            multiline
            textAlignVertical="top"
            accessibilityLabel="Input deskripsi laporan"
          />

          <Text style={styles.label}>Kategori</Text>
          <View style={styles.chips}>
            {CATEGORY_LIST.map((cat) => {
              const active = category === cat.id;
              return (
                <Pressable
                  key={cat.id}
                  onPress={() => {
                    setCategory(cat.id);
                    setConfirmedDupSignature(null);
                    setErrorMessage(null);
                  }}
                  style={[
                    styles.chip,
                    active && {
                      backgroundColor: cat.color,
                      borderColor: cat.color,
                    },
                  ]}
                  accessibilityRole="button"
                  accessibilityLabel={`Pilih kategori ${cat.label}`}
                  accessibilityState={{ selected: active }}
                >
                  <Text style={[styles.chipText, active && styles.chipTextOn]}>
                    {cat.emoji} {cat.label}
                  </Text>
                </Pressable>
              );
            })}
          </View>

          <Text style={styles.label}>Koordinat Lokasi</Text>
          <View style={styles.coordBox}>
            <Ionicons name="location" size={16} color="#0F3D3E" />
            <Text style={styles.coords}>
              {activeCoords.latitude.toFixed(5)},{' '}
              {activeCoords.longitude.toFixed(5)}
              {isUsingFallbackCoords ? ' (Default Pusat Kota)' : ' (GPS)'}
            </Text>
          </View>

          {nearbyDuplicates.length > 0 && (
            <View style={styles.duplicateBox}>
              <Ionicons name="warning" size={16} color="#B91C1C" />
              <View style={styles.duplicateBody}>
                <Text style={styles.duplicateTitle}>
                  Laporan sejenis terdeteksi ({nearbyDuplicates[0].distanceMeters}{' '}
                  m)
                </Text>
                <Text style={styles.duplicateDesc}>
                  &ldquo;{nearbyDuplicates[0].report.title}&rdquo; berada dalam
                  radius ≤ {DUPLICATE_RADIUS_METERS} m. Pastikan ini bukan objek
                  yang sama.
                </Text>
              </View>
            </View>
          )}

          {errorMessage && (
            <View style={styles.errorBox}>
              <Ionicons name="alert-circle" size={16} color="#991B1B" />
              <Text style={styles.errorText}>{errorMessage}</Text>
            </View>
          )}

          <Pressable
            style={[styles.primary, isSubmitting && styles.primaryDisabled]}
            onPress={() => void handleSubmit()}
            disabled={isSubmitting}
            accessibilityRole="button"
            accessibilityLabel="Kirim Laporan"
          >
            <Ionicons name="send" size={15} color="#FFFFFF" />
            <Text style={styles.primaryText}>
              {isSubmitting
                ? 'Menyimpan...'
                : isOnline
                ? 'Kirim Laporan'
                : 'Simpan ke Antrean Offline'}
            </Text>
          </Pressable>

          <Pressable
            style={styles.fullFormBtn}
            onPress={handleOpenFull}
            accessibilityRole="button"
            accessibilityLabel="Form Lengkap + Foto Watermark"
          >
            <Ionicons name="camera-outline" size={16} color="#0F3D3E" />
            <Text style={styles.fullFormBtnText}>
              Form Lengkap + Foto Watermark
            </Text>
          </Pressable>

          <Pressable
            style={styles.secondary}
            onPress={handleClose}
            accessibilityRole="button"
            accessibilityLabel="Batal membuat laporan"
          >
            <Text style={styles.secondaryText}>Batal</Text>
          </Pressable>
        </ScrollView>
      </KeyboardAvoidingView>
    </Modal>
  );
}

export const ReportFormModal = memo(ReportFormModalComponent);

const styles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: '#F8FAFC',
  },
  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 18,
    paddingVertical: 14,
    borderBottomWidth: 1,
    borderBottomColor: '#E2E8F0',
    backgroundColor: '#FFFFFF',
  },
  topTitleWrap: {
    flex: 1,
    gap: 2,
  },
  heading: {
    fontSize: 20,
    fontWeight: '800',
    color: '#0F172A',
  },
  subHeading: {
    fontSize: 11.5,
    color: '#475569',
  },
  closeBtn: {
    width: 34,
    height: 34,
    borderRadius: 10,
    backgroundColor: '#F1F5F9',
    alignItems: 'center',
    justifyContent: 'center',
  },
  scrollContent: {
    padding: 18,
    paddingBottom: 32,
  },
  label: {
    fontSize: 13,
    fontWeight: '700',
    color: '#1E293B',
    marginTop: 14,
    marginBottom: 6,
  },
  input: {
    borderWidth: 1,
    borderColor: '#CBD5E1',
    borderRadius: 11,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 14,
    backgroundColor: '#FFFFFF',
    color: '#0F172A',
  },
  multiline: {
    minHeight: 88,
  },
  chips: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  chip: {
    borderWidth: 1,
    borderColor: '#CBD5E1',
    borderRadius: 16,
    paddingHorizontal: 12,
    paddingVertical: 7,
    backgroundColor: '#FFFFFF',
  },
  chipText: {
    fontSize: 12.5,
    fontWeight: '700',
    color: '#334155',
  },
  chipTextOn: {
    color: '#FFFFFF',
  },
  coordBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
    backgroundColor: '#E6F4F1',
    paddingHorizontal: 12,
    paddingVertical: 9,
    borderRadius: 10,
  },
  coords: {
    fontSize: 13,
    fontWeight: '700',
    color: '#0F3D3E',
  },
  duplicateBox: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 8,
    backgroundColor: '#FEF2F2',
    borderColor: '#FCA5A5',
    borderWidth: 1,
    borderRadius: 11,
    padding: 11,
    marginTop: 12,
  },
  duplicateBody: {
    flex: 1,
    gap: 2,
  },
  duplicateTitle: {
    fontSize: 12,
    fontWeight: '800',
    color: '#991B1B',
  },
  duplicateDesc: {
    fontSize: 11.5,
    color: '#7F1D1D',
    lineHeight: 16,
  },
  errorBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
    backgroundColor: '#FEF2F2',
    borderColor: '#FECACA',
    borderWidth: 1,
    borderRadius: 11,
    padding: 10,
    marginTop: 12,
  },
  errorText: {
    flex: 1,
    fontSize: 12,
    fontWeight: '600',
    color: '#991B1B',
  },
  primary: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 7,
    backgroundColor: '#0F3D3E',
    borderRadius: 12,
    padding: 14,
    marginTop: 20,
  },
  primaryDisabled: {
    opacity: 0.65,
  },
  primaryText: {
    color: '#FFFFFF',
    fontWeight: '800',
    fontSize: 14,
  },
  fullFormBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 7,
    backgroundColor: '#E6F4F1',
    borderWidth: 1,
    borderColor: '#99F6E4',
    borderRadius: 12,
    padding: 12,
    marginTop: 10,
  },
  fullFormBtnText: {
    color: '#0F3D3E',
    fontWeight: '700',
    fontSize: 13,
  },
  secondary: {
    padding: 12,
    alignItems: 'center',
    marginTop: 4,
  },
  secondaryText: {
    color: '#64748B',
    fontSize: 13.5,
    fontWeight: '600',
  },
});
