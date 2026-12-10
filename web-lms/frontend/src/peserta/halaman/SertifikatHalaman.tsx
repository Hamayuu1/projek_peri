import { useState } from "react";
import { usePeserta } from "../Konteks";
import { pct, selesai } from "../../lib/logika";
import { tgl } from "../../lib/tanggal";
import { gambarAda, unduhPng } from "../../lib/sertifikat";
import { Sertifikat } from "../../komponen/Sertifikat";
import { Kosong, PilihProgram } from "../bagian";
import type { Program } from "../../lib/types";

/* Nama di sertifikat boleh diubah peserta; disimpan di peramban (per akun dan program), bukan di server. */
const kunciNama = (pid: string, prog: string) => `peri_namasert_${pid}_${prog}`;
function bacaNama(pid: string, prog: string): string {
  try {
    return localStorage.getItem(kunciNama(pid, prog)) ?? "";
  } catch {
    return "";
  }
}

export function SertifikatHalaman() {
  const { prog } = usePeserta();
  if (!prog)
    return (
      <div className="pg on">
        <Kosong judul="Sertifikat" />
      </div>
    );
  return <IsiSertifikat key={prog.id} p={prog} />;
}

function IsiSertifikat({ p }: { p: Program }) {
  const { pid, user, hari } = usePeserta();
  const [nama, setNama] = useState(() => bacaNama(pid, p.id) || user.nama);
  const sudah = selesai(p, pid);
  const t = p.sertif;
  const ada = gambarAda(t);
  const persen = pct(p, pid);
  const tampil = nama.trim() || user.nama;

  function ubah(v: string) {
    const bersih = v.replace(/\s{2,}/g, " ");
    setNama(bersih);
    try {
      localStorage.setItem(kunciNama(pid, p.id), bersih.trim());
    } catch {
      /* penyimpanan peramban tidak tersedia */
    }
  }

  function cetak() {
    let st = document.getElementById("pgs");
    if (!st) {
      st = document.createElement("style");
      st.id = "pgs";
      document.head.appendChild(st);
    }
    st.textContent = ada && t ? `@page{size:${(t.w || 1) >= (t.h || 1) ? "landscape" : "portrait"};margin:0}` : "";
    window.print();
  }

  if (!sudah)
    return (
      <div className="pg on">
        <h1 style={{ marginBottom: 12 }}>Sertifikat</h1>
        <PilihProgram />
        <div className="card">
          <span className="chip y">&#9888; Belum tersedia</span>
          <div className="warn" style={{ margin: "14px 0 10px", cursor: "default" }}>
            <b>Sertifikat belum tersedia</b>
            <br />
            {persen < 100 ? `Anda masih dalam progres pelatihan. Tersisa ${100 - persen}% lagi untuk melanjutkan.` : "Progres Anda sudah 100%. Sertifikat akan tersedia setelah pengurus menandai Anda selesai."}
          </div>
          <div className="bar">
            <i style={{ width: persen + "%" }} />
          </div>
          <div className="m sm" style={{ margin: "6px 0 14px" }}>
            Progres Anda {persen}%
          </div>
          <button className="btn d w" disabled>
            Unduh sertifikat (PDF)
          </button>
        </div>
      </div>
    );

  return (
    <div className="pg on">
      <h1 style={{ marginBottom: 12 }}>Sertifikat</h1>
      <PilihProgram />
      <div className="card">
        <span className="chip">Tersedia</span>
        <div className="fld2">
          <label htmlFor="sn">Nama lengkap di sertifikat</label>
          <input id="sn" className="in" maxLength={60} autoComplete="name" value={nama} onChange={(e) => ubah(e.target.value)} />
          <p className="m sm">Tulis nama lengkap Anda. Sertifikat langsung menyesuaikan.</p>
        </div>
        <div id="certArea">
          {ada ? (
            <Sertifikat templat={t} nama={tampil} />
          ) : (
            <div className="cert2">
              <small>Sertifikat penyelesaian</small>
              <h2>Perempuan Kreatif Indonesia</h2>
              <div className="sm m">diberikan kepada</div>
              <div className="nm">{tampil}</div>
              <div className="sm m">atas keberhasilan menyelesaikan program</div>
              <div style={{ fontWeight: 600, margin: "6px 0", color: "#C8202A" }}>{p.nama}</div>
              <div className="sm m">
                {p.angkatan} &middot; {tgl(hari, 2)}
              </div>
            </div>
          )}
        </div>
        <button className="btn w" onClick={cetak}>
          Unduh sertifikat (PDF)
        </button>
        {ada && t && (
          <button className="btn o w" style={{ marginTop: 8 }} onClick={() => unduhPng(t, tampil, `sertifikat-${p.id}.png`)}>
            Unduh gambar (PNG)
          </button>
        )}
        <p className="m sm" style={{ marginTop: 8, textAlign: "center" }}>
          Pilih "Simpan sebagai PDF" pada jendela cetak.
        </p>
      </div>
    </div>
  );
}
