# TerraPin — Peta Pelaporan Isu Lingkungan Kampus (Unsri)

**TerraPin** adalah aplikasi web pelaporan isu lingkungan kampus berbasis komunitas untuk wilayah **Universitas Sriwijaya (Indralaya & Timbangan)**. Mahasiswa dan sivitas akademika dapat memetakan titik masalah lingkungan, memverifikasi laporan warga di sekitar lokasi, serta mengunggah bukti penyelesaian secara kolaboratif dengan sistem poin kontribusi.

---

## 1. Fitur Utama & Kategori Isu

* **Peta Interaktif Kampus (React-Leaflet):** Berpusat di kawasan Unsri Indralaya (`[-3.217, 104.65]`) dengan filter kategori, filter status, penghitung dampak (*Impact Counter*), serta sinkronisasi antara pin peta dan daftar kartu laporan.
* **5 Kategori Pelaporan:**
  1. `sampah` — Tumpukan Sampah
  2. `drainase_banjir` — Drainase & Banjir
  3. `fasilitas_rusak` — Fasilitas Umum Rusak
  4. `jalur_gelap` — Jalur Gelap / Rawan
  5. `ruang_hijau` — Kerusakan Ruang Hijau
* **Alur Verifikasi & Penyelesaian:**
  * Laporan baru berstatus `open` dan menghasilkan ID `UUID` (`crypto.randomUUID()`).
  * Pemeriksaan otomatis potensi laporan duplikat dalam radius **25 meter**.
  * Konfirmasi warga oleh pengguna lain di sekitar lokasi; otomatis naik status menjadi `verified` setelah mencapai **3 konfirmasi**.
  * Penandaan selesai (`resolved`) wajib melampirkan foto bukti penyelesaian.
* **Sistem Poin Kontributor & Papan Peringkat:**
  * `+10` poin untuk mengirim laporan baru (batas maksimal 5 laporan per hari).
  * `+2` poin untuk mengonfirmasi laporan pengguna lain.
  * `+5` poin bonus untuk pelapor saat laporannya terverifikasi (`verified`).
  * `+15` poin untuk pengguna yang menyelesaikan laporan beserta foto bukti (`resolved`).
* **Autentikasi & Keamanan:** Mendukung pendaftaran dan masuk menggunakan email/password (termasuk `@student.unsri.ac.id`), konfirmasi dialog sebelum keluar akun (*Logout*), kompresi foto otomatis di sisi *client* sebelum unggah, dan perlindungan hak akses berbasis Row Level Security (RLS).

---

## 2. Arsitektur & Struktur Proyek

Proyek dibangun menggunakan **React**, **TypeScript**, **Vite**, **TanStack Router**, **Tailwind CSS**, **React-Leaflet**, dan **Supabase** sebagai backend eksternal.

```text
terrapin/
├── public/
│   └── images/
│       └── reports/                 # 15 aset foto lokal (12 laporan + 3 bukti selesai)
├── src/
│   ├── components/                  # BottomSheet, FilterBar, Header, LoginModal, LogoutConfirmDialog,
│   │                                # MapCanvas.client, MapView, ReportCard, ReportDetail, ReportWizard, ResolveModal
│   ├── hooks/                       # useAuth.tsx, useReports.tsx, useGeolocation.ts
│   ├── integrations/supabase/       # Konfigurasi client & tipe database Supabase
│   ├── lib/                         # constants.ts, dummyData.ts, geo.ts, imageCompress.ts, storage.ts
│   ├── routes/                      # Halaman utama (/), papan peringkat (/peringkat), profil (/profil)
│   └── test/                        # Pengujian otomatis (routing, aturan wilayah/duplikat, penghapusan laporan)
├── supabase/
│   └── migrations/                  # Skrip migrasi kebijakan SQL
├── .env.example                     # Contoh variabel environment (tanpa kredensial rahasia)
└── package.json
```

### Kurasi Aset Gambar Lokal (`public/images/reports/`)
Aplikasi menyertakan 15 foto terkurasi (bebas duplikat) sebagai fallback demo/pratinjau di `src/lib/dummyData.ts`:
* **Foto Laporan (12 file):** `drain1.jpg`, `trash2.jpg`, `street3.jpg`, `bench4.jpg`, `tree5.jpg`, `flood6.jpg`, `trash7.jpg`, `lamp8.jpg`, `bamboo9.jpg`, `path10.jpg`, `drain11.jpg`, `waste12.jpg`
* **Foto Bukti Penyelesaian (3 file):** `proof-drain.jpg`, `proof-trash.jpg`, `proof-tree.jpg`

---

## 3. Skema Database & Keamanan Supabase

Aplikasi terhubung secara eksklusif ke proyek **Supabase eksternal** dengan struktur tabel berikut:

1. **`public.profiles`**: `id`, `full_name`, `avatar_url`, `role`, `points`, `created_at`, `updated_at`
2. **`public.reports`**: `id` (`UUID`), `user_id`, `title`, `description`, `category`, `latitude`, `longitude`, `address_hint`, `image_url`, `proof_image_url`, `status`, `confirmations_count`, `is_hidden`, `created_at`, `updated_at`
3. **`public.report_activities`**: `id`, `report_id`, `user_id`, `action_type` (`confirm` | `resolve`), `proof_image_url`, `comment`, `created_at`
4. **Supabase Storage (`report-images`)**: *Bucket* publik dengan struktur folder `${userId}/${reportId}/${timestamp}.jpg` dan `${userId}/${reportId}/proof-${timestamp}.jpg`.

### Aturan Keamanan Server-Side
* **Perhitungan Poin & Status via Trigger:** Seluruh penambahan poin (`+10`, `+2`, `+5`, `+15`) dan perubahan status (`open` $\rightarrow$ `verified` $\rightarrow$ `resolved`) dijalankan otomatis oleh *trigger* PostgreSQL (`SECURITY DEFINER`), bukan dari manipulasi state *client*.
* **Pembatasan Izin Kolom (`REVOKE` / `GRANT`):** Hak `UPDATE` tingkat tabel dicabut dari peran `anon` dan `authenticated`, kemudian diberikan kembali secara terbatas hanya pada kolom non-sensitif (`title`, `description`, `category`, `address_hint`, `updated_at` pada `reports`, serta `full_name`, `avatar_url`, `updated_at` pada `profiles`).

---

## 4. Instalasi, Pengembangan Lokal & Deploy

### Prasyarat
* Node.js 18+ atau Bun
* Proyek Supabase aktif dengan skema tabel, *trigger*, RLS, dan *bucket* `report-images` yang sudah dijalankan

### Langkah Menjalankan Lokal
1. Salin berkas `.env.example` menjadi `.env` dan isi kredensial proyek Supabase milikmu:
   ```env
   VITE_SUPABASE_URL=https://your-project-id.supabase.co
   VITE_SUPABASE_ANON_KEY=your-supabase-anon-or-publishable-key
   ```
2. Pasang dependensi dan jalankan server pengembangan:
   ```bash
   npm install
   npm run dev
   ```
3. Jalankan pengujian dan *build* produksi sebelum melakukan *push*:
   ```bash
   npm run test
   npm run build
   ```

### Push Ulang ke GitHub & Deploy
1. Pastikan seluruh berkas terbaru sudah menimpa folder proyek lokal dan berkas `.env` tidak ikut ter-commit.
2. Commit dan *push* ke repositori GitHub:
   ```bash
   git add .
   git commit -m "chore: update TerraPin v5 documentation, assets, and security rules"
   git push origin main
   ```
3. Pada platform *hosting* (Vercel/Netlify) atau editor proyek (**Settings → General → External Supabase → Connect**), pastikan `VITE_SUPABASE_URL` dan `VITE_SUPABASE_ANON_KEY` sudah terpasang sebelum melakukan *redeploy*.