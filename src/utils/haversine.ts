import {
  CivicReport,
  CivicReportWithDistance,
  Coordinates,
  RadiusFilterKm,
} from '@/types/report';

/**
 * Radius rata-rata bumi dalam kilometer sesuai Presentasi Week 9 Slide 5.
 */
export const EARTH_RADIUS_KM = 6371;

export function degreesToRadians(degrees: number): number {
  return (degrees * Math.PI) / 180;
}

function isValidCoordinate(coord: Coordinates | null | undefined): coord is Coordinates {
  if (!coord) return false;
  const { latitude, longitude } = coord;
  return (
    Number.isFinite(latitude) &&
    Number.isFinite(longitude) &&
    latitude >= -90 &&
    latitude <= 90 &&
    longitude >= -180 &&
    longitude <= 180
  );
}

/**
 * Menghitung jarak busur permukaan bumi antara dua koordinat menggunakan Formulasi Haversine:
 *   a = sin²(Δφ/2) + cos(φ1) · cos(φ2) · sin²(Δλ/2)
 *   d = 2R · asin(√a)
 *
 * @returns jarak dalam kilometer (km)
 */
export function calculateHaversineDistanceKm(
  pointA: Coordinates,
  pointB: Coordinates
): number {
  if (!isValidCoordinate(pointA) || !isValidCoordinate(pointB)) {
    throw new Error('Koordinat tidak valid untuk perhitungan Haversine.');
  }

  if (
    pointA.latitude === pointB.latitude &&
    pointA.longitude === pointB.longitude
  ) {
    return 0;
  }

  const dLat = degreesToRadians(pointB.latitude - pointA.latitude);
  const dLon = degreesToRadians(pointB.longitude - pointA.longitude);
  const lat1 = degreesToRadians(pointA.latitude);
  const lat2 = degreesToRadians(pointB.latitude);

  const sinHalfLat = Math.sin(dLat / 2);
  const sinHalfLon = Math.sin(dLon / 2);

  const a =
    sinHalfLat * sinHalfLat +
    Math.cos(lat1) * Math.cos(lat2) * sinHalfLon * sinHalfLon;

  // Clamp [0, 1] untuk mencegah NaN akibat pembulatan floating-point pada titik antipodal
  const clampedA = Math.min(1, Math.max(0, a));
  return 2 * EARTH_RADIUS_KM * Math.asin(Math.sqrt(clampedA));
}

export function calculateHaversineDistanceMeters(
  pointA: Coordinates,
  pointB: Coordinates
): number {
  return calculateHaversineDistanceKm(pointA, pointB) * 1000;
}

/**
 * Fungsi kompatibilitas dari prototipe awal (`initial/src/utils/haversine.ts`).
 * @returns jarak great-circle dalam kilometer (km)
 */
export function haversine(
  lat1: number,
  lng1: number,
  lat2: number,
  lng2: number
): number {
  return calculateHaversineDistanceKm(
    { latitude: lat1, longitude: lng1 },
    { latitude: lat2, longitude: lng2 }
  );
}

/**
 * Memformat jarak dalam meter (m) jika < 1 km, atau kilometer (km) jika >= 1 km
 * sesuai Presentasi Week 9 Slide 6.
 */
export function formatDistance(distanceKm: number | null): string {
  if (distanceKm === null || !Number.isFinite(distanceKm) || distanceKm < 0) {
    return 'Jarak belum tersedia';
  }
  const meters = distanceKm * 1000;
  if (meters < 1000) {
    return `${Math.round(meters)} m`;
  }
  return `${distanceKm < 10 ? distanceKm.toFixed(2) : distanceKm.toFixed(1)} km`;
}

/**
 * Menghitung jarak tiap laporan dari lokasi pengguna dan mengurutkan dari yang terdekat.
 * Jika lokasi pengguna belum tersedia, diurutkan berdasarkan waktu laporan terbaru.
 */
export function enrichAndSortReportsByDistance(
  reports: CivicReport[],
  userLocation: Coordinates | null
): CivicReportWithDistance[] {
  const hasValidUser = isValidCoordinate(userLocation);

  const enriched: CivicReportWithDistance[] = reports.map((report) => {
    if (!hasValidUser || !isValidCoordinate(report.coordinates)) {
      return {
        ...report,
        distanceKm: null,
        distanceMeters: null,
        distanceFormatted: 'Lokasi belum aktif',
      };
    }

    const distanceKm = calculateHaversineDistanceKm(userLocation, report.coordinates);
    return {
      ...report,
      distanceKm,
      distanceMeters: Math.round(distanceKm * 1000),
      distanceFormatted: formatDistance(distanceKm),
    };
  });

  return enriched.sort((a, b) => {
    if (a.distanceKm !== null && b.distanceKm !== null) {
      if (a.distanceKm !== b.distanceKm) {
        return a.distanceKm - b.distanceKm;
      }
    } else if (a.distanceKm !== null) {
      return -1;
    } else if (b.distanceKm !== null) {
      return 1;
    }
    return new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime();
  });
}

/**
 * Membatasi daftar laporan dan marker peta berdasarkan filter radius (1, 3, 5 km, atau Semua).
 * Jika lokasi pengguna belum tersedia (distanceKm === null), laporan tetap ditampilkan agar
 * pengguna tetap dapat menelusuri data dalam mode tanpa GPS.
 */
export function filterReportsByRadius(
  reports: CivicReportWithDistance[],
  radiusKm: RadiusFilterKm
): CivicReportWithDistance[] {
  if (radiusKm === null) {
    return reports;
  }
  return reports.filter((report) => {
    if (report.distanceKm === null) {
      return true;
    }
    return report.distanceKm <= radiusKm;
  });
}
