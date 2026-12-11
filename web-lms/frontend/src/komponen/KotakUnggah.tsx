import { useRef, useState } from "react";
import { ukuranBerkas } from "../lib/tanggal";

/* Kotak unggah bersama (peserta: tugas, admin: materi): tab Upload dan Link, seret-lepas, batas ukuran. */
const DOK = ["pdf", "doc", "docx", "ppt", "pptx", "xls", "xlsx", "jpg", "jpeg", "png", "zip"];

export interface ItemUnggah {
  src: "lama" | "file" | "link";
  tipe: "berkas" | "link";
  nama: string;
  kb: number;
  ref?: string; // berkas tersimpan di server
  url?: string; // link
  file?: File; // berkas baru
}

export interface PilihanUnggah {
  keep: string[];
  berkas: File[];
  link: string[];
  jumlah: number;
}

export function ringkas(items: ItemUnggah[]): PilihanUnggah {
  const o: PilihanUnggah = { keep: [], berkas: [], link: [], jumlah: items.length };
  for (const it of items) {
    if (it.src === "lama" && it.ref) o.keep.push(it.ref);
    else if (it.src === "link" && it.url) o.link.push(it.url);
    else if (it.file) o.berkas.push(it.file);
  }
  return o;
}

interface Props {
  items: ItemUnggah[];
  ubah: (items: ItemUnggah[]) => void;
  banyak?: boolean;
  materi?: boolean; // boleh MP4
  maks?: number;
  maksKb?: number;
  totalKb?: number;
}

export function KotakUnggah({ items, ubah, banyak = false, materi = false, maks = 10, maksKb = 51200, totalKb = 0 }: Props) {
  const [tab, setTab] = useState<"up" | "ln">("up");
  const [galat, setGalat] = useState("");
  const [url, setUrl] = useState("");
  const [seret, setSeret] = useState(false);
  const input = useRef<HTMLInputElement>(null);
  const ext = materi ? [...DOK, "mp4"] : DOK;

  function tambahBerkas(daftar: FileList | File[] | null) {
    setGalat("");
    let arr = Array.from(daftar ?? []);
    if (!arr.length) return;
    if (!banyak) arr = arr.slice(0, 1);
    for (const f of arr) {
      const e = (f.name.split(".").pop() ?? "").toLowerCase();
      if (!ext.includes(e)) return setGalat(`Jenis berkas ".${e}" tidak diizinkan. Yang boleh: ${ext.join(", ")}.`);
      if (f.size <= 0) return setGalat(`Berkas "${f.name}" kosong.`);
      if (f.size / 1024 > maksKb) return setGalat(`Berkas "${f.name}" melebihi ${Math.round(maksKb / 1024)} MB.`);
    }
    const baru: ItemUnggah[] = arr.map((f) => ({ src: "file", tipe: "berkas", nama: f.name, kb: Math.max(1, Math.ceil(f.size / 1024)), file: f }));
    const gabung = banyak ? [...items, ...baru] : baru;
    if (gabung.length > maks) return setGalat(`Maksimal ${maks} isian.`);
    if (totalKb && gabung.reduce((a, x) => a + x.kb, 0) > totalKb) return setGalat(`Total ukuran melebihi ${Math.round(totalKb / 1024)} MB.`);
    ubah(gabung);
  }

  function tambahLink() {
    setGalat("");
    const u = url.trim();
    if (!u) return;
    if (u.length > 500 || !/^https?:\/\/[^\s/$.?#][^\s]*$/i.test(u)) return setGalat("Alamat link tidak valid. Harus diawali http:// atau https://");
    const host = u.replace(/^https?:\/\//i, "").split(/[/?#]/)[0];
    const it: ItemUnggah = { src: "link", tipe: "link", nama: "Link: " + host, kb: 0, url: u };
    if (banyak) {
      if (items.length >= maks) return setGalat(`Maksimal ${maks} isian.`);
      ubah([...items, it]);
    } else ubah([it]);
    setUrl("");
  }

  const batas =
    `Maksimal ${Math.round(maksKb / 1024)} MB per berkas` +
    (banyak ? `, ${maks} isian${totalKb ? `, total ${Math.round(totalKb / 1024)} MB` : ""}` : "") +
    ".";

  return (
    <div className="ug">
      <div className="ug-tab">
        <button type="button" className={tab === "up" ? "on" : ""} onClick={() => setTab("up")}>
          Upload
        </button>
        <button type="button" className={tab === "ln" ? "on" : ""} onClick={() => setTab("ln")}>
          Link
        </button>
      </div>

      {tab === "up" ? (
        <div
          className={"ug-zone" + (seret ? " drag" : "")}
          tabIndex={0}
          role="button"
          onClick={() => input.current?.click()}
          onKeyDown={(e) => {
            if (e.key === "Enter" || e.key === " ") {
              e.preventDefault();
              input.current?.click();
            }
          }}
          onDragEnter={(e) => {
            e.preventDefault();
            setSeret(true);
          }}
          onDragOver={(e) => {
            e.preventDefault();
            setSeret(true);
          }}
          onDragLeave={() => setSeret(false)}
          onDrop={(e) => {
            e.preventDefault();
            setSeret(false);
            tambahBerkas(e.dataTransfer.files);
          }}
        >
          <svg viewBox="0 0 24 24" aria-hidden="true">
            <path d="M12 16V4M7 9l5-5 5 5M4 16v3a1 1 0 0 0 1 1h14a1 1 0 0 0 1-1v-3" />
          </svg>
          <div className="ug-t">Tarik berkas ke sini atau klik di sini untuk upload</div>
          <div className="ug-s">
            Tipe berkas yang dapat diunggah: {ext.join(", ")}. {batas}
          </div>
          <input
            ref={input}
            type="file"
            hidden
            multiple={banyak}
            accept={ext.map((e) => "." + e).join(",")}
            onClick={(e) => e.stopPropagation()}
            onChange={(e) => {
              tambahBerkas(e.target.files);
              e.target.value = "";
            }}
          />
        </div>
      ) : (
        <div>
          <div className="ug-lrow">
            <input
              type="url"
              value={url}
              placeholder="https://contoh.com/..."
              autoComplete="off"
              onChange={(e) => setUrl(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter") {
                  e.preventDefault();
                  tambahLink();
                }
              }}
            />
            <button type="button" className="ug-btn" onClick={tambahLink}>
              {banyak ? "Tambah" : "Pakai"}
            </button>
          </div>
          <div className="ug-s">Alamat link harus diawali http:// atau https://</div>
        </div>
      )}

      <ul className="ug-list">
        {items.map((it, i) => (
          <li key={i}>
            <span className="ug-b">{it.src === "lama" ? "Tersimpan" : it.tipe === "link" ? "Link" : "Berkas"}</span>
            <span className="ug-n" title={it.nama}>
              {it.nama}
            </span>
            <span className="ug-k">{it.tipe === "link" ? "" : ukuranBerkas(it.kb)}</span>
            <button
              type="button"
              className="ug-x"
              aria-label="Hapus"
              onClick={() => {
                setGalat("");
                ubah(items.filter((_, j) => j !== i));
              }}
            >
              &times;
            </button>
          </li>
        ))}
      </ul>
      <div className="ug-err" role="alert">
        {galat}
      </div>
    </div>
  );
}
