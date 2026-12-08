"""Uji alur LMS dengan SQLite sementara (bukan MySQL) dan Flask lembaga tiruan.
Jalankan:  cd backend && python -m unittest tests.test_lms -v   (butuh Flask dan python-dotenv)"""
import io
import os
import re
import sqlite3
import sys
import tempfile
import unittest
from pathlib import Path
from unittest import mock

BASE = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(BASE))

TMP = tempfile.mkdtemp()
os.environ["LMS_TEST_SQLITE"] = os.path.join(TMP, "uji.db")
os.environ["LMS_UPLOAD_DIR"] = os.path.join(TMP, "uploads")
os.environ["LMS_SECRET_KEY"] = "kunci-uji"
os.environ["PERI_LMS_ENV"] = os.path.join(TMP, "tidak-ada.env")


def skema_sqlite() -> list[str]:
    teks = re.sub(r"^\s*--.*$", "", (BASE.parent / "database" / "schema.sql").read_text(encoding="utf-8"), flags=re.M)
    hasil = []
    for p in [x.strip() for x in teks.split(";") if x.strip()]:
        p = re.sub(r"\)\s*ENGINE=.*$", ")", p, flags=re.S)
        p = re.sub(r"INT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY", "INTEGER PRIMARY KEY AUTOINCREMENT", p)
        p = re.sub(r"ENUM\([^)]*\)", "TEXT", p)
        p = re.sub(r"\b(TINYINT|SMALLINT|INT) UNSIGNED", r"\1", p)
        p = p.replace("LONGTEXT", "TEXT")
        p = re.sub(r"UNIQUE KEY \w+ \(", "UNIQUE (", p)
        p = "\n".join(l for l in p.splitlines() if not re.match(r"\s*KEY \w+ \(", l))
        p = re.sub(r",\s*\)", "\n)", p)
        hasil.append(p)
    return hasil



from werkzeug.security import generate_password_hash  # noqa: E402

from app import buat_app  # noqa: E402
from lms import lembaga  # noqa: E402

KATALOG = [{"id": 1, "nama": "Digital Skill Academy"}, {"id": 2, "nama": "Kelas Kreasi Mandiri"}]
PENDAFTARAN = [{"user_id": 7, "email": "ani@contoh.id", "nama": "Ani Wulandari", "program": "Digital Skill Academy",
                "program_id": 1, "status": "diterima"}]


def flask_lembaga_palsu(path, body):
    if path == "/api/auth/login":
        if body.get("password") == "benar" and body.get("email") == "ani@contoh.id":
            return 200, {"user": {"id": 7, "email": "ani@contoh.id", "role": "pendaftar"}}
        return 401, {"error": "salah"}
    if path == "/api/lms/pendaftaran":
        uid = body.get("user_id")
        return 200, {"pendaftaran": [b for b in PENDAFTARAN if uid is None or b["user_id"] == uid]}
    return None


class UjiLMS(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        s = sqlite3.connect(os.environ["LMS_TEST_SQLITE"])
        for p in skema_sqlite():
            s.execute(p)
        s.execute("INSERT INTO lms_admin (email,password_hash) VALUES (?,?)",
                  ("admin@peri.id", generate_password_hash("rahasia-panjang-123")))
        s.commit()
        s.close()
        cls.patches = [mock.patch.object(lembaga, "panggil_flask", flask_lembaga_palsu),
                       mock.patch.object(lembaga, "ambil_program_lembaga", lambda: KATALOG)]
        for p in cls.patches:
            p.start()
        cls.app = buat_app()

    @classmethod
    def tearDownClass(cls):
        for p in cls.patches:
            p.stop()

    def klien(self):
        return self.app.test_client()

    def login_admin(self, c, pw="rahasia-panjang-123"):
        t = c.get("/api/token").json["csrf"]
        r = c.post("/api/admin/login", json={"email": "admin@peri.id", "pw": pw, "csrf": t})
        return r, r.json.get("csrf")

    def login_peserta(self, c):
        t = c.get("/api/token").json["csrf"]
        r = c.post("/api/peserta/login", json={"email": "ani@contoh.id", "pw": "benar", "csrf": t})
        return r, r.json.get("csrf")

    def test_1_akses_tanpa_login(self):
        c = self.klien()
        self.assertEqual(c.get("/api/muat").status_code, 401)
        self.assertEqual(c.post("/api/simpan", json={}).status_code, 401)

    def test_2_login_admin_dan_csrf(self):
        c = self.klien()
        r, _ = self.login_admin(c, "salah")
        self.assertEqual(r.status_code, 401)
        r = c.post("/api/admin/login", json={"email": "admin@peri.id", "pw": "x", "csrf": "palsu"})
        self.assertEqual(r.status_code, 403)
        c2 = self.klien()
        r, csrf = self.login_admin(c2)
        self.assertTrue(r.json["ok"] and csrf)
        # simpan tanpa header CSRF ditolak
        self.assertEqual(c2.post("/api/simpan", json={"programs": [], "pendaftaran": [], "undangan": []}).status_code, 403)

    def test_3_pembatas_login(self):
        c = self.klien()
        for _ in range(5):
            self.login_admin(c, "salah")
        r, _ = self.login_admin(c)  # benar pun ditolak selama diblokir
        self.assertEqual(r.status_code, 429)
        self.assertIn("menit", r.json["pesan"])
        s = sqlite3.connect(os.environ["LMS_TEST_SQLITE"])
        s.execute("DELETE FROM lms_percobaan_login")
        s.commit()
        s.close()

    def test_4_alur_penuh(self):
        adm = self.klien()
        _, csrf = self.login_admin(adm)
        H = {"X-CSRF-Token": csrf}

        # peserta pertama kali login: akun LMS dibuat, belum punya kelas (kelas belum ditautkan)
        pes = self.klien()
        r, pcsrf = self.login_peserta(pes)
        self.assertTrue(r.json["ok"], r.json)
        pid = r.json["id"]
        PH = {"X-CSRF-Token": pcsrf}

        # admin membuat kelas yang tertaut ke program lembaga 1, dengan satu sesi dan satu tugas
        db_awal = adm.get("/api/muat").json
        self.assertEqual([p["id"] for p in db_awal["peserta"]], [pid])
        data = {"programs": [{
            "id": "dsa", "nama": "Digital Skill Academy", "kategori": "Digital", "tujuan": "t", "desc": "d",
            "periode": "Bulanan", "angkatan": "1", "kuota": 30, "status": "buka", "kode": "DSA", "fas": "Bu Rina",
            "ann": "", "idLembaga": 1, "peserta": [], "selesai": [],
            "sesi": [{"id": "dsa1", "no": 1, "judul": "Pembuka", "tanggal": "2026-01-10", "jam": "09.00-11.30",
                      "mode": "Luring", "tempat": "Aula", "materi": None, "hadir": []}],
            "tugas": [{"id": "t1", "sesi": 1, "judul": "Tugas 1", "due": "2026-01-20", "desc": ""}],
            "kumpul": {}}], "pendaftaran": [], "undangan": []}
        r = adm.post("/api/simpan", json=data, headers=H)
        self.assertEqual(r.status_code, 200, r.json)

        # login ulang peserta: sinkron memasukkan peserta ke kelas dsa
        pes = self.klien()
        _, pcsrf = self.login_peserta(pes)
        PH = {"X-CSRF-Token": pcsrf}
        m = pes.get("/api/muat").json
        kelas = m["programs"][0]
        self.assertEqual(kelas["peserta"], [pid])
        self.assertEqual(kelas["sesi"][0]["jam"], "09.00-11.30")
        self.assertEqual(kelas["tugas"][0]["id"], "t1")
        self.assertNotIn("csrf", str(m["pendaftaranLembaga"]))

        # peserta tidak boleh menyimpan data admin
        self.assertEqual(pes.post("/api/simpan", json=data, headers=PH).status_code, 403)

        # kumpul tugas: berkas PDF sah + link
        pdf = (io.BytesIO(b"%PDF-1.4 isi"), "tugas saya.pdf")
        r = pes.post("/api/kumpul", data={"prog": "dsa", "id": "t1", "catatan": "selesai", "keep": "[]",
                                          "link": "https://contoh.id/hasil", "berkas": pdf},
                     headers=PH, content_type="multipart/form-data")
        self.assertEqual(r.status_code, 200, r.json)
        items = r.json["data"]["items"]
        self.assertEqual(len(items), 2)
        # berkas palsu (isi bukan PDF) ditolak
        r = pes.post("/api/kumpul", data={"prog": "dsa", "id": "t1", "keep": "[]",
                                          "berkas": (io.BytesIO(b"bukan pdf"), "a.pdf")},
                     headers=PH, content_type="multipart/form-data")
        self.assertEqual(r.status_code, 400)
        self.assertIn("tidak sesuai", r.json["pesan"])

        # unduh: pemilik boleh, orang lain (admin lewat pid) boleh, tanpa login tidak
        r = pes.get("/api/unduh?jenis=tugas&prog=dsa&id=t1&n=1&inline=1")
        self.assertEqual(r.status_code, 200)
        self.assertEqual(r.mimetype, "application/pdf")
        self.assertEqual(adm.get(f"/api/unduh?jenis=tugas&prog=dsa&id=t1&pid={pid}&n=1").status_code, 200)
        self.assertEqual(self.klien().get("/api/unduh?jenis=tugas&prog=dsa&id=t1&n=1").status_code, 401)

        # simpan oleh admin dari salinan lama (tanpa pengumpulan) tidak menghapus kiriman peserta
        r = adm.post("/api/simpan", json=data, headers=H)
        self.assertEqual(r.status_code, 200, r.json)
        m = pes.get("/api/muat").json
        k = m["programs"][0]["kumpul"]["t1"][pid]
        self.assertEqual(len(k["items"]), 2)
        self.assertEqual(pes.get("/api/unduh?jenis=tugas&prog=dsa&id=t1&n=1").status_code, 200)

        # admin menandai hadir + materi link, lalu simpan; peserta melihat data sendiri saja
        am = adm.get("/api/muat").json
        am["programs"][0]["sesi"][0]["hadir"] = [pid]
        r = adm.post("/api/simpan", json=am, headers=H)
        self.assertEqual(r.status_code, 200, r.json)
        self.assertEqual(adm.get("/api/muat").json["programs"][0]["sesi"][0]["hadir"], [pid])
        r = adm.post("/api/unggah", data={"id": "dsa1", "tipe": "link", "url": "https://contoh.id/materi"}, headers=H,
                     content_type="multipart/form-data")
        self.assertEqual(r.json["data"]["tipe"], "link")
        r = adm.post("/api/unggah", data={"id": "dsa1", "tipe": "link", "url": "javascript:alert(1)"}, headers=H,
                     content_type="multipart/form-data")
        self.assertEqual(r.status_code, 400)

        # batalkan pengumpulan
        r = pes.post("/api/batal-kumpul", json={"prog": "dsa", "id": "t1"}, headers=PH)
        self.assertTrue(r.json["ok"])
        self.assertEqual(pes.get("/api/muat").json["programs"][0]["kumpul"], {})
        self.assertEqual(pes.get("/api/unduh?jenis=tugas&prog=dsa&id=t1&n=1").status_code, 404)

        # logout
        self.assertEqual(pes.post("/api/logout", headers=PH).status_code, 200)
        self.assertEqual(pes.get("/api/muat").status_code, 401)

        # dua kelas tak boleh tertaut ke program lembaga yang sama
        dobel = dict(data)
        dobel["programs"] = data["programs"] + [dict(data["programs"][0], id="x", kode="X", sesi=[], tugas=[])]
        self.assertEqual(adm.post("/api/simpan", json=dobel, headers=H).status_code, 400)

    def test_5_lembaga_mati(self):
        with mock.patch.object(lembaga, "panggil_flask", lambda p, b: None):
            c = self.klien()
            t = c.get("/api/token").json["csrf"]
            r = c.post("/api/peserta/login", json={"email": "ani@contoh.id", "pw": "benar", "csrf": t})
            self.assertEqual(r.status_code, 503)


if __name__ == "__main__":
    unittest.main()
