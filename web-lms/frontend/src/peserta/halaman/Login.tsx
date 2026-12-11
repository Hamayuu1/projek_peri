import { useState, type FormEvent } from "react";
import { login } from "../../lib/api";
import { KataSandi } from "../../komponen/KataSandi";
import logo from "../../assets/logo-peri.png";

export function Login({ berhasil }: { berhasil: () => Promise<string | null> }) {
  const [email, setEmail] = useState("");
  const [pw, setPw] = useState("");
  const [galat, setGalat] = useState("");
  const [kirim, setKirim] = useState(false);

  async function submit(e: FormEvent) {
    e.preventDefault();
    const em = email.trim().toLowerCase();
    if (!em || !pw) return setGalat("Email dan kata sandi wajib diisi.");
    setKirim(true);
    setGalat("");
    const r = await login("peserta", em, pw);
    if (!r.ok) {
      setKirim(false);
      return setGalat(r.status === 0 ? r.pesan : r.pesan || "Email atau kata sandi salah, atau akun belum terdaftar di situs PERI.");
    }
    const masalah = await berhasil();
    setKirim(false);
    if (masalah) setGalat(masalah);
  }

  return (
    <div id="login" className="pg on">
      <div style={{ textAlign: "center", marginBottom: 22 }}>
        <img src={logo} alt="PERI" style={{ height: 84 }} />
        <div className="big" style={{ fontSize: 26, fontWeight: 600, marginTop: 6 }}>
          E-Learning PERI
        </div>
        <p className="m sm">Perempuan Kreatif Indonesia</p>
      </div>
      <div className="card">
        <h2>Masuk</h2>
        <form onSubmit={submit}>
          <label htmlFor="em">Email</label>
          <input id="em" className="in" name="email" autoComplete="username" value={email} onChange={(e) => setEmail(e.target.value)} />
          <label>Kata sandi</label>
          <KataSandi nilai={pw} ubah={setPw} />
          <div className="err" role="alert">
            {galat}
          </div>
          <br />
          <button className="btn w" disabled={kirim}>
            {kirim ? "Memeriksa..." : "Masuk"}
          </button>
        </form>
      </div>
    </div>
  );
}
