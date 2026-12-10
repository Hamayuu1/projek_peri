import { usePeserta, useKelas } from "../Konteks";
import { hadirN } from "../../lib/logika";

/** Pendaftaran program dilakukan di situs PERI; di sini hanya kelas dan status pendaftaran. */
export function Program() {
  const { data, pid, ke } = usePeserta();
  const m = useKelas();
  const info = data.pendaftaranLembaga.filter((r) => r.pid === pid && (r.status === "baru" || (r.status === "diterima" && !r.prog)));
  return (
    <div id="program" className="pg on">
      <h1 style={{ marginBottom: 2 }}>Program</h1>
      <p className="m sm" style={{ marginBottom: 12 }}>
        Pendaftaran program dilakukan di situs PERI. Setelah admin mengonfirmasi, kelas Anda muncul di sini secara otomatis.
      </p>
      <div className="sec">
        <h2>Program saya</h2>
      </div>
      {m.length ? (
        m.map((p) => (
          <div className="card" key={p.id} onClick={() => ke("kdetail", p.id)} style={{ cursor: "pointer", marginBottom: 10 }}>
            <h3 style={{ margin: "0 0 4px" }}>{p.nama}</h3>
            <div className="m sm">
              {p.kategori} &middot; {p.sesi.length} sesi &middot; hadir {hadirN(p, pid)} dari {p.sesi.length}
            </div>
          </div>
        ))
      ) : (
        <div className="card">
          <p className="m sm">Belum ada kelas.</p>
        </div>
      )}
      {info.length > 0 && (
        <>
          <div className="sec" style={{ marginTop: 16 }}>
            <h2>Status pendaftaran</h2>
          </div>
          {info.map((r, i) => (
            <div className="card" key={i} style={{ marginBottom: 10 }}>
              <b>{r.program}</b>
              <div style={{ marginTop: 6 }}>
                {r.status === "baru" ? <span className="chip y">Menunggu konfirmasi admin</span> : <span className="chip g">Diterima, kelas belum tersedia di LMS</span>}
              </div>
            </div>
          ))}
        </>
      )}
    </div>
  );
}
