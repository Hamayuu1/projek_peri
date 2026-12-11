# Panduan penerapan LMS PERI (subdomain `lms.`)

Susunan yang dituju: situs lembaga di `https://domain-anda`, LMS di `https://lms.domain-anda`.
Tidak ada permintaan lintas situs dari browser (login peserta diteruskan oleh server LMS ke Flask lembaga), jadi **CORS tidak perlu diatur**. Cookie sesi LMS berlaku hanya untuk `lms.` (tanpa pengaturan domain).

## 1. Build tampilan
```bash
cd web-lms/frontend
npm ci
npm run build        # hasil: frontend/dist (halaman peserta dan admin)
```

## 2. Server aplikasi (Flask)
```bash
cd web-lms/backend
python -m venv .venv && source .venv/bin/activate
pip install -r requirements.txt gunicorn
gunicorn -w 2 -b 127.0.0.1:5002 app:app
```
Jalankan sebagai layanan (systemd atau sejenisnya). Flask hanya mendengarkan `127.0.0.1`; publik lewat reverse proxy (Nginx atau Apache) dengan HTTPS (mis. Let's Encrypt) ke `127.0.0.1:5002`. Batasi ukuran unggahan di proxy (mis. `client_max_body_size 110m;` pada Nginx, sesuai batas total 100 MB).

## 3. Kredensial (`backend/.env`)
- Salin `backend/.env.example` menjadi `backend/.env`; jangan masuk git dan jangan bisa dibuka lewat web.
- `LMS_DB_USER`: pengguna dari `database/buat_pengguna_db.sql` (bukan root); `LMS_HTTPS=1`; `LMS_FLASK_URL=http://127.0.0.1:5001`; `LMS_KUNCI` sama dengan `PERI_LMS_KUNCI` di `peri-backend/.env`.
- `LMS_SECRET_KEY` boleh dikosongkan (dibuat otomatis di `backend/instance/secret.key`); isi sendiri bila menjalankan lebih dari satu proses di mesin berbeda.

## 4. Flask web lembaga
- Hanya di `127.0.0.1:5001`, tidak dibuka ke internet; `PERI_HTTPS=1` di `peri-backend/.env`.
- Jalur `/api/lms/pendaftaran` hanya dipakai server LMS; jangan diteruskan reverse proxy ke publik.

## 5. Database
- Pertama kali `python app.py` atau gunicorn dijalankan, database `peri_lms` dan tabelnya dibuat otomatis (`database/schema.sql`).
- Jalankan `buat_pengguna_db.sql` (ganti kata sandinya) untuk membuat pengguna MySQL khusus.
- Buat admin: `python buat_admin.py email@anda.com` (di folder `backend`).
- Data lama dari versi PHP tetap terbaca (nama database dan tabel sama). Kata sandi admin lama harus dibuat ulang dengan perintah di atas.

## 6. Folder unggahan
- `uploads/` (di `web-lms/`, atau `LMS_UPLOAD_DIR`) harus bisa ditulis oleh pengguna layanan dan **tidak** dilayani langsung oleh web server. Berkas hanya disajikan lewat `/api/unduh` setelah login.

## 7. Daftar periksa sebelum dibuka ke publik
- [ ] HTTPS aktif di `lms.` dan `LMS_HTTPS=1`
- [ ] `backend/.env` tidak bisa dibuka lewat alamat web (uji: `https://lms.domain-anda/.env` dan `/backend/.env` bukan berkas)
- [ ] Pengguna MySQL khusus dipakai, bukan root
- [ ] Admin dibuat dan login berhasil; akun contoh sudah dihapus
- [ ] Flask LMS dan Flask lembaga tidak terbuka ke internet langsung
- [ ] `npm run build` terbaru sudah dijalankan setelah perubahan tampilan
