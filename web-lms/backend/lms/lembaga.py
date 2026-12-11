"""Penghubung LMS ke web lembaga lewat server Flask lembaga (peri-backend)."""
import json
import urllib.error
import urllib.request
from datetime import datetime

from . import config, db
from .auth import pid_dari


def panggil_flask(path: str, body: dict):
    """POST JSON ke Flask lembaga. Hasil: (kode_http, data) atau None bila tidak terjangkau."""
    header = {"Content-Type": "application/json"}
    if config.KUNCI_LEMBAGA:
        header["X-LMS-Key"] = config.KUNCI_LEMBAGA
    req = urllib.request.Request(config.FLASK_LEMBAGA + path, data=json.dumps(body).encode(),
                                 headers=header, method="POST")
    try:
        with urllib.request.urlopen(req, timeout=8) as res:
            return res.status, _json(res.read())
    except urllib.error.HTTPError as e:
        return e.code, _json(e.read())
    except (urllib.error.URLError, TimeoutError, OSError):
        return None


def _json(mentah: bytes):
    try:
        return json.loads(mentah.decode("utf-8"))
    except (ValueError, UnicodeDecodeError):
        return None


def ambil_pendaftaran(peri_id=None):
    """Pendaftaran program dari Flask. Daftar baris, atau None bila gagal."""
    r = panggil_flask("/api/lms/pendaftaran", {} if peri_id is None else {"user_id": int(peri_id)})
    if r is None or r[0] != 200 or not isinstance(r[1], dict) or "pendaftaran" not in r[1]:
        return None
    return r[1]["pendaftaran"]


def ambil_program_lembaga():
    """Katalog program situs lembaga: [{'id', 'nama'}] atau None bila gagal."""
    try:
        with urllib.request.urlopen(config.FLASK_LEMBAGA + "/api/program", timeout=8) as res:
            j = _json(res.read())
    except (urllib.error.URLError, TimeoutError, OSError):
        return None
    if not isinstance(j, dict) or not isinstance(j.get("program"), list):
        return None
    return [{"id": int(p["id"]), "nama": str(p["nama"])} for p in j["program"] if p.get("id") and p.get("nama")]


def pastikan_pengguna(peri_id: int, email: str):
    """Akun LMS untuk pengguna lembaga; dibuat bila belum ada. Mengembalikan id atau None."""
    email = str(email or "").strip().lower()
    r = db.satu("SELECT id FROM users WHERE peri_user_id=%s", (peri_id,))
    if r:
        return int(r["id"])
    r = db.satu("SELECT id FROM users WHERE LOWER(email)=%s AND role='peserta' AND peri_user_id IS NULL", (email,))
    if r:
        db.jalan("UPDATE users SET peri_user_id=%s WHERE id=%s", (peri_id, r["id"]))
        return int(r["id"])
    try:
        return int(db.jalan("INSERT INTO users (email, peri_user_id, role) VALUES (%s,%s,'peserta')", (email, peri_id)))
    except Exception:
        return None


def peta_program() -> dict:
    """id program lembaga -> id kelas LMS."""
    return {int(r["id_lembaga"]): r["id"]
            for r in db.semua("SELECT id, id_lembaga FROM lms_program WHERE id_lembaga IS NOT NULL")}


def sinkron_program() -> None:
    """Samakan kelas dengan katalog lembaga: id terisi lewat nama, dan nama kelas mengikuti lembaga."""
    kat = ambil_program_lembaga()
    if kat is None:
        return
    try:
        nama = {p["id"]: p["nama"] for p in kat}
        per_nama = {p["nama"].strip().lower(): p["id"] for p in kat}
        for r in db.semua("SELECT id, nama_lembaga FROM lms_program WHERE id_lembaga IS NULL "
                          "AND nama_lembaga IS NOT NULL AND nama_lembaga <> ''"):
            k = str(r["nama_lembaga"]).strip().lower()
            if k not in per_nama:
                continue
            try:
                db.jalan("UPDATE lms_program SET id_lembaga=%s WHERE id=%s AND id_lembaga IS NULL", (per_nama[k], r["id"]))
            except Exception:
                pass  # id sudah dipakai kelas lain
        for r in db.semua("SELECT id, nama, id_lembaga FROM lms_program WHERE id_lembaga IS NOT NULL"):
            baru = nama.get(int(r["id_lembaga"]))
            if baru and baru != r["nama"]:
                db.jalan("UPDATE lms_program SET nama=%s WHERE id=%s", (baru, r["id"]))
    except Exception:
        pass  # tidak mengganggu aplikasi


def sinkron_kelas(uid: int, peri_id: int, peta: dict, baris=None) -> list:
    """Samakan keanggotaan kelas satu pengguna dengan pendaftarannya di lembaga.
    Diterima => masuk kelas (satu kelas saja, yang paling awal); konfirmasi dibatalkan =>
    akses dinonaktifkan; status selesai tidak diubah.
    Hasil: [{'prog': id kelas atau None, 'program': nama, 'status': ...}]."""
    if baris is None:
        baris = ambil_pendaftaran(peri_id)
    if baris is None:
        return []  # Flask tidak terjangkau: jangan ubah keanggotaan
    daftar, diterima = [], []
    for b in baris:
        pg = peta.get(int(b.get("program_id") or 0))
        daftar.append({"prog": pg, "program": b["program"], "status": b["status"]})
        if b["status"] == "diterima" and pg is not None and pg not in diterima:
            diterima.append(pg)

    if baris and not db.satu("SELECT 1 AS x FROM lms_profil WHERE user_id=%s", (uid,)):
        db.jalan("INSERT INTO lms_profil (user_id, nama_lengkap) VALUES (%s,%s)", (uid, str(baris[0]["nama"])[:100]))

    punya, kelola = set(), {}   # kelola = aktif/nonaktif; 'selesai' tidak pernah diubah
    for r in db.semua("SELECT program_id, status FROM lms_peserta_program WHERE user_id=%s", (uid,)):
        punya.add(r["program_id"])
        if r["status"] != "selesai":
            kelola[r["program_id"]] = r["status"]
    terdaftar = {d["prog"]: d["status"] for d in daftar if d["prog"] is not None}

    if diterima:
        sudah = [pg for pg in kelola if pg in diterima]
        if sudah:
            for pg in sudah:
                if kelola[pg] == "nonaktif":
                    db.jalan("UPDATE lms_peserta_program SET status='aktif' WHERE user_id=%s AND program_id=%s", (uid, pg))
        else:
            baru = next((pg for pg in diterima if pg not in punya), None)
            if baru is not None:
                for pg in kelola:
                    db.jalan("DELETE FROM lms_peserta_program WHERE user_id=%s AND program_id=%s", (uid, pg))
                db.jalan("INSERT INTO lms_peserta_program (program_id, user_id, status, bergabung_pada) VALUES (%s,%s,'aktif',%s)",
                         (baru, uid, datetime.now().strftime("%Y-%m-%d %H:%M:%S")))
    else:
        # Nonaktif hanya bila kelas itu memang terhubung ke pendaftarannya yang tak lagi diterima.
        for pg, st in kelola.items():
            if st == "aktif" and pg in terdaftar:
                db.jalan("UPDATE lms_peserta_program SET status='nonaktif' WHERE user_id=%s AND program_id=%s", (uid, pg))
    return daftar


def sinkron_semua() -> list:
    """Dipanggil tiap data dimuat: akun peserta yang diterima dibuatkan, lalu kelas disamakan.
    Hasil: [{'pid', 'prog', 'program', 'status'}] untuk ditampilkan."""
    semua = ambil_pendaftaran()
    if semua is None:
        return []
    sinkron_program()
    try:
        per: dict = {}
        for b in semua:
            per.setdefault(int(b["user_id"]), []).append(b)
        for peri_id, rows in per.items():
            for b in rows:
                if b["status"] == "diterima":
                    pastikan_pengguna(peri_id, b["email"])
                    break
        peta = peta_program()
        hasil = []
        for u in db.semua("SELECT id, peri_user_id FROM users WHERE peri_user_id IS NOT NULL AND role='peserta'"):
            for d in sinkron_kelas(int(u["id"]), int(u["peri_user_id"]), peta, per.get(int(u["peri_user_id"]), [])):
                hasil.append({"pid": pid_dari(u["id"]), "prog": d["prog"], "program": d["program"], "status": d["status"]})
        return hasil
    except Exception:
        return []
