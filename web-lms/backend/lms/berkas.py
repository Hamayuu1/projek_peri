"""Unggah berkas dan link untuk materi dan pengumpulan tugas."""
import hashlib
import re
import secrets
from pathlib import Path
from urllib.parse import urlparse

from . import config

POLA_PATH = re.compile(r"^[a-f0-9]{32}\.[a-z0-9]{2,5}$")

# ekstensi -> (penanda isi berkas, boleh dibuka langsung di browser)
def _kepala_ok(ext: str, kepala: bytes) -> bool:
    if ext == "pdf":
        return kepala.startswith(b"%PDF")
    if ext in ("jpg", "jpeg"):
        return kepala.startswith(b"\xff\xd8\xff")
    if ext == "png":
        return kepala.startswith(b"\x89PNG\r\n\x1a\n")
    if ext in ("docx", "pptx", "xlsx", "zip"):
        return kepala.startswith(b"PK\x03\x04")
    if ext in ("doc", "ppt", "xls"):
        return kepala.startswith(b"\xd0\xcf\x11\xe0")
    if ext == "mp4":
        return kepala[4:8] == b"ftyp"
    return False


def ekstensi_izin(untuk_materi: bool) -> list[str]:
    d = ["pdf", "jpg", "jpeg", "png", "doc", "ppt", "xls", "docx", "pptx", "xlsx", "zip"]
    return d + (["mp4"] if untuk_materi else [])


MIME_LANGSUNG = {"pdf": "application/pdf", "jpg": "image/jpeg", "jpeg": "image/jpeg",
                 "png": "image/png", "mp4": "video/mp4"}


def validasi_link(u) -> str | None:
    u = str(u or "").strip()
    if not u or len(u) > 500 or re.search(r"[\s\x00-\x1f]", u):
        return None
    if not re.match(r"^https?://", u, re.I):
        return None
    return u if urlparse(u).hostname else None


def nama_link(u: str) -> str:
    return ("Link: " + (urlparse(u).hostname or u))[:190]


def ref_dari(tipe, path, url) -> str:
    if tipe == "berkas":
        return str(path or "")
    if tipe == "link":
        return hashlib.sha1(str(url or "").encode()).hexdigest()[:20]
    return ""


def terima_berkas(f, sub: str, untuk_materi: bool):
    """Periksa dan simpan satu berkas. Hasil: (data, None) atau (None, pesan)."""
    if f is None or not getattr(f, "filename", ""):
        return None, "Berkas belum dipilih."
    asli = re.sub(r"[\x00-\x1f/\\]", "", Path(str(f.filename)).name)[:150] or "berkas"
    ext = asli.rsplit(".", 1)[-1].lower() if "." in asli else ""
    izin = ekstensi_izin(untuk_materi)
    if ext not in izin:
        return None, "Jenis berkas tidak diizinkan. Yang boleh: " + ", ".join(izin) + ", atau gunakan link."
    kepala = f.stream.read(16)
    f.stream.seek(0, 2)
    ukuran = f.stream.tell()
    f.stream.seek(0)
    if ukuran <= 0:
        return None, "Berkas kosong."
    if ukuran > config.BATAS_BYTE:
        return None, "Ukuran berkas melebihi 50 MB."
    if not _kepala_ok(ext, kepala):
        return None, f"Isi berkas tidak sesuai dengan jenisnya (.{ext})."
    folder = config.UPLOAD_DIR / sub
    try:
        folder.mkdir(parents=True, exist_ok=True)
        path = secrets.token_hex(16) + "." + ext
        f.save(folder / path)
    except OSError:
        return None, "Berkas gagal disimpan di server."
    return {"nama": asli, "kb": -(-ukuran // 1024), "path": path}, None


def hapus_berkas(sub: str, path) -> None:
    if not path or not POLA_PATH.match(str(path)):
        return
    p = config.UPLOAD_DIR / sub / str(path)
    try:
        p.unlink(missing_ok=True)
    except OSError:
        pass


def hapus_yatim(m_lama: dict, k_lama: list, dipakai: set) -> None:
    """Hapus berkas yang tidak dipakai lagi setelah penyimpanan berhasil."""
    for o in m_lama.values():
        if o.get("materi_path") and ("materi/" + o["materi_path"]) not in dipakai:
            hapus_berkas("materi", o["materi_path"])
    for o in k_lama:
        if o.get("path") and ("tugas/" + o["path"]) not in dipakai:
            hapus_berkas("tugas", o["path"])
