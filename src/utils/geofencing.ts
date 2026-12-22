import {
  Coordinates,
  DisasterHazardZone,
  GeofenceAlertResult,
  HazardRiskLevel,
} from '@/types/report';
import { calculateHaversineDistanceMeters } from '@/utils/haversine';

const RISK_PRIORITY: Record<HazardRiskLevel, number> = {
  awas: 3,
  siaga: 2,
  waspada: 1,
};

/**
 * Mengevaluasi posisi pengguna terhadap seluruh zona Geofencing Area Rawan Bencana.
 * Mengembalikan daftar zona aktif (di dalam radius atau mendekati batas 1.25x radius).
 */
export function evaluateHazardGeofences(
  userLocation: Coordinates | null,
  zones: DisasterHazardZone[]
): GeofenceAlertResult[] {
  if (!userLocation || zones.length === 0) {
    return [];
  }

  const alerts: GeofenceAlertResult[] = [];

  for (const zone of zones) {
    try {
      const distanceMeters = calculateHaversineDistanceMeters(
        userLocation,
        zone.center
      );
      const isInside = distanceMeters <= zone.radiusMeters;
      const isNearBoundary =
        !isInside && distanceMeters <= zone.radiusMeters * 1.25;

      if (isInside || isNearBoundary) {
        alerts.push({
          zone,
          distanceMeters: Math.round(distanceMeters),
          isInside,
          isNearBoundary,
        });
      }
    } catch {
      // Abaikan zona dengan koordinat tidak valid
    }
  }

  return alerts.sort((a, b) => {
    if (a.isInside !== b.isInside) {
      return a.isInside ? -1 : 1;
    }
    const riskDiff =
      RISK_PRIORITY[b.zone.riskLevel] - RISK_PRIORITY[a.zone.riskLevel];
    if (riskDiff !== 0) {
      return riskDiff;
    }
    return a.distanceMeters - b.distanceMeters;
  });
}

/**
 * Menghitung distanceInterval adaptif (dalam meter) berdasarkan kecepatan gerak perangkat (m/s).
 * - Diam / kecepatan tidak diketahui (< 0.5 m/s): 20 m (sesuai baseline Presentasi Week 9 Slide 3)
 * - Berjalan kaki inspeksi lapangan (0.5 - 2.5 m/s): 10 m (presisi tinggi untuk pelaporan titik kerusakan)
 * - Bersepeda / lalu lintas padat (2.5 - 10 m/s): 25 m
 * - Berkendara cepat (> 10 m/s): 50 m (hemat baterai)
 */
export function computeAdaptiveDistanceInterval(
  speedMetersPerSecond: number | null | undefined
): number {
  if (
    speedMetersPerSecond === null ||
    speedMetersPerSecond === undefined ||
    !Number.isFinite(speedMetersPerSecond) ||
    speedMetersPerSecond < 0.5
  ) {
    return 20;
  }

  if (speedMetersPerSecond <= 2.5) {
    return 10;
  }

  if (speedMetersPerSecond <= 10) {
    return 25;
  }

  return 50;
}
