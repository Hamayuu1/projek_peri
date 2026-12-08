"""Unggah materi (admin), pengumpulan tugas (peserta), pembatalan, dan unduh berkas."""
import json
from datetime import datetime

from flask import Blueprint, request, send_file

from .. import berkas as bk, config, db
from ..auth import PESAN_CSRF, csrf_header_ok, galat, id_dari, jawab, wajib_login, wajib_peran
from ..berkas import hapus_berkas, nama_link, ref_dari, terima_berkas, validasi_link

bp = Blueprint("berkas", __name__)


def _anggota(prog: str, uid: int) -> bool:
    return bool(db.satu("SELECT 1 AS x FROM lms_peserta_program WHERE program_id=%s AND user_id=%s "
                        "AND status IN ('aktif','selesai')", (prog, uid)))


@bp.post("/unggah")
@wajib_peran("admin", csrf=True)
def unggah_materi(sesi):
    """Berkas atau link materi untuk satu sesi. multipart: id (sesi), tipe (berkas|link), berkas / url."""
    sid = str(request.form.get("id") or "")
    tipe = str(request.form.get("tipe") or "berkas")
    if tipe not in ("berkas", "link"):
        return galat("Permintaan tidak valid.", 400)
    lama = db.satu("SELECT materi_path FROM lms_sesi WHERE id=%s", (sid,))
    if not lama:
        return galat("Sesi belum tersimpan. Coba lagi sebentar lagi.", 404)

    url = path = kb = None
    if tipe == "link":
        url = validasi_link(request.form.get("url"))
        if url is None:
            return galat("Alamat link tidak valid. Harus diawali http:// atau https://.", 400)
        nama = nama_link(url)
    else:
        r, pesan = terima_berkas(request.files.get("berkas"), "materi", True)
        if r is None:
            return galat(pesan, 400)
        nama, kb, path = r["nama"], r["kb"], r["path"]
    try:
        db.jalan("UPDATE lms_sesi SET materi_nama=%s, materi_kb=%s, materi_tipe=%s, materi_path=%s, materi_url=%s WHERE id=%s",
                 (nama, kb, tipe, path, url, sid))
    except Exception:  # noqa: BLE001
        hapus_berkas("materi", path)
        return galat("Gagal menyimpan data berkas.", 500)
    hapus_berkas("materi", lama["materi_path"])
    return jawab({"ok": True, "data": {"nama": nama, "kb": int(kb or 0), "tipe": tipe, "url": url,
                                      "ref": ref_dari(tipe, path, url)}})


@bp.post("/kumpul")
@wajib_peran("peserta", csrf=True)
def kumpul(sesi):
    """Pengumpulan tugas: banyak isian (berkas, foto, link). Kolom: prog, id (tugas), catatan,
    keep (JSON ref isian lama yang dipertahankan), link (alamat), berkas. Mengganti seluruh isian lama."""
    if not request.form and not request.files:
        return galat("Permintaan terlalu besar atau kosong.", 400)
    prog = str(request.form.get("prog") or "")
    tid = f"{prog}-{request.form.get('id') or ''}"
    uid = id_dari(sesi["uid"])

    if not db.satu("SELECT 1 AS x FROM lms_tugas WHERE id=%s AND program_id=%s", (tid, prog)):
        return galat("Tugas tidak ditemukan.", 404)
    if not _anggota(prog, uid):
        return galat("Anda tidak terdaftar di kelas ini.", 403)

    lama = db.semua("SELECT tipe, nama, path, url, kb FROM lms_pengumpulan_item WHERE tugas_id=%s AND user_id=%s ORDER BY urutan", (tid, uid))
    try:
        keep = json.loads(request.form.get("keep") or "[]")
    except ValueError:
        keep = []
    if not isinstance(keep, list):
        keep = []
    isi, tetap = [], set()
    for ref in keep:  # dicocokkan dengan database, bukan dari kiriman browser
        for i, o in enumerate(lama):
            if i in tetap or str(ref) != ref_dari(o["tipe"], o["path"], o["url"]):
                continue
            tetap.add(i)
            isi.append(dict(o))
            break

    links = [x.strip() for x in request.form.getlist("link") if x and x.strip()]
    files = [f for f in request.files.getlist("berkas") if f and f.filename]

    jumlah = len(isi) + len(files) + len(links)
    if jumlah < 1:
        return galat("Tambahkan minimal satu berkas atau link.", 400)
    if jumlah > config.MAKS_ISIAN:
        return galat(f"Maksimal {config.MAKS_ISIAN} isian per tugas.", 400)
    for l in links:
        if validasi_link(l) is None:
            return galat(f"Alamat link tidak valid: {l[:60]}. Harus diawali http:// atau https://.", 400)

    tersimpan = []
    for f in files:
        r, pesan = terima_berkas(f, "tugas", False)
        if r is None:
            for p in tersimpan:
                hapus_berkas("tugas", p)
            return galat(pesan, 400)
        tersimpan.append(r["path"])
        isi.append({"tipe": "berkas", "nama": r["nama"], "path": r["path"], "url": None, "kb": r["kb"]})
    if sum(int(o["kb"] or 0) for o in isi) > config.BATAS_TOTAL_KB:
        for p in tersimpan:
            hapus_berkas("tugas", p)
        return galat("Total ukuran melebihi 100 MB.", 400)
    for l in links:
        isi.append({"tipe": "link", "nama": nama_link(l), "path": None, "url": l, "kb": None})

    cat = str(request.form.get("catatan") or "").strip()[:255]
    kini = datetime.now().strftime("%Y-%m-%d %H:%M:%S")
    try:
        with db.transaksi():
            if db.satu("SELECT 1 AS x FROM lms_pengumpulan WHERE tugas_id=%s AND user_id=%s", (tid, uid)):
                db.jalan("UPDATE lms_pengumpulan SET nama_berkas=%s, catatan=%s, dikumpul_pada=%s WHERE tugas_id=%s AND user_id=%s",
                         (isi[0]["nama"], cat, kini, tid, uid))
            else:
                db.jalan("INSERT INTO lms_pengumpulan (tugas_id,user_id,nama_berkas,catatan,dikumpul_pada) VALUES (%s,%s,%s,%s,%s)",
                         (tid, uid, isi[0]["nama"], cat, kini))
            db.jalan("DELETE FROM lms_pengumpulan_item WHERE tugas_id=%s AND user_id=%s", (tid, uid))
            for n, o in enumerate(isi):
                db.jalan("INSERT INTO lms_pengumpulan_item (tugas_id,user_id,urutan,tipe,nama,path,url,kb) VALUES (%s,%s,%s,%s,%s,%s,%s,%s)",
                         (tid, uid, n + 1, o["tipe"], o["nama"], o["path"], o["url"], o["kb"]))
    except Exception:  # noqa: BLE001
        for p in tersimpan:
            hapus_berkas("tugas", p)
        return galat("Gagal menyimpan pengumpulan.", 500)
    for i, o in enumerate(lama):
        if i not in tetap and o["path"]:
            hapus_berkas("tugas", o["path"])

    items = [{"nama": o["nama"], "tipe": o["tipe"], "url": o["url"], "ref": ref_dari(o["tipe"], o["path"], o["url"]),
              "kb": int(o["kb"] or 0)} for o in isi]
    return jawab({"ok": True, "data": {"file": isi[0]["nama"] + (f" (+{len(isi) - 1})" if len(isi) > 1 else ""),
                                      "at": kini[:16], "catatan": cat, "items": items}})


@bp.post("/batal-kumpul")
@wajib_peran("peserta", csrf=True)
def batal_kumpul(sesi):
    """Peserta membatalkan pengumpulannya sendiri (isian dan berkas ikut dihapus). JSON: prog, id."""
    d = request.get_json(silent=True) or {}
    tid = f"{d.get('prog') or ''}-{d.get('id') or ''}"
    uid = id_dari(sesi["uid"])
    path = {r["path"] for r in db.semua("SELECT path FROM lms_pengumpulan_item WHERE tugas_id=%s AND user_id=%s", (tid, uid)) if r["path"]}
    g = db.satu("SELECT path_berkas FROM lms_pengumpulan WHERE tugas_id=%s AND user_id=%s", (tid, uid))
    if g and g["path_berkas"]:
        path.add(g["path_berkas"])
    with db.transaksi():
        db.jalan("DELETE FROM lms_pengumpulan_item WHERE tugas_id=%s AND user_id=%s", (tid, uid))
        db.jalan("DELETE FROM lms_pengumpulan WHERE tugas_id=%s AND user_id=%s", (tid, uid))
    for p in path:
        hapus_berkas("tugas", p)
    return jawab({"ok": True})


@bp.get("/unduh")
@wajib_login
def unduh(sesi):
    """Kirim berkas materi atau pengumpulan. GET: jenis=materi&id=SESI atau
    jenis=tugas&prog=..&id=..&pid=..&n=..; tambahkan inline=1 untuk membuka di browser (PDF, gambar, MP4)."""
    jenis = request.args.get("jenis", "")
    admin = sesi["peran"] == "admin"
    if jenis == "materi":
        sql = ("SELECT s.materi_nama AS nama, s.materi_tipe AS tipe, s.materi_path AS path FROM lms_sesi s WHERE s.id=%s")
        par = [request.args.get("id", "")]
        if not admin:  # peserta hanya boleh mengunduh materi kelas yang aktif diikutinya
            sql += (" AND EXISTS (SELECT 1 FROM lms_peserta_program pp WHERE pp.program_id=s.program_id "
                    "AND pp.user_id=%s AND pp.status IN ('aktif','selesai'))")
            par.append(id_dari(sesi["uid"]))
        r = db.satu(sql, par)
    elif jenis == "tugas":
        pemilik = id_dari(request.args.get("pid", "")) if admin else id_dari(sesi["uid"])
        try:
            n = max(1, int(request.args.get("n", "1")))
        except ValueError:
            n = 1
        r = db.satu("SELECT nama, tipe, path FROM lms_pengumpulan_item WHERE tugas_id=%s AND user_id=%s AND urutan=%s",
                    (f"{request.args.get('prog', '')}-{request.args.get('id', '')}", pemilik, n))
    else:
        return galat("Permintaan tidak valid.", 400)

    if not r or r["tipe"] != "berkas" or not r["path"] or not bk.POLA_PATH.match(r["path"]):
        return galat("Berkas tidak ditemukan.", 404)
    file = config.UPLOAD_DIR / jenis / r["path"]
    if not file.is_file():
        return galat("Berkas tidak ditemukan di server.", 404)
    ext = r["path"].rsplit(".", 1)[-1].lower()
    mime = bk.MIME_LANGSUNG.get(ext)
    resp = send_file(file, mimetype=mime or "application/octet-stream",
                     as_attachment=not (mime and request.args.get("inline")), download_name=r["nama"], conditional=True)
    resp.headers["Cache-Control"] = "private, no-store"
    resp.headers["X-Content-Type-Options"] = "nosniff"
    return resp
