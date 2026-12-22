import {
  BANDUNG_REFERENCE_COORDS,
  DEFAULT_CITY_CENTER,
  DISASTER_HAZARD_ZONES,
  INITIAL_DUMMY_REPORTS,
  JAKARTA_REFERENCE_COORDS,
  MALANG_CITY_CENTER,
  MALANG_DISASTER_HAZARD_ZONES,
  MALANG_INITIAL_REPORTS,
  RAW_INITIAL_MALANG_REPORTS,
} from '@/data/dummyReports';
import {
  CivicReport,
  mapInitialCategory,
  mapInitialStatus,
  normalizeInitialReport,
} from '@/types/report';
import {
  calculateHaversineDistanceKm,
  calculateHaversineDistanceMeters,
  enrichAndSortReportsByDistance,
  filterReportsByRadius,
  formatDistance,
  haversine,
} from '@/utils/haversine';
import {
  DUPLICATE_RADIUS_METERS,
  findNearbyDuplicateReports,
} from '@/utils/duplicateDetection';
import {
  computeAdaptiveDistanceInterval,
  evaluateHazardGeofences,
} from '@/utils/geofencing';

describe('Milestone 1 — Formulasi Haversine & Komputasi Spasial', () => {
  it('mengembalikan 0 untuk dua titik koordinat yang identik', () => {
    expect(
      calculateHaversineDistanceKm(DEFAULT_CITY_CENTER, DEFAULT_CITY_CENTER)
    ).toBe(0);
    expect(
      calculateHaversineDistanceMeters(
        { latitude: 0, longitude: 0 },
        { latitude: 0, longitude: 0 }
      )
    ).toBe(0);
  });

  it('bersifat simetris: jarak A->B sama persis dengan jarak B->A', () => {
    const ab = calculateHaversineDistanceKm(
      JAKARTA_REFERENCE_COORDS,
      BANDUNG_REFERENCE_COORDS
    );
    const ba = calculateHaversineDistanceKm(
      BANDUNG_REFERENCE_COORDS,
      JAKARTA_REFERENCE_COORDS
    );
    expect(ab).toBeCloseTo(ba, 10);
  });

  it('menghitung jarak Jakarta ke Bandung ≈ 116 km sesuai Presentasi Week 9 Slide 5', () => {
    const distKm = calculateHaversineDistanceKm(
      JAKARTA_REFERENCE_COORDS,
      BANDUNG_REFERENCE_COORDS
    );
    expect(distKm).toBeGreaterThan(113);
    expect(distKm).toBeLessThan(119);
  });

  it('aman pada nilai batas ekstrem (antipodal & kutub) tanpa menghasilkan NaN', () => {
    const antipodal = calculateHaversineDistanceKm(
      { latitude: 0, longitude: 0 },
      { latitude: 0, longitude: 180 }
    );
    expect(Number.isNaN(antipodal)).toBe(false);
    expect(antipodal).toBeCloseTo(Math.PI * 6371, 0);

    const poleToPole = calculateHaversineDistanceKm(
      { latitude: 90, longitude: 180 },
      { latitude: -90, longitude: -180 }
    );
    expect(poleToPole).toBeCloseTo(Math.PI * 6371, 0);
  });

  it('melempar error eksplisit jika koordinat di luar batas geografis atau NaN', () => {
    expect(() =>
      calculateHaversineDistanceKm(
        { latitude: 95, longitude: 107 },
        DEFAULT_CITY_CENTER
      )
    ).toThrow();

    expect(() =>
      calculateHaversineDistanceKm(
        { latitude: -6.9, longitude: -185 },
        DEFAULT_CITY_CENTER
      )
    ).toThrow();

    expect(() =>
      calculateHaversineDistanceKm(
        { latitude: Number.NaN, longitude: 107 },
        DEFAULT_CITY_CENTER
      )
    ).toThrow();
  });

  it('memformat jarak dengan satuan m (< 1 km) dan km (>= 1 km)', () => {
    expect(formatDistance(0)).toBe('0 m');
    expect(formatDistance(0.048)).toBe('48 m');
    expect(formatDistance(0.85)).toBe('850 m');
    expect(formatDistance(1)).toBe('1.00 km');
    expect(formatDistance(3.456)).toBe('3.46 km');
    expect(formatDistance(116.38)).toBe('116.4 km');
    expect(formatDistance(null)).toBe('Jarak belum tersedia');
    expect(formatDistance(-2)).toBe('Jarak belum tersedia');
  });

  it('mengurutkan laporan dari yang terdekat dan memfilter radius 1, 3, 5 km', () => {
    const sorted = enrichAndSortReportsByDistance(
      INITIAL_DUMMY_REPORTS,
      DEFAULT_CITY_CENTER
    );
    expect(sorted.length).toBe(INITIAL_DUMMY_REPORTS.length);

    for (let i = 1; i < sorted.length; i += 1) {
      expect(sorted[i].distanceKm!).toBeGreaterThanOrEqual(
        sorted[i - 1].distanceKm!
      );
    }

    const within1Km = filterReportsByRadius(sorted, 1);
    const within3Km = filterReportsByRadius(sorted, 3);
    const within5Km = filterReportsByRadius(sorted, 5);
    const all = filterReportsByRadius(sorted, null);

    expect(within1Km.length).toBeGreaterThan(0);
    expect(within1Km.every((r) => r.distanceKm! <= 1)).toBe(true);
    expect(within3Km.length).toBeGreaterThanOrEqual(within1Km.length);
    expect(within3Km.every((r) => r.distanceKm! <= 3)).toBe(true);
    expect(within5Km.length).toBeGreaterThanOrEqual(within3Km.length);
    expect(all.length).toBe(sorted.length);
  });

  it('tetap mengembalikan daftar terurut waktu terbaru jika lokasi GPS null', () => {
    const withoutGps = enrichAndSortReportsByDistance(
      INITIAL_DUMMY_REPORTS,
      null
    );
    expect(withoutGps.every((r) => r.distanceKm === null)).toBe(true);
    // Filter radius tidak menyembunyikan data saat GPS belum aktif
    expect(filterReportsByRadius(withoutGps, 1).length).toBe(
      INITIAL_DUMMY_REPORTS.length
    );
  });
});

describe('Milestone 1 — Pencegahan Deteksi Duplikat Radius 50 m', () => {
  const baseReport: CivicReport = {
    id: 'dup-base',
    title: 'Lubang Jalan Braga',
    description: 'Lubang berbahaya',
    category: 'jalan_rusak',
    severity: 'tinggi',
    status: 'dilaporkan',
    syncStatus: 'synced',
    coordinates: { latitude: -6.9212, longitude: 107.6085 },
    address: 'Jl. Braga',
    createdAt: '2026-12-08T05:00:00.000Z',
    reporterName: 'Warga A',
    upvotes: 3,
  };

  it('mendeteksi laporan aktif dengan kategori sama dalam jarak <= 50 m', () => {
    // Geser ~20 meter
    const nearCandidate = {
      latitude: -6.92105,
      longitude: 107.60855,
    };
    const matches = findNearbyDuplicateReports(
      [baseReport],
      nearCandidate,
      'jalan_rusak',
      DUPLICATE_RADIUS_METERS
    );
    expect(matches).toHaveLength(1);
    expect(matches[0].distanceMeters).toBeLessThanOrEqual(50);
  });

  it('mengabaikan laporan jika jarak > 50 m, kategori berbeda, atau status sudah selesai', () => {
    const farCandidate = {
      latitude: -6.9222, // > 110 meter
      longitude: 107.6085,
    };
    expect(
      findNearbyDuplicateReports([baseReport], farCandidate, 'jalan_rusak')
    ).toHaveLength(0);

    // Kategori berbeda pada titik yang sama persis
    expect(
      findNearbyDuplicateReports(
        [baseReport],
        baseReport.coordinates,
        'lampu_mati'
      )
    ).toHaveLength(0);

    // Status sudah selesai pada titik yang sama persis
    const resolvedReport: CivicReport = { ...baseReport, status: 'selesai' };
    expect(
      findNearbyDuplicateReports(
        [resolvedReport],
        baseReport.coordinates,
        'jalan_rusak'
      )
    ).toHaveLength(0);
  });
});

describe('Milestone 1 & Topik B — Geofencing Area Rawan Bencana & Adaptive Interval', () => {
  it('mendeteksi saat pengguna berada di dalam zona rawan bencana', () => {
    const insideCikapundung = {
      latitude: -6.9206,
      longitude: 107.6089,
    };
    const alerts = evaluateHazardGeofences(
      insideCikapundung,
      DISASTER_HAZARD_ZONES
    );
    expect(alerts.length).toBeGreaterThan(0);
    expect(alerts[0].isInside).toBe(true);
    expect(alerts[0].zone.id).toBe('hz-cikapundung');
  });

  it('mengembalikan array kosong saat pengguna jauh dari semua zona bahaya atau lokasi null', () => {
    expect(evaluateHazardGeofences(null, DISASTER_HAZARD_ZONES)).toEqual([]);
    expect(
      evaluateHazardGeofences(
        { latitude: -7.1, longitude: 107.9 },
        DISASTER_HAZARD_ZONES
      )
    ).toEqual([]);
  });

  it('menghitung distanceInterval adaptif sesuai kecepatan perangkat', () => {
    expect(computeAdaptiveDistanceInterval(null)).toBe(20);
    expect(computeAdaptiveDistanceInterval(0)).toBe(20);
    expect(computeAdaptiveDistanceInterval(1.4)).toBe(10); // Berjalan kaki
    expect(computeAdaptiveDistanceInterval(6.0)).toBe(25); // Lalu lintas kota
    expect(computeAdaptiveDistanceInterval(18.5)).toBe(50); // Kendaraan cepat
    expect(computeAdaptiveDistanceInterval(Number.NaN)).toBe(20);
  });
});

describe('Integrasi Prototipe Awal (initial) — Kota Malang & Fungsi Kompatibilitas', () => {
  it('fungsi haversine(lat1, lng1, lat2, lng2) lolos seluruh skenario uji initial', () => {
    expect(haversine(-7.98, 112.63, -7.98, 112.63)).toBe(0);

    const jktBdg = haversine(-6.2088, 106.8456, -6.9175, 107.6191);
    expect(jktBdg).toBeGreaterThan(110);
    expect(jktBdg).toBeLessThan(125);

    const a = haversine(-7.98, 112.63, -7.95, 112.61);
    const b = haversine(-7.95, 112.61, -7.98, 112.63);
    expect(a).toBeCloseTo(b, 10);

    expect(formatDistance(0.35)).toBe('350 m');
    expect(formatDistance(2.46)).toBe('2.46 km');
  });

  it('memetakan kategori, status, dan 6 laporan Kota Malang dari initial termasuk status selesai', () => {
    expect(mapInitialCategory('jalan')).toBe('jalan_rusak');
    expect(mapInitialCategory('lampu')).toBe('lampu_mati');
    expect(mapInitialCategory('fasilitas')).toBe('fasilitas_rusak');
    expect(mapInitialStatus('pending')).toBe('dilaporkan');
    expect(mapInitialStatus('diproses')).toBe('diproses');
    expect(mapInitialStatus('selesai')).toBe('selesai');

    const normalizedSample = normalizeInitialReport(
      RAW_INITIAL_MALANG_REPORTS[0],
      { idPrefix: 'mlg' }
    );
    expect(normalizedSample.id).toBe('mlg-001');
    expect(normalizedSample.category).toBe('jalan_rusak');
    expect(normalizedSample.status).toBe('dilaporkan');

    expect(MALANG_INITIAL_REPORTS).toHaveLength(6);
    expect(
      MALANG_INITIAL_REPORTS.find((r) => r.id === 'mlg-004')?.status
    ).toBe('selesai');
    expect(INITIAL_DUMMY_REPORTS.length).toBeGreaterThanOrEqual(14);
  });

  it('mendeteksi zona Geofencing Kota Malang saat pengguna di Alun-Alun atau bantaran Brantas', () => {
    const alunAlunAlerts = evaluateHazardGeofences(
      MALANG_CITY_CENTER,
      MALANG_DISASTER_HAZARD_ZONES
    );
    expect(alunAlunAlerts.length).toBeGreaterThan(0);
    expect(
      alunAlunAlerts.some((a) => a.zone.id === 'hz-alunalun-infrastruktur')
    ).toBe(true);

    const brantasAlerts = evaluateHazardGeofences(
      { latitude: -7.9797, longitude: 112.6304 },
      DISASTER_HAZARD_ZONES
    );
    expect(
      brantasAlerts.some((a) => a.zone.id === 'hz-brantas-banjir' && a.isInside)
    ).toBe(true);
  });
});
