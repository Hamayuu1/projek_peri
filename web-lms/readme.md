# Backend LMS PERI (Flask)

Pengganti folder `api/` (PHP). Kontrak data ke tampilan tidak berubah: `GET /api/muat` dan `POST /api/simpan`.

## Menjalankan
```powershell
cd web-lms\backend
python -m venv .venv
.venv\Scripts\activate
pip install -r requirements.txt
copy .env.example .env      # isi LMS_DB_USER / LMS_DB_PASS, LMS_KUNCI
python buat_admin.py admin@peri.id     # sekali saja
python app.py                          # http://127.0.0.1:5002
```
`python app.py` membuat database `peri_lms` dan semua tabel bila belum ada (butuh MySQL hidup, mis. dari Laragon).

## Struktur
| Berkas | Isi |
|---|---|
| `app.py` | pembuat aplikasi, header keamanan, penyaji hasil build tampilan |
| `lms/config.py` | pengaturan dari `.env` |
| `lms/db.py` | koneksi dan kueri |
| `lms/skema.py` | pembuat database dan tabel (`../database/schema.sql`) |
| `lms/auth.py` | sesi, CSRF, pembatas login, pemeriksa akses |
| `lms/lembaga.py` | penghubung ke Flask web lembaga (login peserta, pendaftaran, katalog) |
| `lms/berkas.py` | pemeriksaan dan penyimpanan unggahan |
| `lms/rute/akun.py` | `/api/token`, `/api/admin/login`, `/api/peserta/login`, `/api/logout` |
| `lms/rute/data.py` | `/api/muat`, `/api/simpan`, `/api/program-lembaga` |
| `lms/rute/berkas_rute.py` | `/api/unggah`, `/api/kumpul`, `/api/batal-kumpul`, `/api/unduh` |
| `tests/test_lms.py` | uji alur dengan SQLite sementara |

## Uji
```powershell
python -m unittest tests.test_lms -v
```