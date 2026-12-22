import React, { memo } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import {
  CivicReportWithDistance,
  Coordinates,
  DisasterHazardZone,
  RadiusFilterKm,
  REPORT_CATEGORIES,
} from '@/types/report';
import { DEFAULT_CITY_CENTER } from '@/data/dummyReports';

export interface CivicMapViewProps {
  reports: CivicReportWithDistance[];
  userLocation: Coordinates | null;
  isSimulatedLocation: boolean;
  selectedReportId: string | null;
  radiusFilterKm: RadiusFilterKm;
  hazardZones: DisasterHazardZone[];
  showHazardZones: boolean;
  onSelectReport: (reportId: string | null) => void;
  onToggleHazardZones: () => void;
  onRecenterUser: () => void;
}

/**
 * Fallback Kanvas Spasial Interaktif khusus Web (karena react-native-maps hanya native Android/iOS).
 * Memastikan aplikasi tetap berjalan mulus tanpa crash pada preview browser.
 */
function CivicMapViewWebComponent({
  reports,
  userLocation,
  selectedReportId,
  radiusFilterKm,
  hazardZones,
  showHazardZones,
  onSelectReport,
  onToggleHazardZones,
  onRecenterUser,
}: CivicMapViewProps) {
  const anchor = userLocation ?? DEFAULT_CITY_CENTER;

  return (
    <View style={styles.container}>
      <View style={styles.headerRow}>
        <View>
          <Text style={styles.title}>Kanvas Peta Spasial (Mode Web)</Text>
          <Text style={styles.subtitle}>
            Pusat: {anchor.latitude.toFixed(4)}, {anchor.longitude.toFixed(4)}
            {radiusFilterKm ? ` · Radius ≤ ${radiusFilterKm} km` : ''}
          </Text>
        </View>
        <View style={styles.actions}>
          <Pressable
            onPress={onToggleHazardZones}
            style={[styles.btn, showHazardZones && styles.btnActive]}
          >
            <Ionicons
              name="shield-checkmark"
              size={14}
              color={showHazardZones ? '#FFF' : '#0F172A'}
            />
            <Text
              style={[styles.btnText, showHazardZones && styles.btnTextActive]}
            >
              Geofence ({hazardZones.length})
            </Text>
          </Pressable>
          <Pressable onPress={onRecenterUser} style={styles.btn}>
            <Ionicons name="locate" size={14} color="#0F3D3E" />
            <Text style={styles.btnText}>Posisi Saya</Text>
          </Pressable>
        </View>
      </View>

      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={styles.pinGrid}
      >
        {reports.map((report) => {
          const meta = REPORT_CATEGORIES[report.category];
          const selected = report.id === selectedReportId;
          return (
            <Pressable
              key={report.id}
              onPress={() => onSelectReport(report.id)}
              style={[
                styles.pinCard,
                {
                  borderColor: selected ? meta.color : '#CBD5E1',
                  backgroundColor: selected ? meta.softBg : '#FFFFFF',
                },
              ]}
            >
              <View style={[styles.dot, { backgroundColor: meta.color }]}>
                <Ionicons name={meta.iconName} size={13} color="#FFFFFF" />
              </View>
              <View style={styles.pinInfo}>
                <Text style={styles.pinCategory} numberOfLines={1}>
                  {meta.label} · {report.distanceFormatted}
                </Text>
                <Text style={styles.pinTitle} numberOfLines={1}>
                  {report.title}
                </Text>
              </View>
            </Pressable>
          );
        })}
      </ScrollView>
    </View>
  );
}

export const CivicMapView = memo(CivicMapViewWebComponent);

const styles = StyleSheet.create({
  container: {
    flex: 1,
    borderRadius: 16,
    backgroundColor: '#E2E8F0',
    padding: 12,
    justifyContent: 'space-between',
  },
  headerRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: 8,
  },
  title: {
    fontSize: 13,
    fontWeight: '700',
    color: '#0F172A',
  },
  subtitle: {
    fontSize: 11,
    color: '#475569',
  },
  actions: {
    flexDirection: 'row',
    gap: 6,
  },
  btn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: '#FFFFFF',
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 16,
  },
  btnActive: {
    backgroundColor: '#0F3D3E',
  },
  btnText: {
    fontSize: 11,
    fontWeight: '700',
    color: '#0F172A',
  },
  btnTextActive: {
    color: '#FFFFFF',
  },
  pinGrid: {
    alignItems: 'center',
    gap: 8,
    paddingVertical: 8,
  },
  pinCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 10,
    paddingVertical: 8,
    borderRadius: 12,
    borderWidth: 2,
    maxWidth: 230,
  },
  dot: {
    width: 26,
    height: 26,
    borderRadius: 13,
    alignItems: 'center',
    justifyContent: 'center',
  },
  pinInfo: {
    flexShrink: 1,
  },
  pinCategory: {
    fontSize: 10,
    fontWeight: '700',
    color: '#334155',
  },
  pinTitle: {
    fontSize: 12,
    fontWeight: '600',
    color: '#0F172A',
  },
});
