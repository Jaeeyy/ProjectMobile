# Architect’s Audit & Profiling Log — CivicReport (SDG 11)

Dokumen ini mencatat hasil pelaksanaan **Milestone 5 (Pertemuan 13)** sesuai *Spesifikasi Panduan Tugas Besar Mata Kuliah Pemrograman Mobile*: alur kerja **AI Vibe Coding (Antigravity IDE)**, verifikasi **Architect’s Audit Protocol**, profiling **16-Millisecond Mandate (60 FPS)**, optimasi render & memori, serta audit keamanan **Zero Hardcoded Credentials**.

---

## 1. Log AI Vibe Coding Workflow (Antigravity IDE) & Master Prompting

| Tahap | Tujuan Rekayasa | Ringkasan Master Prompt Terstruktur | Verifikasi & Hasil |
| :---- | :-------------- | :---------------------------------- | :----------------- |
| 1. Analisis & Integrasi `initial` | Menyatukan prototipe awal Week 9 (Kota Malang) ke `THE_Project` (Expo Router SDK 58) tanpa merusak fitur M1–M4 | Audit `initial/` vs `THE_Project/` terhadap spesifikasi; integrasikan dataset Kota Malang (`mlg-001`..`mlg-006`), `haversine(lat1, lng1, lat2, lng2)`, `emoji`, `anchor={{ x: 0.5, y: 1 }}`, dan `ReportFormModal` dengan deteksi duplikat `≤ 50 m` | 14 laporan awal (6 Malang + 8 Bandung), 6 zona bahaya (3 Malang + 3 Bandung), preset switcher Malang/Bandung |
| 2. Arsitektur & Keamanan M2 | Mengamankan identitas pelapor dan media lapangan | Gunakan `expo-secure-store` dengan kebijakan `WHEN_UNLOCKED_THIS_DEVICE_ONLY`, penyamaran NIK (`maskNik`), dan `expo-file-system` `Paths.document` sebagai Scoped Storage Document Vault | `useSecurityStore` 91.11% stmts coverage; 0 penyimpanan plaintext NIK |
| 3. Pipeline Reaktif M3 | Menangani pencarian berkecepatan tinggi, real-time, dan offline | Rancang `searchPipeline.ts` dengan `debounceTime` → `distinctUntilChanged` → `switchMap` + `dispose()`; tangani `AppState` background/foreground dan antrean `offline_queue.json` dengan re-entrancy lock | `rxjsAndStores.test.ts` lulus seluruh skenario race condition & offline sync |
| 4. Refaktorisasi M5 (16ms & Memori) | Mematuhi 16-Millisecond Mandate & Zero Memory Leak | Stabilkan prop `React.memo`/`useCallback`/`useMemo` di `MapListScreen`, `ReportDetailScreen` (precision selector per ID), `VaultScreen` (`VaultDocumentCard`), `CreateReportScreen`, `CivicMapView`, `CategoryMarker`; tambahkan `setTracking(false)` pada cleanup `useLocationTracking` | `performanceProfiler.ts` (250 laporan) selesai `4.721 ms` / `16.67 ms`; 0 warning ESLint |
| 5. Testing & Build M6 | Automated Unit + UI Integration Test & EAS APK | Tambahkan `react-test-renderer@19.3.0`, tulis test integrasi UI (`componentsIntegration.test.tsx`) dan audit memori (`performanceAndMemoryAudit.test.ts`), buat `eas.json` dengan profil APK `preview` & `production-apk` | 5/5 test suite, 48/48 test PASS; `tsc --noEmit` 0 error; Android bundle `5.7 MB` sukses |

---

## 2. Architect’s Audit Protocol Checklist

### Check 1: Explicit Error Handling & Just-In-Time Permissions
- [x] **Izin Lokasi Foreground (`src/services/locationService.ts`)**: Membedakan status `granted`, `denied` (`canAskAgain: true`), dan *permanently denied* (`canAskAgain: false`) dengan pesan Bahasa Indonesia yang jelas serta tombol pintas `Linking.openSettings()`.
- [x] **Izin Kamera & Galeri Just-In-Time (`src/services/photoWatermarkService.ts`, `src/components/WatermarkedPhotoCapture.tsx`)**: Izin hanya diminta tepat saat pengguna menekan tombol *Kamera* atau *Galeri*, bukan saat aplikasi pertama kali dibuka.
- [x] **Validasi Kredensial & Input Eksplisit (`src/services/secureIdentityService.ts`, `src/components/ReportFormModal.tsx`, `src/screens/CreateReportScreen.tsx`)**: NIK wajib 16 digit angka, judul minimal 5 karakter, koordinat Haversine divalidasi (`-90..90`, `-180..180`, non-NaN).
- [x] **Penanganan Gagal Jaringan & JSON Korup (`src/services/realtimeService.ts`, `src/services/vaultService.ts`)**: `try/catch` eksplisit pada query/upsert Supabase dan `JSON.parse` cache lokal sehingga tidak pernah menyebabkan *crash*.

### Check 2: Graceful Fallbacks & Skeleton UI
- [x] **Skeleton Loader 60 FPS (`src/components/SkeletonLoader.tsx`)**: Ditampilkan selama hidrasi awal `MapListScreen` dan `VaultScreen` menggunakan animasi *pulse* Reanimated di UI thread.
- [x] **Mode Simulasi Kota Malang & Bandung (`src/screens/MapListScreen.tsx`, `src/data/dummyReports.ts`)**: Fallback instan saat sinyal GPS tidak tersedia atau izin lokasi ditolak di perangkat/emulator.
- [x] **Fallback Web Peta (`src/components/CivicMapView.web.tsx`)**: Menyediakan kanvas kartu spasial interaktif pada browser Web karena `react-native-maps` hanya mendukung native Android/iOS.
- [x] **Graceful Offline Fallback (`src/store/useReportStore.ts`, `src/services/vaultService.ts`)**: Saat koneksi terputus (atau Supabase tidak dikonfigurasi), laporan dan *upvote* tetap tersimpan di `offline_queue.json` dengan badge `Vault Offline` dan tersinkronisasi otomatis saat kembali online.
- [x] **Empty State Informatif**: `FlatList` pada `MapListScreen` dan `VaultScreen` menampilkan `ListEmptyComponent` yang ramah saat daftar kosong.

### Check 3: Unsubscribe & Cleanup (Zero Memory Leak)
- [x] **GPS Watcher (`src/hooks/useLocationTracking.ts`)**: `watcherRef.current.remove()` dipanggil pada cleanup `useEffect`, saat `stopTracking()`, saat rekonfigurasi `distanceInterval` adaptif, dan jika promise `watchPositionAsync` baru selesai setelah unmount (*generation guard* `trackingGenRef`). Status store direset via `setTracking(false)`.
- [x] **RxJS Filter Pipeline (`src/hooks/useReactiveReportFilter.ts`, `src/services/searchPipeline.ts`)**: `resultsSub.unsubscribe()`, `statusSub.unsubscribe()`, dan `pipeline.dispose()` (memanggil `subscription.unsubscribe()` dan `complete()` pada seluruh `Subject`/`BehaviorSubject`) dieksekusi saat unmount.
- [x] **Realtime Stream, NetInfo & AppState (`src/hooks/useRealtimeSync.ts`)**: `lifecycleHandler.dispose()`, `appStateSubscription?.remove()`, `unsubscribeNetInfo()`, `realtimeSub.unsubscribe()`, dan `realtimeController.stop()` dieksekusi saat unmount.
- [x] **Animasi Reanimated (`src/components/SkeletonLoader.tsx`, `src/components/NetworkAndGeofenceBanner.tsx`)**: `cancelAnimation(sharedValue)` dipanggil pada cleanup `useEffect` (terverifikasi pada `componentsIntegration.test.tsx`).
- [x] **Timer Marker (`src/components/CategoryMarker.tsx`)**: `clearTimeout(timerId)` dipanggil pada cleanup `useEffect`.
- [x] **Frame Request & Generation Guard (`src/components/WatermarkedPhotoCapture.tsx`)**: `cancelAnimationFrame(rafIdRef.current)` dan `mountedRef.current = false` saat unmount.

---

## 3. Hasil Profiling 16-Millisecond Mandate (60 FPS)

Pengukuran dijalankan menggunakan utilitas deterministik `runSpatialFrameBudgetAudit(250)` (`src/utils/performanceProfiler.ts`) pada 250 laporan sintetis dan 6 zona Geofencing (3 Kota Malang + 3 Kota Bandung).

- **Waktu Pengukuran**: `2026-12-22T03:17:32.489Z`
- **Anggaran 1 Frame (60 FPS)**: `16.67 ms`

| Langkah Komputasi | Durasi Terukur (ms) | Anggaran (ms) | Status |
| :---------------- | ------------------: | ------------: | :----: |
| Haversine Sort (250 laporan) | 3.175 ms | < 16.67 ms | LULUS |
| Filter Radius Spasial (≤ 3 km) | 0.097 ms | < 16.67 ms | LULUS |
| Evaluasi Geofencing (6 zona) | 0.212 ms | < 16.67 ms | LULUS |
| Deteksi Duplikat (≤ 50 m) | 0.492 ms | < 16.67 ms | LULUS |
| Pipeline Filter (Query + Kategori + Radius) | 0.745 ms | < 16.67 ms | LULUS |
| **Total Akumulasi** | **4.721 ms** | **< 16.67 ms** | **LULUS (28.3% budget)** |

> Pengguna juga dapat menjalankan audit yang sama secara langsung di dalam aplikasi melalui tab **Keamanan → Audit Performa 16ms & Integritas AIK → Jalankan Profil 16ms (250 Laporan)**.

---

## 4. Peta Optimasi Render (React.memo, useMemo, useCallback, Precision Selectors)

| Komponen / Layar | Teknik Optimasi yang Diterapkan |
| :--------------- | :------------------------------ |
| `CategoryMarker.tsx` | `React.memo` dengan comparator kustom, `useCallback` pada `handlePress`, `anchor={{ x: 0.5, y: 1 }}`, `tracksViewChanges` otomatis `false` setelah `300 ms` |
| `ReportCard.tsx` | `React.memo` dengan comparator kustom, `useCallback` pada handler tekan/upvote/detail, animasi *spring* Reanimated di UI thread |
| `ReportFormModal.tsx` | `React.memo`, `useMemo` untuk deteksi duplikat `≤ 50 m`, `useCallback` pada seluruh handler form |
| `CivicMapView.tsx` | `React.memo`, `useMemo` untuk `initialRegion`, `useCallback` pada `handleMapReady`, `handleMarkerSelect`, `handleMapPress`, `handleFocusUser` |
| `FilterBar.tsx` & `NetworkAndGeofenceBanner.tsx` & `SkeletonLoader.tsx` | Seluruhnya dibungkus `React.memo` dengan prop stabil dari parent |
| `MapListScreen.tsx` | Precision selectors Zustand, `useMemo` untuk `geofenceAlerts` & `listEmptyComponent`, `useCallback` untuk seluruh handler & `FlatList` callbacks (`keyExtractor`, `renderItem`, `onScrollToIndexFailed`) |
| `ReportDetailScreen.tsx` | Precision selector per ID (`selectReportById`) sehingga tidak re-render saat laporan lain berubah |
| `VaultScreen.tsx` | Sub-komponen `VaultDocumentCard` dibungkus `React.memo`, `useMemo` untuk `listEmptyComponent`, `useCallback` untuk seluruh handler |

---

## 5. Audit Keamanan & Zero Hardcoded Credentials

- Pemindaian pola rahasia (`TODO|FIXME|eyJ|sk_|AIza|secret|password`) pada seluruh berkas `src/**/*.{ts,tsx}` menghasilkan **0 kredensial hardcoded** dan **0 TODO tertunda**.
- Konfigurasi Supabase hanya dibaca melalui variabel lingkungan opsional `EXPO_PUBLIC_SUPABASE_URL` dan `EXPO_PUBLIC_SUPABASE_ANON_KEY` (lihat `.env.example`).
- Tidak ada berkas `.env` rahasia, keystore `.jks`, atau token pribadi yang tersimpan di dalam repositori.
