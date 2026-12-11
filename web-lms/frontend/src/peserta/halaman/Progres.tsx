import { usePeserta } from "../Konteks";
import { hadirN, pct, selesai } from "../../lib/logika";
import { tgl } from "../../lib/tanggal";
import { Kosong, PilihProgram } from "../bagian";

export function Progres() {
  const { prog: p, pid, hari } = usePeserta();
  if (!p) return <div className="pg on"><Kosong judul="Progres Anda" /></div>;
  const persen = pct(p, pid);
  const sudah = selesai(p, pid);
  return (
    <div className="pg on">
      <h1 style={{ marginBottom: 12 }}>Progres Anda</h1>
      <PilihProgram />
      <div className="card">
        <div className="big">{persen}%</div>
        <div className="bar"><i style={{ width: persen + "%" }} /></div>
        <div className="m sm">{hadirN(p, pid)} dari {p.sesi.length} sesi dihadiri</div>
        <div style={{ marginTop: 10 }}>
          <span className={"chip" + (sudah ? "" : " y")}>{sudah ? "Selesai" : "Sedang berjalan"}</span>
        </div>
      </div>
      <div className="card">
        <h2>Kehadiran per sesi</h2>
        {p.sesi.length ? (
          p.sesi.map((s) => {
            const h = s.hadir.includes(pid);
            return (
              <div className="row" key={s.id}>
                <span className={"dot " + (h ? "ok" : "no")}>{h ? "✓" : s.no}</span>
                <div className="t">
                  Sesi {s.no} : {s.judul}
                  <small>{h ? "Hadir" : tgl(s.tanggal) + (s.tanggal < hari ? ", belum tercatat" : ", belum dimulai")}</small>
                </div>
              </div>
            );
          })
        ) : (
          <p className="m sm">Belum ada sesi.</p>
        )}
      </div>
      <div className="card">
        <h2>Capaian program</h2>
        <p className="m">{p.tujuan}</p>
      </div>
    </div>
  );
}
