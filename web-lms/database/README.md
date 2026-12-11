# Database LMS PERI (MySQL)

Database `peri_lms` berdiri sendiri. Isi data tidak ikut GitHub; yang ikut adalah skema untuk membuatnya.
Akun admin dibuat dengan skrip, peserta masuk otomatis dari pendaftaran di situs PERI, program dikelola lewat panel admin.

## Isi folder
- `schema.sql`: skema lengkap `peri_lms` (versi terbaru). Dijalankan otomatis oleh `python app.py` bila database belum ada.
- `buat_pengguna_db.sql`: membuat pengguna MySQL khusus berhak akses minimum (untuk server sebenarnya).
- `bersihkan_data_contoh.sql`: menghapus akun contoh bawaan versi lama, jika database Anda pernah diisi data contoh.
- `migrasi/`: arsip skema bertahap versi PHP (`lms_schema.sql`, `migrasi_02` sampai `migrasi_06`). Tidak perlu dijalankan lagi; `schema.sql` sudah memuat semuanya.

## Memasang (pengembangan, Laragon)
1. Nyalakan Laragon dan pastikan MySQL berjalan.
2. Isi `backend/.env` (lihat `backend/.env.example`), lalu jalankan `python app.py`. Database dan tabel dibuat sendiri.
3. Buat admin: `python buat_admin.py emailanda@contoh.com` (di folder `backend`).
4. Atur `LMS_KUNCI` (sama dengan `PERI_LMS_KUNCI` di `web-lembaga/peri-backend/.env`). Buat dengan `python -c "import secrets;print(secrets.token_hex(32))"`.

## Server sebenarnya
- Jalankan `buat_pengguna_db.sql` (setelah mengganti kata sandinya), lalu isi `LMS_DB_USER` dan `LMS_DB_PASS` di `backend/.env`. Jangan memakai `root`.
- Jika database pernah berisi data contoh, jalankan `bersihkan_data_contoh.sql` sekali.
