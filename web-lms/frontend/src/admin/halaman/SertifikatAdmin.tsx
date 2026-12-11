import { useEffect, useRef, useState, type PointerEvent } from "react";
import { useAdmin } from "../Konteks";
import { Modal } from "../Modal";
import { KosongProgram, PilihProgram } from "../bagian";
import { Sertifikat } from "../../komponen/Sertifikat";
import { gambarAda, konf, siapkanGambar } from "../../lib/sertifikat";
import type { Program, Sertif } from "../../lib/types";

const CONTOH = "Nama Lengkap Peserta";

export function SertifikatAdmin() {
  const { prog: p } = useAdmin();
  if (!p) return <KosongProgram />;
  return gambarAda(p.sertif) ? <Editor key={p.id} p={p} t={p.sertif} /> : <Kosong p={p} />;
}

/** Baca gambar templat lalu simpan; pengaturan posisi lama dipertahankan. */
function usePilihTemplat(p: Program) {
  const { ubah, toast } = useAdmin();
  const pid = p.id;
  return async (file: File | undefined) => {
    if (!file) return;
    try {
      const r = await siapkanGambar(file);
      const c = konf(p.sertif);
      const baru: Sertif = { img: r.img, w: r.w, h: r.h, x: c.x, y: c.y, size: c.size, color: c.color, weight: c.weight, caps: c.caps };
      await ubah((x) => {
        const q = x.programs.find((s) => s.id === pid);
        if (q) q.sertif = baru;
      }, "Templat sertifikat tersimpan");
    } catch (e) {
      toast(e instanceof Error ? e.message : "Gambar tidak bisa dibaca.");
    }
  };
}

function Kosong({ p }: { p: Program }) {
  const pilih = usePilihTemplat(p);
  return (
    <>
      <PilihProgram />
      <div className="card">
        <h2>Templat sertifikat</h2>
        <p className="sub" style={{ margin: "6px 0 12px" }}>
          Belum ada templat untuk <b>{p.nama}</b>. Unggah gambar sertifikat kosong (JPG atau PNG). Nama lengkap peserta akan ditulis otomatis pada posisi yang Anda atur.
        </p>
        <label className="btn" style={{ display: "inline-block", cursor: "pointer" }}>
          Unggah templat
          <input
            type="file"
            accept="image/png,image/jpeg,image/webp"
            hidden
            onChange={(e) => {
              void pilih(e.target.files?.[0]);
              e.target.value = "";
            }}
          />
        </label>
        <p className="sub" style={{ marginTop: 10 }}>
          Disarankan gambar lanskap (misalnya 1600 x 1131 piksel) dengan ruang nama dibiarkan kosong.
        </p>
      </div>
    </>
  );
}

function Editor({ p, t }: { p: Program; t: Sertif }) {
  const { ubah } = useAdmin();
  const pilih = usePilihTemplat(p);
  const pid = p.id;
  const [lokal, setLokal] = useState<Sertif>(t); // pratinjau langsung; disimpan ke server saat selesai mengubah
  const [nama, setNama] = useState("");
  const [hapus, setHapus] = useState(false);
  const geser = useRef(false);
  const terbaru = useRef(lokal);
  terbaru.current = lokal;
  const c = konf(lokal);

  useEffect(() => setLokal(t), [t]);

  const simpan = (s: Sertif) =>
    void ubah((x) => {
      const q = x.programs.find((r) => r.id === pid);
      if (q) q.sertif = s;
    });
  const atur = (bagian: Partial<Sertif>, langsung = false) => {
    const baru = { ...terbaru.current, ...bagian };
    setLokal(baru);
    if (langsung) simpan(baru);
  };

  function posisi(e: PointerEvent<HTMLDivElement>) {
    const b = e.currentTarget.querySelector(".certx")?.getBoundingClientRect();
    if (!b) return;
    const bulat = (v: number) => Math.round(Math.min(100, Math.max(0, v)) * 10) / 10;
    atur({ x: bulat(((e.clientX - b.left) / b.width) * 100), y: bulat(((e.clientY - b.top) / b.height) * 100) });
  }
  const lepas = () => {
    if (!geser.current) return;
    geser.current = false;
    simpan(terbaru.current);
  };

  return (
    <>
      <PilihProgram />
      <div className="sertg">
        <div className="card">
          <div className="hd">
            <div>
              <h2>Pratinjau</h2>
              <span className="sub">Klik atau seret pada gambar untuk menentukan posisi nama.</span>
            </div>
          </div>
          <div
            className="cx-edit"
            onPointerDown={(e) => {
              e.currentTarget.setPointerCapture(e.pointerId);
              geser.current = true;
              posisi(e);
            }}
            onPointerMove={(e) => geser.current && posisi(e)}
            onPointerUp={lepas}
            onPointerCancel={lepas}
          >
            <Sertifikat templat={lokal} nama={nama.trim() || CONTOH} />
          </div>
        </div>

        <div className="card sertc">
          <h2 style={{ marginBottom: 10 }}>Pengaturan nama</h2>
          <div className="fld">
            <label>Nama contoh (untuk menguji nama panjang)</label>
            <input maxLength={60} value={nama} placeholder={CONTOH} onChange={(e) => setNama(e.target.value)} />
          </div>
          <div className="fld">
            <label>
              Ukuran huruf: <b>{c.size.toFixed(1)}</b>
            </label>
            <input type="range" min={2} max={10} step={0.1} value={c.size} onChange={(e) => atur({ size: Math.min(10, Math.max(2, +e.target.value || 5)) })} onPointerUp={() => simpan(terbaru.current)} onKeyUp={() => simpan(terbaru.current)} />
          </div>
          <div className="row2">
            <div className="fld">
              <label>Warna</label>
              <input type="color" value={c.color} onChange={(e) => atur({ color: e.target.value })} onBlur={() => simpan(terbaru.current)} />
            </div>
            <div className="fld">
              <label>Ketebalan</label>
              <select value={c.weight} onChange={(e) => atur({ weight: +e.target.value || 600 }, true)}>
                <option value={400}>Normal</option>
                <option value={500}>Sedang</option>
                <option value={600}>Tebal</option>
              </select>
            </div>
          </div>
          <label className="chk">
            <input type="checkbox" checked={c.caps} onChange={(e) => atur({ caps: e.target.checked }, true)} /> Huruf kapital semua
          </label>
          <div className="acts" style={{ marginTop: 12 }}>
            <button type="button" className="btn o s" onClick={() => atur({ x: 50 }, true)}>
              Tengahkan nama
            </button>
            <label className="btn o s" style={{ cursor: "pointer" }}>
              Ganti templat
              <input
                type="file"
                accept="image/png,image/jpeg,image/webp"
                hidden
                onChange={(e) => {
                  void pilih(e.target.files?.[0]);
                  e.target.value = "";
                }}
              />
            </label>
            <button type="button" className="btn r s" onClick={() => setHapus(true)}>
              Hapus templat
            </button>
          </div>
          <p className="sub" style={{ marginTop: 12 }}>
            Tersimpan otomatis. Peserta yang sudah ditandai selesai di Rekap Progres ({p.selesai.length} orang) akan melihat sertifikat ini dengan nama lengkap yang mereka isi.
          </p>
        </div>
      </div>

      {hapus && (
        <Modal
          judul="Hapus templat sertifikat?"
          tombol="Ya, hapus"
          bahaya
          tutup={() => setHapus(false)}
          kirim={async () => {
            await ubah((x) => {
              const q = x.programs.find((r) => r.id === pid);
              if (q) delete q.sertif;
            }, "Templat dihapus");
            return undefined;
          }}
        >
          <p>
            Templat untuk <b>{p.nama}</b> akan dihapus. Peserta akan melihat sertifikat bawaan sampai templat baru diunggah.
          </p>
        </Modal>
      )}
    </>
  );
}
