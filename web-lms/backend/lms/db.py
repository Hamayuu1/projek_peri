"""Akses database: satu koneksi per permintaan, kueri lewat fungsi kecil."""
from contextlib import contextmanager

from flask import g

from . import config

if not config.DB_SQLITE:
    import pymysql
    from pymysql.cursors import DictCursor


def _buka():
    if config.DB_SQLITE:  # hanya pengujian
        import sqlite3

        sambungan = sqlite3.connect(config.DB_SQLITE, check_same_thread=False, isolation_level=None)
        sambungan.row_factory = lambda cur, row: {d[0]: row[i] for i, d in enumerate(cur.description)}
        sambungan.execute("PRAGMA foreign_keys = ON")
        return sambungan
    return pymysql.connect(
        host=config.DB_HOST, port=config.DB_PORT, user=config.DB_USER, password=config.DB_PASS,
        database=config.DB_NAMA, charset="utf8mb4", cursorclass=DictCursor, autocommit=True,
    )


def koneksi():
    if "lms_db" not in g:
        g.lms_db = _buka()
    return g.lms_db


def tutup(_exc=None):
    sambungan = g.pop("lms_db", None)
    if sambungan is not None:
        sambungan.close()


def _sql(sql: str) -> str:
    return sql.replace("%s", "?") if config.DB_SQLITE else sql


def _eksekusi(sql, param=()):
    cur = koneksi().cursor()
    cur.execute(_sql(sql), tuple(param))
    return cur


def semua(sql, param=()):
    """Semua baris sebagai daftar dict."""
    cur = _eksekusi(sql, param)
    hasil = list(cur.fetchall())
    cur.close()
    return hasil


def satu(sql, param=()):
    cur = _eksekusi(sql, param)
    baris = cur.fetchone()
    cur.close()
    return baris


def jalan(sql, param=()):
    """Jalankan perintah tulis; mengembalikan lastrowid."""
    cur = _eksekusi(sql, param)
    baru = cur.lastrowid
    cur.close()
    return baru


@contextmanager
def transaksi():
    """Semua perintah di dalam blok berhasil bersama atau dibatalkan bersama."""
    s = koneksi()
    if config.DB_SQLITE:
        s.execute("BEGIN")
    else:
        s.begin()
    try:
        yield
        s.commit()
    except BaseException:
        s.rollback()
        raise
