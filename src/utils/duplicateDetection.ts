import { CivicReport, Coordinates, ReportCategory } from '@/types/report';
import { calculateHaversineDistanceMeters } from '@/utils/haversine';

/**
 * Ambang radius deteksi laporan duplikat sesuai Presentasi Week 9 Slide 6: 50 meter.
 */
export const DUPLICATE_RADIUS_METERS = 50;

export interface DuplicateMatch {
  report: CivicReport;
  distanceMeters: number;
}

/**
 * Mencari laporan aktif sejenis (kategori sama dan status belum selesai) dalam radius <= 50 m
 * sebelum laporan baru dikirim oleh warga.
 */
export function findNearbyDuplicateReports(
  existingReports: CivicReport[],
  candidateCoords: Coordinates | null,
  category: ReportCategory,
  thresholdMeters: number = DUPLICATE_RADIUS_METERS
): DuplicateMatch[] {
  if (!candidateCoords) {
    return [];
  }

  const matches: DuplicateMatch[] = [];

  for (const report of existingReports) {
    if (report.category !== category) continue;
    if (report.status === 'selesai') continue;

    try {
      const distanceMeters = calculateHaversineDistanceMeters(
        candidateCoords,
        report.coordinates
      );
      if (distanceMeters <= thresholdMeters) {
        matches.push({
          report,
          distanceMeters: Math.round(distanceMeters),
        });
      }
    } catch {
      // Abaikan laporan dengan koordinat korup tanpa menggagalkan pengiriman
    }
  }

  return matches.sort((a, b) => a.distanceMeters - b.distanceMeters);
}
