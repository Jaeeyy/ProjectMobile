-- CivicReport (SDG 11 - Civic Pulse & Community Disaster Management)
-- Skema Tabel Laporan Warga & Row Level Security (RLS) Supabase

create table if not exists public.reports (
  id text primary key,
  title text not null,
  description text not null,
  category text not null check (category in ('jalan_rusak', 'sampah', 'banjir', 'lampu_mati', 'fasilitas_rusak', 'bencana')),
  severity text not null check (severity in ('rendah', 'sedang', 'tinggi', 'kritis')),
  status text not null default 'dilaporkan' check (status in ('dilaporkan', 'diproses', 'selesai')),
  latitude double precision not null,
  longitude double precision not null,
  address text not null,
  reporter_name text not null,
  photo_uri text,
  watermark_json jsonb,
  upvotes integer not null default 0,
  created_at timestamptz not null default now()
);

alter table public.reports enable row level security;

-- Kebijakan RLS: Semua warga dapat membaca peta laporan publik
create policy "Laporan publik dapat dibaca semua warga"
  on public.reports
  for select
  using (true);

-- Kebijakan RLS: Warga dapat mengirim laporan baru yang valid
create policy "Warga dapat membuat laporan baru"
  on public.reports
  for insert
  with check (
    char_length(trim(title)) >= 5
    and latitude between -90 and 90
    and longitude between -180 and 180
  );

-- Kebijakan RLS: Pembaruan dukungan / status laporan
create policy "Warga dapat memperbarui dukungan laporan"
  on public.reports
  for update
  using (true)
  with check (upvotes >= 0);

-- Aktifkan publikasi Realtime untuk tabel reports
alter publication supabase_realtime add table public.reports;
