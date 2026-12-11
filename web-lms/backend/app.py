"""Server LMS PERI (Flask). Jalankan:  python app.py
Melayani API di /api/* dan, bila sudah di-build, tampilan di ../frontend/dist.
Saat pengembangan, tampilan dijalankan terpisah oleh Vite (npm run dev) yang meneruskan /api ke sini."""
from datetime import timedelta
from pathlib import Path

from flask import Flask, jsonify, send_from_directory

from lms import config, db, skema
from lms.rute import akun, berkas_rute, data


def buat_app() -> Flask:
    app = Flask(__name__, static_folder=None)
    app.config.update(
        SECRET_KEY=config.kunci_rahasia(),
        SESSION_COOKIE_NAME="lms_sesi",
        SESSION_COOKIE_HTTPONLY=True,
        SESSION_COOKIE_SAMESITE="Lax",
        SESSION_COOKIE_SECURE=config.HTTPS,
        PERMANENT_SESSION_LIFETIME=timedelta(seconds=config.SESI_DIAM_DETIK),  # batas diam 2 jam
        MAX_CONTENT_LENGTH=config.BATAS_TOTAL_KB * 1024 + 1024 * 1024,
        JSON_AS_ASCII=False,
    )
    app.teardown_appcontext(db.tutup)
    for bp in (akun.bp, data.bp, berkas_rute.bp):
        app.register_blueprint(bp, url_prefix="/api")

    @app.after_request
    def header_aman(r):
        r.headers.setdefault("X-Content-Type-Options", "nosniff")
        r.headers.setdefault("X-Frame-Options", "DENY")
        r.headers.setdefault("Referrer-Policy", "same-origin")
        if r.mimetype == "application/json":
            r.headers["Cache-Control"] = "no-store"
        return r

    @app.errorhandler(413)
    def terlalu_besar(_e):
        return jsonify({"ok": False, "pesan": "Berkas terlalu besar."}), 413

    @app.errorhandler(Exception)
    def galat_umum(e):
        from werkzeug.exceptions import HTTPException

        if isinstance(e, HTTPException):
            return jsonify({"ok": False, "pesan": e.description}), e.code
        print(f"[LMS galat] {e!r}", flush=True)
        return jsonify({"ok": False, "pesan": "Terjadi kesalahan di server."}), 500

    # Tampilan hasil build (produksi): satu server melayani API dan halaman.
    dist: Path = config.FRONTEND_DIST

    @app.get("/", defaults={"jalur": ""})
    @app.get("/<path:jalur>")
    def tampilan(jalur):
        if jalur.startswith("api/"):
            return jsonify({"ok": False, "pesan": "Tidak ditemukan."}), 404
        if not dist.is_dir():
            return ("Tampilan belum di-build. Jalankan `npm run build` di folder frontend, "
                    "atau `npm run dev` untuk pengembangan."), 404
        file = (dist / jalur).resolve()
        if jalur and dist.resolve() in file.parents and file.is_file():
            return send_from_directory(dist, jalur)
        # halaman: peserta/ dan admin/ masing-masing punya index.html
        for bagian in ("admin", "peserta"):
            if jalur == bagian or jalur.startswith(bagian + "/"):
                return send_from_directory(dist / bagian, "index.html")
        return send_from_directory(dist / "peserta", "index.html")

    return app


app = buat_app()

if __name__ == "__main__":
    skema.siapkan()
    app.run(host="127.0.0.1", port=config.PORT, debug=False, threaded=True)