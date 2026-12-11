import type { Isian, Sesi } from "../lib/types";
import { urlMateri, urlTugas } from "../lib/api";
import { ukuranBerkas } from "../lib/tanggal";
import { usePeserta, useKelas } from "./Konteks";

/** Buka alamat luar hanya bila http(s). */
export function bukaLink(u: string | null | undefined): void {
  if (u && /^https?:\/\//i.test(u)) window.open(u, "_blank", "noopener,noreferrer");
}

export function TombolMateri({ sesi }: { sesi: Sesi }) {
  const { toast } = usePeserta();
  const m = sesi.materi;
  if (!m) return <button className="btn d">Unduh</button>;
  const link = m.tipe === "link";
  return (
    <button
      className="btn o"
      onClick={() => {
        if (!m.tipe) return toast("Berkas materi ini belum diunggah ulang oleh pengurus.");
        if (link) bukaLink(m.url);
        else window.open(urlMateri(sesi.id), "_blank", "noopener");
      }}
    >
      {link ? "Buka" : "Unduh"}
    </button>
  );
}

export function BarisIsian({ isi, n, prog, tugas, pid }: { isi: Isian; n: number; prog: string; tugas: string; pid: string }) {
  const link = isi.tipe === "link";
  return (
    <div className="row">
      <div className="t">
        {isi.nama}
        <small>{link ? "Link" : ukuranBerkas(isi.kb)}</small>
      </div>
      <button
        className="btn o"
        onClick={() => (link ? bukaLink(isi.url) : window.open(urlTugas(prog, tugas, pid, n), "_blank", "noopener"))}
      >
        {link ? "Buka" : "Unduh"}
      </button>
    </div>
  );
}

/** Pemilih program bila peserta punya lebih dari satu kelas. */
export function PilihProgram() {
  const { prog, pilihProg } = usePeserta();
  const m = useKelas();
  if (m.length < 2 || !prog) return null;
  return (
    <div className="sel2">
      <select value={prog.id} onChange={(e) => pilihProg(e.target.value)}>
        {m.map((x) => (
          <option key={x.id} value={x.id}>
            {x.nama}
          </option>
        ))}
      </select>
    </div>
  );
}

export function Kosong({ judul }: { judul: string }) {
  return (
    <>
      <h1 style={{ marginBottom: 12 }}>{judul}</h1>
      <div className="card">
        <p className="m sm">Anda belum tergabung di program mana pun.</p>
      </div>
    </>
  );
}
