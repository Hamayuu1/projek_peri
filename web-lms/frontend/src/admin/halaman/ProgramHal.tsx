import { useEffect, useState } from "react";
import { useAdmin, uid } from "../Konteks";
import { Modal, val } from "../Modal";
import { StatusChip } from "../bagian";
import { programLembaga, type ProgramLembaga } from "../../lib/api";
import type { Program } from "../../lib/types";

const KATEGORI = ["Digital", "Usaha", "Kriya", "Keuangan", "Kepemimpinan"];
const PERIODE = ["Triwulanan", "Sekali jalan"];
const STATUS: [Program["status"], string][] = [
  ["buka", "Dibuka"],
  ["segera", "Segera dibuka"],
  ["tutup", "Ditutup"],
];

type Dialog = { jenis: "tambah" } | { jenis: "ubah"; id: string } | { jenis: "hapus"; id: string } | null;

export function ProgramHal() {
  const { data, ubah, toast, setProgId } = useAdmin();
  const [dlg, setDlg] = useState<Dialog>(null);
  const tutup = () => setDlg(null);
  const sasaran = dlg && "id" in dlg ? data.programs.find((p) => p.id === dlg.id) : undefined;

  return (
    <>
      <div className="card">
        <div className="hd">
          <h2>Daftar program ({data.programs.length})</h2>
          <button className="btn" onClick={() => setDlg({ jenis: "tambah" })}>
            + Tambah program
          </button>
        </div>
        <div className="tw">
          <table>
            <thead>
              <tr>
                <th>Program</th>
                <th>Kategori</th>
                <th>Sesi</th>
                <th>Peserta / Kuota</th>
                <th>Pendaftaran</th>
                <th></th>
              </tr>
            </thead>
            <tbody>
              {data.programs.length ? (
                data.programs.map((p) => (
                  <tr key={p.id}>
                    <td>
                      <b>{p.nama}</b>
                      <div className="sm mut">{p.tujuan}</div>
                      {!p.idLembaga && <div className="sm" style={{ color: "#b45309" }}>Belum terhubung ke program situs lembaga. Klik Ubah untuk memilih.</div>}
                    </td>
                    <td>{p.kategori}</td>
                    <td>{p.sesi.length} sesi</td>
                    <td>
                      {p.peserta.length} / {p.kuota}
                    </td>
                    <td>
                      <StatusChip st={p.status} />
                    </td>
                    <td>
                      <div className="acts">
                        <button className="btn o s" onClick={() => setDlg({ jenis: "ubah", id: p.id })}>
                          Ubah
                        </button>
                        <button className="btn r s" onClick={() => setDlg({ jenis: "hapus", id: p.id })}>
                          Hapus
                        </button>
                      </div>
                    </td>
                  </tr>
                ))
              ) : (
                <tr>
                  <td colSpan={6} className="empty">
                    Belum ada program
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      {dlg?.jenis === "tambah" && (
        <Modal
          judul="Tambah program"
          tombol="Simpan"
          tutup={tutup}
          kirim={async (f) => {
            const d = baca(f, undefined);
            if (typeof d === "string") return d;
            const baru: Program = {
              id: uid("prg"),
              ...d,
              kode: uid("K").toUpperCase().slice(0, 10),
              fas: "Tim fasilitator PERI",
              desc: d.tujuan,
              ann: "",
              peserta: [],
              selesai: [],
              sesi: [],
              tugas: [],
              kumpul: {},
            };
            const ok = await ubah((x) => void x.programs.push(baru), "Program ditambahkan");
            if (ok) setProgId(baru.id);
            return ok ? undefined : "Gagal menyimpan program.";
          }}
        >
          <FormProgram />
        </Modal>
      )}

      {dlg?.jenis === "ubah" && sasaran && (
        <Modal
          judul="Ubah program"
          tombol="Simpan perubahan"
          tutup={tutup}
          kirim={async (f) => {
            const d = baca(f, sasaran);
            if (typeof d === "string") return d;
            const ok = await ubah((x) => {
              const p = x.programs.find((q) => q.id === sasaran.id);
              if (p) Object.assign(p, d);
            }, "Program diperbarui");
            return ok ? undefined : "Gagal menyimpan perubahan.";
          }}
        >
          <FormProgram p={sasaran} />
        </Modal>
      )}

      {dlg?.jenis === "hapus" && sasaran && (
        <Modal
          judul="Hapus program?"
          tombol="Ya, hapus"
          bahaya
          tutup={tutup}
          kirim={async () => {
            const ok = await ubah((x) => {
              x.programs = x.programs.filter((q) => q.id !== sasaran.id);
            }, "Program dihapus");
            if (!ok) toast("Program belum terhapus.");
            return undefined;
          }}
        >
          <p>
            Program <b>{sasaran.nama}</b> beserta {sasaran.sesi.length} sesi dan catatan kehadiran dari {sasaran.peserta.length} peserta akan dihapus. Tindakan ini tidak bisa dibatalkan.
          </p>
        </Modal>
      )}
    </>
  );
}

type Isi = Pick<Program, "nama" | "idLembaga" | "kategori" | "periode" | "tujuan" | "angkatan" | "kuota" | "status">;

function baca(f: HTMLFormElement, lama: Program | undefined): Isi | string {
  const idl = parseInt(val(f, "idl"), 10) || null;
  const manual = f.elements.namedItem("nama");
  const sel = f.elements.namedItem("idl") as HTMLSelectElement | null;
  const nama = manual ? val(f, "nama") : (sel?.selectedOptions[0]?.getAttribute("data-n") ?? "");
  const d: Isi = {
    nama,
    idLembaga: idl,
    kategori: val(f, "kategori"),
    periode: val(f, "periode"),
    tujuan: val(f, "tujuan"),
    angkatan: val(f, "angkatan"),
    kuota: parseInt(val(f, "kuota"), 10),
    status: val(f, "status") as Program["status"],
  };
  if (!d.nama) return manual ? "Nama program wajib diisi." : "Pilih program dari situs lembaga.";
  if (!d.tujuan) return "Tujuan program wajib diisi.";
  if (!d.kuota || d.kuota < 1) return "Kuota minimal 1 peserta.";
  if (lama && d.kuota < lama.peserta.length) return `Kuota tidak boleh lebih kecil dari jumlah peserta saat ini (${lama.peserta.length}).`;
  return d;
}

/** Nama program dipilih dari program di situs lembaga agar sama dengan yang dilihat peserta saat mendaftar. */
function FormProgram({ p }: { p?: Program }) {
  const { data } = useAdmin();
  const [daftar, setDaftar] = useState<ProgramLembaga[] | null | undefined>(undefined); // undefined = memuat
  useEffect(() => {
    let batal = false;
    void programLembaga().then((r) => !batal && setDaftar(r));
    return () => {
      batal = true;
    };
  }, []);

  const cur = p?.idLembaga ?? 0;
  const pakai = new Set(data.programs.filter((x) => x.idLembaga && x.id !== p?.id).map((x) => x.idLembaga));
  const pilihan = (daftar ?? []).filter((x) => !pakai.has(x.id) || x.id === cur);
  const adaCur = (daftar ?? []).some((x) => x.id === cur);

  return (
    <>
      {daftar === undefined ? (
        <div className="fld">
          <label>Nama program</label>
          <div className="sm mut">Memuat daftar program situs lembaga...</div>
        </div>
      ) : daftar === null ? (
        <div className="fld">
          <label>Nama program</label>
          <input name="nama" defaultValue={p?.nama ?? ""} />
          <input type="hidden" name="idl" defaultValue={cur || ""} />
          <div className="sm" style={{ color: "#b45309" }}>
            Daftar program situs lembaga tidak dapat dimuat. Pastikan Flask web lembaga berjalan dan LMS_KUNCI sudah benar.
          </div>
        </div>
      ) : (
        <div className="fld">
          <label>Nama program</label>
          <select name="idl" defaultValue={cur || ""}>
            <option value="">- Pilih program -</option>
            {pilihan.map((x) => (
              <option key={x.id} value={x.id} data-n={x.nama}>
                {x.nama}
              </option>
            ))}
            {cur && !adaCur && p && (
              <option value={cur} data-n={p.nama}>
                {p.nama} (tidak ada lagi di situs lembaga)
              </option>
            )}
          </select>
          <div className="sm mut">Dipilih dari program di situs lembaga. Peserta yang diterima di program ini otomatis masuk ke kelas ini.</div>
        </div>
      )}
      <div className="row2">
        <div className="fld">
          <label>Kategori</label>
          <select name="kategori" defaultValue={p?.kategori ?? "Digital"}>
            {KATEGORI.map((k) => (
              <option key={k}>{k}</option>
            ))}
          </select>
        </div>
        <div className="fld">
          <label>Periode</label>
          <select name="periode" defaultValue={p?.periode ?? "Triwulanan"}>
            {PERIODE.map((k) => (
              <option key={k}>{k}</option>
            ))}
          </select>
        </div>
      </div>
      <div className="fld">
        <label>Tujuan</label>
        <textarea name="tujuan" rows={2} defaultValue={p?.tujuan ?? ""} />
      </div>
      <div className="row2">
        <div className="fld">
          <label>Angkatan</label>
          <input name="angkatan" defaultValue={p?.angkatan ?? ""} />
        </div>
        <div className="fld">
          <label>Kuota peserta</label>
          <input name="kuota" type="number" min={1} defaultValue={p?.kuota ?? 30} />
        </div>
      </div>
      <div className="fld">
        <label>Pendaftaran</label>
        <select name="status" defaultValue={p?.status ?? "buka"}>
          {STATUS.map(([k, t]) => (
            <option key={k} value={k}>
              {t}
            </option>
          ))}
        </select>
      </div>
    </>
  );
}
