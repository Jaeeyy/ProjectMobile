import * as ImagePicker from 'expo-image-picker';
import { Coordinates, PhotoWatermarkMeta, ReportCategory, REPORT_CATEGORIES } from '@/types/report';
import { DEFAULT_CITY_CENTER } from '@/data/dummyReports';

export interface MediaPermissionResult {
  granted: boolean;
  canAskAgain: boolean;
  errorMessage: string | null;
}

export interface CapturedRawPhoto {
  uri: string;
  width: number;
  height: number;
}

/**
 * Just-In-Time Camera Permission (Milestone 2 Deliverable 3):
 * Hanya dipanggil tepat ketika pengguna menekan tombol "Ambil Foto Kamera".
 */
export async function requestCameraJustInTime(): Promise<MediaPermissionResult> {
  try {
    const current = await ImagePicker.getCameraPermissionsAsync();
    if (current.granted) {
      return { granted: true, canAskAgain: current.canAskAgain, errorMessage: null };
    }

    const requested = await ImagePicker.requestCameraPermissionsAsync();
    if (!requested.granted) {
      return {
        granted: false,
        canAskAgain: requested.canAskAgain,
        errorMessage: requested.canAskAgain
          ? 'Izin kamera diperlukan untuk memotret kondisi infrastruktur secara langsung.'
          : 'Izin kamera ditolak permanen. Buka Pengaturan Sistem untuk mengaktifkan akses kamera.',
      };
    }

    return { granted: true, canAskAgain: requested.canAskAgain, errorMessage: null };
  } catch {
    return {
      granted: false,
      canAskAgain: false,
      errorMessage: 'Modul kamera tidak tersedia pada lingkungan ini. Gunakan Galeri atau Bukti Simulasi.',
    };
  }
}

/**
 * Just-In-Time Media Library Permission (Milestone 2 Deliverable 3):
 * Hanya dipanggil tepat ketika pengguna menekan tombol "Pilih dari Galeri".
 */
export async function requestMediaLibraryJustInTime(): Promise<MediaPermissionResult> {
  try {
    const current = await ImagePicker.getMediaLibraryPermissionsAsync();
    if (current.granted) {
      return { granted: true, canAskAgain: current.canAskAgain, errorMessage: null };
    }

    const requested = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!requested.granted) {
      return {
        granted: false,
        canAskAgain: requested.canAskAgain,
        errorMessage: requested.canAskAgain
          ? 'Izin akses galeri diperlukan untuk melampirkan foto bukti laporan.'
          : 'Izin galeri ditolak permanen. Buka Pengaturan Sistem untuk mengizinkan akses media.',
      };
    }

    return { granted: true, canAskAgain: requested.canAskAgain, errorMessage: null };
  } catch {
    return {
      granted: false,
      canAskAgain: false,
      errorMessage: 'Galeri tidak dapat diakses pada perangkat ini.',
    };
  }
}

export async function capturePhotoWithCamera(): Promise<CapturedRawPhoto | null> {
  const result = await ImagePicker.launchCameraAsync({
    mediaTypes: ['images'],
    quality: 0.78,
    allowsEditing: false,
  });

  if (result.canceled || !result.assets?.[0]) {
    return null;
  }

  const asset = result.assets[0];
  return {
    uri: asset.uri,
    width: asset.width ?? 1080,
    height: asset.height ?? 810,
  };
}

export async function pickPhotoFromLibrary(): Promise<CapturedRawPhoto | null> {
  const result = await ImagePicker.launchImageLibraryAsync({
    mediaTypes: ['images'],
    quality: 0.8,
    allowsEditing: false,
  });

  if (result.canceled || !result.assets?.[0]) {
    return null;
  }

  const asset = result.assets[0];
  return {
    uri: asset.uri,
    width: asset.width ?? 1080,
    height: asset.height ?? 810,
  };
}

/**
 * Memformat cap waktu lokal lengkap untuk Watermark Foto Laporan Warga.
 */
export function formatWatermarkTimestamp(date: Date = new Date()): string {
  const pad = (n: number) => String(n).padStart(2, '0');
  const yyyy = date.getFullYear();
  const mm = pad(date.getMonth() + 1);
  const dd = pad(date.getDate());
  const hh = pad(date.getHours());
  const min = pad(date.getMinutes());
  const ss = pad(date.getSeconds());
  return `${yyyy}-${mm}-${dd} ${hh}:${min}:${ss} WIB`;
}

/**
 * Membangun metadata Watermark Koordinat & Waktu (Topik B SDG 11).
 */
export function buildPhotoWatermarkMeta(params: {
  coords: Coordinates | null;
  reporterMaskedNik: string;
  watermarkedUri: string;
  originalUri?: string;
  now?: Date;
}): PhotoWatermarkMeta {
  const now = params.now ?? new Date();
  const activeCoords = params.coords ?? DEFAULT_CITY_CENTER;

  return {
    capturedAtIso: now.toISOString(),
    capturedAtDisplay: formatWatermarkTimestamp(now),
    latitude: Number(activeCoords.latitude.toFixed(6)),
    longitude: Number(activeCoords.longitude.toFixed(6)),
    accuracyMeters:
      activeCoords.accuracy !== undefined && activeCoords.accuracy !== null
        ? Math.round(activeCoords.accuracy)
        : null,
    reporterMaskedNik: params.reporterMaskedNik,
    watermarkedUri: params.watermarkedUri,
    originalUri: params.originalUri,
  };
}

/**
 * Menghasilkan URI gambar simulasi lapangan berbasis SVG Data URI agar pengujian di
 * emulator tanpa kamera fisik tetap dapat mendemonstrasikan fitur Watermark & Scoped Vault.
 */
export function createSimulatedFieldPhotoDataUri(category: ReportCategory): string {
  const meta = REPORT_CATEGORIES[category];
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="800" height="540" viewBox="0 0 800 540">
    <defs>
      <linearGradient id="bg" x1="0" y1="0" x2="1" y2="1">
        <stop offset="0%" stop-color="#0F172A"/>
        <stop offset="100%" stop-color="${meta.color}"/>
      </linearGradient>
    </defs>
    <rect width="800" height="540" fill="url(#bg)"/>
    <circle cx="660" cy="110" r="80" fill="rgba(255,255,255,0.12)"/>
    <rect x="48" y="80" width="704" height="290" rx="18" fill="rgba(15,23,42,0.45)" stroke="rgba(255,255,255,0.25)" stroke-width="2"/>
    <text x="84" y="160" fill="#F8FAFC" font-family="sans-serif" font-size="34" font-weight="bold">DOKUMENTASI LAPANGAN · ${meta.label.toUpperCase()}</text>
    <text x="84" y="212" fill="#E2E8F0" font-family="sans-serif" font-size="22">CivicReport SDG 11 · Bukti Visual Terverifikasi</text>
    <text x="84" y="264" fill="#CBD5E1" font-family="sans-serif" font-size="18">${meta.description}</text>
  </svg>`;
  return `data:image/svg+xml;utf8,${encodeURIComponent(svg)}`;
}
