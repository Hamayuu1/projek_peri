import { useCallback, useEffect, useRef, useState, type ComponentType, type FormEvent } from "react";
import { keluar as keluarApi, login, muat, simpan } from "../lib/api";
import { hariIni } from "../lib/tanggal";
import type { Data } from "../lib/types";
import { IKON_ADMIN } from "../lib/ikon-admin";
import { KataSandi } from "../komponen/KataSandi";
import logo from "../assets/logo-admin.png";
import { AdminCtx, type KonteksAdmin } from "./Konteks";
import { Dashboard } from "./halaman/Dashboard";
import { ProgramHal } from "./halaman/ProgramHal";
import { Jadwal } from "./halaman/Jadwal";
import { MateriHal } from "./halaman/MateriHal";
import { TugasHal } from "./halaman/Tugas";
import { Kehadiran } from "./halaman/Kehadiran";
import { Rekap } from "./halaman/Rekap";
import { SertifikatAdmin } from "./halaman/SertifikatAdmin";

const RUTE = {
  dashboard: ["Dashboard", "Ringkasan pelatihan dan hal yang perlu ditindaklanjuti."],
  program: ["Kelola Program", "Tambah, ubah, atau hapus program pelatihan."],
  jadwal: ["Kelola Jadwal", "Atur sesi pada setiap program."],
  materi: ["Kelola Materi", "Unggah materi untuk tiap sesi."],
  tugas: ["Kelola Tugas", "Buat tugas dan lihat hasil pengumpulan peserta."],
  kehadiran: ["Catat Kehadiran", "Tandai peserta yang hadir pada sebuah sesi."],
  rekap: ["Rekap Progres", "Pantau progres peserta dan tandai yang sudah selesai."],
  sertifikat: ["Sertifikat", "Unggah templat sertifikat. Nama peserta ditulis otomatis."],
} as const;
type Kunci = keyof typeof RUTE;

const HALAMAN: Record<Kunci, ComponentType> = {
  dashboard: Dashboard,
  program: ProgramHal,
  jadwal: Jadwal,
  materi: MateriHal,
  tugas: TugasHal,
  kehadiran: Kehadiran,
  rekap: Rekap,
  sertifikat: SertifikatAdmin,
};

const bacaRute = (): Kunci => {
  const h = location.hash.replace(/^#\/?/, "");
  return h in RUTE ? (h as Kunci) : "dashboard";
};

type Status = "memuat" | "login" | "siap" | "galat";

export function App() {
  const [status, setStatus] = useState<Status>("memuat");
  const [data, setData] = useState<Data | null>(null);
  const dataRef = useRef<Data | null>(null);
  const [rute, setRute] = useState<Kunci>(bacaRute);
  const [progId, setProgId] = useState<string | null>(null);
  const [buka, setBuka] = useState(false);
  const [pesan, setPesan] = useState("");
  const timer = useRef<number | undefined>(undefined);
  const antrean = useRef<Promise<unknown>>(Promise.resolve());
  const hari = hariIni();

  const toast = useCallback((t: string) => {
    setPesan(t);
    window.clearTimeout(timer.current);
    timer.current = window.setTimeout(() => setPesan(""), 2400);
  }, []);

  const pasang = useCallback((d: Data) => {
    dataRef.current = d;
    setData(d);
  }, []);

  const sambung = useCallback(async (): Promise<string | null> => {
    const r = await muat();
    if (r === null) {
      setStatus("login");
      return null;
    }
    if (r === "galat") {
      setStatus("galat");
      return "Data LMS tidak dapat dimuat. Pastikan server LMS berjalan.";
    }
    if (r.me.peran !== "admin") {
      setStatus("login");
      return "Akun ini bukan akun admin. Peserta masuk lewat halaman peserta.";
    }
    pasang(r.data);
    setStatus("siap");
    return null;
  }, [pasang]);

  useEffect(() => {
    void sambung();
  }, [sambung]);

  useEffect(() => {
    const f = () => {
      setRute(bacaRute());
      setBuka(false);
      window.scrollTo(0, 0);
    };
    window.addEventListener("hashchange", f);
    return () => window.removeEventListener("hashchange", f);
  }, []);

  /** Ubah salinan data, tampilkan segera, lalu simpan ke server berurutan. Bila gagal, data dimuat ulang dari server. */
  const ubah = useCallback<KonteksAdmin["ubah"]>(
    async (mut, pesanOk) => {
      const lama = dataRef.current;
      if (!lama) return false;
      const salinan = structuredClone(lama);
      const galat = mut(salinan);
      if (typeof galat === "string") {
        toast(galat);
        return false;
      }
      pasang(salinan);
      const hasil = antrean.current.then(() => simpan(salinan));
      antrean.current = hasil.catch(() => undefined);
      const r = await hasil;
      if (!r.ok) {
        toast(r.pesan || "Perubahan belum tersimpan ke database.");
        await sambung();
        return false;
      }
      if (pesanOk) toast(pesanOk);
      return true;
    },
    [pasang, sambung, toast],
  );

  if (status === "memuat") return <p className="sub" style={{ textAlign: "center", paddingTop: 80 }}>Memuat...</p>;
  if (status === "galat")
    return (
      <div className="login">
        <div className="card">
          <h2>Server LMS tidak dapat dihubungi</h2>
          <p className="sub" style={{ margin: "6px 0 12px" }}>Jalankan backend (python app.py) lalu muat ulang halaman.</p>
          <button className="btn" onClick={() => { setStatus("memuat"); void sambung(); }}>Coba lagi</button>
        </div>
      </div>
    );
  if (status === "login" || !data) return <Masuk berhasil={sambung} />;

  const prog = data.programs.find((p) => p.id === progId) ?? data.programs[0];
  const k: KonteksAdmin = {
    data,
    hari,
    ubah,
    toast,
    progId: prog?.id ?? null,
    setProgId,
    prog,
    ke: (h) => {
      location.hash = "#/" + h;
    },
  };
  const Isi = HALAMAN[rute];

  return (
    <AdminCtx.Provider value={k}>
      <div className={"app" + (buka ? " open" : "")}>
        <header className="mbar">
          <button className="burger" aria-label="Menu" onClick={() => setBuka(!buka)}>
            <svg viewBox="0 0 24 24" width="22" height="22" fill="currentColor" aria-hidden="true">
              <path d="M3 6h18v2.5H3zM3 10.8h18v2.5H3zM3 15.6h18v2.5H3z" />
            </svg>
          </button>
          <div className="brand">
            <div className="lg">
              <img src={logo} alt="PERI" />
            </div>
            <div>E-Learning PERI</div>
          </div>
        </header>
        <div className="scrim" onClick={() => setBuka(false)} />
        <aside className="side">
          <div className="brand">
            <div className="lg">
              <img src={logo} alt="PERI" />
            </div>
            <div>
              E-Learning PERI<small>Panel pengurus</small>
            </div>
          </div>
          <nav className="nav">
            {(Object.keys(RUTE) as Kunci[]).map((x) => (
              <a key={x} href={"#/" + x} className={x === rute ? "on" : ""}>
                <svg viewBox="0 0 24 24" aria-hidden="true" dangerouslySetInnerHTML={{ __html: IKON_ADMIN[x] ?? "" }} />
                <span>{RUTE[x][0]}</span>
              </a>
            ))}
          </nav>
          <div className="who">
            <b>Pengurus PERI</b>
            <br />
            <button
              className="btn o s"
              style={{ marginTop: 8 }}
              onClick={() =>
                void keluarApi().then(() => {
                  dataRef.current = null;
                  setData(null);
                  setStatus("login");
                })
              }
            >
              Keluar
            </button>
          </div>
        </aside>
        <main className="main">
          <div className="top">
            <div>
              <h1>{RUTE[rute][0]}</h1>
              <p className="sub">{RUTE[rute][1]}</p>
            </div>
          </div>
          <Isi />
        </main>
        <div className={"toast" + (pesan ? " on" : "")}>{pesan}</div>
      </div>
    </AdminCtx.Provider>
  );
}

function Masuk({ berhasil }: { berhasil: () => Promise<string | null> }) {
  const [email, setEmail] = useState("");
  const [pw, setPw] = useState("");
  const [galat, setGalat] = useState("");
  const [kirim, setKirim] = useState(false);

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (!email.trim() || !pw) return setGalat("Email dan kata sandi wajib diisi.");
    setKirim(true);
    setGalat("");
    const r = await login("admin", email.trim().toLowerCase(), pw);
    if (!r.ok) {
      setKirim(false);
      return setGalat(r.status === 0 ? r.pesan : r.pesan || "Email atau kata sandi salah, atau terlalu banyak percobaan. Coba lagi beberapa menit lagi.");
    }
    const masalah = await berhasil();
    setKirim(false);
    if (masalah) setGalat(masalah);
    else location.hash = "#/dashboard";
  }

  return (
    <div className="login">
      <div className="card">
        <div className="brand">
          <div className="lg">
            <img src={logo} alt="PERI" />
          </div>
          <div>
            E-Learning PERI<small>Panel pengurus</small>
          </div>
        </div>
        <h2 style={{ textAlign: "center", margin: "10px 0 16px" }}>Masuk</h2>
        <form onSubmit={submit}>
          <div className="fld">
            <label>Email</label>
            <input name="email" autoComplete="username" value={email} onChange={(e) => setEmail(e.target.value)} />
          </div>
          <div className="fld">
            <label>Kata sandi</label>
            <KataSandi nilai={pw} ubah={setPw} />
          </div>
          <div className="err" role="alert">{galat}</div>
          <button className="btn" style={{ width: "100%", marginTop: 10, padding: 10 }} disabled={kirim}>
            {kirim ? "Memeriksa..." : "Masuk"}
          </button>
        </form>
      </div>
    </div>
  );
}
