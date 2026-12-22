import React, { memo, useEffect } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, {
  cancelAnimation,
  useAnimatedStyle,
  useSharedValue,
  withRepeat,
  withTiming,
} from 'react-native-reanimated';

export interface SkeletonLoaderProps {
  showMapPlaceholder?: boolean;
  cardCount?: number;
}

/**
 * Milestone 4 Deliverable 3:
 * Skeleton Loader berkinerja tinggi di UI thread menggunakan react-native-reanimated,
 * lengkap dengan cancelAnimation saat unmount (Zero Memory Leak).
 */
function SkeletonLoaderComponent({
  showMapPlaceholder = true,
  cardCount = 3,
}: SkeletonLoaderProps) {
  const opacity = useSharedValue(0.45);

  useEffect(() => {
    opacity.set(withRepeat(withTiming(0.92, { duration: 750 }), -1, true));
    return () => {
      cancelAnimation(opacity);
    };
  }, [opacity]);

  const pulseStyle = useAnimatedStyle(() => ({
    opacity: opacity.get(),
  }));

  return (
    <View style={styles.container} accessibilityLabel="Memuat data laporan">
      {showMapPlaceholder && (
        <Animated.View style={[styles.mapSkeleton, pulseStyle]} />
      )}

      <View style={styles.chipsRow}>
        <Animated.View style={[styles.chipSkeleton, pulseStyle]} />
        <Animated.View style={[styles.chipSkeleton, pulseStyle]} />
        <Animated.View style={[styles.chipSkeleton, pulseStyle]} />
        <Animated.View style={[styles.chipSkeleton, pulseStyle]} />
      </View>

      {Array.from({ length: cardCount }).map((_, idx) => (
        <Animated.View
          key={`sk-card-${idx}`}
          style={[styles.cardSkeleton, pulseStyle]}
        >
          <View style={styles.cardHeaderRow}>
            <View style={styles.pillSkeleton} />
            <View style={styles.distanceSkeleton} />
          </View>
          <View style={styles.titleLine} />
          <View style={styles.descLineWide} />
          <View style={styles.descLineShort} />
        </Animated.View>
      ))}
    </View>
  );
}

export const SkeletonLoader = memo(SkeletonLoaderComponent);

const styles = StyleSheet.create({
  container: {
    flex: 1,
    padding: 14,
    gap: 12,
  },
  mapSkeleton: {
    height: 210,
    borderRadius: 16,
    backgroundColor: '#CBD5E1',
  },
  chipsRow: {
    flexDirection: 'row',
    gap: 8,
  },
  chipSkeleton: {
    width: 72,
    height: 32,
    borderRadius: 16,
    backgroundColor: '#CBD5E1',
  },
  cardSkeleton: {
    borderRadius: 14,
    backgroundColor: '#E2E8F0',
    padding: 14,
    gap: 9,
  },
  cardHeaderRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
  },
  pillSkeleton: {
    width: 96,
    height: 22,
    borderRadius: 11,
    backgroundColor: '#CBD5E1',
  },
  distanceSkeleton: {
    width: 64,
    height: 22,
    borderRadius: 11,
    backgroundColor: '#CBD5E1',
  },
  titleLine: {
    width: '78%',
    height: 16,
    borderRadius: 6,
    backgroundColor: '#CBD5E1',
  },
  descLineWide: {
    width: '94%',
    height: 12,
    borderRadius: 5,
    backgroundColor: '#CBD5E1',
  },
  descLineShort: {
    width: '60%',
    height: 12,
    borderRadius: 5,
    backgroundColor: '#CBD5E1',
  },
});
