import { usePeserta } from "../Konteks";
import { Kosong, PilihProgram, TombolMateri } from "../bagian";

export function Materi() {
  const { prog: p } = usePeserta();
  if (!p) return <div className="pg on"><Kosong judul="Materi Pelatihan" /></div>;
  return (
    <div className="pg on">
      <h1 style={{ marginBottom: 12 }}>Materi Pelatihan</h1>
      <PilihProgram />
      <p className="m sm" style={{ margin: "-4px 0 12px" }}>{p.nama}</p>
      <div className="card">
        {p.sesi.length ? (
          p.sesi.map((s) => (
            <div className="row" key={s.id}>
              <div className="t">
                Sesi {s.no} : {s.judul}
                <small>{s.materi ? s.materi.nama : "Belum tersedia"}</small>
              </div>
              <TombolMateri sesi={s} />
            </div>
          ))
        ) : (
          <p className="m sm">Belum ada sesi.</p>
        )}
      </div>
    </div>
  );
}
