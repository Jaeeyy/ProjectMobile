import * as Location from 'expo-location';
import { Coordinates } from '@/types/report';

export type PermissionOutcomeStatus = 'undetermined' | 'granted' | 'denied';

export interface LocationPermissionOutcome {
  status: PermissionOutcomeStatus;
  granted: boolean;
  canAskAgain: boolean;
  errorMessage: string | null;
}

export interface WatchLocationParams {
  distanceInterval: number;
  timeInterval?: number;
  onLocation: (coords: Coordinates) => void;
  onError?: (message: string) => void;
}

export interface LocationWatcherHandle {
  remove: () => void;
}

function mapLocationObject(loc: Location.LocationObject): Coordinates {
  return {
    latitude: loc.coords.latitude,
    longitude: loc.coords.longitude,
    accuracy: loc.coords.accuracy,
    speed: loc.coords.speed,
    timestamp: loc.timestamp,
  };
}

function mapPermissionStatus(
  status: Location.PermissionStatus
): PermissionOutcomeStatus {
  if (status === Location.PermissionStatus.GRANTED) return 'granted';
  if (status === Location.PermissionStatus.DENIED) return 'denied';
  return 'undetermined';
}

/**
 * Memeriksa status izin lokasi foreground tanpa memunculkan dialog sistem (non-intrusif).
 */
export async function checkForegroundLocationPermission(): Promise<LocationPermissionOutcome> {
  try {
    const response = await Location.getForegroundPermissionsAsync();
    const status = mapPermissionStatus(response.status);
    return {
      status,
      granted: response.granted,
      canAskAgain: response.canAskAgain,
      errorMessage:
        status === 'denied'
          ? 'Izin lokasi belum diberikan. Aktifkan izin lokasi agar peta menampilkan laporan terdekat.'
          : null,
    };
  } catch {
    return {
      status: 'denied',
      granted: false,
      canAskAgain: true,
      errorMessage: 'Gagal memeriksa status izin lokasi perangkat.',
    };
  }
}

/**
 * Langkah 1 (Presentasi Week 9 Slide 3 & Milestone 2 Just-In-Time Permission):
 * Meminta izin lokasi saat aplikasi dipakai. Jika ditolak, mengembalikan pesan yang jelas.
 */
export async function requestForegroundLocationPermission(): Promise<LocationPermissionOutcome> {
  try {
    const response = await Location.requestForegroundPermissionsAsync();
    const status = mapPermissionStatus(response.status);

    if (!response.granted) {
      const msg = response.canAskAgain
        ? 'Izin lokasi ditolak. CivicReport memerlukan akses lokasi untuk menghitung jarak laporan terdekat dan mendeteksi zona rawan bencana.'
        : 'Izin lokasi ditolak permanen. Buka Pengaturan Sistem untuk mengizinkan akses lokasi bagi CivicReport, atau gunakan tombol Simulasi Posisi Kota.';
      return {
        status,
        granted: false,
        canAskAgain: response.canAskAgain,
        errorMessage: msg,
      };
    }

    return {
      status: 'granted',
      granted: true,
      canAskAgain: response.canAskAgain,
      errorMessage: null,
    };
  } catch {
    return {
      status: 'denied',
      granted: false,
      canAskAgain: false,
      errorMessage:
        'Layanan lokasi tidak merespons pada perangkat ini. Anda tetap dapat menjelajahi peta menggunakan posisi pusat kota.',
    };
  }
}

/**
 * Langkah 2 (Presentasi Week 9 Slide 3):
 * Satu kali pembacaan posisi dengan akurasi seimbang (Balanced) untuk menempatkan peta awal.
 */
export async function getInitialBalancedPosition(): Promise<Coordinates> {
  const servicesEnabled = await Location.hasServicesEnabledAsync();
  if (!servicesEnabled) {
    throw new Error(
      'GPS / Layanan Lokasi perangkat sedang nonaktif. Aktifkan GPS atau gunakan Simulasi Posisi Kota.'
    );
  }

  try {
    const current = await Location.getCurrentPositionAsync({
      accuracy: Location.Accuracy.Balanced,
    });
    return mapLocationObject(current);
  } catch {
    const lastKnown = await Location.getLastKnownPositionAsync();
    if (lastKnown) {
      return mapLocationObject(lastKnown);
    }
    throw new Error(
      'Tidak dapat memperoleh sinyal GPS saat ini. Pastikan perangkat berada di area dengan sinyal memadai.'
    );
  }
}

/**
 * Langkah 3 (Presentasi Week 9 Slide 3 & Milestone 1 Adaptive distanceInterval):
 * Memantau perubahan posisi (default tiap 20 m atau 5 detik, dengan distanceInterval adaptif).
 * Mengembalikan handle remove() yang wajib dipanggil saat layar/komponen ditutup.
 */
export async function startAdaptivePositionWatcher({
  distanceInterval,
  timeInterval = 5000,
  onLocation,
  onError,
}: WatchLocationParams): Promise<LocationWatcherHandle> {
  const subscription = await Location.watchPositionAsync(
    {
      accuracy: Location.Accuracy.Balanced,
      distanceInterval,
      timeInterval,
    },
    (locationObj) => {
      onLocation(mapLocationObject(locationObj));
    },
    (errMessage) => {
      onError?.(
        errMessage || 'Pemantauan lokasi terputus sementara. Mencoba menyambung kembali...'
      );
    }
  );

  return {
    remove: () => {
      try {
        subscription.remove();
      } catch {
        // Pastikan cleanup aman dan idempoten tanpa melempar exception saat unmount
      }
    },
  };
}
