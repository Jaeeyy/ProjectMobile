import {
  CivicReport,
  Coordinates,
  ReportCategory,
  ReportStatus,
  REPORT_CATEGORIES,
} from '@/types/report';
import {
  DEFAULT_CITY_CENTER,
  DISASTER_HAZARD_ZONES,
} from '@/data/dummyReports';
import {
  enrichAndSortReportsByDistance,
  filterReportsByRadius,
} from '@/utils/haversine';
import { evaluateHazardGeofences } from '@/utils/geofencing';
import {
  DUPLICATE_RADIUS_METERS,
  findNearbyDuplicateReports,
} from '@/utils/duplicateDetection';
import { executeReportFilter } from '@/services/searchPipeline';

/**
 * Anggaran waktu satu frame layar pada 60 FPS (16-Millisecond Mandate).
 */
export const FRAME_BUDGET_MS = 16.67;

export interface StepTimingResult {
  label: string;
  durationMs: number;
  withinBudget: boolean;
}

export interface SpatialAuditSummary {
  reportCount: number;
  frameBudgetMs: number;
  steps: StepTimingResult[];
  totalMs: number;
  maxStepMs: number;
  withinBudget: boolean;
  measuredAt: string;
}

function nowMs(): number {
  if (
    typeof globalThis.performance !== 'undefined' &&
    typeof globalThis.performance.now === 'function'
  ) {
    return globalThis.performance.now();
  }
  return Date.now();
}

/**
 * Mengukur durasi eksekusi fungsi sinkron dalam milidetik.
 */
export function measureExecutionMs<T>(
  label: string,
  fn: () => T
): { label: string; durationMs: number; result: T } {
  const start = nowMs();
  const result = fn();
  const end = nowMs();
  return {
    label,
    durationMs: Number(Math.max(0, end - start).toFixed(3)),
    result,
  };
}

const DETERMINISTIC_CATEGORIES: ReportCategory[] = [
  'jalan_rusak',
  'sampah',
  'banjir',
  'lampu_mati',
  'fasilitas_rusak',
  'bencana',
];

const DETERMINISTIC_STATUSES: ReportStatus[] = [
  'dilaporkan',
  'diproses',
  'selesai',
];

/**
 * Menghasilkan dataset sintetis secara deterministik (tanpa Math.random)
 * untuk keperluan profiling 16-Millisecond Mandate yang dapat direproduksi.
 */
export function generateSyntheticReports(
  count: number,
  center: Coordinates = DEFAULT_CITY_CENTER
): CivicReport[] {
  const safeCount = Math.max(1, Math.floor(count));
  const reports: CivicReport[] = [];
  const baseTimestamp = Date.parse('2026-12-01T00:00:00.000Z');

  for (let i = 0; i < safeCount; i += 1) {
    const category =
      DETERMINISTIC_CATEGORIES[i % DETERMINISTIC_CATEGORIES.length];
    const status = DETERMINISTIC_STATUSES[i % DETERMINISTIC_STATUSES.length];
    // Pola spiral deterministik dalam radius ~0.1–6 km sekitar titik pusat
    const angle = i * 0.6180339887 * Math.PI * 2;
    const radialStep = ((i % 25) + 1) * 0.0021;
    const lat = Number(
      (center.latitude + Math.sin(angle) * radialStep).toFixed(6)
    );
    const lng = Number(
      (center.longitude + Math.cos(angle) * radialStep).toFixed(6)
    );

    reports.push({
      id: `prof-${String(i + 1).padStart(4, '0')}`,
      title: `Laporan Audit ${REPORT_CATEGORIES[category].label} #${i + 1}`,
      description:
        'Titik uji performa spasial deterministik untuk audit 16ms Mandate.',
      category,
      severity: REPORT_CATEGORIES[category].defaultSeverity,
      status,
      syncStatus: 'synced',
      coordinates: { latitude: lat, longitude: lng },
      address: `Koridor Uji Sektor ${(i % 12) + 1}`,
      createdAt: new Date(baseTimestamp + i * 60_000).toISOString(),
      reporterName: `Relawan Uji ${(i % 7) + 1}`,
      upvotes: (i % 40) + 1,
    });
  }

  return reports;
}

/**
 * Menjalankan audit waktu komputasi spasial & penapisan reaktif terhadap anggaran 16.67 ms (60 FPS).
 */
export function runSpatialFrameBudgetAudit(
  reportCount: number = 250,
  center: Coordinates = DEFAULT_CITY_CENTER
): SpatialAuditSummary {
  const dataset = generateSyntheticReports(reportCount, center);

  const sortStep = measureExecutionMs(
    `Haversine Sort (${reportCount} laporan)`,
    () => enrichAndSortReportsByDistance(dataset, center)
  );

  const radiusStep = measureExecutionMs(
    'Filter Radius Spasial (≤ 3 km)',
    () => filterReportsByRadius(sortStep.result, 3)
  );

  const geofenceStep = measureExecutionMs(
    `Evaluasi Geofencing (${DISASTER_HAZARD_ZONES.length} zona)`,
    () => evaluateHazardGeofences(center, DISASTER_HAZARD_ZONES)
  );

  const duplicateStep = measureExecutionMs(
    `Deteksi Duplikat (≤ ${DUPLICATE_RADIUS_METERS} m)`,
    () =>
      findNearbyDuplicateReports(
        dataset,
        center,
        'jalan_rusak',
        DUPLICATE_RADIUS_METERS
      )
  );

  const pipelineFilterStep = measureExecutionMs(
    'Pipeline Filter (Query + Kategori + Radius)',
    () =>
      executeReportFilter({
        query: 'jalan',
        category: 'jalan_rusak',
        radiusKm: 5,
        statusFilter: 'semua',
        reports: dataset,
        userLocation: center,
      })
  );

  const rawSteps = [
    sortStep,
    radiusStep,
    geofenceStep,
    duplicateStep,
    pipelineFilterStep,
  ];

  const steps: StepTimingResult[] = rawSteps.map((s) => ({
    label: s.label,
    durationMs: s.durationMs,
    withinBudget: s.durationMs < FRAME_BUDGET_MS,
  }));

  const totalMs = Number(
    steps.reduce((acc, s) => acc + s.durationMs, 0).toFixed(3)
  );
  const maxStepMs = Number(
    steps.reduce((max, s) => (s.durationMs > max ? s.durationMs : max), 0).toFixed(3)
  );

  return {
    reportCount,
    frameBudgetMs: FRAME_BUDGET_MS,
    steps,
    totalMs,
    maxStepMs,
    withinBudget: maxStepMs < FRAME_BUDGET_MS && totalMs < FRAME_BUDGET_MS,
    measuredAt: new Date().toISOString(),
  };
}
