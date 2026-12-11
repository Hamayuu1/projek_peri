"""Login admin, login peserta (lewat akun web lembaga), logout, dan token CSRF."""
from flask import Blueprint, request
from werkzeug.security import check_password_hash

from .. import db, lembaga
from ..auth import (PESAN_CSRF, akhiri_sesi, catat_gagal, cek_csrf, csrf_header_ok, galat, hapus_gagal,
                    jawab, kunci_batas, masuk_sesi, menit_tunggu, pid_dari, sesi_saat_ini, sisa_tunggu,
                    token_csrf)

bp = Blueprint("akun", __name__)

# Hash palsu: email tak dikenal tetap diperiksa agar waktu respons sama.
HASH_PALSU = "pbkdf2:sha256:600000$tidakdipakai$" + "0" * 64


def _body() -> dict:
    d = request.get_json(silent=True)
    return d if isinstance(d, dict) else {}


@bp.get("/token")
def token():
    return jawab({"ok": True, "csrf": token_csrf()})


@bp.post("/admin/login")
def login_admin():
    """Login ADMIN LMS (tabel lms_admin). Pembatas: 5 gagal -> tunggu 5 menit."""
    d = _body()
    if not cek_csrf(d.get("csrf")):
        return galat(PESAN_CSRF, 403)
    em = str(d.get("email") or "").strip().lower()
    pw = str(d.get("pw") or "")
    if not em or not pw or len(em) > 120 or len(pw) > 200:
        return galat("Email atau kata sandi salah.", 401)

    kunci = kunci_batas(em)
    tunggu = sisa_tunggu(kunci)
    if tunggu > 0:
        return galat(f"Terlalu banyak percobaan. Coba lagi dalam {menit_tunggu(tunggu)} menit.", 429)

    a = db.satu("SELECT id, password_hash FROM lms_admin WHERE email=%s", (em,))
    try:
        benar = check_password_hash(a["password_hash"] if a else HASH_PALSU, pw) and bool(a)
    except ValueError:  # format hash tak dikenal (mis. hash lama PHP): jalankan buat_admin.py ulang
        benar = False
    if not benar:
        catat_gagal(kunci)
        return galat("Email atau kata sandi salah.", 401)
    hapus_gagal(kunci)
    csrf = masuk_sesi("admin", f"a{a['id']}")
    return jawab({"ok": True, "id": f"a{a['id']}", "csrf": csrf})


@bp.post("/peserta/login")
def login_peserta():
    """Login peserta memakai akun web lembaga: email dan sandi diperiksa oleh Flask lembaga."""
    d = _body()
    if not cek_csrf(d.get("csrf")):
        return galat(PESAN_CSRF, 403)
    em = str(d.get("email") or "").strip().lower()
    pw = str(d.get("pw") or "")
    if not em or not pw:
        return jawab({"ok": False})

    r = lembaga.panggil_flask("/api/auth/login", {"email": em, "password": pw})
    if r is None:
        return galat("Server login lembaga belum berjalan. Jalankan peri-backend (python app.py).", 503)
    kode, j = r
    u = j.get("user") if isinstance(j, dict) else None
    if kode == 429:
        return galat(str((j or {}).get("error") or "Terlalu banyak percobaan. Coba lagi beberapa menit lagi."), 429)
    if kode != 200 or not isinstance(u, dict) or u.get("role") != "pendaftar":
        return jawab({"ok": False})

    uid = lembaga.pastikan_pengguna(int(u["id"]), u["email"])
    if uid is None:
        return galat("Akun tidak dapat dihubungkan ke LMS.", 409)
    try:
        lembaga.sinkron_kelas(uid, int(u["id"]), lembaga.peta_program())
    except Exception:
        pass  # database lembaga belum siap: lewati
    csrf = masuk_sesi("peserta", pid_dari(uid))
    return jawab({"ok": True, "id": pid_dari(uid), "csrf": csrf})


@bp.post("/logout")
def logout():
    if sesi_saat_ini() and not csrf_header_ok():  # tanpa sesi tidak ada yang perlu dilindungi
        return galat(PESAN_CSRF, 403)
    akhiri_sesi()
    return jawab({"ok": True})
