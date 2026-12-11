import { usePeserta, useKelas } from "../Konteks";
import { acaraPada, hadirN, nextSes, pct, selesai, tugasBelum } from "../../lib/logika";
import { jamLabel, tgl } from "../../lib/tanggal";
import { PilihProgram, TombolMateri } from "../bagian";

export function Beranda() {
  const { user, prog: p, hari, data, pid, ke } = usePeserta();
  const m = useKelas();
  const h = acaraPada(data, pid, hari)[0];
  const depan = user.nama.split(" ")[0];

  const sapa = (
    <>
      <p className="m sm" style={{ margin: "-2px 0 10px" }}>
        Halo, {depan} &#128075;
      </p>
      {h && (
        <div className="card" onClick={() => ke("kelas")} style={{ background: "var(--t)", color: "#fff", borderColor: "var(--t)", cursor: "pointer", padding: "12px 14px" }}>
          <div className="sm" style={{ opacity: 0.85 }}>
            Kelas hari ini &middot; {tgl(h.s.tanggal, 1)}
          </div>
          <div style={{ fontWeight: 600, fontSize: 15 }}>
            {h.p.nama} &middot; Sesi {h.s.no}
          </div>
          <div className="sm" style={{ opacity: 0.9 }}>
            {jamLabel(h.s.jam)} &middot; {h.s.mode}, {h.s.tempat}
          </div>
        </div>
      )}
    </>
  );

  if (!p)
    return (
      <div id="beranda" className="pg on">
        {sapa}
        <div className="card">
          <h2>Belum ada program</h2>
          <p className="m sm" style={{ marginBottom: 12 }}>
            Anda belum tergabung di program mana pun. Setelah pendaftaran Anda dikonfirmasi admin, kelas muncul di sini secara otomatis.
          </p>
          <button className="btn" onClick={() => ke("program")}>
            Lihat status pendaftaran
          </button>
        </div>
      </div>
    );

  const n = nextSes(p, hari);
  const belum = m
    .flatMap((x) => tugasBelum(x, pid, hari).map((t) => ({ t, p: x })))
    .sort((a, b) => (a.t.due < b.t.due ? -1 : 1));
  const sudah = selesai(p, pid);
  const persen = pct(p, pid);

  return (
    <div className="pg on">
      {sapa}
      <PilihProgram />
      <div className="card">
        <h1>{p.nama}</h1>
        <p className="m sm" style={{ marginBottom: 10 }}>
          {p.desc}
        </p>
        <dl>
          <dt>Tujuan</dt>
          <dd>{p.tujuan}</dd>
          <dt>Periode</dt>
          <dd>{p.periode}</dd>
          <dt>Angkatan</dt>
          <dd>{p.angkatan}</dd>
        </dl>
        <div style={{ textAlign: "right" }}>
          <button className="btn" onClick={() => ke("kdetail", p.id)}>
            Lebih lanjut
          </button>
        </div>
      </div>

      <div style={{ display: "grid", gridTemplateColumns: "1.1fr 1fr", gap: 12 }}>
        <div className="card">
          <h2>Jadwal sesi mendatang</h2>
          {n ? (
            <>
              <b style={{ color: "var(--chip)" }}>{tgl(n.tanggal, 1)}</b>
              <div>{n.judul}</div>
              <div className="m sm">
                {jamLabel(n.jam)} &nbsp; Sesi #{n.no}
              </div>
              <div style={{ margin: "8px 0" }}>
                <span className="chip">{n.mode}</span> <span className="sm m">di {n.tempat}</span>
              </div>
              <div style={{ textAlign: "right" }}>
                <button className="btn" onClick={() => ke("sesi", p.id, n.id)}>
                  Lebih lanjut
                </button>
              </div>
            </>
          ) : (
            <p className="m sm">Semua sesi sudah berlangsung.</p>
          )}
        </div>
        <div className="card" onClick={() => ke("progres")} style={{ cursor: "pointer" }}>
          <h2>Progres Anda</h2>
          <div className="big">{persen}%</div>
          <div className="bar">
            <i style={{ width: persen + "%" }} />
          </div>
          <div className="m sm">
            {hadirN(p, pid)} dari {p.sesi.length} sesi dihadiri
          </div>
          <div style={{ marginTop: 14 }}>
            <span className={"chip" + (sudah ? "" : " y")}>{sudah ? "Selesai" : "Sedang berjalan"}</span>
          </div>
        </div>
      </div>

      {belum[0] && (
        <div className="warn" style={{ cursor: "pointer" }} onClick={() => ke("kdetail", belum[0]!.p.id, "tugas")}>
          &#128221; {belum.length} tugas belum dikumpulkan &middot; tenggat {tgl(belum[0].t.due)}
        </div>
      )}
      {sudah ? (
        <div className="warn" onClick={() => ke("sertifikat")} style={{ cursor: "pointer", background: "var(--soft)", color: "var(--chip)", borderColor: "var(--t)" }}>
          &#127942; Sertifikat sudah tersedia
        </div>
      ) : (
        <div className="warn" onClick={() => ke("sertifikat")} style={{ cursor: "pointer" }}>
          &#9888; Sertifikat belum tersedia
        </div>
      )}

      <div className="card">
        <h2>Materi Pelatihan</h2>
        {p.sesi.some((s) => s.materi) ? (
          p.sesi
            .filter((s) => s.materi)
            .map((s) => (
              <div className="row" key={s.id}>
                <div className="t">
                  Sesi {s.no} : {s.judul}
                  <small>{s.materi?.nama}</small>
                </div>
                <TombolMateri sesi={s} />
              </div>
            ))
        ) : (
          <p className="m sm">Belum ada materi yang diunggah.</p>
        )}
      </div>
    </div>
  );
}
