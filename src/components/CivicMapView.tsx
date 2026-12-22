import React, {
  memo,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import MapView, { Circle, Marker, Region } from 'react-native-maps';
import { Ionicons } from '@expo/vector-icons';
import {
  CivicReportWithDistance,
  Coordinates,
  DisasterHazardZone,
  RadiusFilterKm,
} from '@/types/report';
import { DEFAULT_CITY_CENTER } from '@/data/dummyReports';
import { CategoryMarker } from '@/components/CategoryMarker';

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

const HAZARD_COLORS = {
  awas: {
    stroke: 'rgba(185, 28, 28, 0.85)',
    fill: 'rgba(220, 38, 38, 0.16)',
  },
  siaga: {
    stroke: 'rgba(3, 105, 161, 0.85)',
    fill: 'rgba(2, 132, 199, 0.15)',
  },
  waspada: {
    stroke: 'rgba(180, 83, 9, 0.85)',
    fill: 'rgba(245, 158, 11, 0.14)',
  },
} as const;

function CivicMapViewComponent({
  reports,
  userLocation,
  isSimulatedLocation,
  selectedReportId,
  radiusFilterKm,
  hazardZones,
  showHazardZones,
  onSelectReport,
  onToggleHazardZones,
  onRecenterUser,
}: CivicMapViewProps) {
  const mapRef = useRef<MapView | null>(null);
  const lastCenteredTargetRef = useRef<string>('none');
  const lastAnimatedReportIdRef = useRef<string | null>(null);
  const [isMapReady, setIsMapReady] = useState<boolean>(false);

  const initialRegion: Region = useMemo(() => {
    const center = userLocation ?? DEFAULT_CITY_CENTER;
    return {
      latitude: center.latitude,
      longitude: center.longitude,
      latitudeDelta: 0.045,
      longitudeDelta: 0.045,
    };
    // Initial region hanya dievaluasi saat pertama mount
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleMapReady = useCallback(() => {
    setIsMapReady(true);
  }, []);

  // Pusatkan peta setelah MapView siap saat sinyal GPS pertama diterima serta setiap kali mode Simulasi Kota <-> Pakai GPS berpindah
  useEffect(() => {
    if (!isMapReady || !userLocation) return;
    const targetKey = isSimulatedLocation
      ? `simulated:${userLocation.latitude.toFixed(
          6
        )},${userLocation.longitude.toFixed(6)}`
      : 'gps';
    if (lastCenteredTargetRef.current === targetKey) {
      return;
    }
    lastCenteredTargetRef.current = targetKey;
    mapRef.current?.animateToRegion(
      {
        latitude: userLocation.latitude,
        longitude: userLocation.longitude,
        latitudeDelta: 0.038,
        longitudeDelta: 0.038,
      },
      450
    );
  }, [isMapReady, isSimulatedLocation, userLocation]);

  // Sinkronisasi dua arah: ketuk kartu di daftar -> kamera peta menyorot marker terkait tepat satu kali per pilihan baru
  useEffect(() => {
    if (!selectedReportId) {
      lastAnimatedReportIdRef.current = null;
      return;
    }
    if (!isMapReady || lastAnimatedReportIdRef.current === selectedReportId) {
      return;
    }
    const target = reports.find((r) => r.id === selectedReportId);
    if (!target) return;

    lastAnimatedReportIdRef.current = selectedReportId;
    mapRef.current?.animateToRegion(
      {
        latitude: target.coordinates.latitude,
        longitude: target.coordinates.longitude,
        latitudeDelta: 0.018,
        longitudeDelta: 0.018,
      },
      380
    );
  }, [isMapReady, reports, selectedReportId]);

  const handleMarkerSelect = useCallback(
    (reportId: string) => {
      onSelectReport(reportId);
    },
    [onSelectReport]
  );

  const handleMapPress = useCallback(() => {
    onSelectReport(null);
  }, [onSelectReport]);

  const handleFocusUser = useCallback(() => {
    onRecenterUser();
    const target = userLocation ?? DEFAULT_CITY_CENTER;
    mapRef.current?.animateToRegion(
      {
        latitude: target.latitude,
        longitude: target.longitude,
        latitudeDelta: 0.032,
        longitudeDelta: 0.032,
      },
      400
    );
  }, [onRecenterUser, userLocation]);

  return (
    <View style={styles.container}>
      <MapView
        ref={mapRef}
        style={styles.map}
        initialRegion={initialRegion}
        onMapReady={handleMapReady}
        showsUserLocation={!isSimulatedLocation}
        showsMyLocationButton={false}
        showsCompass
        toolbarEnabled={false}
        onPress={handleMapPress}
      >
        {/* Lingkaran Filter Radius Aktif (1, 3, atau 5 km dari posisi warga) */}
        {userLocation && radiusFilterKm !== null && (
          <Circle
            center={{
              latitude: userLocation.latitude,
              longitude: userLocation.longitude,
            }}
            radius={radiusFilterKm * 1000}
            strokeColor="rgba(15, 61, 62, 0.7)"
            strokeWidth={2}
            fillColor="rgba(15, 118, 110, 0.08)"
          />
        )}

        {/* Lingkaran Geofencing Area Rawan Bencana (Topik B SDG 11) */}
        {showHazardZones &&
          hazardZones.map((zone) => {
            const palette = HAZARD_COLORS[zone.riskLevel];
            return (
              <Circle
                key={zone.id}
                center={{
                  latitude: zone.center.latitude,
                  longitude: zone.center.longitude,
                }}
                radius={zone.radiusMeters}
                strokeColor={palette.stroke}
                strokeWidth={2}
                fillColor={palette.fill}
              />
            );
          })}

        {/* Pin posisi pengguna saat menggunakan mode Simulasi Pusat Kota di Emulator */}
        {userLocation && isSimulatedLocation && (
          <Marker
            coordinate={{
              latitude: userLocation.latitude,
              longitude: userLocation.longitude,
            }}
            tracksViewChanges={false}
            title="Posisi Warga (Simulasi)"
            description="Titik referensi perhitungan jarak Haversine"
          >
            <View style={styles.simulatedUserDotOuter}>
              <View style={styles.simulatedUserDotInner} />
            </View>
          </Marker>
        )}

        {/* Marker Kustom Laporan Warga per Kategori */}
        {reports.map((report) => (
          <CategoryMarker
            key={report.id}
            report={report}
            isSelected={report.id === selectedReportId}
            onSelect={handleMarkerSelect}
          />
        ))}
      </MapView>

      {/* Kontrol Mengambang Peta */}
      <View style={styles.floatingControls}>
        <Pressable
          onPress={onToggleHazardZones}
          style={[
            styles.controlButton,
            showHazardZones && styles.controlButtonActive,
          ]}
          accessibilityRole="button"
          accessibilityLabel="Tampilkan atau sembunyikan zona rawan bencana"
        >
          <Ionicons
            name="shield-checkmark"
            size={16}
            color={showHazardZones ? '#FFFFFF' : '#0F172A'}
          />
          <Text
            style={[
              styles.controlButtonText,
              showHazardZones && styles.controlButtonTextActive,
            ]}
          >
            Geofence
          </Text>
        </Pressable>

        <Pressable
          onPress={handleFocusUser}
          style={styles.controlButton}
          accessibilityRole="button"
          accessibilityLabel="Pusatkan peta ke lokasi saya"
        >
          <Ionicons name="locate" size={17} color="#0F3D3E" />
          <Text style={styles.controlButtonText}>Posisi Saya</Text>
        </Pressable>
      </View>

      {/* Ringkasan Jumlah Marker Terfilter */}
      <View style={styles.countChip}>
        <Text style={styles.countChipText}>
          {reports.length} titik laporan
          {radiusFilterKm ? ` · ≤ ${radiusFilterKm} km` : ''}
        </Text>
      </View>
    </View>
  );
}

export const CivicMapView = memo(CivicMapViewComponent);

const styles = StyleSheet.create({
  container: {
    flex: 1,
    overflow: 'hidden',
    borderRadius: 16,
    backgroundColor: '#E2E8F0',
  },
  map: {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
  },
  floatingControls: {
    position: 'absolute',
    top: 10,
    right: 10,
    gap: 8,
  },
  controlButton: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 11,
    paddingVertical: 8,
    borderRadius: 20,
    backgroundColor: 'rgba(255, 255, 255, 0.94)',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.16,
    shadowRadius: 3,
    elevation: 3,
  },
  controlButtonActive: {
    backgroundColor: '#0F3D3E',
  },
  controlButtonText: {
    fontSize: 12,
    fontWeight: '700',
    color: '#0F172A',
  },
  controlButtonTextActive: {
    color: '#FFFFFF',
  },
  countChip: {
    position: 'absolute',
    bottom: 10,
    left: 10,
    backgroundColor: 'rgba(15, 23, 42, 0.84)',
    paddingHorizontal: 11,
    paddingVertical: 6,
    borderRadius: 14,
  },
  countChipText: {
    color: '#F8FAFC',
    fontSize: 11,
    fontWeight: '600',
  },
  simulatedUserDotOuter: {
    width: 24,
    height: 24,
    borderRadius: 12,
    backgroundColor: 'rgba(14, 165, 233, 0.28)',
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1.5,
    borderColor: '#0284C7',
  },
  simulatedUserDotInner: {
    width: 11,
    height: 11,
    borderRadius: 6,
    backgroundColor: '#0284C7',
    borderWidth: 2,
    borderColor: '#FFFFFF',
  },
});
