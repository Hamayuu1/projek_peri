import { useAdmin } from "../Konteks";
import { pekan, tgl } from "../../lib/tanggal";

const persen = (hadir: number, total: number) => (total ? Math.round((hadir / total) * 100) : 0);

export function Dashboard() {
  const { data, hari, ke, setProgId } = useAdmin();
  const minggu = pekan(hari);
  const [awal, akhir] = [minggu[0]!, minggu[6]!];

  const unik = new Set<string>();
  let jml = 0;
  let tot = 0;
  for (const p of data.programs)
    for (const id of p.peserta) {
      unik.add(id);
      jml += persen(p.sesi.filter((s) => s.hadir.includes(id)).length, p.sesi.length);
      tot++;
    }

  const sesiMinggu = data.programs
    .flatMap((p) => p.sesi.filter((s) => s.tanggal >= awal && s.tanggal <= akhir).map((s) => ({ p, s })))
    .sort((a, b) => (a.s.tanggal < b.s.tanggal ? -1 : 1));
  const tanpaMateri = data.programs
    .flatMap((p) => p.sesi.filter((s) => !s.materi && s.tanggal >= hari).map((s) => ({ p, s })))
    .sort((a, b) => (a.s.tanggal < b.s.tanggal ? -1 : 1));

  return (
    <>
      <div className="stats">
        <div className="stat">
          <span>Peserta aktif</span>
          <b>{unik.size}</b>
          <small>di {data.programs.length} program</small>
        </div>
        <div className="stat">
          <span>Sesi minggu ini</span>
          <b>{sesiMinggu.length}</b>
          <small>
            {tgl(awal)} - {tgl(akhir, 2)}
          </small>
        </div>
        <div className="stat">
          <span>Rata-rata progres</span>
          <b>{tot ? Math.round(jml / tot) : 0}%</b>
          <small>seluruh peserta</small>
        </div>
      </div>

      <div className="card">
        <div className="hd">
          <h2>Sesi minggu ini</h2>
        </div>
        <div className="tw">
          <table>
            <thead>
              <tr>
                <th>Hari</th>
                <th>Kelas</th>
                <th>Jam</th>
                <th>Tempat</th>
              </tr>
            </thead>
            <tbody>
              {sesiMinggu.length ? (
                sesiMinggu.map(({ p, s }) => (
                  <tr key={p.id + s.id}>
                    <td>{tgl(s.tanggal, 1)}</td>
                    <td>
                      {p.nama}
                      <div className="sm mut">
                        Sesi {s.no}: {s.judul}
                      </div>
                    </td>
                    <td>{s.jam}</td>
                    <td>
                      {s.mode}, {s.tempat}
                    </td>
                  </tr>
                ))
              ) : (
                <tr>
                  <td colSpan={4} className="empty">
                    Tidak ada sesi minggu ini
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      <div className="grid2">
        <div className="card">
          <div className="hd">
            <h2>Materi belum diunggah</h2>
            <span className="chip y">{tanpaMateri.length} sesi</span>
          </div>
          <div className="tw">
            <table>
              <thead>
                <tr>
                  <th>Sesi</th>
                  <th>Tanggal</th>
                  <th></th>
                </tr>
              </thead>
              <tbody>
                {tanpaMateri.length ? (
                  tanpaMateri.slice(0, 6).map(({ p, s }) => (
                    <tr key={p.id + s.id}>
                      <td>
                        {p.nama}
                        <div className="sm mut">
                          Sesi {s.no}: {s.judul}
                        </div>
                      </td>
                      <td>{tgl(s.tanggal)}</td>
                      <td>
                        <a
                          href="#/materi"
                          onClick={(e) => {
                            e.preventDefault();
                            setProgId(p.id);
                            ke("materi");
                          }}
                        >
                          Unggah
                        </a>
                      </td>
                    </tr>
                  ))
                ) : (
                  <tr>
                    <td colSpan={3} className="empty">
                      Semua sesi sudah punya materi
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </>
  );
}
