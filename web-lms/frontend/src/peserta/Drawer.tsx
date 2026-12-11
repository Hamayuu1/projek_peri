import { useState } from "react";
import { usePeserta } from "./Konteks";
import { acaraPada } from "../lib/logika";
import { BULAN, dt, HARI, jamLabel, pekan, tgl } from "../lib/tanggal";
import { Ikon, type NamaIkon } from "../komponen/Ikon";
import type { Halaman } from "./rute";

interface Props {
  buka: boolean;
  gelap: boolean;
  notif: boolean;
  tukar: (k: "gelap" | "notif") => void;
}

export function Drawer({ buka, gelap, notif, tukar }: Props) {
  const { user, data, pid, hari, rute, ke, tutupMenu, bukaInfo, keluar } = usePeserta();
  const [geser, setGeser] = useState(0);
  const [pilih, setPilih] = useState<string | null>(null);

  const wk = pekan(hari, geser);
  const a0 = dt(wk[0]!);
  const a1 = dt(wk[6]!);
  const rentang = `${a0.getDate()}${a0.getMonth() !== a1.getMonth() ? " " + BULAN[a0.getMonth()] : ""} - ${a1.getDate()} ${BULAN[a1.getMonth()]} ${a1.getFullYear()}`;
  const acara = (pilih ? [pilih] : wk).flatMap((d) => acaraPada(data, pid, d).map((x) => ({ d, x })));

  const menu = (ikon: NamaIkon, label: string, h: Halaman) => (
    <button className={"dl" + (rute.h === h ? " on" : "")} onClick={() => ke(h)}>
      <Ikon nama={ikon} />
      {label}
    </button>
  );
  const info = (label: string, k: string, ikon: NamaIkon) => (
    <button className="dl" onClick={() => bukaInfo(k)}>
      <Ikon nama={ikon} />
      {label}
    </button>
  );

  return (
    <>
      <div className={"scrim" + (buka ? " on" : "")} onClick={tutupMenu} />
      <aside className={"drawer" + (buka ? " on" : "")} aria-label="Menu">
        <div className="dh">
          <button className="x" aria-label="Tutup menu" onClick={tutupMenu}>
            &times;
          </button>
          <div className="av2">
            <svg width="44" height="44" viewBox="0 0 24 24" fill="#9AA" aria-hidden="true">
              <circle cx="12" cy="8" r="4" />
              <path d="M4 21c0-4.4 3.6-7 8-7s8 2.6 8 7z" />
            </svg>
          </div>
          <b>{user.nama}</b>
          <small>{user.email}</small>
          <span className="chip">Peserta aktif</span>
          <button className="lo" onClick={keluar}>
            Keluar
          </button>
        </div>

        <div className="ds">
          <h4>{geser ? "Jadwal kelas" : "Jadwal kelas minggu ini"}</h4>
          <div className="dwh">
            <button aria-label="Minggu sebelumnya" onClick={() => { setGeser(geser - 1); setPilih(null); }}>&lsaquo;</button>
            <span>{rentang}</span>
            <button aria-label="Minggu berikutnya" onClick={() => { setGeser(geser + 1); setPilih(null); }}>&rsaquo;</button>
          </div>
          {(geser !== 0 || pilih) && (
            <button className="dwt" onClick={() => { setGeser(0); setPilih(null); }}>
              Kembali ke minggu ini
            </button>
          )}
          <div className="dw">
            {wk.map((d, i) => (
              <button key={d} aria-pressed={d === pilih} className={[d === hari ? "td" : "", d === pilih ? "sel" : "", acaraPada(data, pid, d).length ? "ev" : ""].join(" ").trim()} onClick={() => setPilih(pilih === d ? null : d)}>
                {HARI[(i + 1) % 7]}
                <b>{dt(d).getDate()}</b>
                <i />
              </button>
            ))}
          </div>
          {acara.length ? (
            acara.map((e) => (
              <div className="de" key={e.d + e.x.p.id + e.x.s.id} onClick={() => ke("kdetail", e.x.p.id)}>
                <span className="tg">{e.d === hari ? "Hari ini" : HARI[dt(e.d).getDay()] + " " + dt(e.d).getDate()}</span>
                <span style={{ flex: 1 }}>
                  {e.x.p.nama}
                  <br />
                  <span style={{ opacity: 0.8, fontSize: 11.5 }}>
                    Sesi {e.x.s.no} &middot; {jamLabel(e.x.s.jam)}
                  </span>
                </span>
              </div>
            ))
          ) : (
            <div className="de" style={{ opacity: 0.8 }}>
              {pilih ? "Tidak ada kelas pada " + tgl(pilih, 1) : "Tidak ada kelas minggu ini"}
            </div>
          )}
        </div>
        <div className="dsep" />

        <div className="ds">
          <h4>Halaman</h4>
          {menu("home", "Beranda", "beranda")}
          {menu("kelas", "Kelas", "kelas")}
          {menu("cal", "Jadwal", "jadwal")}
          {menu("chart", "Progres", "progres")}
          {menu("cert", "Sertifikat", "sertifikat")}
          {menu("book", "Materi", "materi")}
          {menu("book", "Program", "program")}
        </div>
        <div className="dsep" />

        <div className="ds">
          <h4>Pengaturan</h4>
          <button className="dl" onClick={() => tukar("notif")}>
            <Ikon nama="bell" />
            Notifikasi<span className={"sw" + (notif ? " on" : "")} />
          </button>
          <button className="dl" onClick={() => tukar("gelap")}>
            <Ikon nama="moon" />
            Mode gelap<span className={"sw" + (gelap ? " on" : "")} />
          </button>
          <button className="dl" onClick={() => bukaInfo("bahasa")}>
            <Ikon nama="lang" />
            Bahasa<span className="r">Indonesia</span>
          </button>
        </div>
        <div className="dsep" />

        <div className="ds">
          <h4>Bantuan</h4>
          {info("Pusat bantuan", "pusat", "help")}
          {info("FAQ", "faq", "help")}
          {info("Syarat & ketentuan", "syarat", "doc")}
          {info("Hubungi kami", "hubungi", "chat")}
        </div>
        <div className="df">
          <div className="so">
            <span>Instagram</span>
            <span>YouTube</span>
            <span>WhatsApp</span>
          </div>
          Versi 0.2
          <br />
          &copy; 2026 Perempuan Kreatif Indonesia
          <br />
          Politeknik Negeri Samarinda
        </div>
      </aside>
    </>
  );
}
