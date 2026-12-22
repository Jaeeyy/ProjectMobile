export interface Coordinates {
  latitude: number;
  longitude: number;
  accuracy?: number | null;
  speed?: number | null;
  timestamp?: number;
}

/**
 * Enam kategori laporan sesuai spesifikasi CivicReport (Presentasi Week 9 Slide 4).
 */
export type ReportCategory =
  | 'jalan_rusak'
  | 'sampah'
  | 'banjir'
  | 'lampu_mati'
  | 'fasilitas_rusak'
  | 'bencana';

export type ReportSeverity = 'rendah' | 'sedang' | 'tinggi' | 'kritis';

export type ReportStatus = 'dilaporkan' | 'diproses' | 'selesai';

export type ReportSyncStatus = 'synced' | 'pending_sync' | 'local_only';

/**
 * Filter radius sesuai Presentasi Week 9 Slide 6: Semua (null), 1 km, 3 km, 5 km.
 */
export type RadiusFilterKm = null | 1 | 3 | 5;

export interface CategoryMeta {
  id: ReportCategory;
  label: string;
  emoji: string;
  color: string;
  softBg: string;
  iconName:
    | 'construct'
    | 'trash'
    | 'water'
    | 'bulb'
    | 'business'
    | 'warning';
  defaultSeverity: ReportSeverity;
  description: string;
}

/**
 * Warna marker kustom per kategori sesuai Presentasi Week 9 Slide 4,
 * dilengkapi emoji dari prototipe awal (initial).
 */
export const REPORT_CATEGORIES: Record<ReportCategory, CategoryMeta> = {
  jalan_rusak: {
    id: 'jalan_rusak',
    label: 'Jalan rusak',
    emoji: '🕳️',
    color: '#C2410C',
    softBg: '#FFEDD5',
    iconName: 'construct',
    defaultSeverity: 'tinggi',
    description: 'Lubang jalan, aspal ambles, atau trotoar membahayakan pengguna.',
  },
  sampah: {
    id: 'sampah',
    label: 'Sampah',
    emoji: '🗑️',
    color: '#3F7D20',
    softBg: '#DCFCE7',
    iconName: 'trash',
    defaultSeverity: 'sedang',
    description: 'Penumpukan sampah liar atau TPS meluap di ruang publik.',
  },
  banjir: {
    id: 'banjir',
    label: 'Banjir',
    emoji: '🌊',
    color: '#0369A1',
    softBg: '#E0F2FE',
    iconName: 'water',
    defaultSeverity: 'tinggi',
    description: 'Genangan banjir, luapan sungai, atau drainase tersumbat.',
  },
  lampu_mati: {
    id: 'lampu_mati',
    label: 'Lampu mati',
    emoji: '💡',
    color: '#92400E',
    softBg: '#FEF3C7',
    iconName: 'bulb',
    defaultSeverity: 'sedang',
    description: 'Penerangan Jalan Umum (PJU) padam atau kabel terbuka.',
  },
  fasilitas_rusak: {
    id: 'fasilitas_rusak',
    label: 'Fasilitas rusak',
    emoji: '🛠️',
    color: '#6D28D9',
    softBg: '#EDE9FE',
    iconName: 'business',
    defaultSeverity: 'sedang',
    description: 'Halte, jembatan penyeberangan, taman kota, atau rambu rusak.',
  },
  bencana: {
    id: 'bencana',
    label: 'Bencana',
    emoji: '⚠️',
    color: '#B91C1C',
    softBg: '#FEE2E2',
    iconName: 'warning',
    defaultSeverity: 'kritis',
    description: 'Tanah longsor, pohon tumbang, kebakaran, atau darurat bencana.',
  },
};

export const CATEGORY_LIST: CategoryMeta[] = Object.values(REPORT_CATEGORIES);

export const RADIUS_OPTIONS: { label: string; value: RadiusFilterKm }[] = [
  { label: 'Semua', value: null },
  { label: '1 km', value: 1 },
  { label: '3 km', value: 3 },
  { label: '5 km', value: 5 },
];

export interface PhotoWatermarkMeta {
  capturedAtIso: string;
  capturedAtDisplay: string;
  latitude: number;
  longitude: number;
  accuracyMeters: number | null;
  reporterMaskedNik: string;
  watermarkedUri: string;
  originalUri?: string;
}

export interface CivicReport {
  id: string;
  title: string;
  description: string;
  category: ReportCategory;
  severity: ReportSeverity;
  status: ReportStatus;
  syncStatus: ReportSyncStatus;
  coordinates: Coordinates;
  address: string;
  createdAt: string;
  reporterName: string;
  reporterMaskedNik?: string;
  upvotes: number;
  photoUri?: string;
  watermark?: PhotoWatermarkMeta;
}

export interface CivicReportWithDistance extends CivicReport {
  distanceKm: number | null;
  distanceMeters: number | null;
  distanceFormatted: string;
}

export type HazardRiskLevel = 'waspada' | 'siaga' | 'awas';

export interface DisasterHazardZone {
  id: string;
  name: string;
  hazardType: 'banjir' | 'longsor' | 'infrastruktur_kritis';
  riskLevel: HazardRiskLevel;
  center: Coordinates;
  radiusMeters: number;
  advisory: string;
}

export interface GeofenceAlertResult {
  zone: DisasterHazardZone;
  distanceMeters: number;
  isInside: boolean;
  isNearBoundary: boolean;
}

export interface CitizenCredential {
  fullName: string;
  nik: string;
  phone: string;
  authToken: string;
  verifiedAt: string;
}

export type VaultDocumentKind =
  | 'watermarked_photo'
  | 'photo_metadata'
  | 'offline_queue'
  | 'exported_report'
  | 'disaster_sop'
  | 'cache_snapshot';

export interface VaultDocumentItem {
  id: string;
  fileName: string;
  relativePath: string;
  uri: string;
  kind: VaultDocumentKind;
  sizeBytes: number;
  createdAt: string;
  relatedReportId?: string;
  summary?: string;
}

export interface RealtimeReportEvent {
  type: 'NEW_REPORT' | 'STATUS_UPDATED' | 'UPVOTE_UPDATED' | 'REPORT_DELETED';
  report: CivicReport;
  receivedAt: string;
  source: 'supabase' | 'simulated_stream';
}

/**
 * Tipe & mapper kompatibilitas dari prototipe awal (folder `initial`).
 */
export type InitialCategory =
  | 'jalan'
  | 'sampah'
  | 'banjir'
  | 'lampu'
  | 'fasilitas'
  | 'bencana';

export type InitialStatus = 'pending' | 'diproses' | 'selesai';

export interface LegacyCoords {
  lat: number;
  lng: number;
}

export interface InitialReport {
  id: string;
  title: string;
  description: string;
  category: InitialCategory;
  status: InitialStatus;
  lat: number;
  lng: number;
  createdAt: string;
}

export type CityPresetId = 'malang' | 'bandung';

export interface CityPreset {
  id: CityPresetId;
  label: string;
  coords: Coordinates;
}

export function mapInitialCategory(cat: InitialCategory): ReportCategory {
  switch (cat) {
    case 'jalan':
      return 'jalan_rusak';
    case 'lampu':
      return 'lampu_mati';
    case 'fasilitas':
      return 'fasilitas_rusak';
    case 'sampah':
    case 'banjir':
    case 'bencana':
      return cat;
  }
}

export function mapInitialStatus(status: InitialStatus): ReportStatus {
  if (status === 'pending') {
    return 'dilaporkan';
  }
  return status;
}

export function normalizeInitialReport(
  raw: InitialReport,
  enrichment?: {
    idPrefix?: string;
    address?: string;
    reporterName?: string;
    reporterMaskedNik?: string;
    upvotes?: number;
  }
): CivicReport {
  const category = mapInitialCategory(raw.category);
  const status = mapInitialStatus(raw.status);
  const prefix = enrichment?.idPrefix;
  const normalizedId = prefix
    ? `${prefix}-${raw.id.padStart(3, '0')}`
    : raw.id;

  return {
    id: normalizedId,
    title: raw.title,
    description: raw.description,
    category,
    severity: REPORT_CATEGORIES[category].defaultSeverity,
    status,
    syncStatus: 'synced',
    coordinates: {
      latitude: raw.lat,
      longitude: raw.lng,
    },
    address:
      enrichment?.address ??
      `Kota Malang (${raw.lat.toFixed(4)}, ${raw.lng.toFixed(4)})`,
    createdAt: raw.createdAt,
    reporterName: enrichment?.reporterName ?? 'Warga Kota Malang',
    reporterMaskedNik: enrichment?.reporterMaskedNik,
    upvotes: enrichment?.upvotes ?? 1,
  };
}
