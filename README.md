# CivicReport — Civic Pulse & Community Disaster Management (SDG 11)

Aplikasi pelaporan infrastruktur kota rusak dan sistem peringatan dini area rawan bencana berbasis komunitas (*crowdsourced disaster mitigation*) untuk Tugas Besar Mata Kuliah **Pemrograman Mobile** — mencakup penuh **Milestone 1 s.d. Milestone 7 (Pertemuan 9 – 15)** serta integrasi utuh prototipe awal (`initial/`, Kota Malang).

## Arsitektur Sistem (Zustand UDF)

```mermaid
flowchart LR
    UI["Screens & Components (Expo Router)"] --> Hooks["Custom Hooks (LBS / RxJS / Realtime)"]
    Hooks --> Store["Zustand UDF Stores"]
    UI --> Store
    Store --> Services["Services (SecureStore / Vault / Supabase / Watermark)"]
    Services --> Utils["Pure Utils (Haversine / Geofence / Duplicate 50m / 16ms Profiler)"]
```

## Pembagian Peran Anggota Kelompok (Maksimal 3 Orang)

| Peran | Nama / NIM | Tanggung Jawab Utama |
| :---- | :--------- | :------------------- |
| **Anggota 1 — Lead System Architect & Security Engineer** | Muhammad Diandra Adzka Surya (202410370110024) | Arsitektur Zustand UDF & tipe/normalisasi `initial`, enkripsi `expo-secure-store`, Architect's Audit Protocol, dan konfigurasi EAS APK (`eas.json`). |
| **Anggota 2 — Lead Frontend & Performance Specialist** | Firdaus Firmansyah Emha (202410370110039) | UI deklaratif & Flexbox responsif, `ReportFormModal`, `SkeletonLoader`, `ReportCard`, `FilterBar`, optimasi 60 FPS (`React.memo`, `useMemo`, `useCallback`), Reanimated, dan UI integration tests. |
| **Anggota 3 — Lead Hardware & Spatial/Network Engineer** | Budi Anantha Trikurnia Irawan (202410370110337) | Peta interaktif & LBS (`useLocationTracking`, `distanceInterval` adaptif), Haversine & Geofencing, Scoped Storage (`expo-file-system`), foto watermark Just-In-Time, RxJS Pipeline, dan Realtime + Offline Queue. |

## Integrasi Prototipe Awal (`initial/` → `THE_Project/`)

- **Dataset & Zona Bahaya Kota Malang**: 6 laporan awal (`mlg-001`..`mlg-006`, termasuk status `selesai` di `mlg-004`) dan 3 zona Geofencing Malang (`hz-brantas-banjir`, `hz-suhat-genangan`, `hz-alunalun-infrastruktur`) digabung bersama 8 laporan & 3 zona Bandung (total **14 laporan** dan **6 zona bahaya**).
- **Preset Kota**: Tombol cepat `Malang` / `Bandung` di layar peta untuk demonstrasi multi-kota.
- **Modal Lapor Cepat (`src/components/ReportFormModal.tsx`)**: Terhubung langsung ke FAB `+ Lapor`, dilengkapi emoji kategori, deteksi duplikat `≤ 50 m`, mode offline-first, dan pintasan *Form Lengkap + Foto Watermark*.
- **Kompatibilitas Tipe & Haversine**: Export `haversine(lat1, lng1, lat2, lng2)` di `src/utils/haversine.ts`, fungsi `mapInitialCategory`, `mapInitialStatus`, `normalizeInitialReport` di `src/types/report.ts`, dan `anchor={{ x: 0.5, y: 1 }}` di `CategoryMarker.tsx`.

## Cakupan Milestone (Pertemuan 9 – 15)

- **Milestone 1 (Pertemuan 9 — LBS & Mapping)**: `react-native-maps`, `expo-location`, hook `useLocationTracking` dengan `distanceInterval` adaptif (`10/20/25/50 m`), custom marker 6 kategori, Haversine, deteksi duplikat `≤ 50 m`, dan Geofencing area rawan bencana.
- **Milestone 2 (Pertemuan 10 — Offline-First & Security)**: Enkripsi NIK/Token di `expo-secure-store` (`WHEN_UNLOCKED_THIS_DEVICE_ONLY`), Scoped Storage Document Vault (`expo-file-system` `Paths.document`), watermark koordinat & waktu pada foto, dan izin runtime *Just-In-Time*.
- **Milestone 3 (Pertemuan 11 — Real-Time & RxJS)**: Pipeline RxJS (`debounceTime` → `distinctUntilChanged` → `switchMap`), Supabase Realtime (`supabase/schema.sql` + fallback *Simulated Live Event*), penanganan `AppState` background/foreground, dan antrean `offline_queue.json`.
- **Milestone 4 (Pertemuan 12 — UI Polish & Responsiveness)**: Layout Flexbox responsif (*Portrait* vs *Landscape Split-View* via `useWindowDimensions`), animasi `react-native-reanimated`, `SafeAreaProvider`, `KeyboardAvoidingView`, dan `SkeletonLoader`.
- **Milestone 5 (Pertemuan 13 — Architect's Audit & 16ms Profiling)**: Utilitas `src/utils/performanceProfiler.ts` + panel audit performa & AIK di tab **Keamanan**, precision selector di `ReportDetailScreen`, memoization di `VaultScreen`/`MapListScreen`/`CategoryMarker`/`CivicMapView`, cleanup `setTracking(false)`, serta dokumen [`docs/ARCHITECT_AUDIT.md`](./docs/ARCHITECT_AUDIT.md).
- **Milestone 6 (Pertemuan 14 — Automated Testing & EAS APK)**: **5 test suites (48/48 tests PASS)** mencakup unit test spasial/keamanan/store/RxJS, audit performa & memory leak (`performanceAndMemoryAudit.test.ts`), integration test UI (`componentsIntegration.test.tsx`), dan konfigurasi Standalone APK di `eas.json`.
- **Milestone 7 (Pertemuan 15 — Final Integration & AIK Report)**: Laporan proyek lengkap Bab I–V termasuk refleksi nilai **AIK** (*Ikhlas, Itqan, Amanah*) di [`docs/LAPORAN_PROYEK_SDG11.md`](./docs/LAPORAN_PROYEK_SDG11.md).

## Struktur Direktori

```text
THE_Project/
├── __tests__/      # 5 test suites (unit, UI integration, 16ms & memory leak audit)
├── docs/           # ARCHITECT_AUDIT.md & LAPORAN_PROYEK_SDG11.md (siap ekspor PDF)
├── supabase/       # schema.sql (RLS & publikasi Supabase Realtime)
├── eas.json        # Profil build Expo EAS (development, preview APK, production-apk)
└── src/
    ├── app/        # File-based routing Expo Router (_layout, tabs, report/[id])
    ├── components/ # CategoryMarker, CivicMapView, FilterBar, ReportCard, ReportFormModal, SkeletonLoader, WatermarkedPhotoCapture
    ├── data/       # dummyReports.ts (Malang & Bandung + 6 zona Geofencing)
    ├── hooks/      # useLocationTracking, useReactiveReportFilter, useRealtimeSync
    ├── screens/    # MapListScreen, CreateReportScreen, VaultScreen, SecurityProfileScreen, ReportDetailScreen
    ├── services/   # locationService, secureIdentityService, vaultService, searchPipeline, realtimeService, photoWatermarkService
    ├── store/      # Zustand UDF Stores (useLocationStore, useReportStore, useSecurityStore, useNetworkStore)
    ├── types/      # Definisi tipe domain & mapper kompatibilitas initial
    └── utils/      # haversine, duplicateDetection, geofencing, performanceProfiler
```

## Cara Menjalankan, Menguji & Membangun APK

```bash
# Pengembangan
npx expo start

# Pengujian & Kualitas Kode
npm test                  # Menjalankan 5 test suites (48 tests)
npm run test:coverage     # Menjalankan pengujian disertai laporan coverage
npm run typecheck         # TypeScript strict check (tsc --noEmit)
npm run lint:eslint       # Pemeriksaan ESLint (0 errors, 0 warnings)

# Verifikasi Bundle Android (lokal)
npm run export:android

# Build Standalone APK via Expo EAS
npx eas-cli login
npx eas-cli init
npm run build:apk:preview     # Menghasilkan .apk internal preview
npm run build:apk:production  # Menghasilkan .apk rilis
```

### Ekspor Laporan Proyek ke PDF
Buka [`docs/LAPORAN_PROYEK_SDG11.md`](./docs/LAPORAN_PROYEK_SDG11.md) menggunakan VS Code (*Markdown PDF*), Typora, atau Pandoc untuk mengekspor dokumen Bab I–V ke format `.pdf` sebelum diunggah ke LMS Moodle.
