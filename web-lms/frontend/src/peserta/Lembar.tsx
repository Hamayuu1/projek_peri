import { useState, type ReactNode } from "react";

/* Lembar bawah berisi bantuan dan informasi (isi sama dengan versi sebelumnya). */
function Tanya({ q, children }: { q: string; children: ReactNode }) {
  const [buka, setBuka] = useState(false);
  return (
    <div className={"fq" + (buka ? " on" : "")} onClick={() => setBuka(!buka)}>
      <b>{q}</b>
      <p>{children}</p>
    </div>
  );
}

const ISI: Record<string, { judul: string; isi: (toast: (t: string) => void) => ReactNode }> = {
  bahasa: { judul: "Bahasa", isi: () => <p className="m" style={{ fontSize: 13 }}>Saat ini aplikasi tersedia dalam Bahasa Indonesia.</p> },
  pusat: {
    judul: "Pusat bantuan",
    isi: () => (
      <>
        {["Cara masuk dan mengganti kata sandi", "Cara melihat jadwal dan mengunduh materi", "Cara mengumpulkan tugas", "Cara masuk ke kelas setelah mendaftar"].map((t) => (
          <div className="row" key={t}>
            <div className="t">{t}</div>
          </div>
        ))}
      </>
    ),
  },
  faq: {
    judul: "Pertanyaan umum",
    isi: () => (
      <>
        <Tanya q="Kapan sertifikat bisa diunduh?">Setelah pengurus menandai Anda telah menyelesaikan program.</Tanya>
        <Tanya q="Bagaimana progres dihitung?">Progres adalah persentase sesi yang Anda hadiri dari seluruh sesi program.</Tanya>
        <Tanya q="Kehadiran saya salah tercatat, bagaimana?">Hubungi fasilitator atau pengurus agar catatan kehadiran diperbaiki.</Tanya>
        <Tanya q="Apakah keluar dari halaman kelas menghapus keanggotaan?">Tidak. Anda hanya kembali ke daftar kelas.</Tanya>
      </>
    ),
  },
  syarat: {
    judul: "Syarat & ketentuan",
    isi: () => (
      <p className="m" style={{ fontSize: 13 }}>
        Data Anda dipakai hanya untuk keperluan pelatihan PERI, seperti jadwal, kehadiran, tugas, progres, dan sertifikat. Jaga kerahasiaan kata sandi akun Anda.
      </p>
    ),
  },
  hubungi: {
    judul: "Hubungi kami",
    isi: (toast) => (
      <>
        <p className="m" style={{ fontSize: 13, marginBottom: 12 }}>Ada kendala? Hubungi pengurus PERI.</p>
        <button className="btn w" onClick={() => toast("Hubungi pengurus melalui kontak resmi PERI")}>Chat WhatsApp pengurus</button>
        <button className="btn o w" style={{ marginTop: 8, fontSize: 13 }} onClick={() => toast("Hubungi pengurus melalui kontak resmi PERI")}>Kirim email</button>
      </>
    ),
  },
};

export function Lembar({ kunci, tutup, toast }: { kunci: string | null; tutup: () => void; toast: (t: string) => void }) {
  const d = kunci ? ISI[kunci] : undefined;
  return (
    <div className={"sheet" + (d ? " on" : "")} onClick={(e) => e.target === e.currentTarget && tutup()}>
      <div>
        {d && (
          <>
            <div className="gr" />
            <h2>{d.judul}</h2>
            {d.isi(toast)}
          </>
        )}
      </div>
    </div>
  );
}
