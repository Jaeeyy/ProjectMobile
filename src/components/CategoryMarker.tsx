import React, { memo, useCallback, useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { Marker, MarkerPressEvent } from 'react-native-maps';
import { Ionicons } from '@expo/vector-icons';
import { CivicReportWithDistance, REPORT_CATEGORIES } from '@/types/report';

export interface CategoryMarkerProps {
  report: CivicReportWithDistance;
  isSelected: boolean;
  onSelect: (reportId: string) => void;
}

/**
 * Presentasi Week 9 Slide 4:
 * - Warna marker menandai 6 kategori laporan
 * - Marker terpilih membesar secara proporsional
 * - tracksViewChanges dimatikan setelah 300 ms agar peta tetap ringan (60 FPS / 16ms Mandate)
 */
function CategoryMarkerComponent({
  report,
  isSelected,
  onSelect,
}: CategoryMarkerProps) {
  const visualSignature = `${report.category}:${isSelected ? '1' : '0'}`;
  const [settledSignature, setSettledSignature] = useState<string>('');
  const tracksViewChanges = settledSignature !== visualSignature;

  const meta = REPORT_CATEGORIES[report.category];

  useEffect(() => {
    const timerId = setTimeout(() => {
      setSettledSignature(visualSignature);
    }, 300);

    return () => {
      clearTimeout(timerId);
    };
  }, [visualSignature]);

  const handlePress = useCallback(
    (e: MarkerPressEvent) => {
      e.stopPropagation();
      onSelect(report.id);
    },
    [onSelect, report.id]
  );

  return (
    <Marker
      identifier={report.id}
      coordinate={{
        latitude: report.coordinates.latitude,
        longitude: report.coordinates.longitude,
      }}
      tracksViewChanges={tracksViewChanges}
      anchor={{ x: 0.5, y: 1 }}
      onPress={handlePress}
      zIndex={isSelected ? 999 : 10}
      accessibilityLabel={`Marker ${meta.label}: ${report.title}`}
    >
      <View style={styles.wrapper}>
        <View
          style={[
            styles.pinBubble,
            {
              backgroundColor: meta.color,
              transform: [{ scale: isSelected ? 1.24 : 1 }],
              borderColor: isSelected ? '#0F172A' : '#FFFFFF',
              borderWidth: isSelected ? 3 : 2,
            },
          ]}
        >
          <Ionicons
            name={meta.iconName}
            size={isSelected ? 18 : 15}
            color="#FFFFFF"
          />
        </View>
        <View
          style={[
            styles.pinTail,
            {
              borderTopColor: isSelected ? '#0F172A' : meta.color,
            },
          ]}
        />
      </View>
    </Marker>
  );
}

export const CategoryMarker = memo(
  CategoryMarkerComponent,
  (prev, next) =>
    prev.isSelected === next.isSelected &&
    prev.report.id === next.report.id &&
    prev.report.title === next.report.title &&
    prev.report.category === next.report.category &&
    prev.report.coordinates.latitude === next.report.coordinates.latitude &&
    prev.report.coordinates.longitude === next.report.coordinates.longitude &&
    prev.onSelect === next.onSelect
);

const styles = StyleSheet.create({
  wrapper: {
    alignItems: 'center',
    justifyContent: 'center',
    padding: 4,
  },
  pinBubble: {
    width: 34,
    height: 34,
    borderRadius: 17,
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: '#000000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.25,
    shadowRadius: 3,
    elevation: 4,
  },
  pinTail: {
    width: 0,
    height: 0,
    borderLeftWidth: 6,
    borderRightWidth: 6,
    borderTopWidth: 7,
    borderLeftColor: 'transparent',
    borderRightColor: 'transparent',
    marginTop: -1,
  },
});
