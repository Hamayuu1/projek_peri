import { useEffect, useRef, useState, type FormEvent } from "react";
import logoUrl from "../../assets/auth/logo-peri.png";
import logoFallbackUrl from "../../assets/logo.svg";
import { authApi } from "../../scripts/services/api";
import type { AuthView, User } from "../../scripts/types";

/* Pop-up Masuk dan Daftar. Tata letak mengalir (bukan koordinat tetap) dan memakai
   token desain situs; gayanya ada di styles/components/auth-modal.css. */

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

type Pesan = { teks: string; ok: boolean };
const KOSONG: Pesan = { teks: "", ok: false };

function IkonMata() {
  return (
    <svg viewBox="0 0 20 14" width="20" height="14" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M1 7s3.4-6 9-6 9 6 9 6-3.4 6-9 6S1 7 1 7z" />
      <circle cx="10" cy="7" r="2.6" />
      <line className="slash" x1="3" y1="13" x2="17" y2="1" />
    </svg>
  );
}

function IkonTutup() {
  return (
    <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
      <path d="M6 6l12 12M18 6L6 18" />
    </svg>
  );
}

function IkonGoogle() {
  return (
    <svg viewBox="0 0 48 48" width="18" height="18" aria-hidden="true">
      <path fill="#EA4335" d="M24 9.5c3.5 0 6.6 1.2 9.1 3.6l6.8-6.8C35.8 2.4 30.3 0 24 0 14.6 0 6.5 5.4 2.6 13.2l7.9 6.1C12.4 13.6 17.7 9.5 24 9.5z" />
      <path fill="#4285F4" d="M46.5 24.5c0-1.6-.1-3.1-.4-4.5H24v9h12.7c-.6 3-2.3 5.5-4.8 7.2l7.5 5.8c4.4-4.1 7.1-10.1 7.1-17.5z" />
      <path fill="#FBBC05" d="M10.5 28.7a14.5 14.5 0 0 1 0-9.4l-7.9-6.1a24 24 0 0 0 0 21.6l7.9-6.1z" />
      <path fill="#34A853" d="M24 48c6.5 0 11.9-2.1 15.9-5.8l-7.5-5.8c-2.1 1.4-4.9 2.3-8.4 2.3-6.3 0-11.6-4.1-13.5-9.8l-7.9 6.1C6.5 42.6 14.6 48 24 48z" />
    </svg>
  );
}

type KolomProps = {
  id: string;
  label: string;
  type: "email" | "password" | "text";
  placeholder: string;
  nilai: string;
  onUbah: (nilai: string) => void;
  autoComplete?: string;
  kirimKode?: { onKlik: () => void; mati: boolean };
};

function KolomAuth({ id, label, type, placeholder, nilai, onUbah, autoComplete = "off", kirimKode }: KolomProps) {
  const sandi = type === "password";
  const [lihat, setLihat] = useState(false);
  return (
    <div className="field">
      <label htmlFor={id}>{label}</label>
      <div className="auth-input">
        <input
          id={id}
          type={sandi && lihat ? "text" : type}
          placeholder={placeholder}
          autoComplete={autoComplete}
          value={nilai}
          onChange={(e) => onUbah(e.target.value)}
        />
        {sandi && (
          <button
            type="button"
            className={"auth-eye" + (lihat ? " on" : "")}
            aria-label={lihat ? "Sembunyikan kata sandi" : "Tampilkan kata sandi"}
            onClick={() => setLihat(!lihat)}
          >
            <IkonMata />
          </button>
        )}
        {kirimKode && (
          <button type="button" className="auth-kode" disabled={kirimKode.mati} onClick={kirimKode.onKlik}>
            Kirim kode
          </button>
        )}
      </div>
    </div>
  );
}

type KepalaProps = { logoGagal: boolean; onGagal: () => void; onTutup: () => void };

function Kepala({ logoGagal, onGagal, onTutup }: KepalaProps) {
  return (
    <div className="auth-head">
      <div className="auth-logo">
        <img
          src={logoGagal ? logoFallbackUrl : logoUrl}
          alt=""
          height="44"
          onError={logoGagal ? undefined : onGagal}
        />
        <span className="auth-brand">
          Perempuan
          <br />
          Kreatif
          <br />
          Indonesia
        </span>
      </div>
      <button type="button" className="auth-close" aria-label="Tutup" onClick={onTutup}>
        <IkonTutup />
      </button>
    </div>
  );
}

type Props = {
  tampilan: AuthView;
  onUbahTampilan: (v: AuthView) => void;
  onTutup: () => void;
};

export default function AuthModal({ tampilan, onUbahTampilan, onTutup }: Props) {
  const wadah = useRef<HTMLDivElement>(null);
  const [logoGagal, setLogoGagal] = useState(false);

  // Isian dan pesan tiap formulir (kedua formulir tetap ada, hanya satu yang tampak).
  const [lEmail, setLEmail] = useState("");
  const [lSandi, setLSandi] = useState("");
  const [lPesan, setLPesan] = useState<Pesan>(KOSONG);
  const [rEmail, setREmail] = useState("");
  const [rKode, setRKode] = useState("");
  const [rSandi, setRSandi] = useState("");
  const [rSandi2, setRSandi2] = useState("");
  const [rPesan, setRPesan] = useState<Pesan>(KOSONG);
  const [mengirim, setMengirim] = useState(false);
  const [kirimUlangMati, setKirimUlangMati] = useState(false);

  // Lupa kata sandi: tampilan tambahan di dalam kartu masuk (bukan AuthView baru).
  const [lupa, setLupa] = useState(false);
  const [pEmail, setPEmail] = useState("");
  const [pKode, setPKode] = useState("");
  const [pSandi, setPSandi] = useState("");
  const [pSandi2, setPSandi2] = useState("");
  const [pPesan, setPPesan] = useState<Pesan>(KOSONG);
  const [pKirimMati, setPKirimMati] = useState(false);

  // Kunci gulir halaman, tutup dengan Esc, dan fokus ke kolom pertama saat tampilan berganti.
  useEffect(() => {
    document.body.classList.add("auth-open");
    const saatTombol = (e: KeyboardEvent): void => {
      if (e.key === "Escape") onTutup();
    };
    document.addEventListener("keydown", saatTombol);
    return () => {
      document.body.classList.remove("auth-open");
      document.removeEventListener("keydown", saatTombol);
    };
  }, [onTutup]);

  useEffect(() => {
    const kartu = lupa && tampilan === "login" ? "lupa" : tampilan;
    wadah.current?.querySelector<HTMLInputElement>(`.auth-card[data-view="${kartu}"] input`)?.focus();
  }, [tampilan, lupa]);

  /** Setelah login atau registrasi: pop-up ditutup, pendaftar tetap di situs. */
  const selesai = (user: User): void => {
    onTutup();
    // Memberi tahu bagian lain (navbar, pop-up Daftar Program) bahwa login berhasil.
    document.dispatchEvent(new CustomEvent<User>("peri:login", { detail: user }));
  };

  const masuk = async (e: FormEvent): Promise<void> => {
    e.preventDefault();
    const email = lEmail.trim();
    if (!EMAIL_RE.test(email)) return setLPesan({ teks: "Masukkan email yang valid.", ok: false });
    if (!lSandi) return setLPesan({ teks: "Masukkan kata sandi.", ok: false });
    setMengirim(true);
    const r = await authApi.login({ email, password: lSandi });
    setMengirim(false);
    if (!r.ok) return setLPesan({ teks: r.error, ok: false });
    selesai(r.data.user);
  };

  const daftar = async (e: FormEvent): Promise<void> => {
    e.preventDefault();
    const email = rEmail.trim();
    const kode = rKode.trim();
    if (!EMAIL_RE.test(email)) return setRPesan({ teks: "Masukkan email yang valid.", ok: false });
    if (!kode) return setRPesan({ teks: "Masukkan kode verifikasi.", ok: false });
    if (rSandi.length < 8 || rSandi.length > 30) return setRPesan({ teks: "Kata sandi 8–30 karakter.", ok: false });
    if (rSandi !== rSandi2) return setRPesan({ teks: "Kata sandi tidak sama.", ok: false });
    setMengirim(true);
    const r = await authApi.register({ email, kode, password: rSandi });
    setMengirim(false);
    if (!r.ok) return setRPesan({ teks: r.error, ok: false });
    selesai(r.data.user);
  };

  const bukaLupa = (): void => {
    setPEmail(lEmail.trim());
    setPKode("");
    setPSandi("");
    setPSandi2("");
    setPPesan(KOSONG);
    setLupa(true);
  };

  const kirimKodeLupa = async (): Promise<void> => {
    const email = pEmail.trim();
    if (!EMAIL_RE.test(email)) return setPPesan({ teks: "Masukkan email yang valid.", ok: false });
    setPKirimMati(true);
    const r = await authApi.lupaKirim(email);
    setPPesan({ teks: r.ok ? (r.data.pesan ?? "Kode dikirim ke email Anda.") : r.error, ok: r.ok });
    setTimeout(() => setPKirimMati(false), r.ok ? 60000 : 2000);
  };

  const aturUlang = async (e: FormEvent): Promise<void> => {
    e.preventDefault();
    const email = pEmail.trim();
    if (!EMAIL_RE.test(email)) return setPPesan({ teks: "Masukkan email yang valid.", ok: false });
    if (!pKode.trim()) return setPPesan({ teks: "Masukkan kode verifikasi.", ok: false });
    if (pSandi.length < 8 || pSandi.length > 30) return setPPesan({ teks: "Kata sandi 8–30 karakter.", ok: false });
    if (pSandi !== pSandi2) return setPPesan({ teks: "Kata sandi tidak sama.", ok: false });
    setMengirim(true);
    const r = await authApi.lupaReset({ email, kode: pKode.trim(), password: pSandi });
    setMengirim(false);
    if (!r.ok) return setPPesan({ teks: r.error, ok: false });
    // Kembali ke formulir masuk dengan email terisi dan pesan berhasil.
    setLEmail(email);
    setLSandi("");
    setLPesan({ teks: r.data.pesan ?? "Kata sandi berhasil diubah. Silakan masuk.", ok: true });
    setLupa(false);
  };

  const kirimUlang = async (): Promise<void> => {
    const email = rEmail.trim();
    if (!EMAIL_RE.test(email)) return setRPesan({ teks: "Masukkan email yang valid.", ok: false });
    setKirimUlangMati(true);
    const r = await authApi.kirimKode(email);
    setRPesan({ teks: r.ok ? (r.data.pesan ?? "Kode verifikasi dikirim.") : r.error, ok: r.ok });
    setTimeout(() => setKirimUlangMati(false), r.ok ? 60000 : 2000);
  };

  return (
    <div
      ref={wadah}
      className="auth-overlay"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onTutup();
      }}
    >
      {/* Masuk */}
      <div className="auth-card auth-card-login" data-view="login" hidden={tampilan !== "login" || lupa} role="dialog" aria-modal="true" aria-labelledby="auth-title-login">
        <div className="auth-body">
          <Kepala logoGagal={logoGagal} onGagal={() => setLogoGagal(true)} onTutup={onTutup} />
          <div className="auth-intro">
            <h2 className="auth-title" id="auth-title-login">Masuk ke akun Anda</h2>
            <p>Masuk untuk mendaftar program PERI.</p>
          </div>
          <form className="auth-form" noValidate data-form="login" onSubmit={masuk}>
            <KolomAuth id="auth-l-email" label="Email" type="email" placeholder="nama@email.com" autoComplete="email" nilai={lEmail} onUbah={(v) => { setLEmail(v); setLPesan(KOSONG); }} />
            <KolomAuth id="auth-l-pass" label="Kata sandi" type="password" placeholder="Masukkan kata sandi" autoComplete="current-password" nilai={lSandi} onUbah={(v) => { setLSandi(v); setLPesan(KOSONG); }} />
            <div className="auth-aside">
              <button type="button" className="auth-link" onClick={bukaLupa}>Lupa kata sandi?</button>
            </div>
            <p className={"auth-msg" + (lPesan.ok ? " ok" : "")} role="alert">{lPesan.teks}</p>
            <button type="submit" className="btn btn--primary btn--lg auth-submit" disabled={mengirim}>Masuk</button>
          </form>
          <div className="auth-divider"><span>atau</span></div>
          <button type="button" className="btn auth-google" data-nolink="">
            <IkonGoogle /> Lanjutkan dengan Google
          </button>
          <p className="auth-switch">
            Belum punya akun?{" "}
            <button type="button" className="auth-link" onClick={() => onUbahTampilan("register")}>Daftar sekarang</button>
          </p>
        </div>
      </div>

      {/* Lupa kata sandi */}
      <div className="auth-card auth-card-login" data-view="lupa" hidden={tampilan !== "login" || !lupa} role="dialog" aria-modal="true" aria-labelledby="auth-title-lupa">
        <div className="auth-body">
          <Kepala logoGagal={logoGagal} onGagal={() => setLogoGagal(true)} onTutup={onTutup} />
          <div className="auth-intro">
            <h2 className="auth-title" id="auth-title-lupa">Atur ulang kata sandi</h2>
            <p>Kode akan dikirim ke email akun Anda.</p>
          </div>
          <form className="auth-form" noValidate data-form="lupa" onSubmit={aturUlang}>
            <KolomAuth id="auth-p-email" label="Email" type="email" placeholder="nama@email.com" autoComplete="email" nilai={pEmail} onUbah={(v) => { setPEmail(v); setPPesan(KOSONG); }} />
            <KolomAuth id="auth-p-code" label="Kode verifikasi" type="text" placeholder="Masukkan kode" nilai={pKode} onUbah={(v) => { setPKode(v); setPPesan(KOSONG); }} kirimKode={{ onKlik: () => void kirimKodeLupa(), mati: pKirimMati }} />
            <KolomAuth id="auth-p-pass" label="Kata sandi baru" type="password" placeholder="8–30 karakter" autoComplete="new-password" nilai={pSandi} onUbah={(v) => { setPSandi(v); setPPesan(KOSONG); }} />
            <KolomAuth id="auth-p-pass2" label="Ulangi kata sandi baru" type="password" placeholder="Ketik ulang kata sandi" autoComplete="new-password" nilai={pSandi2} onUbah={(v) => { setPSandi2(v); setPPesan(KOSONG); }} />
            <p className={"auth-msg" + (pPesan.ok ? " ok" : "")} role="alert">{pPesan.teks}</p>
            <button type="submit" className="btn btn--primary btn--lg auth-submit" disabled={mengirim}>Ubah kata sandi</button>
          </form>
          <p className="auth-switch">
            Ingat kata sandi?{" "}
            <button type="button" className="auth-link" onClick={() => setLupa(false)}>Kembali masuk</button>
          </p>
        </div>
      </div>

      {/* Daftar */}
      <div className="auth-card auth-card-register" data-view="register" hidden={tampilan !== "register"} role="dialog" aria-modal="true" aria-labelledby="auth-title-register">
        <div className="auth-body">
          <Kepala logoGagal={logoGagal} onGagal={() => setLogoGagal(true)} onTutup={onTutup} />
          <div className="auth-intro">
            <h2 className="auth-title" id="auth-title-register">Buat akun baru</h2>
            <p>Kode verifikasi akan dikirim ke email Anda.</p>
          </div>
          <form className="auth-form" noValidate data-form="register" onSubmit={daftar}>
            <KolomAuth id="auth-r-email" label="Email" type="email" placeholder="nama@email.com" autoComplete="email" nilai={rEmail} onUbah={(v) => { setREmail(v); setRPesan(KOSONG); }} />
            <KolomAuth id="auth-r-code" label="Kode verifikasi" type="text" placeholder="Masukkan kode" nilai={rKode} onUbah={(v) => { setRKode(v); setRPesan(KOSONG); }} kirimKode={{ onKlik: () => void kirimUlang(), mati: kirimUlangMati }} />
            <KolomAuth id="auth-r-pass" label="Kata sandi" type="password" placeholder="8–30 karakter" autoComplete="new-password" nilai={rSandi} onUbah={(v) => { setRSandi(v); setRPesan(KOSONG); }} />
            <KolomAuth id="auth-r-pass2" label="Ulangi kata sandi" type="password" placeholder="Ketik ulang kata sandi" autoComplete="new-password" nilai={rSandi2} onUbah={(v) => { setRSandi2(v); setRPesan(KOSONG); }} />
            <p className={"auth-msg" + (rPesan.ok ? " ok" : "")} role="alert">{rPesan.teks}</p>
            <button type="submit" className="btn btn--primary btn--lg auth-submit" disabled={mengirim}>Daftar</button>
          </form>
          <div className="auth-divider"><span>atau</span></div>
          <button type="button" className="btn auth-google" data-nolink="">
            <IkonGoogle /> Daftar dengan Google
          </button>
          <p className="auth-switch">
            Sudah punya akun?{" "}
            <button type="button" className="auth-link" onClick={() => onUbahTampilan("login")}>Masuk</button>
          </p>
        </div>
      </div>
    </div>
  );
}