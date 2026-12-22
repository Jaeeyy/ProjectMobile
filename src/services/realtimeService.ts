import NetInfo, { NetInfoSubscription } from '@react-native-community/netinfo';
import { createClient, RealtimeChannel, SupabaseClient } from '@supabase/supabase-js';
import { Observable, Subject } from 'rxjs';
import {
  CivicReport,
  Coordinates,
  PhotoWatermarkMeta,
  RealtimeReportEvent,
  ReportCategory,
  ReportSeverity,
  ReportStatus,
} from '@/types/report';
import { DEFAULT_CITY_CENTER } from '@/data/dummyReports';

function getSupabaseEnv(): { url: string; anonKey: string } {
  return {
    url: process.env.EXPO_PUBLIC_SUPABASE_URL?.trim() ?? '',
    anonKey: process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY?.trim() ?? '',
  };
}

export function isSupabaseConfigured(): boolean {
  const { url, anonKey } = getSupabaseEnv();
  return url.startsWith('https://') && anonKey.length > 20;
}

let supabaseClientInstance: SupabaseClient | null = null;
let supabaseClientConfigKey: string | null = null;

export function getSupabaseClient(): SupabaseClient | null {
  if (!isSupabaseConfigured()) return null;
  const { url, anonKey } = getSupabaseEnv();
  const nextKey = `${url}::${anonKey}`;
  if (!supabaseClientInstance || supabaseClientConfigKey !== nextKey) {
    supabaseClientInstance = createClient(url, anonKey, {
      auth: {
        persistSession: false,
      },
    });
    supabaseClientConfigKey = nextKey;
  }
  return supabaseClientInstance;
}

const SIMULATED_INCOMING_TEMPLATES: {
  title: string;
  description: string;
  category: ReportCategory;
  severity: ReportSeverity;
  address: string;
  latOffset: number;
  lonOffset: number;
  reporterName: string;
}[] = [
  {
    title: 'Genangan Air Cepat Naik di Underpass Jalan Utama',
    description:
      'Laporan warga real-time: tinggi genangan mencapai 30 cm setelah hujan deras 25 menit, arus lalu lintas melambat.',
    category: 'banjir',
    severity: 'tinggi',
    address: 'Koridor Underpass Sektor Selatan (Real-Time)',
    latOffset: -0.0042,
    lonOffset: -0.0035,
    reporterName: 'Posko Warga Siaga 11',
  },
  {
    title: 'Penutup Gorong-Gorong Baja Hilang di Persimpangan',
    description:
      'Lubang drainase terbuka tanpa pembatas pengaman di tepi lajur belok kiri.',
    category: 'jalan_rusak',
    severity: 'tinggi',
    address: 'Simpang Protokol Pusat Kota (Real-Time)',
    latOffset: 0.0021,
    lonOffset: 0.0031,
    reporterName: 'Andi Setiawan',
  },
  {
    title: 'Tiang Lampu Taman Miring Pasca Angin Kencang',
    description:
      'Lampu penerangan jalur pedestrian padam dan tiang miring sekitar 20 derajat.',
    category: 'lampu_mati',
    severity: 'sedang',
    address: 'Area Jalur Pedestrian Taman Kota (Real-Time)',
    latOffset: 0.0068,
    lonOffset: 0.0024,
    reporterName: 'Dewi Anggraini',
  },
  {
    title: 'Peringatan Dini: Retakan Tanggul Kali Dekat Permukiman',
    description:
      'Rembesan air deras terlihat pada dinding penahan sungai sepanjang 4 meter.',
    category: 'bencana',
    severity: 'kritis',
    address: 'Bantaran Sungai Sektor Tengah (Real-Time)',
    latOffset: 0.0014,
    lonOffset: 0.0019,
    reporterName: 'Relawan Mitigasi RW 04',
  },
];

export interface RealtimePipelineController {
  events$: Observable<RealtimeReportEvent>;
  start: () => void;
  stop: () => void;
  isActive: () => boolean;
  emitSimulatedIncomingReport: (anchorCoords?: Coordinates | null) => RealtimeReportEvent;
  pushReportToRemoteIfConfigured: (report: CivicReport) => Promise<boolean>;
  fetchRemoteReportsIfConfigured: () => Promise<CivicReport[] | null>;
}

function parseSupabaseWatermark(raw: unknown): PhotoWatermarkMeta | undefined {
  if (!raw) return undefined;
  let candidate: unknown = raw;
  if (typeof raw === 'string') {
    try {
      candidate = JSON.parse(raw);
    } catch {
      return undefined;
    }
  }
  if (!candidate || typeof candidate !== 'object') return undefined;
  const obj = candidate as Record<string, unknown>;
  if (
    typeof obj.latitude !== 'number' ||
    typeof obj.longitude !== 'number' ||
    typeof obj.capturedAtIso !== 'string' ||
    typeof obj.capturedAtDisplay !== 'string'
  ) {
    return undefined;
  }
  return {
    capturedAtIso: obj.capturedAtIso,
    capturedAtDisplay: obj.capturedAtDisplay,
    latitude: obj.latitude,
    longitude: obj.longitude,
    accuracyMeters:
      typeof obj.accuracyMeters === 'number' ? obj.accuracyMeters : null,
    reporterMaskedNik:
      typeof obj.reporterMaskedNik === 'string'
        ? obj.reporterMaskedNik
        : 'Anonim Terlindungi',
    watermarkedUri:
      typeof obj.watermarkedUri === 'string' ? obj.watermarkedUri : '',
    originalUri:
      typeof obj.originalUri === 'string' ? obj.originalUri : undefined,
  };
}

export function mapSupabaseRowToReport(row: Record<string, unknown>): CivicReport {
  const watermark = parseSupabaseWatermark(row.watermark_json);
  return {
    id: String(row.id ?? `sup-${Date.now()}`),
    title: String(row.title ?? 'Laporan Warga'),
    description: String(row.description ?? ''),
    category: (row.category as ReportCategory) ?? 'fasilitas_rusak',
    severity: (row.severity as ReportSeverity) ?? 'sedang',
    status: (row.status as ReportStatus) ?? 'dilaporkan',
    syncStatus: 'synced',
    coordinates: {
      latitude: Number(row.latitude ?? DEFAULT_CITY_CENTER.latitude),
      longitude: Number(row.longitude ?? DEFAULT_CITY_CENTER.longitude),
    },
    address: String(row.address ?? 'Lokasi Terlapor'),
    createdAt: String(row.created_at ?? new Date().toISOString()),
    reporterName: String(row.reporter_name ?? 'Warga Terverifikasi'),
    reporterMaskedNik: watermark?.reporterMaskedNik,
    upvotes: Number(row.upvotes ?? 0),
    photoUri: row.photo_uri ? String(row.photo_uri) : undefined,
    watermark,
  };
}

export function parseSupabasePostgresChange(payload: {
  eventType: string;
  new?: Record<string, unknown> | null;
  old?: Record<string, unknown> | null;
}): RealtimeReportEvent | null {
  if (payload.eventType === 'DELETE') {
    const oldRow = payload.old;
    if (!oldRow || typeof oldRow.id !== 'string' || oldRow.id.trim().length === 0) {
      return null;
    }
    return {
      type: 'REPORT_DELETED',
      report: mapSupabaseRowToReport(oldRow),
      receivedAt: new Date().toISOString(),
      source: 'supabase',
    };
  }

  const newRow = payload.new;
  if (!newRow || typeof newRow.id !== 'string' || newRow.id.trim().length === 0) {
    return null;
  }

  return {
    type: payload.eventType === 'INSERT' ? 'NEW_REPORT' : 'STATUS_UPDATED',
    report: mapSupabaseRowToReport(newRow),
    receivedAt: new Date().toISOString(),
    source: 'supabase',
  };
}

/**
 * Milestone 3 Deliverables 2 & 3:
 * Mengelola kanal pembaruan data real-time (Supabase Event / RxJS Stream)
 * serta pemantauan status jaringan untuk Graceful Offline Fallbacks.
 */
export function createRealtimePipelineController(
  clientProvider: () => SupabaseClient | null = getSupabaseClient
): RealtimePipelineController {
  const eventSubject = new Subject<RealtimeReportEvent>();
  let supabaseChannel: RealtimeChannel | null = null;
  let streamActive = false;
  let simCursor = 0;

  return {
    events$: eventSubject.asObservable(),

    start() {
      streamActive = true;
      const client = clientProvider();
      if (!client || supabaseChannel) return;

      supabaseChannel = client
        .channel('public:reports:feed')
        .on(
          'postgres_changes',
          { event: '*', schema: 'public', table: 'reports' },
          (payload) => {
            const parsedEvent = parseSupabasePostgresChange({
              eventType: payload.eventType,
              new: payload.new as Record<string, unknown> | undefined,
              old: payload.old as Record<string, unknown> | undefined,
            });
            if (!parsedEvent) return;

            eventSubject.next(parsedEvent);
          }
        )
        .subscribe();
    },

    stop() {
      streamActive = false;
      if (supabaseChannel) {
        const client = clientProvider();
        if (client) {
          void client.removeChannel(supabaseChannel);
        }
        supabaseChannel = null;
      }
    },

    isActive() {
      return streamActive;
    },

    emitSimulatedIncomingReport(anchorCoords?: Coordinates | null): RealtimeReportEvent {
      const template =
        SIMULATED_INCOMING_TEMPLATES[
          simCursor % SIMULATED_INCOMING_TEMPLATES.length
        ];
      simCursor += 1;

      const base = anchorCoords ?? DEFAULT_CITY_CENTER;
      const nowIso = new Date().toISOString();

      const report: CivicReport = {
        id: `rt-${Date.now()}-${simCursor}`,
        title: template.title,
        description: template.description,
        category: template.category,
        severity: template.severity,
        status: 'dilaporkan',
        syncStatus: 'synced',
        coordinates: {
          latitude: Number((base.latitude + template.latOffset).toFixed(6)),
          longitude: Number((base.longitude + template.lonOffset).toFixed(6)),
        },
        address: template.address,
        createdAt: nowIso,
        reporterName: template.reporterName,
        reporterMaskedNik: '3273********9012',
        upvotes: 1,
      };

      const event: RealtimeReportEvent = {
        type: 'NEW_REPORT',
        report,
        receivedAt: nowIso,
        source: 'simulated_stream',
      };

      eventSubject.next(event);
      return event;
    },

    async pushReportToRemoteIfConfigured(report: CivicReport): Promise<boolean> {
      const client = clientProvider();
      if (!client) {
        // Mode lokal / simulated stream: dianggap sukses tersinkron saat perangkat online
        return true;
      }

      try {
        const { error } = await client.from('reports').upsert({
          id: report.id,
          title: report.title,
          description: report.description,
          category: report.category,
          severity: report.severity,
          status: report.status,
          latitude: report.coordinates.latitude,
          longitude: report.coordinates.longitude,
          address: report.address,
          reporter_name: report.reporterName,
          photo_uri: report.photoUri ?? null,
          watermark_json: report.watermark ?? null,
          upvotes: report.upvotes,
          created_at: report.createdAt,
        });

        return !error;
      } catch {
        return false;
      }
    },

    async fetchRemoteReportsIfConfigured(): Promise<CivicReport[] | null> {
      const client = clientProvider();
      if (!client) {
        return null;
      }

      try {
        const { data, error } = await client
          .from('reports')
          .select('*')
          .order('created_at', { ascending: false })
          .limit(200);

        if (error || !Array.isArray(data)) {
          return null;
        }

        return data
          .filter(
            (row): row is Record<string, unknown> =>
              Boolean(row) &&
              typeof row === 'object' &&
              typeof (row as Record<string, unknown>).id === 'string' &&
              String((row as Record<string, unknown>).id).trim().length > 0
          )
          .map((row) => mapSupabaseRowToReport(row));
      } catch {
        return null;
      }
    },
  };
}

export const realtimeController = createRealtimePipelineController();

export async function fetchRemoteReportsIfConfigured(): Promise<
  CivicReport[] | null
> {
  return realtimeController.fetchRemoteReportsIfConfigured();
}

/**
 * Mengecek status konektivitas perangkat terkini (mis. saat kembali dari background ke foreground).
 */
export async function checkNetworkConnectivity(): Promise<boolean> {
  try {
    if (typeof NetInfo?.fetch !== 'function') {
      return true;
    }
    const state = await NetInfo.fetch();
    return Boolean(state.isConnected) && state.isInternetReachable !== false;
  } catch {
    return true;
  }
}

/**
 * Berlangganan perubahan konektivitas jaringan perangkat dengan cleanup aman.
 */
export function subscribeNetworkConnectivity(
  onConnectivityChange: (isConnected: boolean) => void
): () => void {
  let unsubscribe: NetInfoSubscription | null = null;

  try {
    unsubscribe = NetInfo.addEventListener((state) => {
      const reachable =
        Boolean(state.isConnected) && state.isInternetReachable !== false;
      onConnectivityChange(reachable);
    });
  } catch {
    onConnectivityChange(true);
  }

  return () => {
    try {
      unsubscribe?.();
    } catch {
      // Aman saat unmount
    }
  };
}
