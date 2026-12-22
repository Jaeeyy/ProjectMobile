import React, { memo, useCallback } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import Animated, {
  useAnimatedStyle,
  useSharedValue,
  withSpring,
} from 'react-native-reanimated';
import { Ionicons } from '@expo/vector-icons';
import { CivicReportWithDistance, REPORT_CATEGORIES } from '@/types/report';

export interface ReportCardProps {
  report: CivicReportWithDistance;
  isSelected: boolean;
  onSelect: (reportId: string) => void;
  onOpenDetail: (reportId: string) => void;
  onUpvote: (reportId: string) => void;
}

const STATUS_BADGE: Record<
  CivicReportWithDistance['status'],
  { label: string; bg: string; text: string }
> = {
  dilaporkan: { label: 'Dilaporkan', bg: '#FEF3C7', text: '#92400E' },
  diproses: { label: 'Diproses', bg: '#DBEAFE', text: '#1D4ED8' },
  selesai: { label: 'Selesai', bg: '#DCFCE7', text: '#15803D' },
};

/**
 * Kartu laporan teroptimasi React.memo + mikro-interaksi spring react-native-reanimated
 * untuk mematuhi 16-Millisecond Mandate (60 FPS).
 */
function ReportCardComponent({
  report,
  isSelected,
  onSelect,
  onOpenDetail,
  onUpvote,
}: ReportCardProps) {
  const scale = useSharedValue(1);
  const meta = REPORT_CATEGORIES[report.category];
  const statusStyle = STATUS_BADGE[report.status];

  const animatedCardStyle = useAnimatedStyle(() => ({
    transform: [{ scale: scale.get() }],
  }));

  const handlePressIn = useCallback(() => {
    scale.set(withSpring(0.98, { damping: 18, stiffness: 260 }));
  }, [scale]);

  const handlePressOut = useCallback(() => {
    scale.set(withSpring(1, { damping: 16, stiffness: 240 }));
  }, [scale]);

  const handleCardPress = useCallback(() => {
    onSelect(report.id);
  }, [onSelect, report.id]);

  const handleDetailPress = useCallback(() => {
    onOpenDetail(report.id);
  }, [onOpenDetail, report.id]);

  const handleUpvotePress = useCallback(() => {
    onUpvote(report.id);
  }, [onUpvote, report.id]);

  return (
    <Animated.View style={[styles.animatedWrapper, animatedCardStyle]}>
      <Pressable
        onPress={handleCardPress}
        onPressIn={handlePressIn}
        onPressOut={handlePressOut}
        style={[
          styles.card,
          isSelected && {
            borderColor: meta.color,
            borderWidth: 2.2,
            backgroundColor: '#F8FAFC',
          },
        ]}
        accessibilityRole="button"
        accessibilityLabel={`${meta.label}: ${report.title}, jarak ${report.distanceFormatted}`}
      >
        {/* Baris Atas: Kategori, Status, dan Jarak Haversine */}
        <View style={styles.topRow}>
          <View style={styles.badgesLeft}>
            <View
              style={[styles.categoryPill, { backgroundColor: meta.softBg }]}
            >
              <View
                style={[styles.categoryDot, { backgroundColor: meta.color }]}
              />
              <Text style={[styles.categoryLabel, { color: meta.color }]}>
                {meta.label}
              </Text>
            </View>

            <View
              style={[
                styles.statusPill,
                { backgroundColor: statusStyle.bg },
              ]}
            >
              <Text style={[styles.statusText, { color: statusStyle.text }]}>
                {statusStyle.label}
              </Text>
            </View>

            {report.syncStatus === 'pending_sync' && (
              <View style={styles.offlineQueuePill}>
                <Ionicons name="cloud-offline" size={11} color="#B45309" />
                <Text style={styles.offlineQueueText}>Vault Offline</Text>
              </View>
            )}
          </View>

          <View style={styles.distanceBadge}>
            <Ionicons name="navigate" size={11} color="#0F3D3E" />
            <Text style={styles.distanceText}>{report.distanceFormatted}</Text>
          </View>
        </View>

        {/* Judul & Deskripsi */}
        <Text style={styles.title} numberOfLines={2}>
          {report.title}
        </Text>
        <Text style={styles.description} numberOfLines={2}>
          {report.description}
        </Text>

        {/* Alamat & Indikator Watermark */}
        <View style={styles.metaRow}>
          <View style={styles.addressWrap}>
            <Ionicons name="location-outline" size={13} color="#64748B" />
            <Text style={styles.addressText} numberOfLines={1}>
              {report.address}
            </Text>
          </View>

          {report.watermark && (
            <View style={styles.watermarkTag}>
              <Ionicons name="camera" size={11} color="#0369A1" />
              <Text style={styles.watermarkTagText}>Watermark GPS</Text>
            </View>
          )}
        </View>

        {/* Baris Bawah: Pelapor, Dukungan Warga, & Tombol Detail */}
        <View style={styles.footerRow}>
          <Text style={styles.reporterText} numberOfLines={1}>
            Oleh {report.reporterName}
          </Text>

          <View style={styles.footerActions}>
            <Pressable
              onPress={handleUpvotePress}
              style={styles.upvoteButton}
              hitSlop={6}
              accessibilityRole="button"
              accessibilityLabel={`Dukung laporan ini, ${report.upvotes} dukungan`}
            >
              <Ionicons name="arrow-up-circle-outline" size={15} color="#0F3D3E" />
              <Text style={styles.upvoteText}>{report.upvotes}</Text>
            </Pressable>

            <Pressable
              onPress={handleDetailPress}
              style={styles.detailButton}
              hitSlop={6}
              accessibilityRole="button"
              accessibilityLabel={`Lihat rincian ${report.title}`}
            >
              <Text style={styles.detailButtonText}>Detail</Text>
              <Ionicons name="chevron-forward" size={13} color="#FFFFFF" />
            </Pressable>
          </View>
        </View>
      </Pressable>
    </Animated.View>
  );
}

export const ReportCard = memo(
  ReportCardComponent,
  (prev, next) =>
    prev.isSelected === next.isSelected &&
    prev.report.id === next.report.id &&
    prev.report.title === next.report.title &&
    prev.report.description === next.report.description &&
    prev.report.address === next.report.address &&
    prev.report.reporterName === next.report.reporterName &&
    prev.report.category === next.report.category &&
    prev.report.distanceFormatted === next.report.distanceFormatted &&
    prev.report.upvotes === next.report.upvotes &&
    prev.report.status === next.report.status &&
    prev.report.syncStatus === next.report.syncStatus &&
    Boolean(prev.report.watermark) === Boolean(next.report.watermark) &&
    prev.onSelect === next.onSelect &&
    prev.onOpenDetail === next.onOpenDetail &&
    prev.onUpvote === next.onUpvote
);

const styles = StyleSheet.create({
  animatedWrapper: {
    marginBottom: 10,
  },
  card: {
    backgroundColor: '#FFFFFF',
    borderRadius: 15,
    padding: 13,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    shadowColor: '#0F172A',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.05,
    shadowRadius: 4,
    elevation: 2,
    gap: 6,
  },
  topRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: 6,
  },
  badgesLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: 5,
    flex: 1,
  },
  categoryPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 8,
    paddingVertical: 3.5,
    borderRadius: 10,
  },
  categoryDot: {
    width: 7,
    height: 7,
    borderRadius: 3.5,
  },
  categoryLabel: {
    fontSize: 11,
    fontWeight: '700',
  },
  statusPill: {
    paddingHorizontal: 7,
    paddingVertical: 3,
    borderRadius: 8,
  },
  statusText: {
    fontSize: 10,
    fontWeight: '700',
  },
  offlineQueuePill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    backgroundColor: '#FEF3C7',
    paddingHorizontal: 7,
    paddingVertical: 3,
    borderRadius: 8,
  },
  offlineQueueText: {
    fontSize: 10,
    fontWeight: '700',
    color: '#B45309',
  },
  distanceBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    backgroundColor: '#E6F4F1',
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 10,
  },
  distanceText: {
    fontSize: 11,
    fontWeight: '800',
    color: '#0F3D3E',
  },
  title: {
    fontSize: 14,
    fontWeight: '700',
    color: '#0F172A',
    lineHeight: 19,
  },
  description: {
    fontSize: 12,
    color: '#475569',
    lineHeight: 17,
  },
  metaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
    marginTop: 2,
  },
  addressWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    flex: 1,
  },
  addressText: {
    fontSize: 11,
    color: '#64748B',
    flex: 1,
  },
  watermarkTag: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    backgroundColor: '#E0F2FE',
    paddingHorizontal: 7,
    paddingVertical: 2.5,
    borderRadius: 7,
  },
  watermarkTagText: {
    fontSize: 10,
    fontWeight: '700',
    color: '#0369A1',
  },
  footerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderTopWidth: 1,
    borderTopColor: '#F1F5F9',
    paddingTop: 8,
    marginTop: 2,
  },
  reporterText: {
    fontSize: 11,
    color: '#64748B',
    flex: 1,
  },
  footerActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  upvoteButton: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 9,
    paddingVertical: 5,
    borderRadius: 10,
    backgroundColor: '#F1F5F9',
  },
  upvoteText: {
    fontSize: 11,
    fontWeight: '700',
    color: '#0F3D3E',
  },
  detailButton: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 2,
    paddingHorizontal: 10,
    paddingVertical: 5.5,
    borderRadius: 10,
    backgroundColor: '#0F3D3E',
  },
  detailButtonText: {
    fontSize: 11,
    fontWeight: '700',
    color: '#FFFFFF',
  },
});
