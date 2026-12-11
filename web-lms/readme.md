# LMS PERI (web-lms)

E-learning untuk peserta dan pengurus PERI. Tidak lagi memakai Laragon sebagai server web: tampilan berjalan dengan Vite, API dengan Flask, dan MySQL (boleh dari Laragon) hanya sebagai database.

```
web-lms/
  backend/    API Flask (port 5002)
  frontend/   Vite + React + TypeScript: halaman peserta dan admin
  database/   skema MySQL, skrip pengguna database, arsip migrasi lama
  uploads/    berkas unggahan (tidak masuk git)
```

## Menjalankan (pengembangan)
Prasyarat: Python 3.11+, Node.js 20.19+, MySQL hidup (Laragon: Start All), dan Flask web lembaga (`peri-backend`, port 5001) berjalan agar login peserta dan daftar program bisa dipakai.

Terminal 1, backend:
```powershell
cd web-lms\backend
python -m venv .venv ; .venv\Scripts\activate
pip install -r requirements.txt
copy .env.example .env          # isi LMS_DB_USER / LMS_DB_PASS dan LMS_KUNCI
python buat_admin.py admin@peri.id    # sekali saja
python app.py                   # http://127.0.0.1:5002
```
Terminal 2, tampilan:
```powershell
cd web-lms\frontend
npm install
npm run dev                     # http://localhost:5174/peserta/  dan  /admin/
```
`LMS_KUNCI` harus sama dengan `PERI_LMS_KUNCI` di `web-lembaga/peri-backend/.env`. Database `peri_lms` dan semua tabelnya dibuat otomatis saat `python app.py` pertama kali.

## Alamat
| Halaman | Pengembangan | Produksi |
|---|---|---|
| Peserta | `http://localhost:5174/peserta/` | `https://lms.domain-anda/` |
| Admin | `http://localhost:5174/admin/` | `https://lms.domain-anda/admin/` |
| API | diteruskan Vite ke `:5002/api` | `https://lms.domain-anda/api` |

## Build untuk produksi
```powershell
cd web-lms\frontend
npm run build                   # hasil di frontend/dist, dilayani Flask
```
Setelah itu `python app.py` (atau gunicorn) melayani halaman dan API dari satu alamat. Lihat `DEPLOY.md`.

## Perintah berguna
| Perintah | Fungsi |
|---|---|
| `python -m unittest tests.test_lms -v` (di `backend`) | uji alur backend dengan SQLite sementara |
| `npm run typecheck` (di `frontend`) | periksa tipe TypeScript |
| `python buat_admin.py email` (di `backend`) | buat admin atau ganti kata sandinya |

## Struktur backend
| Berkas | Isi |
|---|---|
| `app.py` | pembuat aplikasi, header keamanan, penyaji hasil build |
| `lms/config.py` | pengaturan dari `.env` |
| `lms/db.py`, `lms/skema.py` | koneksi dan pembuat database (`database/schema.sql`) |
| `lms/auth.py` | sesi, CSRF, pembatas login, pemeriksa akses |
| `lms/lembaga.py` | penghubung ke Flask web lembaga |
| `lms/berkas.py` | pemeriksaan dan penyimpanan unggahan |
| `lms/rute/akun.py` | `/api/token`, `/api/admin/login`, `/api/peserta/login`, `/api/logout` |
| `lms/rute/data.py` | `/api/muat`, `/api/simpan`, `/api/program-lembaga` |
| `lms/rute/berkas_rute.py` | `/api/unggah`, `/api/kumpul`, `/api/batal-kumpul`, `/api/unduh` |

## Struktur frontend
| Folder | Isi |
|---|---|
| `frontend/peserta`, `frontend/admin` | dua titik masuk HTML |
| `src/lib` | klien API, tipe data, aturan tampilan (progres, status tugas), tanggal |
| `src/komponen` | kotak unggah, sertifikat, kolom kata sandi (dipakai bersama) |
| `src/peserta`, `src/admin` | aplikasi dan halaman masing-masing |
| `src/styles` | CSS peserta dan admin |

## Masalah umum
- **Server LMS tidak dapat dihubungi**: `python app.py` belum jalan atau port 5002 dipakai program lain.
- **Daftar program situs lembaga tidak dapat dimuat** (admin, Kelola Program): Flask lembaga mati atau `LMS_KUNCI` tidak sama di kedua `.env`.
- **Login admin lama gagal**: hash kata sandi PHP tidak dikenali. Jalankan `python buat_admin.py email` sekali.
