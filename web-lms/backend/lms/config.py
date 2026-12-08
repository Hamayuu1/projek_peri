"""Pengaturan LMS: dibaca dari backend/.env (atau variabel lingkungan)."""
import os
import secrets
from pathlib import Path

from dotenv import load_dotenv

BASE = Path(__file__).resolve().parent.parent          # web-lms/backend
RAKIT = BASE.parent                                    # web-lms
load_dotenv(os.environ.get("PERI_LMS_ENV") or BASE / ".env")

DB_HOST = os.environ.get("LMS_DB_HOST", "127.0.0.1")
DB_PORT = int(os.environ.get("LMS_DB_PORT", "3306") or 3306)
DB_NAMA = os.environ.get("LMS_DB_NAME", "peri_lms")
DB_USER = os.environ.get("LMS_DB_USER", "root")
DB_PASS = os.environ.get("LMS_DB_PASS", "")
# Hanya untuk pengujian otomatis (SQLite); biarkan kosong untuk MySQL.
DB_SQLITE = os.environ.get("LMS_TEST_SQLITE", "")

PORT = int(os.environ.get("LMS_PORT", "5002") or 5002)
HTTPS = os.environ.get("LMS_HTTPS", "0") == "1"

FLASK_LEMBAGA = os.environ.get("LMS_FLASK_URL", "http://127.0.0.1:5001").rstrip("/")
KUNCI_LEMBAGA = os.environ.get("LMS_KUNCI", "")

UPLOAD_DIR = Path(os.environ.get("LMS_UPLOAD_DIR") or RAKIT / "uploads")
FRONTEND_DIST = RAKIT / "frontend" / "dist"

SESI_DIAM_DETIK = 7200
BATAS_BYTE = 50 * 1024 * 1024
BATAS_TOTAL_KB = 100 * 1024
MAKS_ISIAN = 10
LOGIN_BATAS_GAGAL = 5
LOGIN_BLOK_DETIK = int(os.environ.get("LMS_LOGIN_KUNCI_DETIK", "300") or 300)
LOGIN_JENDELA_DETIK = 900


def kunci_rahasia() -> str:
    dari_env = os.environ.get("LMS_SECRET_KEY", "")
    if dari_env:
        return dari_env
    berkas = BASE / "instance" / "secret.key"
    try:
        if berkas.is_file():
            return berkas.read_text().strip()
        berkas.parent.mkdir(parents=True, exist_ok=True)
        nilai = secrets.token_hex(32)
        berkas.write_text(nilai)
        return nilai
    except OSError:
        return secrets.token_hex(32)
