import {
  CityPreset,
  CityPresetId,
  CivicReport,
  Coordinates,
  DisasterHazardZone,
  InitialReport,
  normalizeInitialReport,
} from '@/types/report';

/**
 * Titik pusat Kota Malang dari prototipe awal (`initial/src/screens/HomeScreen.tsx`).
 */
export const MALANG_CITY_CENTER: Coordinates = {
  latitude: -7.9666,
  longitude: 112.6326,
  accuracy: 12,
};

/**
 * Titik pusat Kota Bandung (dataset lanjutan CivicReport).
 */
export const BANDUNG_CITY_CENTER: Coordinates = {
  latitude: -6.9218,
  longitude: 107.6071,
  accuracy: 12,
};

export const CITY_PRESETS: Record<CityPresetId, CityPreset> = {
  malang: {
    id: 'malang',
    label: 'Kota Malang',
    coords: MALANG_CITY_CENTER,
  },
  bandung: {
    id: 'bandung',
    label: 'Kota Bandung',
    coords: BANDUNG_CITY_CENTER,
  },
};

/**
 * Titik pusat default: Kota Malang (selaras dengan baseline prototipe awal `initial`).
 */
export const DEFAULT_CITY_CENTER: Coordinates = MALANG_CITY_CENTER;

/**
 * Titik referensi uji Haversine Presentasi Week 9 Slide 5 (Jakarta -> Bandung ≈ 116 km).
 */
export const JAKARTA_REFERENCE_COORDS: Coordinates = {
  latitude: -6.2088,
  longitude: 106.8456,
};

export const BANDUNG_REFERENCE_COORDS: Coordinates = {
  latitude: -6.9175,
  longitude: 107.601,
};

/**
 * Data dummy asli dari `initial/src/data/dummyReports.ts` (sekitar Kota Malang).
 */
export const RAW_INITIAL_MALANG_REPORTS: InitialReport[] = [
  {
    id: '1',
    title: 'Jalan berlubang dekat perempatan',
    description: 'Lubang cukup dalam, berbahaya untuk motor.',
    category: 'jalan',
    status: 'pending',
    lat: -7.9666,
    lng: 112.6326,
    createdAt: '2026-11-10T08:00:00Z',
  },
  {
    id: '2',
    title: 'Tumpukan sampah di tepi sungai',
    description: 'Sudah seminggu belum diangkut.',
    category: 'sampah',
    status: 'diproses',
    lat: -7.9797,
    lng: 112.6304,
    createdAt: '2026-11-11T09:30:00Z',
  },
  {
    id: '3',
    title: 'Genangan banjir setinggi lutut',
    description: 'Setelah hujan deras semalam.',
    category: 'banjir',
    status: 'pending',
    lat: -7.9525,
    lng: 112.6147,
    createdAt: '2026-11-12T06:15:00Z',
  },
  {
    id: '4',
    title: 'Lampu jalan mati satu ruas',
    description: 'Gelap total sejak malam hari.',
    category: 'lampu',
    status: 'selesai',
    lat: -7.9839,
    lng: 112.6215,
    createdAt: '2026-11-08T19:00:00Z',
  },
  {
    id: '5',
    title: 'Bangku taman patah',
    description: 'Taman kota, bagian dekat pintu masuk.',
    category: 'fasilitas',
    status: 'pending',
    lat: -7.9719,
    lng: 112.6389,
    createdAt: '2026-11-13T10:00:00Z',
  },
  {
    id: '6',
    title: 'Pohon tumbang menutup jalan',
    description: 'Akibat angin kencang.',
    category: 'bencana',
    status: 'diproses',
    lat: -7.9441,
    lng: 112.6342,
    createdAt: '2026-11-14T14:20:00Z',
  },
];

const MALANG_REPORT_ENRICHMENTS: Record<
  string,
  {
    address: string;
    reporterName: string;
    reporterMaskedNik: string;
    upvotes: number;
  }
> = {
  '1': {
    address: 'Alun-Alun Kota Malang, Kec. Klojen',
    reporterName: 'Raka Mahendra',
    reporterMaskedNik: '3573********1042',
    upvotes: 14,
  },
  '2': {
    address: 'Bantaran Sungai Brantas, Kec. Klojen',
    reporterName: 'Larasati Putri',
    reporterMaskedNik: '3573********2289',
    upvotes: 21,
  },
  '3': {
    address: 'Jl. Soekarno-Hatta, Kec. Lowokwaru',
    reporterName: 'Bagus Saputra',
    reporterMaskedNik: '3573********3410',
    upvotes: 31,
  },
  '4': {
    address: 'Jl. Kawi, Kec. Klojen',
    reporterName: 'Nanda Lestari',
    reporterMaskedNik: '3573********4815',
    upvotes: 8,
  },
  '5': {
    address: 'Taman Trunojoyo, Kec. Klojen',
    reporterName: 'Arif Kurniawan',
    reporterMaskedNik: '3573********5603',
    upvotes: 6,
  },
  '6': {
    address: 'Jl. Raya Tlogomas, Kec. Lowokwaru',
    reporterName: 'Relawan BPBD Malang',
    reporterMaskedNik: '3573********6790',
    upvotes: 27,
  },
};

export const MALANG_INITIAL_REPORTS: CivicReport[] =
  RAW_INITIAL_MALANG_REPORTS.map((raw) =>
    normalizeInitialReport(raw, {
      idPrefix: 'mlg',
      ...MALANG_REPORT_ENRICHMENTS[raw.id],
    })
  );

export const BANDUNG_INITIAL_REPORTS: CivicReport[] = [
  {
    id: 'rpt-001',
    title: 'Lubang Jalan Dalam di Jl. Asia Afrika',
    description:
      'Aspal ambles sedalam ±18 cm dengan diameter 70 cm di lajur kiri dekat penyeberangan pejalan kaki. Berbahaya bagi pengendara motor saat malam.',
    category: 'jalan_rusak',
    severity: 'tinggi',
    status: 'dilaporkan',
    syncStatus: 'synced',
    coordinates: {
      latitude: -6.9212,
      longitude: 107.6085,
    },
    address: 'Jl. Asia Afrika No. 65, Braga, Kec. Sumur Bandung',
    createdAt: '2026-12-08T05:15:00.000Z',
    reporterName: 'Rizky Pratama',
    reporterMaskedNik: '3273********4102',
    upvotes: 19,
  },
  {
    id: 'rpt-002',
    title: 'Luapan Drainase & Genangan Banjir Bantaran Cikapundung',
    description:
      'Air meluap setinggi 35 cm ke badan jalan akibat gorong-gorong tersumbat sedimen pasca hujan deras.',
    category: 'banjir',
    severity: 'tinggi',
    status: 'diproses',
    syncStatus: 'synced',
    coordinates: {
      latitude: -6.9191,
      longitude: 107.6094,
    },
    address: 'Jl. Cikapundung Timur, Sumur Bandung',
    createdAt: '2026-12-08T04:40:00.000Z',
    reporterName: 'Nadia Kusuma',
    reporterMaskedNik: '3273********8821',
    upvotes: 34,
  },
  {
    id: 'rpt-003',
    title: 'Deretan Lampu PJU Padam Sepanjang 200 Meter',
    description:
      'Empat tiang lampu penerangan jalan umum mati total sejak tiga malam lalu sehingga ruas jalan sangat gelap.',
    category: 'lampu_mati',
    severity: 'sedang',
    status: 'dilaporkan',
    syncStatus: 'synced',
    coordinates: {
      latitude: -6.9158,
      longitude: 107.6098,
    },
    address: 'Jl. Wastukencana, Babakan Ciamis',
    createdAt: '2026-12-07T22:10:00.000Z',
    reporterName: 'Fajar Nugraha',
    reporterMaskedNik: '3273********1904',
    upvotes: 12,
  },
  {
    id: 'rpt-004',
    title: 'Tumpukan Sampah Meluap ke Bahu Jalan Pasar Baru',
    description:
      'Kontainer TPS penuh dan tumpukan sampah organik menutup setengah bahu jalan serta menimbulkan bau menyengat.',
    category: 'sampah',
    severity: 'sedang',
    status: 'dilaporkan',
    syncStatus: 'synced',
    coordinates: {
      latitude: -6.9177,
      longitude: 107.6033,
    },
    address: 'Jl. Otto Iskandardinata No. 70, Kebon Jeruk',
    createdAt: '2026-12-08T03:20:00.000Z',
    reporterName: 'Siti Rahmawati',
    reporterMaskedNik: '3273********5530',
    upvotes: 15,
  },
  {
    id: 'rpt-005',
    title: 'Atap Halte Bus Trans Metro Rusak & Bocor',
    description:
      'Panel pelindung atap halte terlepas sebagian akibat angin kencang dan membahayakan penumpang yang menunggu.',
    category: 'fasilitas_rusak',
    severity: 'sedang',
    status: 'diproses',
    syncStatus: 'synced',
    coordinates: {
      latitude: -6.9055,
      longitude: 107.6186,
    },
    address: 'Jl. Diponegoro No. 22 (Dekat Gedung Sate)',
    createdAt: '2026-12-07T16:45:00.000Z',
    reporterName: 'Dimas Aditya',
    reporterMaskedNik: '3273********7741',
    upvotes: 22,
  },
  {
    id: 'rpt-006',
    title: 'Tebing Tanah Retak & Longsor Kecil di Dago Atas',
    description:
      'Material tanah dan batu menutup sebagian bahu jalan; terdapat retakan tanah sepanjang 6 meter yang berpotensi longsor susulan.',
    category: 'bencana',
    severity: 'kritis',
    status: 'diproses',
    syncStatus: 'synced',
    coordinates: {
      latitude: -6.8852,
      longitude: 107.6138,
    },
    address: 'Jl. Ir. H. Juanda (Dago Atas), Coblong',
    createdAt: '2026-12-08T02:05:00.000Z',
    reporterName: 'Tim Relawan RW 08',
    reporterMaskedNik: '3273********0091',
    upvotes: 51,
  },
  {
    id: 'rpt-007',
    title: 'Trotoar Jebol di Dekat Simpang Buah Batu',
    description:
      'Penutup beton saluran air di atas trotoar pecah dan berlubang lebar, sangat berisiko bagi penyandang disabilitas dan lansia.',
    category: 'fasilitas_rusak',
    severity: 'tinggi',
    status: 'dilaporkan',
    syncStatus: 'synced',
    coordinates: {
      latitude: -6.9438,
      longitude: 107.6242,
    },
    address: 'Jl. Buah Batu No. 142, Lengkong',
    createdAt: '2026-12-07T11:30:00.000Z',
    reporterName: 'Aulia Putri',
    reporterMaskedNik: '3273********3318',
    upvotes: 9,
  },
  {
    id: 'rpt-008',
    title: 'Pohon Tumbang Melintang Kabel Utilitas Soekarno-Hatta',
    description:
      'Pohon pelindung berdiameter 45 cm miring menimpa kabel tepi jalan pasca hujan angin.',
    category: 'bencana',
    severity: 'kritis',
    status: 'dilaporkan',
    syncStatus: 'synced',
    coordinates: {
      latitude: -6.9489,
      longitude: 107.6415,
    },
    address: 'Jl. Soekarno-Hatta KM 11, Batununggal',
    createdAt: '2026-12-08T01:50:00.000Z',
    reporterName: 'Hendra Wijaya',
    reporterMaskedNik: '3273********6219',
    upvotes: 28,
  },
];

export const INITIAL_DUMMY_REPORTS: CivicReport[] = [
  ...MALANG_INITIAL_REPORTS,
  ...BANDUNG_INITIAL_REPORTS,
];

/**
 * Zona Geofencing Area Rawan Bencana Kota Malang (integrasi dataset `initial`).
 */
export const MALANG_DISASTER_HAZARD_ZONES: DisasterHazardZone[] = [
  {
    id: 'hz-brantas-banjir',
    name: 'Zona Siaga Banjir Bantaran Sungai Brantas',
    hazardType: 'banjir',
    riskLevel: 'siaga',
    center: {
      latitude: -7.9795,
      longitude: 112.6305,
    },
    radiusMeters: 420,
    advisory:
      'Waspada kenaikan debit Sungai Brantas saat hujan deras di hulu. Jauhi tepi sungai dan saluran air terbuka.',
  },
  {
    id: 'hz-suhat-genangan',
    name: 'Zona Waspada Genangan Jl. Soekarno-Hatta',
    hazardType: 'banjir',
    riskLevel: 'waspada',
    center: {
      latitude: -7.9525,
      longitude: 112.6147,
    },
    radiusMeters: 380,
    advisory:
      'Potensi genangan di cekungan drainase koridor Soekarno-Hatta saat hujan lebat. Kurangi kecepatan kendaraan.',
  },
  {
    id: 'hz-alunalun-infrastruktur',
    name: 'Zona Waspada Infrastruktur Padat Alun-Alun Malang',
    hazardType: 'infrastruktur_kritis',
    riskLevel: 'waspada',
    center: {
      latitude: -7.9666,
      longitude: 112.6326,
    },
    radiusMeters: 320,
    advisory:
      'Kawasan pusat aktivitas warga. Waspadai lubang jalan, penutup drainase rusak, atau rambu lalu lintas terhalang.',
  },
];

/**
 * Area Rawan Bencana Kota Bandung untuk pengujian & skenario Geofencing multi-kota (Topik B SDG 11).
 */
export const BANDUNG_DISASTER_HAZARD_ZONES: DisasterHazardZone[] = [
  {
    id: 'hz-cikapundung',
    name: 'Zona Siaga Banjir Bantaran Sungai Cikapundung',
    hazardType: 'banjir',
    riskLevel: 'siaga',
    center: {
      latitude: -6.9205,
      longitude: 107.6088,
    },
    radiusMeters: 420,
    advisory:
      'Waspada luapan debit air saat hujan intensitas tinggi. Hindari parkir atau berteduh di cekungan bantaran sungai.',
  },
  {
    id: 'hz-dago-longsor',
    name: 'Zona Awas Pergerakan Tanah & Longsor Dago Atas',
    hazardType: 'longsor',
    riskLevel: 'awas',
    center: {
      latitude: -6.8852,
      longitude: 107.6138,
    },
    radiusMeters: 550,
    advisory:
      'Lereng curam dengan retakan aktif. Segera laporkan rembesan air keruh atau suara gemuruh ke posko BPBD terdekat.',
  },
  {
    id: 'hz-pasarbaru-drainase',
    name: 'Zona Waspada Genangan & Infrastruktur Padat Otista',
    hazardType: 'infrastruktur_kritis',
    riskLevel: 'waspada',
    center: {
      latitude: -6.9178,
      longitude: 107.6036,
    },
    radiusMeters: 300,
    advisory:
      'Kawasan padat aktivitas warga dengan beban drainase tinggi. Perhatikan lubang jalan tertutup genangan.',
  },
];

export const DISASTER_HAZARD_ZONES: DisasterHazardZone[] = [
  ...MALANG_DISASTER_HAZARD_ZONES,
  ...BANDUNG_DISASTER_HAZARD_ZONES,
];
