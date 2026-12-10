import type { Sertif } from "./types";

/* Pengaturan sertifikat berbasis gambar templat; nama peserta diletakkan sesuai posisi yang diatur admin. */
export interface KonfSertif {
  x: number;
  y: number;
  size: number;
  color: string;
  weight: 400 | 500 | 600;
  caps: boolean;
}

const jepit = (v: unknown, d: number, lo: number, hi: number): number => {
  const n = typeof v === "number" ? v : parseFloat(String(v));
  return Number.isNaN(n) ? d : Math.min(hi, Math.max(lo, n));
};

export function konf(t: Partial<Sertif> | undefined): KonfSertif {
  const w = Number(t?.weight);
  return {
    x: jepit(t?.x, 50, 0, 100),
    y: jepit(t?.y, 55, 0, 100),
    size: jepit(t?.size, 5, 1, 12),
    color: /^#[0-9a-f]{6}$/i.test(t?.color ?? "") ? (t?.color as string) : "#222222",
    weight: w === 400 || w === 500 || w === 600 ? w : 600,
    caps: !!t?.caps,
  };
}

export const gambarAda = (t: Partial<Sertif> | undefined): t is Sertif => !!t && typeof t.img === "string" && /^data:image\//.test(t.img);
export const teksNama = (c: KonfSertif, nama: string): string => (c.caps ? nama.toUpperCase() : nama);

/** Unduh sertifikat sebagai gambar PNG (nama digambar di kanvas pada resolusi templat). */
export function unduhPng(t: Sertif, nama: string, namaBerkas: string): void {
  const c = konf(t);
  const im = new Image();
  im.onload = () => {
    const cv = document.createElement("canvas");
    cv.width = im.naturalWidth;
    cv.height = im.naturalHeight;
    const g = cv.getContext("2d");
    if (!g) return;
    const gambar = () => {
      g.drawImage(im, 0, 0);
      let s = (c.size / 100) * cv.width;
      const tx = teksNama(c, nama);
      const fam = "Poppins, sans-serif";
      g.font = `${c.weight} ${s}px ${fam}`;
      const w = g.measureText(tx).width;
      const avail = Math.max(((cv.width * 2 * Math.min(c.x, 100 - c.x)) / 100) * 0.96, cv.width * 0.2);
      if (w > avail) {
        s = (s * avail) / w;
        g.font = `${c.weight} ${s}px ${fam}`;
      }
      g.fillStyle = c.color;
      g.textAlign = "center";
      g.textBaseline = "middle";
      g.fillText(tx, (c.x / 100) * cv.width, (c.y / 100) * cv.height);
      cv.toBlob((b) => {
        if (!b) return;
        const a = document.createElement("a");
        const u = URL.createObjectURL(b);
        a.href = u;
        a.download = namaBerkas;
        document.body.appendChild(a);
        a.click();
        a.remove();
        setTimeout(() => URL.revokeObjectURL(u), 4000);
      }, "image/png");
    };
    if (document.fonts?.load) document.fonts.load(`${c.weight} 20px Poppins`).then(gambar, gambar);
    else gambar();
  };
  im.src = t.img;
}

/** Baca gambar templat, kecilkan (maks 1600 px) dan ubah ke JPEG agar ringan disimpan. */
export function siapkanGambar(file: File): Promise<{ img: string; w: number; h: number }> {
  return new Promise((ok, gagal) => {
    if (!/^image\/(png|jpeg|webp)$/.test(file.type)) return gagal(new Error("Gunakan gambar JPG, PNG, atau WebP."));
    if (file.size > 8 * 1024 * 1024) return gagal(new Error("Ukuran gambar maksimal 8 MB."));
    const fr = new FileReader();
    fr.onerror = () => gagal(new Error("Gambar tidak bisa dibaca."));
    fr.onload = () => {
      const im = new Image();
      im.onerror = () => gagal(new Error("Gambar tidak bisa dibaca."));
      im.onload = () => {
        const k = Math.min(1, 1600 / Math.max(im.naturalWidth, im.naturalHeight));
        const w = Math.round(im.naturalWidth * k);
        const h = Math.round(im.naturalHeight * k);
        const cv = document.createElement("canvas");
        cv.width = w;
        cv.height = h;
        const g = cv.getContext("2d");
        if (!g) return gagal(new Error("Gambar tidak bisa diproses."));
        g.fillStyle = "#fff";
        g.fillRect(0, 0, w, h);
        g.drawImage(im, 0, 0, w, h);
        ok({ img: cv.toDataURL("image/jpeg", 0.88), w, h });
      };
      im.src = String(fr.result);
    };
    fr.readAsDataURL(file);
  });
}
