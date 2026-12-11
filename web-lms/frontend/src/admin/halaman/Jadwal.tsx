import { useState } from "react";
import { useAdmin, uid, urutkan } from "../Konteks";
import { Modal, val } from "../Modal";
import { KosongProgram, PilihProgram } from "../bagian";
import { tgl } from "../../lib/tanggal";
import type { Sesi } from "../../lib/types";

type Dialog = { jenis: "tambah" } | { jenis: "ubah" | "hapus"; id: string } | null;

function baca(f: HTMLFormElement): { judul: string; tanggal: string; mode: Sesi["mode"]; tempat: string; jam: string } | string {
  const a = val(f, "a");
  const b = val(f, "b");
  const d = { judul: val(f, "judul"), tanggal: val(f, "tanggal"), mode: val(f, "mode") as Sesi["mode"], tempat: val(f, "tempat") };
  if (!d.judul) return "Judul sesi wajib diisi.";
  if (!d.tanggal) return "Tanggal wajib diisi.";
  if (!a || !b) return "Jam mulai dan jam selesai wajib diisi.";
  if (b <= a) return "Jam selesai harus lebih akhir dari jam mulai.";
  if (!d.tempat) return "Tempat atau tautan wajib diisi.";
  return { ...d, jam: a.replace(":", ".") + "-" + b.replace(":", ".") };
}

function FormSesi({ s }: { s?: Sesi }) {
  const [j1 = "09.00", j2 = "12.00"] = (s?.jam ?? "09.00-12.00").split("-");
  return (
    <>
      <div className="fld">
        <label>Judul sesi</label>
        <input name="judul" defaultValue={s?.judul ?? ""} />
      </div>
      <div className="row2">
        <div className="fld">
          <label>Tanggal</label>
          <input name="tanggal" type="date" defaultValue={s?.tanggal ?? ""} />
        </div>
        <div className="fld">
          <label>Cara</label>
          <select name="mode" defaultValue={s?.mode ?? "Luring"}>
            <option>Luring</option>
            <option>Daring</option>
          </select>
        </div>
      </div>
      <div className="row2">
        <div className="fld">
          <label>Jam mulai</label>
          <input name="a" type="time" defaultValue={j1.replace(".", ":")} />
        </div>
        <div className="fld">
          <label>Jam selesai</label>
          <input name="b" type="time" defaultValue={j2.replace(".", ":")} />
        </div>
      </div>
      <div className="fld">
        <label>Tempat atau tautan</label>
        <input name="tempat" defaultValue={s?.tempat ?? ""} />
      </div>
    </>
  );
}

export function Jadwal() {
  const { prog: p, ubah } = useAdmin();
  const [dlg, setDlg] = useState<Dialog>(null);
  if (!p) return <KosongProgram teks="Belum ada program. Tambahkan program lebih dulu." />;
  const tutup = () => setDlg(null);
  const sasaran = dlg && "id" in dlg ? p.sesi.find((s) => s.id === dlg.id) : undefined;
  const pid = p.id;
  const sunting = (mut: (q: NonNullable<ReturnType<typeof cari>>) => void, ok: string) =>
    ubah((x) => {
      const q = cari(x, pid);
      if (q) mut(q);
    }, ok);

  return (
    <>
      <PilihProgram
        ekstra={
          <button className="btn" style={{ marginLeft: "auto" }} onClick={() => setDlg({ jenis: "tambah" })}>
            + Tambah sesi
          </button>
        }
      />
      <div className="card">
        <div className="hd">
          <h2>{p.nama}</h2>
          <span className="sub">{p.sesi.length} sesi</span>
        </div>
        <div className="tw">
          <table>
            <thead>
              <tr>
                <th>#</th>
                <th>Judul sesi</th>
                <th>Tanggal</th>
                <th>Jam</th>
                <th>Cara dan tempat</th>
                <th></th>
              </tr>
            </thead>
            <tbody>
              {p.sesi.length ? (
                p.sesi.map((s) => (
                  <tr key={s.id}>
                    <td>{s.no}</td>
                    <td>
                      <b>{s.judul}</b>
                    </td>
                    <td>{tgl(s.tanggal, 1)}</td>
                    <td>{s.jam}</td>
                    <td>
                      {s.mode}, {s.tempat}
                    </td>
                    <td>
                      <div className="acts">
                        <button className="btn o s" onClick={() => setDlg({ jenis: "ubah", id: s.id })}>
                          Ubah
                        </button>
                        <button className="btn r s" onClick={() => setDlg({ jenis: "hapus", id: s.id })}>
                          Hapus
                        </button>
                      </div>
                    </td>
                  </tr>
                ))
              ) : (
                <tr>
                  <td colSpan={6} className="empty">
                    Belum ada sesi. Tekan Tambah sesi.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      {dlg?.jenis === "tambah" && (
        <Modal
          judul={`Tambah sesi - ${p.nama}`}
          tombol="Simpan"
          tutup={tutup}
          kirim={async (f) => {
            const d = baca(f);
            if (typeof d === "string") return d;
            const ok = await sunting((q) => {
              q.sesi.push({ id: uid("s"), no: 0, judul: d.judul, tanggal: d.tanggal, jam: d.jam, mode: d.mode, tempat: d.tempat, materi: null, hadir: [] });
              urutkan(q);
            }, "Sesi ditambahkan");
            return ok ? undefined : "Gagal menyimpan sesi.";
          }}
        >
          <FormSesi />
        </Modal>
      )}
      {dlg?.jenis === "ubah" && sasaran && (
        <Modal
          judul={`Ubah sesi ${sasaran.no}`}
          tombol="Simpan perubahan"
          tutup={tutup}
          kirim={async (f) => {
            const d = baca(f);
            if (typeof d === "string") return d;
            const ok = await sunting((q) => {
              const s = q.sesi.find((x) => x.id === sasaran.id);
              if (s) Object.assign(s, d);
              urutkan(q);
            }, "Jadwal diperbarui");
            return ok ? undefined : "Gagal menyimpan perubahan.";
          }}
        >
          <FormSesi s={sasaran} />
        </Modal>
      )}
      {dlg?.jenis === "hapus" && sasaran && (
        <Modal
          judul="Hapus sesi?"
          tombol="Ya, hapus"
          bahaya
          tutup={tutup}
          kirim={async () => {
            await sunting((q) => {
              q.sesi = q.sesi.filter((x) => x.id !== sasaran.id);
              urutkan(q);
            }, "Sesi dihapus");
            return undefined;
          }}
        >
          <p>
            Sesi{" "}
            <b>
              {sasaran.no}: {sasaran.judul}
            </b>{" "}
            akan dihapus, termasuk materi dan catatan kehadirannya ({sasaran.hadir.length} peserta hadir). Progres peserta akan dihitung ulang.
          </p>
        </Modal>
      )}
    </>
  );
}

const cari = (d: { programs: import("../../lib/types").Program[] }, id: string) => d.programs.find((x) => x.id === id);
