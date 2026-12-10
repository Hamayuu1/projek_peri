import { useEffect, useState } from "react";
import { usePeserta } from "../Konteks";
import { cariProgram, hadirN, kumpulan, nextSes, pct, statusTugas, tugasBelum, warna } from "../../lib/logika";
import { jamLabel, tgl } from "../../lib/tanggal";
import { kirimForm, minta } from "../../lib/api";
import { KotakUnggah, ringkas, type ItemUnggah } from "../../komponen/KotakUnggah";
import type { Program, Tugas } from "../../lib/types";
import { BarisIsian, TombolMateri } from "../bagian";

type Tab = "ringkasan" | "materi" | "tugas";
const NAMA_TAB: Record<Tab, string> = { ringkasan: "Ringkasan", materi: "Materi", tugas: "Tugas" };

export function KelasDetail() {
  const { data, pid, hari, rute, ke, toast } = usePeserta();
  const p = cariProgram(data, rute.a);
  const [tab, setTab] = useState<Tab>(rute.b === "tugas" ? "tugas" : "ringkasan");
  const [tugasId, setTugasId] = useState<string | null>(null);

  // pindah kelas atau dibuka dari "tugas belum dikumpulkan": mulai dari tab yang sesuai
  useEffect(() => {
    setTab(rute.b === "tugas" ? "tugas" : "ringkasan");
    setTugasId(null);
  }, [rute.a, rute.b]);

  if (!p || !p.peserta.includes(pid)) {
    return (
      <div className="pg on">
        <div className="card">
          <p className="m sm">Kelas tidak ditemukan.</p>
          <button className="btn" onClick={() => ke("kelas", undefined, undefined, true)}>
            Daftar kelas
          </button>
        </div>
      </div>
    );
  }

  const tb = tugasBelum(p, pid, hari).length;
  const n = nextSes(p, hari);
  const tugas = tugasId ? (p.tugas ?? []).find((x) => x.id === tugasId) : undefined;

  return (
    <div id="kdetail" className="pg on" style={{ padding: "0 0 120px" }}>
      <div className={"kh " + warna(data, p)}>
        <button
          className="bk"
          onClick={() => {
            ke("kelas");
            toast("Kembali ke daftar kelas. Keanggotaan Anda tidak berubah.");
          }}
        >
          &larr; Daftar kelas
        </button>
        <h1>{p.nama}</h1>
        <p>{p.fas}</p>
      </div>

      <div className="tabs">
        {(Object.keys(NAMA_TAB) as Tab[]).map((t) => (
          <button
            key={t}
            className={tab === t ? "on" : ""}
            onClick={() => {
              setTab(t);
              setTugasId(null);
              window.scrollTo(0, 0);
            }}
          >
            {NAMA_TAB[t]}
            {t === "tugas" && tb ? ` (${tb})` : ""}
          </button>
        ))}
      </div>

      <div className="kd-isi" style={{ padding: 16 }}>
        {tab === "ringkasan" && (
          <>
            <div className="card">
              <h2>Tentang kelas</h2>
              <p className="m" style={{ fontSize: 13 }}>
                {p.desc}
              </p>
            </div>
            {n && (
              <div className="card">
                <h2>Sesi berikutnya</h2>
                <b style={{ color: "var(--chip)" }}>{tgl(n.tanggal, 1)}</b>
                <div>
                  Sesi {n.no}: {n.judul}
                </div>
                <div className="m sm" style={{ marginTop: 2 }}>
                  {jamLabel(n.jam)} &middot; {n.mode}, {n.tempat}
                </div>
              </div>
            )}
            <div className="card">
              <h2>Kehadiran</h2>
              <div className="big" style={{ fontSize: 30 }}>
                {pct(p, pid)}%
              </div>
              <div className="bar">
                <i style={{ width: pct(p, pid) + "%" }} />
              </div>
              <div className="m sm">
                {hadirN(p, pid)} dari {p.sesi.length} sesi dihadiri
              </div>
            </div>
            {p.ann && (
              <div className="card">
                <h2>Pengumuman</h2>
                <div className="sm m">Dari {p.fas}</div>
                <p style={{ fontSize: 13, marginTop: 4 }}>{p.ann}</p>
              </div>
            )}
          </>
        )}

        {tab === "materi" && (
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
        )}

        {tab === "tugas" &&
          (tugas ? (
            <DetailTugas key={tugas.id} p={p} t={tugas} kembali={() => setTugasId(null)} />
          ) : (
            <div className="card">
              {(p.tugas ?? []).length ? (
                (p.tugas ?? []).map((x) => {
                  const st = statusTugas(p, x, pid, hari);
                  return (
                    <div
                      className="row"
                      key={x.id}
                      style={{ cursor: "pointer" }}
                      onClick={() => {
                        if (st === "kunci") return toast("Tugas ini dibuka setelah sesinya berlangsung");
                        setTugasId(x.id);
                        window.scrollTo(0, 0);
                      }}
                    >
                      <div className="t">
                        {x.judul}
                        <small>
                          Sesi {x.sesi} &middot; tenggat {tgl(x.due)}
                        </small>
                      </div>
                      {st === "kumpul" ? <span className="chip">Dikumpulkan</span> : st === "belum" ? <span className="chip y">Belum</span> : <span className="chip g">Terkunci</span>}
                    </div>
                  );
                })
              ) : (
                <p className="m sm">Belum ada tugas pada kelas ini.</p>
              )}
            </div>
          ))}
      </div>
    </div>
  );
}

function DetailTugas({ p, t, kembali }: { p: Program; t: Tugas; kembali: () => void }) {
  const { pid, muatUlang, toast } = usePeserta();
  const sb = kumpulan(p, t, pid);
  const [ubah, setUbah] = useState(false);
  const [items, setItems] = useState<ItemUnggah[]>(() =>
    (sb?.items ?? []).map((i) => ({ src: "lama", tipe: i.tipe, nama: i.nama, kb: i.kb, ref: i.ref, url: i.url ?? undefined })),
  );
  const [catatan, setCatatan] = useState(sb?.catatan ?? "");
  const [galat, setGalat] = useState("");
  const [kemajuan, setKemajuan] = useState<number | null>(null);

  async function kumpul() {
    const a = ringkas(items);
    if (!a.jumlah) return setGalat("Tambahkan minimal satu berkas atau link.");
    setGalat("");
    setKemajuan(0);
    const f = new FormData();
    f.append("prog", p.id);
    f.append("id", t.id);
    f.append("catatan", catatan.trim());
    f.append("keep", JSON.stringify(a.keep));
    a.berkas.forEach((b) => f.append("berkas", b));
    a.link.forEach((u) => f.append("link", u));
    const r = await kirimForm("/kumpul", f, setKemajuan);
    setKemajuan(null);
    if (!r.ok) return setGalat(r.pesan || "Unggah gagal.");
    await muatUlang();
    setUbah(false);
    toast("Tugas dikumpulkan");
    kembali();
  }

  async function batal() {
    const r = await minta("/batal-kumpul", "POST", { prog: p.id, id: t.id });
    if (!r.ok) return toast(r.pesan || "Pembatalan gagal.");
    await muatUlang();
    toast("Pengiriman dibatalkan");
    kembali();
  }

  const isiPakai = sb && !ubah;
  return (
    <>
      <button className="back" onClick={kembali}>
        &larr; Semua tugas
      </button>
      <div className="card">
        <span className={"chip" + (sb ? "" : " y")}>{sb ? "Dikumpulkan" : "Belum dikumpulkan"}</span>
        <h1 style={{ marginTop: 8, fontSize: 18 }}>{t.judul}</h1>
        <p className="m sm">
          Terkait Sesi {t.sesi} &middot; Tenggat {tgl(t.due)}
        </p>
        <p style={{ marginTop: 10, fontSize: 13 }}>{t.desc}</p>
      </div>

      {isiPakai ? (
        <div className="card">
          <h2>Pekerjaan Anda</h2>
          {(sb.items?.length ? sb.items : []).map((it, i) => (
            <BarisIsian key={i} isi={it} n={i + 1} prog={p.id} tugas={t.id} pid={pid} />
          ))}
          {!sb.items?.length && (
            <div className="row">
              <div className="t">{sb.file}</div>
            </div>
          )}
          <p className="m sm" style={{ margin: "8px 0" }}>
            Dikirim {sb.at}
            {sb.catatan ? ` · Catatan: ${sb.catatan}` : ""}
          </p>
          <button className="btn o w" style={{ fontSize: 13, marginBottom: 8 }} onClick={() => setUbah(true)}>
            Ubah pengumpulan
          </button>
          <button className="btn o w" style={{ fontSize: 13 }} onClick={batal}>
            Batalkan pengiriman
          </button>
        </div>
      ) : (
        <div className="card">
          <h2>Pekerjaan Anda</h2>
          <KotakUnggah items={items} ubah={setItems} banyak maks={10} maksKb={51200} totalKb={102400} />
          <label style={{ marginTop: 0 }}>Catatan untuk fasilitator (boleh kosong)</label>
          <textarea className="in" rows={2} maxLength={255} value={catatan} onChange={(e) => setCatatan(e.target.value)} />
          <div className="err" role="alert">
            {galat}
          </div>
          <br />
          <button className="btn w" disabled={kemajuan !== null} onClick={kumpul}>
            {kemajuan === null ? "Kumpulkan tugas" : `Mengunggah ${Math.round(kemajuan * 100)}%`}
          </button>
        </div>
      )}
    </>
  );
}
