"""Membuat atau mengganti kata sandi admin LMS. Jalankan dari folder backend:
    python buat_admin.py email@contoh.com
Catatan: hash lama buatan PHP tidak dikenali server baru; jalankan perintah ini sekali untuk tiap admin."""
import getpass
import re
import sys

from werkzeug.security import generate_password_hash

from lms import config, skema


def main() -> int:
    email = (sys.argv[1] if len(sys.argv) > 1 else "").strip().lower()
    if not re.match(r"^[^\s@]+@[^\s@]+\.[^\s@]+$", email):
        print("Pemakaian: python buat_admin.py email@contoh.com", file=sys.stderr)
        return 1
    sandi = getpass.getpass("Kata sandi (minimal 12 karakter): ")
    if len(sandi) < 12:
        print("Kata sandi terlalu pendek.", file=sys.stderr)
        return 1
    if getpass.getpass("Ulangi kata sandi: ") != sandi:
        print("Kata sandi tidak sama.", file=sys.stderr)
        return 1
    if not skema.siapkan():
        return 1

    import pymysql

    s = pymysql.connect(host=config.DB_HOST, port=config.DB_PORT, user=config.DB_USER, password=config.DB_PASS,
                        database=config.DB_NAMA, charset="utf8mb4", autocommit=True)
    hash_ = generate_password_hash(sandi)
    with s.cursor() as cur:
        cur.execute("SELECT id FROM lms_admin WHERE email=%s", (email,))
        if cur.fetchone():
            cur.execute("UPDATE lms_admin SET password_hash=%s WHERE email=%s", (hash_, email))
            print(f"Kata sandi admin {email} diperbarui.")
        else:
            cur.execute("INSERT INTO lms_admin (email, password_hash) VALUES (%s,%s)", (email, hash_))
            print(f"Admin {email} dibuat.")
    s.close()
    return 0


if __name__ == "__main__":
    sys.exit(main())