import { useState } from "react";
import { useAdmin, cariPeserta } from "../Konteks";
import { KosongProgram, PilihProgram } from "../bagian";
import { tgl } from "../../lib/tanggal";
import type { Program, Sesi } from "../../lib/types";

export function Kehadiran() {
  const { prog: p, hari } = useAdmin();
  const [sesiId, setSesiId] = useState<string | null>(null);
  if (!p) return <KosongProgram />;
  if (!p.sesi.length)
    return (
      <>
        <PilihProgram />
        <div className="card empty">Program ini belum punya sesi.</div>
      </>
    );
  const s = p.sesi.find((x) => x.id === sesiId) ?? [...p.sesi].reverse().find((x) => x.tanggal <= hari) ?? p.sesi[0]!;
  // key: centang dimulai ulang dari data tersimpan setiap pindah sesi atau program
  return <DaftarHadir key={p.id + s.id} p={p} s={s} pilih={setSesiId} />;
}

function DaftarHadir({ p, s, pilih }: { p: Program; s: Sesi; pilih: (id: string) => void }) {
  const { data, hari, ubah } = useAdmin();
  const [hadir, setHadir] = useState<string[]>(s.hadir);
  const pid = p.id;

  const ganti = (id: string, v: boolean) => setHadir((h) => (v ? [...h, id] : h.filter((x) => x !== id)));
  return (
    <>
      <PilihProgram
        tengah={
          <>
            <label>Sesi</label>
            <select value={s.id} onChange={(e) => pilih(e.target.value)}>
              {p.sesi.map((x) => (
                <option key={x.id} value={x.id}>
                  Sesi {x.no}: {x.judul}
                </option>
              ))}
            </select>
          </>
        }
      />
      {s.tanggal > hari && <div className="note y">Sesi ini belum berlangsung ({tgl(s.tanggal, 1)}). Kehadiran tetap bisa dicatat lebih awal.</div>}
      <div className="card">
        <div className="hd">
          <div>
            <h2>
              Sesi {s.no}: {s.judul}
            </h2>
            <span className="sub">
              {tgl(s.tanggal, 1)} | {s.jam} | {s.mode}, {s.tempat}
            </span>
          </div>
          <div className="acts">
            <button className="btn o s" onClick={() => setHadir([...p.peserta])}>
              Pilih semua
            </button>
            <button className="btn o s" onClick={() => setHadir([])}>
              Kosongkan
            </button>
          </div>
        </div>
        {p.peserta.length ? (
          <>
            <div className="tw">
              <table>
                <thead>
                  <tr>
                    <th style={{ width: 60 }}>Hadir</th>
                    <th>Peserta</th>
                    <th>Email</th>
                  </tr>
                </thead>
                <tbody>
                  {p.peserta.map((id) => {
                    const u = cariPeserta(data, id);
                    return (
                      <tr key={id}>
                        <td>
                          <input type="checkbox" className="ck" checked={hadir.includes(id)} onChange={(e) => ganti(id, e.target.checked)} />
                        </td>
                        <td>{u?.nama ?? id}</td>
                        <td className="mut">{u?.email ?? ""}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
            <div className="hd" style={{ margin: "14px 0 0" }}>
              <span className="sub">
                Hadir {hadir.length} dari {p.peserta.length} peserta
              </span>
              <button
                className="btn"
                onClick={() =>
                  void ubah((x) => {
                    const t = x.programs.find((q) => q.id === pid)?.sesi.find((q) => q.id === s.id);
                    if (t) t.hadir = hadir.filter((id) => p.peserta.includes(id));
                  }, `Kehadiran Sesi ${s.no} tersimpan (${hadir.length} hadir)`)
                }
              >
                Simpan kehadiran
              </button>
            </div>
          </>
        ) : (
          <div className="empty">Belum ada peserta di program ini.</div>
        )}
      </div>
    </>
  );
}
