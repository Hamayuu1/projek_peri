"""Membaca seluruh data LMS (muat) dan menuliskan perubahan admin (simpan)."""
import re
from datetime import date, datetime, time as jam_t, timedelta

from flask import Blueprint, request

from .. import berkas, db, lembaga
from ..auth import (csrf_header_ok, galat, id_dari, jawab, pid_dari, token_csrf, wajib_login, wajib_peran)
from ..config import MAKS_ISIAN
from ..berkas import ref_dari

bp = Blueprint("data", __name__)


# ---------------------------------------------------------------- format waktu
def _tgl(v) -> str:
    if isinstance(v, (date, datetime)):
        return v.strftime("%Y-%m-%d")
    return str(v or "")[:10]


def _wkt16(v) -> str:
    if isinstance(v, datetime):
        return v.strftime("%Y-%m-%d %H:%M")
    return str(v or "")[:16]


def _jam(v) -> str:
    """TIME dari MySQL (timedelta) atau teks 'HH:MM:SS' -> 'HH.MM'."""
    if isinstance(v, timedelta):
        total = int(v.total_seconds())
        return f"{total // 3600:02d}.{total % 3600 // 60:02d}"
    if isinstance(v, jam_t):
        return v.strftime("%H.%M")
    return str(v or "00:00")[:5].replace(":", ".")


# ---------------------------------------------------------------- muat
def _materi(r):
    if not r["materi_nama"]:
        return None
    return {"nama": r["materi_nama"], "kb": int(r["materi_kb"] or 0), "tipe": r["materi_tipe"],
            "url": r["materi_url"], "ref": ref_dari(r["materi_tipe"], r["materi_path"], r["materi_url"])}


def _batasi_peserta(o: dict, me: str) -> dict:
    """Peserta hanya menerima datanya sendiri. Kelas yang bukan miliknya hanya menampilkan info dasar."""
    o["peserta"] = [p for p in o["peserta"] if p["id"] == me]
    for p in o["programs"]:
        p["nPeserta"] = len(p["peserta"])
        if me in p["peserta"]:
            p["peserta"] = [me]
            p["selesai"] = [x for x in p["selesai"] if x == me]
            for s in p["sesi"]:
                s["hadir"] = [x for x in s["hadir"] if x == me]
            p["kumpul"] = {tid: {me: m[me]} for tid, m in p["kumpul"].items() if me in m}
        else:
            p.update(peserta=[], selesai=[], sesi=[], tugas=[], ann="", kumpul={})
            p.pop("sertif", None)
    for kunci in ("undangan", "pendaftaran", "pendaftaranLembaga"):
        o[kunci] = [u for u in o[kunci] if u["pid"] == me]
    return o


def _susun_data():
    dft_lembaga = lembaga.sinkron_semua()

    peserta = [{"id": pid_dari(r["id"]), "nama": r["nama"], "email": r["email"]}
               for r in db.semua("SELECT u.id, u.email, COALESCE(pr.nama_lengkap, u.email) AS nama "
                                 "FROM users u LEFT JOIN lms_profil pr ON pr.user_id=u.id "
                                 "WHERE u.role='peserta' ORDER BY u.id")]

    progs: dict = {}
    for r in db.semua("SELECT * FROM lms_program ORDER BY urutan, id"):
        progs[r["id"]] = {
            "id": r["id"], "nama": r["nama"], "kategori": r["kategori"], "tujuan": r["tujuan"] or "",
            "periode": r["periode"] or "", "angkatan": r["angkatan"] or "", "kuota": int(r["kuota"]),
            "status": r["status"], "kode": r["kode_kelas"], "fas": r["fasilitator"] or "",
            "desc": r["deskripsi"] or "", "ann": r["pengumuman"] or "",
            "idLembaga": int(r["id_lembaga"]) if r["id_lembaga"] is not None else None,
            "peserta": [], "selesai": [], "sesi": [], "tugas": [], "kumpul": {},
        }

    for r in db.semua("SELECT program_id, user_id, status FROM lms_peserta_program "
                      "WHERE status <> 'nonaktif' ORDER BY bergabung_pada, user_id"):
        p = progs.get(r["program_id"])
        if not p:
            continue
        p["peserta"].append(pid_dari(r["user_id"]))
        if r["status"] == "selesai":
            p["selesai"].append(pid_dari(r["user_id"]))

    sesi_idx = {}
    for r in db.semua("SELECT * FROM lms_sesi ORDER BY program_id, no"):
        p = progs.get(r["program_id"])
        if not p:
            continue
        p["sesi"].append({
            "id": r["id"], "no": int(r["no"]), "judul": r["judul"], "tanggal": _tgl(r["tanggal"]),
            "jam": _jam(r["jam_mulai"]) + "-" + _jam(r["jam_selesai"]),
            "mode": r["mode"], "tempat": r["tempat"] or "", "materi": _materi(r), "hadir": [],
        })
        sesi_idx[r["id"]] = (r["program_id"], len(p["sesi"]) - 1)

    for r in db.semua("SELECT sesi_id, user_id FROM lms_kehadiran ORDER BY user_id"):
        if r["sesi_id"] in sesi_idx:
            pg, i = sesi_idx[r["sesi_id"]]
            progs[pg]["sesi"][i]["hadir"].append(pid_dari(r["user_id"]))

    def _tid(program_id, tugas_id):
        pre = program_id + "-"
        return tugas_id[len(pre):] if tugas_id.startswith(pre) else tugas_id

    for r in db.semua("SELECT * FROM lms_tugas ORDER BY program_id, sesi_no, id"):
        if r["program_id"] in progs:
            progs[r["program_id"]]["tugas"].append({
                "id": _tid(r["program_id"], r["id"]), "sesi": int(r["sesi_no"]), "judul": r["judul"],
                "due": _tgl(r["tenggat"]), "desc": r["deskripsi"] or ""})

    item_map: dict = {}
    for r in db.semua("SELECT tugas_id, user_id, tipe, nama, path, url, kb FROM lms_pengumpulan_item ORDER BY urutan"):
        item_map.setdefault(f"{r['tugas_id']}|{r['user_id']}", []).append({
            "nama": r["nama"], "tipe": r["tipe"], "url": r["url"],
            "ref": ref_dari(r["tipe"], r["path"], r["url"]), "kb": int(r["kb"] or 0)})
    for r in db.semua("SELECT g.*, t.program_id FROM lms_pengumpulan g JOIN lms_tugas t ON t.id=g.tugas_id"):
        its = item_map.get(f"{r['tugas_id']}|{r['user_id']}", [])
        nama = (its[0]["nama"] + (f" (+{len(its) - 1})" if len(its) > 1 else "")) if its else (r["nama_berkas"] or "")
        progs[r["program_id"]]["kumpul"].setdefault(_tid(r["program_id"], r["tugas_id"]), {})[pid_dari(r["user_id"])] = {
            "file": nama, "at": _wkt16(r["dikumpul_pada"]), "catatan": r["catatan"] or "", "items": its}

    for r in db.semua("SELECT * FROM lms_sertifikat_template"):
        if r["program_id"] in progs and r["gambar"]:
            progs[r["program_id"]]["sertif"] = {
                "img": r["gambar"], "w": int(r["lebar"]), "h": int(r["tinggi"]), "x": float(r["pos_x"]),
                "y": float(r["pos_y"]), "size": float(r["ukuran"]), "color": r["warna"],
                "weight": int(r["ketebalan"]), "caps": bool(r["kapital"])}

    und = [{"id": f"u{r['id']}", "kode": r["kode_kelas"], "pid": pid_dari(r["user_id"]),
            "dari": r["dari"] or "", "status": r["status"]}
           for r in db.semua("SELECT d.id, d.user_id, d.dari, d.status, p.kode_kelas FROM lms_undangan d "
                             "JOIN lms_program p ON p.id=d.program_id ORDER BY d.id")]
    dft = [{"id": f"r{r['id']}", "pid": pid_dari(r["user_id"]), "prog": r["program_id"], "tgl": _tgl(r["created_at"]),
            "status": "disetujui" if r["status"] == "diterima" else r["status"], "alasan": r["alasan"] or ""}
           for r in db.semua("SELECT * FROM lms_pendaftaran ORDER BY id")]

    return {"peserta": peserta, "programs": list(progs.values()), "undangan": und,
            "pendaftaran": dft, "pendaftaranLembaga": dft_lembaga}


@bp.get("/muat")
@wajib_login
def muat(sesi):
    try:
        out = _susun_data()
    except Exception as e:  # noqa: BLE001
        print(f"[LMS muat] {e!r}", flush=True)
        return galat("Gagal membaca data. Coba lagi atau hubungi pengurus.", 500)
    if sesi["peran"] != "admin":
        out = _batasi_peserta(out, sesi["uid"])
    out["me"] = {"peran": sesi["peran"], "id": sesi["uid"], "csrf": token_csrf()}
    return jawab(out)


@bp.get("/program-lembaga")
@wajib_peran("admin")
def program_lembaga(sesi):
    """Daftar program ([id, nama]) di situs lembaga untuk pilihan 'Terhubung ke program situs lembaga'."""
    kat = lembaga.ambil_program_lembaga()
    if kat is None:
        return galat("Daftar program situs lembaga tidak dapat dimuat.", 502)
    return jawab({"ok": True, "program": kat})


# ---------------------------------------------------------------- simpan
_RE_WKT = re.compile(r"^\d{4}-\d{2}-\d{2}( \d{2}:\d{2})?")
_RE_TGL = re.compile(r"^\d{4}-\d{2}-\d{2}")
_RE_JAM = re.compile(r"^\d{1,2}:\d{2}")


def _wkt(s) -> str:
    s = str(s or "").strip()
    if _RE_WKT.match(s):
        return s + " 00:00:00" if len(s) <= 10 else s[:16] + ":00"
    return datetime.now().strftime("%Y-%m-%d %H:%M:%S")


def _tgl_in(s) -> str:
    return str(s)[:10] if _RE_TGL.match(str(s or "")) else date.today().strftime("%Y-%m-%d")


def _jam_in(j) -> tuple[str, str]:
    p = str(j or "").split("-")

    def f(x: str) -> str:
        x = x.strip().replace(".", ":")
        return x.rjust(5, "0")[:5] + ":00" if _RE_JAM.match(x) else "00:00:00"

    return f(p[0] if p else ""), f(p[1] if len(p) > 1 else (p[0] if p else ""))


@bp.post("/simpan")
@wajib_peran("admin", csrf=True)
def simpan(sesi):
    d = request.get_json(silent=True)
    if (not isinstance(d, dict) or not isinstance(d.get("programs"), list)
            or d.get("pendaftaran") is None or d.get("undangan") is None):
        return galat("Data tidak lengkap, penyimpanan dibatalkan.", 400)

    ada = {int(r["id"]) for r in db.semua("SELECT id FROM users")}

    def uid(pid):
        i = id_dari(pid)
        return i if i in ada else None

    # Satu program situs lembaga hanya boleh dihubungkan ke satu kelas.
    dipakai_lembaga = set()
    for p in d["programs"]:
        n = int(p.get("idLembaga") or 0)
        if n <= 0:
            continue
        if n in dipakai_lembaga:
            return galat("Dua kelas tidak boleh terhubung ke program situs lembaga yang sama.", 400)
        dipakai_lembaga.add(n)

    nl = {r["id"]: r["nama_lembaga"] for r in db.semua("SELECT id, nama_lembaga FROM lms_program")}
    il = {r["id"]: r["id_lembaga"] for r in db.semua("SELECT id, id_lembaga FROM lms_program")}
    m_lama = {r["id"]: r for r in db.semua(
        "SELECT id, materi_nama, materi_kb, materi_tipe, materi_path, materi_url FROM lms_sesi")}
    k_lama = db.semua("SELECT tugas_id, user_id, urutan, tipe, nama, path, url, kb FROM lms_pengumpulan_item ORDER BY urutan")
    k_map: dict = {}
    for r in k_lama:
        k_map.setdefault(f"{r['tugas_id']}|{r['user_id']}", []).append(r)
    k_head = db.semua("SELECT tugas_id, user_id, nama_berkas, catatan, dikumpul_pada FROM lms_pengumpulan")
    sudah_k: set = set()
    dipakai: set = set()

    def simpan_materi(sid, mat):
        """Berkas/link dipertahankan hanya bila penanda (ref) cocok dengan catatan unggah."""
        if not isinstance(mat, dict) or not str(mat.get("nama") or ""):
            return (None,) * 5
        o = m_lama.get(sid)
        if o and o["materi_tipe"] and mat.get("ref") == ref_dari(o["materi_tipe"], o["materi_path"], o["materi_url"]):
            if o["materi_path"]:
                dipakai.add("materi/" + o["materi_path"])
            return o["materi_nama"], o["materi_kb"], o["materi_tipe"], o["materi_path"], o["materi_url"]
        kb = mat.get("kb")
        return mat["nama"], int(kb) if kb is not None else None, None, None, None

    def simpan_kumpul(tid, u, k):
        lama = list(k_map.get(f"{tid}|{u}", []))
        pakai, out = set(), []
        for it in list(k.get("items") or [])[:MAKS_ISIAN]:
            if not isinstance(it, dict) or "ref" not in it:
                continue
            for i, o in enumerate(lama):
                if i in pakai or str(it["ref"]) != ref_dari(o["tipe"], o["path"], o["url"]):
                    continue
                pakai.add(i)
                if o["path"]:
                    dipakai.add("tugas/" + o["path"])
                out.append(o)
                break
        return out

    sekarang = datetime.now().strftime("%Y-%m-%d %H:%M:%S")
    try:
        with db.transaksi():
            for t in ("lms_pendaftaran", "lms_undangan", "lms_program"):
                db.jalan(f"DELETE FROM {t}")  # anak-anaknya ikut terhapus (CASCADE)
            kode_prog: dict = {}

            for no, p in enumerate(d["programs"]):
                pid_ = str(p["id"])
                kode = str(p.get("kode") or pid_.upper())
                kode_prog[kode] = pid_
                st = p.get("status") if p.get("status") in ("segera", "buka", "tutup") else "buka"
                if "idLembaga" in p:
                    idl = int(p["idLembaga"]) if int(p["idLembaga"] or 0) > 0 else None
                else:
                    idl = il.get(pid_)
                db.jalan(
                    "INSERT INTO lms_program (id,nama,kategori,tujuan,deskripsi,periode,angkatan,kuota,status,kode_kelas,"
                    "fasilitator,pengumuman,urutan,nama_lembaga,id_lembaga) VALUES (%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s)",
                    (pid_, p.get("nama", ""), p.get("kategori", ""), p.get("tujuan", ""), p.get("desc", ""),
                     p.get("periode", ""), p.get("angkatan", ""), int(p.get("kuota") or 30), st, kode,
                     p.get("fas", ""), p.get("ann", ""), no + 1, nl.get(pid_), idl))

                selesai = set(p.get("selesai") or [])
                for pe in dict.fromkeys(p.get("peserta") or []):
                    u = uid(pe)
                    if u is None:
                        continue
                    fin = pe in selesai
                    db.jalan("INSERT INTO lms_peserta_program (program_id,user_id,status,bergabung_pada,selesai_pada) "
                             "VALUES (%s,%s,%s,%s,%s)", (pid_, u, "selesai" if fin else "aktif", sekarang, sekarang if fin else None))

                for s in p.get("sesi") or []:
                    a, b = _jam_in(s.get("jam"))
                    mode = s.get("mode") if s.get("mode") in ("Luring", "Daring") else "Luring"
                    mv = simpan_materi(s["id"], s.get("materi"))
                    db.jalan(
                        "INSERT INTO lms_sesi (id,program_id,no,judul,tanggal,jam_mulai,jam_selesai,mode,tempat,materi_nama,"
                        "materi_kb,materi_tipe,materi_path,materi_url) VALUES (%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s)",
                        (s["id"], pid_, int(s["no"]), s.get("judul", ""), _tgl_in(s.get("tanggal")), a, b, mode,
                         s.get("tempat", ""), *mv))
                    for pe in dict.fromkeys(s.get("hadir") or []):
                        u = uid(pe)
                        if u is not None:
                            db.jalan("INSERT INTO lms_kehadiran (sesi_id,user_id,dicatat_pada) VALUES (%s,%s,%s)", (s["id"], u, sekarang))

                for t in p.get("tugas") or []:
                    db.jalan("INSERT INTO lms_tugas (id,program_id,sesi_no,judul,tenggat,deskripsi) VALUES (%s,%s,%s,%s,%s,%s)",
                             (f"{pid_}-{t['id']}", pid_, int(t.get("sesi") or 1), t.get("judul", ""), _tgl_in(t.get("due")), t.get("desc", "")))

                for tid, arr in (p.get("kumpul") or {}).items():
                    if not isinstance(arr, dict):
                        continue
                    for pe, k in arr.items():
                        u = uid(pe)
                        if u is None or not isinstance(k, dict):
                            continue
                        its = simpan_kumpul(f"{pid_}-{tid}", u, k)
                        if not its:
                            continue
                        db.jalan("INSERT INTO lms_pengumpulan (tugas_id,user_id,nama_berkas,catatan,dikumpul_pada) VALUES (%s,%s,%s,%s,%s)",
                                 (f"{pid_}-{tid}", u, its[0]["nama"], k.get("catatan", ""), _wkt(k.get("at"))))
                        sudah_k.add(f"{pid_}-{tid}|{u}")
                        for n, o in enumerate(its):
                            db.jalan("INSERT INTO lms_pengumpulan_item (tugas_id,user_id,urutan,tipe,nama,path,url,kb) VALUES (%s,%s,%s,%s,%s,%s,%s,%s)",
                                     (f"{pid_}-{tid}", u, n + 1, o["tipe"], o["nama"], o["path"], o["url"], o["kb"]))

                c = p.get("sertif")
                if isinstance(c, dict) and c.get("img"):
                    db.jalan("INSERT INTO lms_sertifikat_template (program_id,gambar,lebar,tinggi,pos_x,pos_y,ukuran,warna,ketebalan,kapital) "
                             "VALUES (%s,%s,%s,%s,%s,%s,%s,%s,%s,%s)",
                             (pid_, c["img"], int(c.get("w") or 0), int(c.get("h") or 0), float(c.get("x", 50)), float(c.get("y", 56)),
                              float(c.get("size", 5)), c.get("color", "#2B1C1A"), int(c.get("weight", 600)), 1 if c.get("caps") else 0))

            # Pengumpulan ditulis peserta lewat /kumpul. Salinan admin bisa lebih lama, jadi yang
            # tidak ada di sana dipulihkan (selama tugasnya masih ada).
            for h in k_head:
                kunci = f"{h['tugas_id']}|{h['user_id']}"
                if kunci in sudah_k or not db.satu("SELECT 1 AS x FROM lms_tugas WHERE id=%s", (h["tugas_id"],)):
                    continue
                db.jalan("INSERT INTO lms_pengumpulan (tugas_id,user_id,nama_berkas,catatan,dikumpul_pada) VALUES (%s,%s,%s,%s,%s)",
                         (h["tugas_id"], h["user_id"], h["nama_berkas"], h["catatan"], h["dikumpul_pada"]))
                for o in k_map.get(kunci, []):
                    db.jalan("INSERT INTO lms_pengumpulan_item (tugas_id,user_id,urutan,tipe,nama,path,url,kb) VALUES (%s,%s,%s,%s,%s,%s,%s,%s)",
                             (o["tugas_id"], o["user_id"], o["urutan"], o["tipe"], o["nama"], o["path"], o["url"], o["kb"]))
                    if o["path"]:
                        dipakai.add("tugas/" + o["path"])

            for r in d["pendaftaran"]:
                u = uid(r.get("pid", ""))
                if u is None:
                    continue
                stt = r.get("status") if r.get("status") in ("menunggu", "diterima", "ditolak") else "menunggu"
                if r.get("status") == "disetujui":
                    stt = "diterima"
                db.jalan("INSERT INTO lms_pendaftaran (user_id,program_id,status,alasan,created_at) VALUES (%s,%s,%s,%s,%s)",
                         (u, r.get("prog"), stt, r.get("alasan", ""), _wkt(r.get("tgl"))))
            for r in d["undangan"]:
                u, pg = uid(r.get("pid", "")), kode_prog.get(r.get("kode", ""))
                if u is None or pg is None:
                    continue
                stt = r.get("status") if r.get("status") in ("menunggu", "diterima", "ditolak") else "menunggu"
                db.jalan("INSERT INTO lms_undangan (user_id,program_id,dari,status) VALUES (%s,%s,%s,%s)", (u, pg, r.get("dari", ""), stt))
    except Exception as e:  # noqa: BLE001
        print(f"[LMS simpan] {e!r}", flush=True)
        return galat("Gagal menyimpan. Coba lagi atau hubungi pengurus.", 500)

    berkas.hapus_yatim(m_lama, k_lama, dipakai)
    return jawab({"ok": True})
