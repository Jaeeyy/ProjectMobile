# LAPORAN TUGAS BESAR PEMROGRAMAN MOBILE

## **CivicReport — Civic Pulse & Community Disaster Management (SDG 11)**

> Dokumen ini disusun sesuai format Bab 6 *Spesifikasi Panduan Tugas Besar Mata Kuliah Pemrograman Mobile* dan siap diekspor ke PDF untuk pengumpulan Pertemuan ke-15 di LMS Moodle.

### Identitas Proyek & Pembagian Peran Kelompok (Maksimal 3 Anggota)

| Informasi | Keterangan |
| :-------- | :--------- |
| **Nama Aplikasi** | CivicReport (SDG 11: Sustainable Cities & Communities) |
| **Topik Pilihan** | Topik B — Civic Pulse & Community Disaster Management |
| **Teknologi Utama** | React Native (Expo SDK 58), Expo Router, Zustand (UDF), RxJS, `react-native-maps`, `expo-location`, `expo-secure-store`, `expo-file-system`, `react-native-reanimated`, Jest |
| **Package Android** | `id.ac.civicreport.sdg11` |
| **Konfigurasi Build** | Expo EAS (`eas.json` — profil `preview` & `production-apk` menghasilkan `.apk`) |

| Peran Anggota | Area Fokus & Kontribusi Utama | Nama / NIM |
| :------------ | :---------------------------- | :--------- |
| **Anggota 1**: Lead System Architect & Security Engineer | Arsitektur global Zustand UDF (`src/store/`), tipe & normalisasi `initial` (`src/types/report.ts`), enkripsi `expo-secure-store` (`src/services/secureIdentityService.ts`), Architect's Audit Protocol, dan konfigurasi EAS APK (`eas.json`). | Muhammad Diandra Adzka Surya (202410370110024) |
| **Anggota 2**: Lead Frontend & Performance Specialist | UI deklaratif & Flexbox responsif (`useWindowDimensions`), `ReportFormModal`, `SkeletonLoader`, `ReportCard`, `FilterBar`, optimasi 60 FPS (`React.memo`, `useMemo`, `useCallback`), Reanimated micro-interactions, dan test integrasi UI. | Firdaus Firmansyah Emha (202410370110039) |
| **Anggota 3**: Lead Hardware & Spatial/Network Engineer | Peta interaktif & LBS (`useLocationTracking`, `distanceInterval` adaptif), Haversine & Geofencing & Deteksi Duplikat 50 m, Scoped Storage (`vaultService.ts`), foto watermark Just-In-Time, RxJS Pipeline, dan Supabase Realtime + Offline Queue. | Budi Anantha Trikurnia Irawan (202410370110337) |

---

## BAB I — PENDAHULUAN & LATAR BELAKANG MASALAH SDGs

### 1.1 Latar Belakang & Keterkaitan dengan SDG 11
Perkotaan modern di Indonesia menghadapi tantangan nyata berupa kerusakan infrastruktur publik (jalan berlubang, lampu penerangan padam, fasilitas umum rusak, penumpukan sampah liar) serta risiko bencana hidrometeorologi seperti banjir dan tanah longsor. Pelaporan warga yang masih terfragmentasi di media sosial menyulitkan verifikasi lokasi, deteksi laporan duplikat, dan respons cepat di lapangan.

**CivicReport** dirancang sebagai solusi **SDG 11 (Sustainable Cities and Communities)** — khususnya mendukung kota yang aman, tangguh, dan berkelanjutan melalui pelaporan infrastruktur berbasis lokasi (*Location-Based Services*) dan mitigasi bencana partisipatif (*crowdsourced disaster mitigation*).

### 1.2 Evolusi Pengembangan: Integrasi Prototipe Awal (`initial`) ke `THE_Project`
Proyek ini berawal dari prototipe **Milestone 1 (`initial/`)** yang berfokus pada wilayah **Kota Malang (`-7.9666, 112.6326`)** dengan fitur peta dasar, 6 data laporan Kota Malang (termasuk status `selesai`), fungsi `haversine(lat1, lng1, lat2, lng2)`, marker kategori dengan `anchor={{ x: 0.5, y: 1 }}`, dan modal pelaporan cepat (`ReportFormModal`).

Seluruh aset fungsional dari `initial/` telah diintegrasikan secara utuh ke dalam arsitektur kelas produksi **`THE_Project/`** (Milestone 1–7) dengan menambahkan:
- Preset multi-kota (**Kota Malang** sebagai default dan **Kota Bandung**), sehingga seluruh 14 laporan awal dan 6 zona Geofencing bahaya dapat didemonstrasikan secara langsung.
- Penyimpanan kredensial pelapor terenkripsi (`expo-secure-store`) dan **Scoped Storage Document Vault** (`expo-file-system`).
- Pipeline pencarian & filter reaktif berbasis **RxJS** (`debounceTime`, `distinctUntilChanged`, `switchMap`).
- Dukungan **Offline-First** dengan antrean sinkronisasi otomatis dan integrasi opsional **Supabase Realtime**.
- Tata letak responsif portrait/landscape, animasi 60 FPS (`react-native-reanimated`), audit performa 16ms, test suite otomatis, dan konfigurasi Standalone APK (**EAS Build**).

### 1.3 Rumusan Masalah & Tujuan
1. Bagaimana menyajikan peta interaktif dan daftar laporan warga yang diurutkan secara akurat berdasarkan jarak lurus bumi (**Haversine**), lengkap dengan deteksi duplikat radius `≤ 50 m` dan peringatan dini **Geofencing**?
2. Bagaimana melindungi data identitas sensitif (NIK/Session Token) dan bukti foto lapangan di dalam sandbox perangkat secara **Offline-First**?
3. Bagaimana menjaga kelancaran antarmuka pada **60 FPS (16-Millisecond Mandate)** dengan **Zero Memory Leak** serta memverifikasi kualitas melalui pengujian terautomasi?

---

## BAB II — ARSITEKTUR SISTEM & PERANCANGAN ZUSTAND UDF

### 2.1 Arsitektur Berlapis (Separation of Concerns)

```mermaid
flowchart TD
    UI["Presentation Layer (src/app, src/screens, src/components)"]
    HOOKS["Hooks Layer (useLocationTracking, useReactiveReportFilter, useRealtimeSync)"]
    STORE["Zustand UDF Stores (useLocationStore, useReportStore, useSecurityStore, useNetworkStore)"]
    SERVICES["Services Layer (locationService, searchPipeline RxJS, realtimeService, secureIdentityService, vaultService, photoWatermarkService)"]
    UTILS["Pure Spatial & Audit Utils (haversine, duplicateDetection, geofencing, performanceProfiler)"]
    HW["Device Hardware & OS (GPS, Camera, SecureStore, Scoped documentDirectory, NetInfo, AppState)"]
    CLOUD["Optional Supabase Realtime (postgres_changes + RLS)"]

    UI --> HOOKS
    UI --> STORE
    HOOKS --> STORE
    HOOKS --> SERVICES
    SERVICES --> UTILS
    SERVICES --> HW
    SERVICES -. "Opsional" .-> CLOUD
    STORE --> SERVICES
```

### 2.2 Aliran Data Searah (Unidirectional Data Flow / UDF) dengan Zustand
Seluruh state global dikelola melalui empat store terpisah (*Single Source of Truth*) dengan mutasi *immutable* dan pembacaan menggunakan **Precision Selectors**:
1. **`useLocationStore`**: Koordinat terkini, status izin lokasi, mode simulasi (`Malang`/`Bandung`), `adaptiveIntervalMeters` (`10 m` jalan kaki, `20 m` diam, `25 m` lalu lintas sedang, `50 m` berkendara cepat), dan status `isTracking`.
2. **`useReportStore`**: Koleksi laporan warga, pilihan marker aktif (`selectedReportId`), kriteria filter (`searchQuery`, `selectedCategory`, `radiusFilterKm`, `statusFilter`), serta mekanisme `addReport`, `upvoteReport`, `applyRealtimeEvent`, `syncRemoteReports`, dan `flushOfflineQueue` dengan *re-entrancy lock* anti-race-condition.
3. **`useSecurityStore`**: Status enkripsi hardware-backed, kredensial pelapor terenkripsi, `maskedNik`, status `isNikRevealed`, dan inventaris berkas Scoped Storage Vault.
4. **`useNetworkStore`**: Status konektivitas perangkat (`NetInfo`), toggle simulasi offline untuk demonstrasi, dan mode backend (`supabase` vs `simulated_stream`).

### 2.3 Komputasi Spasial, Keamanan, dan Pipeline Reaktif
- **Haversine (`src/utils/haversine.ts`)**: Menggunakan radius bumi `R = 6371 km` dengan *clamping* nilai `a ∈ [0, 1]` guna mencegah `NaN` pada titik antipodal, serta mempertahankan fungsi `haversine(lat1, lng1, lat2, lng2)` dari `initial`.
- **Deteksi Duplikat `≤ 50 m` (`src/utils/duplicateDetection.ts`)**: Mencari laporan aktif dengan kategori sama dalam radius `50 m` baik di `ReportFormModal` maupun `CreateReportScreen`.
- **Geofencing (`src/utils/geofencing.ts`)**: Mengevaluasi 6 zona bahaya (3 Malang: Bantaran Brantas, Koridor Soekarno-Hatta, Alun-Alun Malang; 3 Bandung: Cikapundung, Dago Atas, Otista) dan memicu peringatan *awas/siaga/waspada*.
- **SecureStore & Scoped Vault**: NIK 16 digit dan Session Token disimpan dengan kebijakan `WHEN_UNLOCKED_THIS_DEVICE_ONLY`; foto ber-watermark, sidecar `.meta.json`, `reports_cache.json`, `offline_queue.json`, SOP mitigasi, dan arsip bukti `.json` tersimpan terisolasi di `Paths.document/civic_vault`.
- **RxJS Pipeline (`src/services/searchPipeline.ts`)**: Menggabungkan `debounceTime(260)` → `distinctUntilChanged` → `switchMap` dengan *signature* komprehensif dan `dispose()` eksplisit.

---

## BAB III — HASIL AUDIT ARSITEK, TESTING & STANDALONE BUILD

### 3.1 Ringkasan Architect’s Audit Protocol & Profiling 16ms
Rincian lengkap tersedia di [`docs/ARCHITECT_AUDIT.md`](./ARCHITECT_AUDIT.md). Ketiga pemeriksaan wajib telah dipenuhi:
1. **Check 1 — Explicit Error Handling & Just-In-Time Permissions**: Izin lokasi, kamera, dan galeri diminta secara kontekstual dengan pesan penolakan eksplisit dan pintas Pengaturan Sistem.
2. **Check 2 — Graceful Fallbacks & Skeleton UI**: Tersedia `SkeletonLoader`, fallback Web `CivicMapView.web.tsx`, simulasi Kota Malang/Bandung, *empty states*, dan antrean `offline_queue.json`.
3. **Check 3 — Unsubscribe & Cleanup (Zero Memory Leak)**: Seluruh GPS watcher, RxJS subscription, Supabase channel, NetInfo listener, AppState listener, timeout, dan animasi Reanimated dibersihkan sempurna saat unmount.

**Hasil Profiling 16-Millisecond Mandate (`runSpatialFrameBudgetAudit(250)`, 2026-12-22)**:
- Haversine Sort (250 laporan): **3.175 ms**
- Filter Radius Spasial (≤ 3 km): **0.097 ms**
- Evaluasi Geofencing (6 zona): **0.212 ms**
- Deteksi Duplikat (≤ 50 m): **0.492 ms**
- Pipeline Filter (Query + Kategori + Radius): **0.745 ms**
- **Total Akumulasi: 4.721 ms / 16.67 ms (LULUS 60 FPS — 28.3% dari anggaran frame)**.

### 3.2 Hasil Automated Testing (Milestone 6)
Seluruh pengujian dijalankan menggunakan `npm run test:coverage`:
- **Test Suites**: **5 passed, 5 total**
- **Tests**: **48 passed, 48 total** (`0` failures)
- **Daftar Suite**:
  1. `__tests__/haversineAndSpatial.test.ts` — Akurasi Haversine, kompatibilitas `initial` (Malang), normalisasi dataset, deteksi duplikat 50 m, Geofencing Malang & Bandung, `distanceInterval` adaptif.
  2. `__tests__/securityAndVault.test.ts` — Validasi/masking NIK, enkripsi `expo-secure-store`, Scoped Storage Document Vault, klasifikasi file media vs `.meta.json`, JSON korup fallback, dan `useSecurityStore`.
  3. `__tests__/rxjsAndStores.test.ts` — RxJS `debounceTime`/`distinctUntilChanged`/`switchMap`, Zustand UDF immutability, sinkronisasi parsial, *re-entrancy lock*, Supabase `DELETE` & `watermark_json`, `AppState` background/foreground, dan pencegahan *race condition*.
  4. `__tests__/performanceAndMemoryAudit.test.ts` — Audit 16ms Mandate (250 laporan), cleanup `useLocationTracking` (normal, unmount saat pending promise, adaptif 10 m), dan cleanup `useReactiveReportFilter`.
  5. `__tests__/componentsIntegration.test.tsx` — Integration test `ReportCard`, `FilterBar`, `ReportFormModal`, `NetworkAndGeofenceBanner`, dan `SkeletonLoader`.

**Ringkasan Cakupan Pengujian (Coverage) Modul Inti**:
| Modul | Statements | Lines |
| :---- | ---------: | ----: |
| `src/types/report.ts` | 100% | 100% |
| `src/data/dummyReports.ts` | 100% | 100% |
| `src/hooks/useReactiveReportFilter.ts` | 100% | 100% |
| `src/utils/` (keseluruhan) | 92.71% | 93.10% |
| `src/services/searchPipeline.ts` | 92.95% | 92.95% |
| `src/store/useSecurityStore.ts` | 91.11% | 93.75% |
| `src/components/SkeletonLoader.tsx` | 100% | 100% |
| `src/components/ReportCard.tsx` | 92.00% | 91.66% |
| `src/components/ReportFormModal.tsx` | 91.30% | 92.53% |
| `src/components/FilterBar.tsx` | 90.00% | 90.00% |
| **Total Keseluruhan (`src/`)** | **49.11%** | **49.67%** |

**Validasi Statis & Bundling Android**:
- TypeScript (`npx tsc --noEmit`): **LULUS (0 errors)**.
- ESLint (`npx eslint .`): **LULUS (0 errors, 0 warnings)**.
- Android Metro Bundle (`npx expo export --platform android`): **LULUS** — 2280 modul, 45 aset, Hermes bytecode `5.7 MB`.

### 3.3 Konfigurasi Build Standalone APK (Expo EAS)
Berkas `eas.json` menyediakan profil **`preview`** dan **`production-apk`** dengan `"android": { "buildType": "apk" }` serta `"distribution": "internal"`. Untuk menghasilkan berkas `.apk` yang siap diinstal pada perangkat Android fisik:
```bash
npx eas-cli login
npx eas-cli init
npm run build:apk:preview
```
*(Tautan unduhan APK EAS Build dilampirkan pada form pengumpulan LMS Moodle setelah build cloud selesai.)*

---

## BAB IV — LAPORAN TRANSKRIPSI NILAI AIK (*Ikhlas, Itqan, Amanah*)

| Nilai AIK | Prinsip Etika Rekayasa | Implementasi Nyata di Dalam Kode CivicReport |
| :-------- | :--------------------- | :------------------------------------------- |
| **Ikhlas** (Tulus memberi manfaat nyata) | Membangun teknologi yang berorientasi kemaslahatan publik dan inklusivitas warga, bukan sekadar memenuhi tugas. | Fokus pada keselamatan dan mitigasi bencana warga (**SDG 11**): akses tanpa paksaan login untuk membaca peta bahaya, peringatan dini **Geofencing** (*awas/siaga/waspada*), SOP mitigasi bencana offline (`sop_mitigasi_bencana_sdg11.txt`), label aksesibilitas (`accessibilityRole` / `accessibilityLabel`) pada tombol utama, serta integrasi penuh data Kota Malang & Bandung. |
| **Itqan** (Profesional, presisi, tuntas) | Menjamin mutu rekayasa yang teliti, efisien energi, cepat, dan terverifikasi secara objektif. | Penerapan **16-Millisecond Mandate** (`4.721 ms` untuk 250 laporan), `distanceInterval` GPS adaptif untuk menghemat baterai perangkat warga, pembersihan seluruh listener & animasi (**Zero Memory Leak**), pemisahan arsitektur UDF yang bersih, **0 error** TypeScript/ESLint, **48/48** pengujian otomatis lulus, serta keberhasilan bundling Hermes Android. |
| **Amanah** (Terpercaya & menjaga privasi) | Melindungi data pribadi warga, kejujuran bukti lapangan, dan ketiadaan kebocoran rahasia. | Enkripsi NIK 16 digit & token sesi dengan `expo-secure-store` (`WHEN_UNLOCKED_THIS_DEVICE_ONLY`), penyamaran NIK publik (`maskNik`: `3573********0004`), isolasi berkas di **Scoped Storage** tanpa izin penyimpanan eksternal luas, izin kamera/galeri **Just-In-Time**, watermark koordinat & cap waktu untuk mencegah manipulasi bukti laporan, serta audit **Zero Hardcoded Credentials**. |

---

## BAB V — KESIMPULAN & SARAN PENGEMBANGAN

### 5.1 Kesimpulan
1. Integrasi prototipe awal `initial/` (Kota Malang) ke `THE_Project/` berhasil diselesaikan tanpa menghilangkan fitur Milestone 1–4, sehingga seluruh fungsionalitas mulai dari peta LBS, Haversine, deteksi duplikat 50 m, Geofencing, modal lapor cepat (`ReportFormModal`), foto ber-watermark, Scoped Storage Vault, enkripsi `expo-secure-store`, RxJS Pipeline, hingga sinkronisasi Offline-First berjalan terpadu.
2. Audit arsitektur (**Milestone 5**) memastikan kepatuhan penuh terhadap *Architect’s Audit Protocol* dan **16-Millisecond Mandate** (`4.721 ms` total pada 250 laporan), **0 memory leak**, **0 error** TypeScript/ESLint, dan **0 kredensial hardcoded**.
3. Pengujian terautomasi (**Milestone 6**) mencapai **48/48 test PASS** (unit & UI integration), Android Metro bundle (`5.7 MB`) terverifikasi sukses, dan konfigurasi `eas.json` siap menghasilkan berkas Standalone APK Android untuk demonstrasi langsung (**Milestone 7**).

### 5.2 Saran Pengembangan
- Integrasi **Push Notification (Expo Notifications)** untuk peringatan dini otomatis saat warga berada di sekitar zona bahaya berstatus `awas`.
- Penambahan **Dashboard Verifikasi Instansi / Relawan BPBD** berbasis web yang terhubung ke tabel Supabase RLS yang sudah disiapkan (`supabase/schema.sql`).
- Peningkatan **End-to-End (E2E) Testing** menggunakan Maestro pada perangkat fisik Android serta pengujian *background geofencing* saat layar terkunci.
- Pengumpulan **Signed APK** dari Expo EAS Cloud Build pada perangkat smartphone fisik untuk pengujian lapangan skala RT/RW.
