import { usePeserta } from "../Konteks";
import { nextSes } from "../../lib/logika";
import { BULAN, dt, HARI, jamLabel } from "../../lib/tanggal";
import { Kosong, PilihProgram } from "../bagian";
import type { Sesi } from "../../lib/types";

export function Jadwal() {
  const { prog: p, hari, pid, ke } = usePeserta();
  if (!p) return <div className="pg on"><Kosong judul="Jadwal Sesi" /></div>;
  const nx = nextSes(p, hari);
  const lalu = p.sesi.filter((s) => s.tanggal < hari);
  const depan = p.sesi.filter((s) => s.tanggal >= hari);

  const baris = (s: Sesi, berikut: boolean) => {
    const hadir = s.hadir.includes(pid);
    const lewat = s.tanggal < hari;
    const d = dt(s.tanggal);
    return (
      <div className="row" key={s.id} style={{ cursor: "pointer" }} onClick={() => ke("sesi", p.id, s.id)}>
        <div className={"dt" + (lewat ? " p" : "")}>
          {(HARI[d.getDay()] ?? "").toUpperCase()}
          <i>{d.getDate()}</i>
          {(BULAN[d.getMonth()] ?? "").toUpperCase()}
        </div>
        <div className="t">
          Sesi {s.no}: {s.judul}
          <small>
            {lewat ? "" : jamLabel(s.jam) + ", "}
            {s.mode}, {s.tempat}
          </small>
        </div>
        {hadir ? <span className="dot ok">&#10003;</span> : lewat ? <span className="chip g">Belum tercatat</span> : berikut ? <span className="chip">Berikutnya</span> : <span className="chip g">Akan datang</span>}
      </div>
    );
  };

  return (
    <div className="pg on">
      <h1 style={{ marginBottom: 12 }}>Jadwal Sesi</h1>
      <PilihProgram />
      <p className="m sm" style={{ margin: "-4px 0 12px" }}>{p.nama}</p>
      {lalu.length > 0 && <div className="card">{lalu.map((s) => baris(s, false))}</div>}
      {depan.length > 0 && <div className="card" style={{ borderColor: "var(--t)" }}>{depan.map((s) => baris(s, nx?.id === s.id))}</div>}
      {!p.sesi.length && (
        <div className="card">
          <p className="m sm">Belum ada sesi dijadwalkan.</p>
        </div>
      )}
    </div>
  );
}
