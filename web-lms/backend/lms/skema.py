"""Membuat database dan tabel bila belum ada (dipanggil saat server dimulai)."""
import re
import sys

from . import config

SKEMA = config.RAKIT / "database" / "schema.sql"


def _pernyataan() -> list[str]:
    teks = re.sub(r"^\s*--.*$", "", SKEMA.read_text(encoding="utf-8"), flags=re.M)
    return [p.strip() for p in teks.split(";") if p.strip()]


def siapkan() -> bool:
    """True bila database siap dipakai. Gagal dengan pesan jelas, tanpa menghentikan server."""
    if config.DB_SQLITE:
        return True
    import pymysql

    try:
        sambungan = pymysql.connect(host=config.DB_HOST, port=config.DB_PORT, user=config.DB_USER,
                                    password=config.DB_PASS, charset="utf8mb4", autocommit=True)
    except pymysql.MySQLError as e:
        print(f"[LMS] Tidak bisa terhubung ke MySQL ({e}). Pastikan MySQL (Laragon) berjalan "
              f"dan LMS_DB_USER/LMS_DB_PASS di .env benar.", file=sys.stderr, flush=True)
        return False
    try:
        with sambungan.cursor() as cur:
            cur.execute(f"CREATE DATABASE IF NOT EXISTS `{config.DB_NAMA}` "
                        "CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci")
            cur.execute(f"USE `{config.DB_NAMA}`")
            for p in _pernyataan():
                cur.execute(p)
        return True
    except pymysql.MySQLError as e:
        print(f"[LMS] Gagal menyiapkan database: {e}", file=sys.stderr, flush=True)
        return False
    finally:
        sambungan.close()
