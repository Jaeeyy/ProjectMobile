import React, { memo, useEffect } from 'react';
import { Linking, Pressable, StyleSheet, Text, View } from 'react-native';
import Animated, {
  cancelAnimation,
  useAnimatedStyle,
  useSharedValue,
  withRepeat,
  withTiming,
} from 'react-native-reanimated';
import { Ionicons } from '@expo/vector-icons';
import { GeofenceAlertResult } from '@/types/report';

export interface NetworkAndGeofenceBannerProps {
  isEffectiveOnline: boolean;
  isSimulatedOffline: boolean;
  pendingQueueCount: number;
  isSyncingQueue: boolean;
  locationError: string | null;
  canAskLocationAgain: boolean;
  isSimulatedLocation: boolean;
  adaptiveIntervalMeters: number;
  geofenceAlerts: GeofenceAlertResult[];
  onToggleOfflineDemo: () => void;
  onSimulateIncomingRealtime: () => void;
  onManualSyncQueue: () => void;
  onRequestLocation: () => void;
  onUseSimulatedLocation: () => void;
}

function NetworkAndGeofenceBannerComponent({
  isEffectiveOnline,
  isSimulatedOffline,
  pendingQueueCount,
  isSyncingQueue,
  locationError,
  canAskLocationAgain,
  isSimulatedLocation,
  adaptiveIntervalMeters,
  geofenceAlerts,
  onToggleOfflineDemo,
  onSimulateIncomingRealtime,
  onManualSyncQueue,
  onRequestLocation,
  onUseSimulatedLocation,
}: NetworkAndGeofenceBannerProps) {
  const pulse = useSharedValue(1);

  useEffect(() => {
    if (geofenceAlerts.length > 0) {
      pulse.set(withRepeat(withTiming(1.25, { duration: 680 }), -1, true));
    } else {
      cancelAnimation(pulse);
      pulse.set(1);
    }
    return () => {
      cancelAnimation(pulse);
    };
  }, [geofenceAlerts.length, pulse]);

  const pulseDotStyle = useAnimatedStyle(() => ({
    transform: [{ scale: pulse.get() }],
  }));

  const topGeofence = geofenceAlerts[0] ?? null;

  return (
    <View style={styles.wrapper}>
      {/* Baris Status Jaringan & Real-Time Stream (Milestone 3) */}
      <View
        style={[
          styles.networkBar,
          !isEffectiveOnline && styles.networkBarOffline,
        ]}
      >
        <View style={styles.networkLeft}>
          <View
            style={[
              styles.statusDot,
              { backgroundColor: isEffectiveOnline ? '#16A34A' : '#D97706' },
            ]}
          />
          <Text style={styles.networkLabel} numberOfLines={1}>
            {isEffectiveOnline
              ? `Real-Time Aktif · GPS Adaptif ${adaptiveIntervalMeters}m`
              : `Mode Offline${isSimulatedOffline ? ' (Simulasi)' : ''} · Tersimpan di Vault`}
          </Text>
        </View>

        <View style={styles.networkActions}>
          {isEffectiveOnline && pendingQueueCount > 0 && (
            <Pressable
              onPress={onManualSyncQueue}
              disabled={isSyncingQueue}
              style={styles.syncChip}
            >
              <Ionicons name="sync" size={12} color="#FFFFFF" />
              <Text style={styles.syncChipText}>
                {isSyncingQueue ? 'Sinkron...' : `Sync (${pendingQueueCount})`}
              </Text>
            </Pressable>
          )}

          {isEffectiveOnline && (
            <Pressable
              onPress={onSimulateIncomingRealtime}
              style={styles.liveEventChip}
              accessibilityRole="button"
              accessibilityLabel="Simulasikan laporan warga masuk secara real-time"
            >
              <Ionicons name="flash" size={11} color="#0F3D3E" />
              <Text style={styles.liveEventText}>+ Live Event</Text>
            </Pressable>
          )}

          <Pressable
            onPress={onToggleOfflineDemo}
            style={styles.offlineToggleChip}
            accessibilityRole="button"
            accessibilityLabel="Uji mode offline atau online"
          >
            <Text style={styles.offlineToggleText}>
              {isEffectiveOnline ? 'Uji Offline' : 'Kembali Online'}
            </Text>
          </Pressable>
        </View>
      </View>

      {/* Peringatan Izin Lokasi / Fallback Simulasi GPS (Presentasi Week 9 Slide 3 & 7) */}
      {locationError && (
        <View style={styles.locationWarningCard}>
          <View style={styles.locationWarningHeader}>
            <Ionicons name="location-outline" size={16} color="#92400E" />
            <Text style={styles.locationWarningText}>{locationError}</Text>
          </View>
          <View style={styles.locationWarningActions}>
            {canAskLocationAgain ? (
              <Pressable
                onPress={onRequestLocation}
                style={styles.locPrimaryBtn}
              >
                <Text style={styles.locPrimaryBtnText}>Izinkan GPS</Text>
              </Pressable>
            ) : (
              <Pressable
                onPress={() => void Linking.openSettings()}
                style={styles.locPrimaryBtn}
              >
                <Text style={styles.locPrimaryBtnText}>Buka Pengaturan</Text>
              </Pressable>
            )}
            {!isSimulatedLocation && (
              <Pressable
                onPress={onUseSimulatedLocation}
                style={styles.locSecondaryBtn}
              >
                <Text style={styles.locSecondaryBtnText}>
                  Simulasi Posisi Kota
                </Text>
              </Pressable>
            )}
          </View>
        </View>
      )}

      {/* Peringatan Dini Geofencing Area Rawan Bencana (Topik B SDG 11) */}
      {topGeofence && (
        <View
          style={[
            styles.geofenceCard,
            topGeofence.zone.riskLevel === 'awas'
              ? styles.geofenceAwas
              : topGeofence.zone.riskLevel === 'siaga'
              ? styles.geofenceSiaga
              : styles.geofenceWaspada,
          ]}
        >
          <View style={styles.geofenceHeader}>
            <Animated.View
              style={[
                styles.geofencePulseDot,
                {
                  backgroundColor:
                    topGeofence.zone.riskLevel === 'awas'
                      ? '#DC2626'
                      : topGeofence.zone.riskLevel === 'siaga'
                      ? '#0284C7'
                      : '#D97706',
                },
                pulseDotStyle,
              ]}
            />
            <Text
              style={[
                styles.geofenceTitle,
                {
                  color:
                    topGeofence.zone.riskLevel === 'awas'
                      ? '#991B1B'
                      : topGeofence.zone.riskLevel === 'siaga'
                      ? '#075985'
                      : '#92400E',
                },
              ]}
              numberOfLines={1}
            >
              {topGeofence.isInside ? 'ANDA DI DALAM ' : 'MENDEKATI '}
              {topGeofence.zone.name.toUpperCase()} ({topGeofence.distanceMeters} m)
            </Text>
          </View>
          <Text style={styles.geofenceAdvisory} numberOfLines={2}>
            {topGeofence.zone.advisory}
          </Text>
        </View>
      )}
    </View>
  );
}

export const NetworkAndGeofenceBanner = memo(NetworkAndGeofenceBannerComponent);

const styles = StyleSheet.create({
  wrapper: {
    gap: 6,
  },
  networkBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: '#FFFFFF',
    borderRadius: 12,
    paddingHorizontal: 10,
    paddingVertical: 7,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    gap: 8,
  },
  networkBarOffline: {
    backgroundColor: '#FFFBEB',
    borderColor: '#F59E0B',
  },
  networkLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    flex: 1,
  },
  statusDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
  },
  networkLabel: {
    fontSize: 11,
    fontWeight: '700',
    color: '#1E293B',
    flex: 1,
  },
  networkActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  syncChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: '#0284C7',
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 10,
  },
  syncChipText: {
    fontSize: 10,
    fontWeight: '700',
    color: '#FFFFFF',
  },
  liveEventChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    backgroundColor: '#E6F4F1',
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 10,
  },
  liveEventText: {
    fontSize: 10,
    fontWeight: '700',
    color: '#0F3D3E',
  },
  offlineToggleChip: {
    backgroundColor: '#F1F5F9',
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 10,
  },
  offlineToggleText: {
    fontSize: 10,
    fontWeight: '700',
    color: '#334155',
  },
  locationWarningCard: {
    backgroundColor: '#FFFBEB',
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#FCD34D',
    padding: 10,
    gap: 8,
  },
  locationWarningHeader: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 6,
  },
  locationWarningText: {
    flex: 1,
    fontSize: 11.5,
    color: '#78350F',
    lineHeight: 16,
  },
  locationWarningActions: {
    flexDirection: 'row',
    gap: 8,
  },
  locPrimaryBtn: {
    backgroundColor: '#92400E',
    paddingHorizontal: 11,
    paddingVertical: 6,
    borderRadius: 9,
  },
  locPrimaryBtnText: {
    fontSize: 11,
    fontWeight: '700',
    color: '#FFFFFF',
  },
  locSecondaryBtn: {
    backgroundColor: '#FEF3C7',
    borderWidth: 1,
    borderColor: '#D97706',
    paddingHorizontal: 11,
    paddingVertical: 6,
    borderRadius: 9,
  },
  locSecondaryBtnText: {
    fontSize: 11,
    fontWeight: '700',
    color: '#92400E',
  },
  geofenceCard: {
    borderRadius: 12,
    paddingHorizontal: 11,
    paddingVertical: 8,
    borderWidth: 1,
    gap: 3,
  },
  geofenceAwas: {
    backgroundColor: '#FEF2F2',
    borderColor: '#EF4444',
  },
  geofenceSiaga: {
    backgroundColor: '#F0F9FF',
    borderColor: '#0284C7',
  },
  geofenceWaspada: {
    backgroundColor: '#FFFBEB',
    borderColor: '#D97706',
  },
  geofenceHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  geofencePulseDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: '#DC2626',
  },
  geofenceTitle: {
    fontSize: 11,
    fontWeight: '800',
    color: '#991B1B',
    flex: 1,
  },
  geofenceAdvisory: {
    fontSize: 11,
    color: '#334155',
    lineHeight: 15,
  },
});
