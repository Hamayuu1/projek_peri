import { useState } from "react";
import { useAdmin } from "../Konteks";
import { Modal } from "../Modal";
import { KosongProgram, PilihProgram } from "../bagian";
import { KotakUnggah, ringkas, type ItemUnggah } from "../../komponen/KotakUnggah";
import { kirimForm, urlMateri } from "../../lib/api";
import { tgl, ukuranBerkas } from "../../lib/tanggal";
import type { Materi, Sesi } from "../../lib/types";

const uk = (m: Materi) => (m.tipe === "link" ? "Link" : ukuranBerkas(m.kb));

function NamaMateri({ s }: { s: Sesi }) {
  const m = s.materi;
  if (!m) return null;
  if (m.tipe === "link" && m.url && /^https?:\/\//i.test(m.url))
    return (
      <a href={m.url} target="_blank" rel="noopener noreferrer">
        {m.nama}
      </a>
    );
  if (m.tipe === "berkas")
    return (
      <a href={urlMateri(s.id)} target="_blank" rel="noopener">
        {m.nama}
      </a>
    );
  return <>{m.nama}</>;
}

export function MateriHal() {
  const { prog: p, ubah, toast } = useAdmin();
  const [unggah, setUnggah] = useState<string | null>(null);
  if (!p) return <KosongProgram />;
  const pid = p.id;
  const sasaran = p.sesi.find((s) => s.id === unggah);

  function hapus(sid: string) {
    void ubah((x) => {
      const s = x.programs.find((q) => q.id === pid)?.sesi.find((q) => q.id === sid);
      if (s) s.materi = null;
    }, "Materi dihapus");
  }

  return (
    <>
      <PilihProgram />
      <div className="note">Materi berupa berkas (PDF, Word, PowerPoint, Excel, JPG, PNG, ZIP, atau MP4, paling besar 50 MB) atau link http/https.</div>
      <div className="card">
        <div className="hd">
          <h2>{p.nama}</h2>
        </div>
        <div className="tw">
          <table>
            <thead>
              <tr>
                <th>#</th>
                <th>Sesi</th>
                <th>Materi</th>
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
                      <div className="sm mut">{tgl(s.tanggal)}</div>
                    </td>
                    <td>
                      {s.materi ? (
                        <>
                          <NamaMateri s={s} />
                          <div className="sm mut">{uk(s.materi)}</div>
                        </>
                      ) : (
                        <span className="chip y">Belum ada</span>
                      )}
                    </td>
                    <td>
                      <div className="acts">
                        <button className={"btn s" + (s.materi ? " o" : "")} onClick={() => setUnggah(s.id)}>
                          {s.materi ? "Ganti" : "Unggah"}
                        </button>
                        {s.materi && (
                          <button className="btn r s" onClick={() => hapus(s.id)}>
                            Hapus
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))
              ) : (
                <tr>
                  <td colSpan={4} className="empty">
                    Belum ada sesi pada program ini.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      {sasaran && (
        <FormUnggah
          s={sasaran}
          tutup={() => setUnggah(null)}
          selesai={async (materi) => {
            const ok = await ubah((x) => {
              const t = x.programs.find((q) => q.id === pid)?.sesi.find((q) => q.id === sasaran.id);
              if (t) t.materi = materi;
            }, `Materi Sesi ${sasaran.no} tersimpan`);
            if (!ok) toast("Materi terunggah tetapi data belum tersimpan.");
          }}
        />
      )}
    </>
  );
}

function FormUnggah({ s, tutup, selesai }: { s: Sesi; tutup: () => void; selesai: (m: Materi) => Promise<void> }) {
  const [items, setItems] = useState<ItemUnggah[]>([]);
  const [kemajuan, setKemajuan] = useState<number | null>(null);
  return (
    <Modal
      judul={`Materi Sesi ${s.no}: ${s.judul}`}
      tombol={kemajuan === null ? "Simpan" : `Mengunggah ${Math.round(kemajuan * 100)}%`}
      tutup={tutup}
      kirim={async () => {
        const a = ringkas(items);
        if (!a.berkas.length && !a.link.length) return "Pilih berkas atau tempel link.";
        const f = new FormData();
        f.append("id", s.id);
        if (a.link.length) {
          f.append("tipe", "link");
          f.append("url", a.link[0]!);
        } else {
          f.append("tipe", "berkas");
          f.append("berkas", a.berkas[0]!);
        }
        setKemajuan(0);
        const r = await kirimForm<{ data: Materi }>("/unggah", f, setKemajuan);
        setKemajuan(null);
        if (!r.ok) return r.pesan || "Unggah gagal.";
        await selesai(r.data.data);
        return undefined;
      }}
    >
      {s.materi && (
        <div className="note y">
          Materi saat ini: <b>{s.materi.nama}</b> ({uk(s.materi)}). Yang baru akan menggantikannya.
        </div>
      )}
      <KotakUnggah items={items} ubah={setItems} materi maksKb={51200} />
    </Modal>
  );
}
