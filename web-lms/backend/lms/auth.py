"""Sesi, token CSRF, pembatas percobaan login, dan pemeriksa akses."""
import hashlib
import hmac
import secrets
import time
from datetime import datetime, timedelta
from functools import wraps

from flask import jsonify, request, session

from . import config, db


def jawab(data: dict, kode: int = 200):
    return jsonify(data), kode


def galat(pesan: str, kode: int = 400, **tambahan):
    return jsonify({"ok": False, "pesan": pesan, **tambahan}), kode


def pid_dari(uid) -> str:
    return f"p{uid}"


def id_dari(pid) -> int:
    try:
        return int(str(pid).lstrip("p").lstrip("a"))
    except ValueError:
        return 0


# ---------------------------------------------------------------- sesi
def masuk_sesi(peran: str, uid: str) -> str:
    session.clear()
    session.permanent = True
    session["peran"] = peran
    session["uid"] = uid
    session["csrf"] = secrets.token_hex(32)
    return session["csrf"]


def akhiri_sesi() -> None:
    session.clear()


def token_csrf() -> str:
    if not session.get("csrf"):
        session.permanent = True
        session["csrf"] = secrets.token_hex(32)
    return session["csrf"]


def cek_csrf(token) -> bool:
    sah = session.get("csrf")
    return bool(sah) and isinstance(token, str) and hmac.compare_digest(sah, token)


def csrf_header_ok() -> bool:
    return cek_csrf(request.headers.get("X-CSRF-Token"))


PESAN_CSRF = "Sesi halaman kedaluwarsa. Muat ulang halaman lalu coba lagi."


def sesi_saat_ini():
    if session.get("peran") and session.get("uid"):
        return {"peran": session["peran"], "uid": session["uid"]}
    return None


def wajib_login(fn):
    """Endpoint hanya untuk yang sudah masuk; sesi tersedia sebagai argumen `sesi`."""
    @wraps(fn)
    def dalam(*a, **kw):
        s = sesi_saat_ini()
        if not s:
            return galat("Silakan login terlebih dahulu.", 401, login=True)
        return fn(*a, sesi=s, **kw)
    return dalam


def wajib_peran(peran: str, csrf: bool = False):
    def pembungkus(fn):
        @wraps(fn)
        def dalam(*a, **kw):
            s = sesi_saat_ini()
            if not s:
                return galat("Silakan login terlebih dahulu.", 401, login=True)
            if s["peran"] != peran:
                return galat("Anda tidak memiliki akses.", 403)
            if csrf and not csrf_header_ok():
                return galat(PESAN_CSRF, 403)
            return fn(*a, sesi=s, **kw)
        return dalam
    return pembungkus


# ---------------------------------------------------------------- pembatas login
# 5 kegagalan berturut-turut pada satu email atau satu alamat IP = diblokir (bawaan 5 menit).
def _fmt(t: float) -> str:
    return datetime.fromtimestamp(t).strftime("%Y-%m-%d %H:%M:%S")


def _ke_detik(nilai) -> float:
    if isinstance(nilai, datetime):
        return nilai.timestamp()
    return datetime.strptime(str(nilai)[:19], "%Y-%m-%d %H:%M:%S").timestamp()


def kunci_batas(email: str) -> list[str]:
    ip = request.remote_addr or "?"
    return ["e:" + hashlib.sha256(email.lower().encode()).hexdigest(),
            "i:" + hashlib.sha256(ip.encode()).hexdigest()[:64]]


def sisa_tunggu(kunci: list[str]) -> int:
    maks = 0.0
    for k in kunci:
        r = db.satu("SELECT blok_sampai FROM lms_percobaan_login WHERE kunci=%s", (k,))
        if r and r["blok_sampai"]:
            maks = max(maks, _ke_detik(r["blok_sampai"]) - time.time())
    return int(maks) if maks > 0 else 0


def catat_gagal(kunci: list[str]) -> None:
    for k in kunci:
        r = db.satu("SELECT jumlah, mulai_pada, blok_sampai FROM lms_percobaan_login WHERE kunci=%s", (k,))
        sekarang = time.time()
        baru = (not r or sekarang - _ke_detik(r["mulai_pada"]) > config.LOGIN_JENDELA_DETIK
                or (r["blok_sampai"] and _ke_detik(r["blok_sampai"]) <= sekarang))
        n = 1 if baru else int(r["jumlah"]) + 1
        mulai = _fmt(sekarang) if baru else str(r["mulai_pada"])[:19]
        blok = _fmt(sekarang + config.LOGIN_BLOK_DETIK) if n >= config.LOGIN_BATAS_GAGAL else None
        db.jalan("REPLACE INTO lms_percobaan_login (kunci, jumlah, mulai_pada, blok_sampai) VALUES (%s,%s,%s,%s)",
                 (k, n, mulai, blok))


def hapus_gagal(kunci: list[str]) -> None:
    db.jalan("DELETE FROM lms_percobaan_login WHERE kunci=%s", (kunci[0],))


def menit_tunggu(detik: int) -> int:
    return -(-detik // 60)
