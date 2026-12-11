import { useEffect } from "react";
import { usePeserta } from "../Konteks";
import { cariProgram } from "../../lib/logika";
import { jamLabel, tgl } from "../../lib/tanggal";
import { TombolMateri } from "../bagian";

export function SesiDetail() {
  const { data, prog, rute, ke } = usePeserta();
  const p = cariProgram(data, rute.a) ?? prog;
  const s = p?.sesi.find((x) => x.id === rute.b);
  useEffect(() => {
    if (!p || !s) ke("jadwal", undefined, undefined, true);
  }, [p, s, ke]);
  if (!p || !s) return null;
  return (
    <div className="pg on">
      <button className="back" onClick={() => ke("jadwal")}>
        &larr; Jadwal
      </button>
      <div className="card">
        <span className="chip">Sesi #{s.no}</span>
        <h1 style={{ marginTop: 8 }}>{s.judul}</h1>
        <dl style={{ marginTop: 12 }}>
          <dt>Hari</dt>
          <dd>{tgl(s.tanggal, 2)}</dd>
          <dt>Jam</dt>
          <dd>{jamLabel(s.jam)} WITA</dd>
          <dt>Mode</dt>
          <dd>{s.mode}</dd>
          <dt>Lokasi</dt>
          <dd>{s.tempat}</dd>
          <dt>Program</dt>
          <dd>{p.nama}</dd>
        </dl>
      </div>
      <div className="card">
        <h2>Materi sesi</h2>
        <div className="row">
          <div className="t">
            {s.judul}
            <small>{s.materi ? s.materi.nama : "Belum tersedia"}</small>
          </div>
          <TombolMateri sesi={s} />
        </div>
      </div>
    </div>
  );
}
