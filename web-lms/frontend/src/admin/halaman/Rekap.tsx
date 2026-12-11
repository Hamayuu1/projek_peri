import { useState } from "react";
import { useAdmin, cariPeserta } from "../Konteks";
import { Modal } from "../Modal";
import { KosongProgram, PilihProgram } from "../bagian";

export function Rekap() {
  const { data, prog: p, ubah, toast } = useAdmin();
  const [q, setQ] = useState("");
  const [tandai, setTandai] = useState<{ id: string; batal: boolean } | null>(null);
  if (!p) return <KosongProgram />;
  const pid = p.id;
  const hadirN = (id: string) => p.sesi.filter((s) => s.hadir.includes(id)).length;
  const persen = (id: string) => (p.sesi.length ? Math.round((hadirN(id) / p.sesi.length) * 100) : 0);
  const cari = q.trim().toLowerCase();
  const daftar = p.peserta.filter((id) => !cari || (cariPeserta(data, id)?.nama ?? "").toLowerCase().includes(cari));
  const rata = p.peserta.length ? Math.round(p.peserta.reduce((a, id) => a + persen(id), 0) / p.peserta.length) : 0;
  const selesai = p.peserta.filter((id) => p.selesai.includes(id)).length;
  const sasaran = tandai ? cariPeserta(data, tandai.id) : undefined;

  function ekspor() {
    if (!p) return;
    const baris: (string | number)[][] = [["Peserta", "Email", "Hadir", "Total sesi", "Progres (%)", "Status"]];
    for (const id of p.peserta) {
      const u = cariPeserta(data, id);
      baris.push([u?.nama ?? id, u?.email ?? "", hadirN(id), p.sesi.length, persen(id), p.selesai.includes(id) ? "Selesai" : "Berjalan"]);
    }
    const csv = baris.map((r) => r.map((c) => '"' + String(c).replace(/"/g, '""') + '"').join(",")).join("\n");
    const a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob(["﻿" + csv], { type: "text/csv;charset=utf-8" }));
    a.download = `rekap-progres-${p.id}.csv`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    toast("Rekap diunduh");
  }

  return (
    <>
      <PilihProgram
        ekstra={
          <>
            <input placeholder="Cari nama peserta..." value={q} onChange={(e) => setQ(e.target.value)} style={{ marginLeft: "auto" }} />
            <button className="btn o" onClick={ekspor}>
              Unduh CSV
            </button>
          </>
        }
      />
      <div className="stats" style={{ gridTemplateColumns: "repeat(3,1fr)" }}>
        <div className="stat">
          <span>Peserta</span>
          <b>{p.peserta.length}</b>
        </div>
        <div className="stat">
          <span>Rata-rata progres</span>
          <b>{rata}%</b>
        </div>
        <div className="stat">
          <span>Sudah selesai</span>
          <b>{selesai}</b>
          <small>sertifikat tersedia untuk peserta ini</small>
        </div>
      </div>
      <div className="card">
        <div className="tw">
          <table>
            <thead>
              <tr>
                <th>Peserta</th>
                <th>Kehadiran</th>
                <th style={{ minWidth: 180 }}>Progres</th>
                <th>Status</th>
                <th></th>
              </tr>
            </thead>
            <tbody>
              {daftar.length ? (
                daftar.map((id) => {
                  const u = cariPeserta(data, id);
                  const done = p.selesai.includes(id);
                  return (
                    <tr key={id}>
                      <td>
                        <b>{u?.nama ?? id}</b>
                        <div className="sm mut">{u?.email}</div>
                      </td>
                      <td>
                        {hadirN(id)} dari {p.sesi.length} sesi
                      </td>
                      <td>
                        <div className="pc">
                          <div className="bar" style={{ flex: 1 }}>
                            <i style={{ width: persen(id) + "%" }} />
                          </div>
                          <span>{persen(id)}%</span>
                        </div>
                      </td>
                      <td>{done ? <span className="chip">Selesai</span> : <span className="chip y">Berjalan</span>}</td>
                      <td>
                        {done ? (
                          <button className="btn o s" onClick={() => setTandai({ id, batal: true })}>
                            Batalkan
                          </button>
                        ) : (
                          <button className="btn g s" onClick={() => setTandai({ id, batal: false })}>
                            Tandai selesai
                          </button>
                        )}
                      </td>
                    </tr>
                  );
                })
              ) : (
                <tr>
                  <td colSpan={5} className="empty">
                    Tidak ada peserta yang cocok
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      {tandai && sasaran && (
        <Modal
          judul={tandai.batal ? "Batalkan status selesai?" : "Tandai selesai?"}
          tombol={tandai.batal ? "Ya, batalkan" : "Ya, tandai selesai"}
          bahaya={tandai.batal}
          tutup={() => setTandai(null)}
          kirim={async () => {
            const id = tandai.id;
            await ubah(
              (x) => {
                const q2 = x.programs.find((r) => r.id === pid);
                if (!q2) return;
                if (tandai.batal) q2.selesai = q2.selesai.filter((r) => r !== id);
                else if (!q2.selesai.includes(id)) q2.selesai.push(id);
              },
              tandai.batal ? "Status selesai dibatalkan" : `${sasaran.nama} ditandai selesai`,
            );
            return undefined;
          }}
        >
          {tandai.batal ? (
            <p>
              Sertifikat <b>{sasaran.nama}</b> tidak akan tersedia lagi sampai ditandai selesai kembali.
            </p>
          ) : (
            <>
              {persen(tandai.id) < 100 && (
                <div className="note y">
                  Peserta baru hadir {hadirN(tandai.id)} dari {p.sesi.length} sesi ({persen(tandai.id)}%). Pastikan ini memang sudah memenuhi syarat selesai.
                </div>
              )}
              <p>
                <b>{sasaran.nama}</b> akan ditandai telah menyelesaikan <b>{p.nama}</b>. Setelah itu sertifikatnya bisa diunduh oleh peserta.
              </p>
            </>
          )}
        </Modal>
      )}
    </>
  );
}
