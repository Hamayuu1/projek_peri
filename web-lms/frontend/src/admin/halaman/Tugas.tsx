import { useState } from "react";
import { useAdmin, cariPeserta } from "../Konteks";
import { Modal, val } from "../Modal";
import { KosongProgram, PilihProgram } from "../bagian";
import { urlTugas } from "../../lib/api";
import { tgl } from "../../lib/tanggal";
import type { Kumpulan, Program, Tugas } from "../../lib/types";

type Dialog = { jenis: "tambah" } | { jenis: "ubah" | "hapus"; id: string } | null;

function idBaru(p: Program): string {
  let m = 0;
  for (const t of p.tugas ?? []) m = Math.max(m, parseInt(String(t.id).replace(/\D/g, ""), 10) || 0);
  return "t" + (m + 1);
}

function baca(f: HTMLFormElement): Omit<Tugas, "id"> | string {
  const d = { judul: val(f, "judul"), sesi: parseInt(val(f, "sesi"), 10), due: val(f, "due"), desc: val(f, "desc") };
  if (!d.judul) return "Judul tugas wajib diisi.";
  if (!d.sesi) return "Pilih sesi yang terkait.";
  if (!d.due) return "Tenggat wajib diisi.";
  return d;
}

function FormTugas({ p, t }: { p: Program; t?: Tugas }) {
  return (
    <>
      <div className="fld">
        <label>Judul tugas</label>
        <input name="judul" defaultValue={t?.judul ?? ""} />
      </div>
      <div className="row2">
        <div className="fld">
          <label>Terkait sesi</label>
          <select name="sesi" defaultValue={t?.sesi ?? p.sesi[0]?.no}>
            {p.sesi.map((s) => (
              <option key={s.id} value={s.no}>
                Sesi {s.no}: {s.judul}
              </option>
            ))}
          </select>
        </div>
        <div className="fld">
          <label>Tenggat</label>
          <input name="due" type="date" defaultValue={t?.due ?? ""} />
        </div>
      </div>
      <div className="fld">
        <label>Petunjuk tugas</label>
        <textarea name="desc" rows={4} defaultValue={t?.desc ?? ""} />
      </div>
    </>
  );
}

function IsiKumpul({ p, t, pid, k }: { p: Program; t: Tugas; pid: string; k: Kumpulan }) {
  if (!k.items?.length) return <>{k.file}</>;
  return (
    <>
      {k.items.map((it, i) => (
        <div key={i} className="sm" style={{ marginBottom: 4 }}>
          <button
            className="btn o s"
            onClick={() => {
              if (it.tipe === "link") {
                if (it.url && /^https?:\/\//i.test(it.url)) window.open(it.url, "_blank", "noopener,noreferrer");
              } else window.open(urlTugas(p.id, t.id, pid, i + 1), "_blank", "noopener");
            }}
          >
            {it.tipe === "link" ? "Buka" : "Unduh"}
          </button>{" "}
          {it.nama}
        </div>
      ))}
    </>
  );
}

export function TugasHal() {
  const { data, prog: p, ubah } = useAdmin();
  const [dlg, setDlg] = useState<Dialog>(null);
  const [lihat, setLihat] = useState<string | null>(null);
  if (!p) return <KosongProgram />;
  const pid = p.id;
  const tutup = () => setDlg(null);
  const tugas = p.tugas ?? [];
  const t = lihat ? tugas.find((x) => x.id === lihat) : undefined;
  const sasaran = dlg && "id" in dlg ? tugas.find((x) => x.id === dlg.id) : undefined;

  if (t)
    return (
      <>
        <button className="btn o s" style={{ marginBottom: 12 }} onClick={() => setLihat(null)}>
          &larr; Semua tugas
        </button>
        {t.desc && <div className="note">{t.desc}</div>}
        <div className="card">
          <div className="hd">
            <h2>{t.judul}</h2>
            <span className="sub">
              Sesi {t.sesi} &middot; tenggat {tgl(t.due)}
            </span>
          </div>
          <div className="tw">
            <table>
              <thead>
                <tr>
                  <th>Peserta</th>
                  <th>Status</th>
                  <th>Dikirim</th>
                  <th>Isian</th>
                  <th>Catatan</th>
                </tr>
              </thead>
              <tbody>
                {p.peserta.length ? (
                  p.peserta.map((id) => {
                    const u = cariPeserta(data, id);
                    if (!u) return null;
                    const k = p.kumpul?.[t.id]?.[id];
                    return (
                      <tr key={id}>
                        <td>
                          <b>{u.nama}</b>
                          <div className="sm mut">{u.email}</div>
                        </td>
                        <td>{k ? <span className="chip">Terkumpul</span> : <span className="chip y">Belum</span>}</td>
                        <td>{k?.at ?? ""}</td>
                        <td>{k && <IsiKumpul p={p} t={t} pid={id} k={k} />}</td>
                        <td>{k?.catatan ?? ""}</td>
                      </tr>
                    );
                  })
                ) : (
                  <tr>
                    <td colSpan={5} className="empty">
                      Belum ada peserta di kelas ini.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      </>
    );

  return (
    <>
      <PilihProgram
        ekstra={
          <button className="btn" style={{ marginLeft: "auto" }} onClick={() => setDlg({ jenis: "tambah" })}>
            + Tambah tugas
          </button>
        }
      />
      <div className="card">
        <div className="hd">
          <h2>{p.nama}</h2>
          <span className="sub">{tugas.length} tugas</span>
        </div>
        <div className="tw">
          <table>
            <thead>
              <tr>
                <th>Judul tugas</th>
                <th>Sesi</th>
                <th>Tenggat</th>
                <th>Terkumpul</th>
                <th></th>
              </tr>
            </thead>
            <tbody>
              {tugas.length ? (
                tugas.map((x) => {
                  const n = p.peserta.filter((id) => p.kumpul?.[x.id]?.[id]).length;
                  return (
                    <tr key={x.id}>
                      <td>
                        <b>{x.judul}</b>
                      </td>
                      <td>Sesi {x.sesi}</td>
                      <td>{tgl(x.due)}</td>
                      <td>
                        {n} / {p.peserta.length}
                      </td>
                      <td>
                        <div className="acts">
                          <button className="btn s" onClick={() => setLihat(x.id)}>
                            Lihat pengumpulan
                          </button>
                          <button className="btn o s" onClick={() => setDlg({ jenis: "ubah", id: x.id })}>
                            Ubah
                          </button>
                          <button className="btn r s" onClick={() => setDlg({ jenis: "hapus", id: x.id })}>
                            Hapus
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })
              ) : (
                <tr>
                  <td colSpan={5} className="empty">
                    Belum ada tugas. Tekan Tambah tugas.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      {dlg?.jenis === "tambah" &&
        (p.sesi.length ? (
          <Modal
            judul={`Tambah tugas - ${p.nama}`}
            tombol="Simpan"
            tutup={tutup}
            kirim={async (f) => {
              const d = baca(f);
              if (typeof d === "string") return d;
              const ok = await ubah((x) => {
                const q = x.programs.find((r) => r.id === pid);
                if (!q) return;
                q.tugas = q.tugas ?? [];
                q.tugas.push({ id: idBaru(q), ...d });
              }, "Tugas ditambahkan");
              return ok ? undefined : "Gagal menyimpan tugas.";
            }}
          >
            <FormTugas p={p} />
          </Modal>
        ) : (
          <Modal judul="Belum ada sesi" tutup={tutup}>
            <p>Tambahkan sesi dulu di Kelola Jadwal sebelum membuat tugas.</p>
          </Modal>
        ))}
      {dlg?.jenis === "ubah" && sasaran && (
        <Modal
          judul="Ubah tugas"
          tombol="Simpan perubahan"
          tutup={tutup}
          kirim={async (f) => {
            const d = baca(f);
            if (typeof d === "string") return d;
            const ok = await ubah((x) => {
              const q = x.programs.find((r) => r.id === pid)?.tugas?.find((r) => r.id === sasaran.id);
              if (q) Object.assign(q, d);
            }, "Tugas diperbarui");
            return ok ? undefined : "Gagal menyimpan perubahan.";
          }}
        >
          <FormTugas p={p} t={sasaran} />
        </Modal>
      )}
      {dlg?.jenis === "hapus" && sasaran && (
        <Modal
          judul="Hapus tugas?"
          tombol="Ya, hapus"
          bahaya
          tutup={tutup}
          kirim={async () => {
            await ubah((x) => {
              const q = x.programs.find((r) => r.id === pid);
              if (!q) return;
              q.tugas = (q.tugas ?? []).filter((r) => r.id !== sasaran.id);
              if (q.kumpul) delete q.kumpul[sasaran.id];
            }, "Tugas dihapus");
            return undefined;
          }}
        >
          <p>
            Tugas <b>{sasaran.judul}</b> akan dihapus, termasuk {Object.keys(p.kumpul?.[sasaran.id] ?? {}).length} pengumpulan peserta beserta berkasnya.
          </p>
        </Modal>
      )}
    </>
  );
}
