import { useLayoutEffect, useRef } from "react";
import { gambarAda, konf, teksNama } from "../lib/sertifikat";
import type { Sertif } from "../lib/types";

interface Props {
  templat: Partial<Sertif> | undefined;
  nama: string;
}

/* Ukuran huruf memakai satuan cqw (persen lebar sertifikat) agar sama di layar kecil maupun besar.
   Bila nama terlalu panjang, huruf dikecilkan agar tetap muat di dalam gambar. */
export function Sertifikat({ templat, nama }: Props) {
  const akar = useRef<HTMLDivElement>(null);
  const label = useRef<HTMLDivElement>(null);
  const c = konf(templat);
  const teks = teksNama(c, nama);

  useLayoutEffect(() => {
    const kotak = akar.current;
    const n = label.current;
    if (!kotak || !n) return;
    const pas = () => {
      const lebar = kotak.clientWidth;
      if (!lebar) return;
      n.style.fontSize = c.size + "cqw";
      const sedia = Math.max(((lebar * 2 * Math.min(c.x, 100 - c.x)) / 100) * 0.96, lebar * 0.2);
      const w = n.scrollWidth;
      if (w > sedia) n.style.fontSize = (c.size * sedia) / w + "cqw";
    };
    pas();
    const ro = new ResizeObserver(pas);
    ro.observe(kotak);
    return () => ro.disconnect();
  }, [teks, c.size, c.x]);

  if (!gambarAda(templat)) return null;
  return (
    <div ref={akar} className="certx" style={{ position: "relative", width: "100%", containerType: "inline-size", lineHeight: 0, background: "#fff" }}>
      <img src={templat.img} alt="Templat sertifikat" draggable={false} style={{ display: "block", width: "100%", height: "auto", userSelect: "none" }} />
      <div
        ref={label}
        className="certn"
        style={{
          position: "absolute",
          left: c.x + "%",
          top: c.y + "%",
          transform: "translate(-50%,-50%)",
          fontSize: c.size + "cqw",
          color: c.color,
          fontWeight: c.weight,
          whiteSpace: "nowrap",
          lineHeight: 1.2,
          pointerEvents: "none",
        }}
      >
        {teks}
      </div>
    </div>
  );
}
