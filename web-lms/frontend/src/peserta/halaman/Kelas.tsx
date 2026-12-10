import { useState } from "react";
import { usePeserta, useKelas } from "../Konteks";
import { acaraPada, nextSes, pct, selesai, tugasBelum, warna } from "../../lib/logika";
import { dt, HARI, jamLabel, pekan, tgl } from "../../lib/tanggal";
import { Ikon } from "../../komponen/Ikon";

export function Kelas() {
  const { data, pid, hari, ke } = usePeserta();
  const m = useKelas();
  const [pilih, setPilih] = useState(hari);
  const pekanIni = pekan(hari);
  const acara = acaraPada(data, pid, pilih);

  return (
    <div id="kelas" className="pg on" style={{ padding: "0 0 120px" }}>
      <div style={{ height: 6 }} />
      <div className="wk">
        <div className="wkt">Kelas Minggu ini</div>
        <div className="wkd">
          {pekanIni.map((d, i) => (
            <button key={d} className={[d === pilih ? "sel" : "", d === hari ? "td" : "", acaraPada(data, pid, d).length ? "ev" : ""].join(" ").trim()} onClick={() => setPilih(d)}>
              <b>{HARI[(i + 1) % 7]}</b>
              <span>{dt(d).getDate()}</span>
              <i />
            </button>
          ))}
        </div>
      </div>

      <div className="dayc">
        {acara.length ? (
          acara.map((x) => (
            <div className="evt" key={x.p.id + x.s.id} onClick={() => ke("kdetail", x.p.id)} style={{ cursor: "pointer" }}>
              <h3>{x.p.nama}</h3>
              <div className="g2">
                <span>
                  <Ikon nama="sesi" />
                  sesi {x.s.no}
                </span>
                <span>
                  <Ikon nama="clk" />
                  {jamLabel(x.s.jam)}
                </span>
                <span>
                  <Ikon nama="org" />
                  {x.p.fas}
                </span>
                <span>
                  <Ikon nama="pin" />
                  {x.s.mode}, {x.s.tempat}
                </span>
              </div>
            </div>
          ))
        ) : (
          <div className="none">Tidak ada kelas pada {tgl(pilih, 1)}.</div>
        )}
      </div>

      <div className="kl-isi" style={{ padding: "0 16px" }}>
        <div className="sec">
          <h2>Kelas saya</h2>
          <span className="m sm">{m.length} kelas</span>
        </div>
        {m.length ? (
          m.map((p) => {
            const n = nextSes(p, hari);
            const tb = tugasBelum(p, pid, hari).length;
            return (
              <div className="cc" key={p.id} onClick={() => ke("kdetail", p.id)} style={{ cursor: "pointer" }}>
                <div className={"hd " + warna(data, p)}>
                  <h3>{p.nama}</h3>
                  <p>{p.fas}</p>
                </div>
                <div className="ft">
                  <span className="m">{selesai(p, pid) ? "Program selesai" : n ? `Berikutnya: Sesi ${n.no}, ${tgl(n.tanggal)}` : "Semua sesi selesai"}</span>
                  {tb ? <span className="chip y">{tb} tugas</span> : <span className="chip">{pct(p, pid)}%</span>}
                </div>
              </div>
            );
          })
        ) : (
          <div className="cert">Anda belum tergabung di kelas mana pun</div>
        )}
        <p className="m sm" style={{ textAlign: "center" }}>
          Kelas Anda muncul otomatis setelah pendaftaran dikonfirmasi admin.
        </p>
      </div>
    </div>
  );
}
