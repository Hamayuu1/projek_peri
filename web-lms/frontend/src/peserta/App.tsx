import { useCallback, useEffect, useRef, useState } from "react";
import { keluar as keluarApi, muat } from "../lib/api";
import { kelasSaya } from "../lib/logika";
import { hariIni } from "../lib/tanggal";
import type { Data, Me } from "../lib/types";
import logo from "../assets/logo-peri.png";
import { Ikon } from "../komponen/Ikon";
import { Ctx, type Konteks } from "./Konteks";
import { Drawer } from "./Drawer";
import { Lembar } from "./Lembar";
import { useRute } from "./rute";
import { Login } from "./halaman/Login";
import { Beranda } from "./halaman/Beranda";
import { Kelas } from "./halaman/Kelas";
import { KelasDetail } from "./halaman/KelasDetail";
import { Program } from "./halaman/Program";
import { Jadwal } from "./halaman/Jadwal";
import { SesiDetail } from "./halaman/SesiDetail";
import { Materi } from "./halaman/Materi";
import { Progres } from "./halaman/Progres";
import { SertifikatHalaman } from "./halaman/SertifikatHalaman";

const PREF = "peri_pref";
interface Pref {
  gelap: boolean;
  notif: boolean;
}
function bacaPref(): Pref {
  try {
    const o = JSON.parse(localStorage.getItem(PREF) ?? "{}") as { dark?: boolean; notif?: boolean };
    return { gelap: !!o.dark, notif: o.notif !== false };
  } catch {
    return { gelap: false, notif: true };
  }
}

type Status = "memuat" | "login" | "siap" | "galat";

export function App() {
  const [status, setStatus] = useState<Status>("memuat");
  const [sesi, setSesi] = useState<{ data: Data; me: Me } | null>(null);
  const [rute, ke] = useRute();
  const [progId, setProgId] = useState<string | null>(null);
  const [menu, setMenu] = useState(false);
  const [info, setInfo] = useState<string | null>(null);
  const [pref, setPref] = useState<Pref>(bacaPref);
  const [pesan, setPesan] = useState("");
  const timer = useRef<number | undefined>(undefined);
  const hari = hariIni();

  const toast = useCallback((t: string) => {
    setPesan(t);
    window.clearTimeout(timer.current);
    timer.current = window.setTimeout(() => setPesan(""), 2400);
  }, []);

  /** Muat data; kembalikan teks masalah (untuk layar masuk) atau null bila berhasil. */
  const sambung = useCallback(async (): Promise<string | null> => {
    const r = await muat();
    if (r === null) {
      setSesi(null);
      setStatus("login");
      return null;
    }
    if (r === "galat") {
      setStatus("galat");
      return "Data LMS tidak dapat dimuat. Pastikan server LMS berjalan.";
    }
    if (r.me.peran !== "peserta") {
      setSesi(null);
      setStatus("login");
      return "Akun ini bukan akun peserta. Admin masuk lewat halaman admin.";
    }
    if (!r.data.peserta.some((p) => p.id === r.me.id)) {
      setSesi(null);
      setStatus("login");
      return "Akun belum memiliki program. Hubungi pengurus.";
    }
    setSesi(r);
    setStatus("siap");
    return null;
  }, []);

  useEffect(() => {
    void sambung();
  }, [sambung]);

  useEffect(() => {
    document.documentElement.dataset.th = pref.gelap ? "dark" : "";
    try {
      localStorage.setItem(PREF, JSON.stringify({ dark: pref.gelap, notif: pref.notif }));
    } catch {
      /* penyimpanan peramban tidak tersedia */
    }
  }, [pref]);

  if (status === "memuat") return <div className="pg on"><p className="m sm" style={{ textAlign: "center", paddingTop: 80 }}>Memuat...</p></div>;
  if (status === "galat")
    return (
      <div className="pg on" style={{ paddingTop: 60 }}>
        <div className="card">
          <h2>Server LMS tidak dapat dihubungi</h2>
          <p className="m sm" style={{ margin: "6px 0 12px" }}>Jalankan backend (python app.py) lalu muat ulang halaman.</p>
          <button className="btn" onClick={() => { setStatus("memuat"); void sambung(); }}>Coba lagi</button>
        </div>
      </div>
    );
  if (status === "login" || !sesi) return <Login berhasil={sambung} />;

  const { data, me } = sesi;
  const user = data.peserta.find((p) => p.id === me.id)!;
  const saya = kelasSaya(data, me.id);
  const prog = saya.find((p) => p.id === progId) ?? saya[0];

  const k: Konteks = {
    data,
    me,
    pid: me.id,
    user,
    hari,
    rute,
    ke: (h, a, b, g) => {
      setMenu(false);
      setInfo(null);
      ke(h, a, b, g);
    },
    muatUlang: async () => {
      await sambung();
    },
    toast,
    prog,
    pilihProg: setProgId,
    tutupMenu: () => setMenu(false),
    bukaInfo: (kunci) => {
      setMenu(false);
      setInfo(kunci);
    },
    keluar: () => {
      setMenu(false);
      void keluarApi().then(() => {
        setSesi(null);
        setProgId(null);
        setStatus("login");
        history.replaceState(null, "", "#/beranda");
      });
    },
  };

  const induk = { beranda: "beranda", jadwal: "beranda", sesi: "beranda", materi: "beranda", progres: "beranda", sertifikat: "beranda", kelas: "kelas", kdetail: "kelas", program: "program" }[rute.h];
  const halaman = {
    beranda: <Beranda />,
    kelas: <Kelas />,
    kdetail: <KelasDetail />,
    program: <Program />,
    jadwal: <Jadwal />,
    sesi: <SesiDetail />,
    materi: <Materi />,
    progres: <Progres />,
    sertifikat: <SertifikatHalaman />,
  }[rute.h];

  return (
    <Ctx.Provider value={k}>
      <div id="app" className={rute.h === "kelas" || rute.h === "kdetail" ? "noTop" : ""}>
        <div className="top">
          <img src={logo} alt="" />
          <b>E-Learning PERI</b>
          <span className="nm">{user.nama}</span>
          <span className="av">
            <svg width="20" height="20" viewBox="0 0 24 24" fill="#9AA" aria-hidden="true">
              <circle cx="12" cy="8" r="4" />
              <path d="M4 21c0-4.4 3.6-7 8-7s8 2.6 8 7z" />
            </svg>
          </span>
          <button className="out" onClick={k.keluar}>Keluar</button>
        </div>

        {halaman}

        <div className="nav">
          <button aria-label="Menu" onClick={() => setMenu(true)}><Ikon nama="menu" /></button>
          <button className={induk === "beranda" ? "on" : ""} aria-label="Beranda" onClick={() => k.ke("beranda")}><Ikon nama="home" /></button>
          <button className={induk === "kelas" ? "on" : ""} aria-label="Kelas" onClick={() => k.ke("kelas")}><Ikon nama="kelas" /></button>
          <button className={induk === "program" ? "on" : ""} aria-label="Program" onClick={() => k.ke("program")}><Ikon nama="book" /></button>
        </div>

        <Drawer buka={menu} gelap={pref.gelap} notif={pref.notif} tukar={(x) => {
          const baru = { ...pref, [x]: !pref[x] };
          setPref(baru);
          toast(x === "notif" ? (baru.notif ? "Notifikasi diaktifkan" : "Notifikasi dimatikan") : baru.gelap ? "Mode gelap aktif" : "Mode terang aktif");
        }} />
        <Lembar kunci={info} tutup={() => setInfo(null)} toast={toast} />
        <div className={"toast" + (pesan ? " on" : "")}>{pesan}</div>
      </div>
    </Ctx.Provider>
  );
}
