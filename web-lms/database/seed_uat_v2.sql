-- DATA UJI UAT LMS PERI (cocok dengan versi main: kelas dihubungkan lewat id program lembaga).
-- Jalankan di HeidiSQL: tab Query pada koneksi Laragon, buka berkas ini, klik Run (F9), encoding UTF-8.
-- Aman dijalankan ulang: tiap kali dijalankan, kelas DSA dan tiga akun uji dikembalikan ke kondisi awal UAT.
-- Tanggal sesi dan tugas relatif terhadap hari menjalankan (CURDATE). Kata sandi akun peserta: Uji12345
-- Syarat: kelas dengan id 'dsa' sudah ada di Kelola Program.
USE peri_lms;

-- 0) Program lembaga yang terhubung ke kelas DSA (kalau belum terhubung, dicari lewat nama di web lembaga).
SET @pid = COALESCE(
  (SELECT id_lembaga FROM lms_program WHERE id = 'dsa'),
  (SELECT id FROM peri.program WHERE nama LIKE '%Digital Skill%' LIMIT 1));
UPDATE lms_program SET id_lembaga = @pid WHERE id = 'dsa' AND id_lembaga IS NULL AND @pid IS NOT NULL;
SET @prog = (SELECT nama FROM peri.program WHERE id = @pid);

-- 1) Akun di web lembaga (database peri). Hash sandi Uji12345 sama dengan hasil Flask.
SET @h = 'scrypt:32768:8:1$e4w0otST1eY3DD0w$3b5d88344c79bd3b83260fa7f9871fcb0955d486b9fdab52db1867727b0bf15e7899df1b6c7798b125703435e1fc1a1560f50913910fb4487c857a5a92f7ee16';
INSERT INTO peri.users (email, password_hash, role) VALUES
  ('uji1@contoh.id', @h, 'pendaftar'),
  ('uji2@contoh.id', @h, 'pendaftar'),
  ('uji3@contoh.id', @h, 'pendaftar')
ON DUPLICATE KEY UPDATE password_hash = VALUES(password_hash), role = 'pendaftar';

-- 2) Pendaftaran ke program DSA berstatus diterima (artinya sudah diterima di web lembaga).
DELETE FROM peri.pendaftaran_program
 WHERE user_id IN (SELECT id FROM peri.users WHERE email IN ('uji1@contoh.id','uji2@contoh.id','uji3@contoh.id'));
INSERT INTO peri.pendaftaran_program (user_id, program, program_id, nama, email, wa, status)
SELECT id, @prog, @pid, 'Sari Wulandari', email, '081200000001', 'diterima' FROM peri.users WHERE email = 'uji1@contoh.id';
INSERT INTO peri.pendaftaran_program (user_id, program, program_id, nama, email, wa, status)
SELECT id, @prog, @pid, 'Dewi Lestari', email, '081200000002', 'diterima' FROM peri.users WHERE email = 'uji2@contoh.id';
INSERT INTO peri.pendaftaran_program (user_id, program, program_id, nama, email, wa, status)
SELECT id, @prog, @pid, 'Rina Marlina', email, '081200000003', 'diterima' FROM peri.users WHERE email = 'uji3@contoh.id';

-- 3) Akun LMS yang terhubung ke akun lembaga, beserta nama di sertifikat.
INSERT INTO users (email, peri_user_id, role)
SELECT email, id, 'peserta' FROM peri.users WHERE email IN ('uji1@contoh.id','uji2@contoh.id','uji3@contoh.id')
ON DUPLICATE KEY UPDATE peri_user_id = VALUES(peri_user_id);
REPLACE INTO lms_profil (user_id, nama_lengkap) SELECT id, 'Sari Wulandari' FROM users WHERE email = 'uji1@contoh.id';
REPLACE INTO lms_profil (user_id, nama_lengkap) SELECT id, 'Dewi Lestari'   FROM users WHERE email = 'uji2@contoh.id';
REPLACE INTO lms_profil (user_id, nama_lengkap) SELECT id, 'Rina Marlina'   FROM users WHERE email = 'uji3@contoh.id';

-- 4) Kelas DSA: dibuka, sesi dan tugas dikosongkan lalu diisi ulang.
UPDATE lms_program SET status = 'buka' WHERE id = 'dsa';
DELETE FROM lms_tugas WHERE program_id = 'dsa';
DELETE FROM lms_sesi  WHERE program_id = 'dsa';
DELETE FROM lms_peserta_program WHERE user_id IN (SELECT id FROM users WHERE email IN ('uji1@contoh.id','uji2@contoh.id','uji3@contoh.id'));

INSERT INTO lms_sesi (id, program_id, no, judul, tanggal, jam_mulai, jam_selesai, mode, tempat) VALUES
  ('dsa1', 'dsa', 1, 'Pengenalan Digital Marketing',   DATE_ADD(CURDATE(), INTERVAL -21 DAY), '09:00', '11:00', 'Luring', 'Aula PERI Samarinda'),
  ('dsa2', 'dsa', 2, 'Self Branding',                  DATE_ADD(CURDATE(), INTERVAL -14 DAY), '09:00', '11:00', 'Luring', 'Aula PERI Samarinda'),
  ('dsa3', 'dsa', 3, 'Content Creator untuk Produk',   DATE_ADD(CURDATE(), INTERVAL -7 DAY),  '13:00', '15:00', 'Daring', 'Zoom'),
  ('dsa4', 'dsa', 4, 'Media Sosial untuk Pemasaran',   CURDATE(),                             '13:00', '15:00', 'Daring', 'Zoom'),
  ('dsa5', 'dsa', 5, 'Praktik Memasarkan Produk',      DATE_ADD(CURDATE(), INTERVAL 7 DAY),   '09:00', '11:00', 'Luring', 'Aula PERI Samarinda');

INSERT INTO lms_tugas (id, program_id, sesi_no, judul, tenggat, deskripsi) VALUES
  ('dsa-t1', 'dsa', 1, 'Profil usaha singkat',       DATE_ADD(CURDATE(), INTERVAL -14 DAY), 'Tulis profil usaha Anda dalam satu halaman, atau kirim link profil usaha Anda.'),
  ('dsa-t2', 'dsa', 3, 'Rencana konten satu minggu', DATE_ADD(CURDATE(), INTERVAL 3 DAY),   'Susun rencana konten media sosial untuk satu minggu. Boleh lebih dari satu berkas atau link.'),
  ('dsa-t3', 'dsa', 5, 'Laporan praktik pemasaran',  DATE_ADD(CURDATE(), INTERVAL 14 DAY),  'Kumpulkan bukti praktik memasarkan produk Anda.');

-- 5) Kondisi tiap peserta
--    uji1: aktif, hadir sesi 1-3 (progres 60%), tugas 1 sudah dikumpulkan
--    uji2: aktif, belum pernah hadir (progres 0%), belum mengumpulkan tugas
--    uji3: aktif, hadir semua sesi (100%), tugas 1 dan 2 dikumpulkan; ditandai selesai oleh pengurus saat UAT
INSERT INTO lms_peserta_program (program_id, user_id, status, bergabung_pada, selesai_pada)
SELECT 'dsa', id, 'aktif', DATE_SUB(NOW(), INTERVAL 30 DAY), NULL FROM users
WHERE email IN ('uji1@contoh.id','uji2@contoh.id','uji3@contoh.id');

INSERT INTO lms_kehadiran (sesi_id, user_id, dicatat_pada)
SELECT s.id, u.id, NOW() FROM lms_sesi s, users u
WHERE (u.email = 'uji1@contoh.id' AND s.id IN ('dsa1','dsa2','dsa3'))
   OR (u.email = 'uji3@contoh.id' AND s.id IN ('dsa1','dsa2','dsa3','dsa4','dsa5'));

INSERT INTO lms_pengumpulan (tugas_id, user_id, nama_berkas, tipe, url, catatan, dikumpul_pada)
SELECT 'dsa-t1', id, 'Profil usaha', 'link', 'https://example.com/profil-usaha', NULL, DATE_SUB(NOW(), INTERVAL 15 DAY)
FROM users WHERE email IN ('uji1@contoh.id','uji3@contoh.id');
INSERT INTO lms_pengumpulan (tugas_id, user_id, nama_berkas, tipe, url, catatan, dikumpul_pada)
SELECT 'dsa-t2', id, 'Rencana konten', 'link', 'https://example.com/rencana-konten', NULL, DATE_SUB(NOW(), INTERVAL 2 DAY)
FROM users WHERE email = 'uji3@contoh.id';

INSERT INTO lms_pengumpulan_item (tugas_id, user_id, urutan, tipe, nama, url)
SELECT 'dsa-t1', id, 1, 'link', 'Profil usaha', 'https://example.com/profil-usaha' FROM users WHERE email IN ('uji1@contoh.id','uji3@contoh.id');
INSERT INTO lms_pengumpulan_item (tugas_id, user_id, urutan, tipe, nama, url)
SELECT 'dsa-t2', id, 1, 'link', 'Rencana konten', 'https://example.com/rencana-konten' FROM users WHERE email = 'uji3@contoh.id';

-- 6) Pemeriksaan: harus 3 baris (uji1 = 3 hadir, uji2 = 0, uji3 = 5), semuanya status aktif dan id program tidak kosong.
SELECT u.email, pp.status, @pid AS id_program_lembaga,
       (SELECT COUNT(*) FROM lms_kehadiran k WHERE k.user_id = u.id) AS hadir
FROM users u JOIN lms_peserta_program pp ON pp.user_id = u.id
WHERE u.email IN ('uji1@contoh.id','uji2@contoh.id','uji3@contoh.id') ORDER BY u.email;