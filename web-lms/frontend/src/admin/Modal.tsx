import { useEffect, useRef, useState, type ReactNode } from "react";

interface Props {
  judul: ReactNode;
  children: ReactNode;
  tutup: () => void;
  /** Teks tombol utama; kosong = tanpa tombol utama. */
  tombol?: string;
  bahaya?: boolean;
  /** Dipanggil saat dikirim. Kembalikan teks untuk menampilkan galat; kembalikan undefined bila selesai (modal ditutup). */
  kirim?: (form: HTMLFormElement) => string | undefined | Promise<string | undefined>;
}

export function Modal({ judul, children, tutup, tombol, bahaya, kirim }: Props) {
  const [galat, setGalat] = useState("");
  const [sibuk, setSibuk] = useState(false);
  const kotak = useRef<HTMLDivElement>(null);

  useEffect(() => {
    kotak.current?.querySelector<HTMLElement>("input,select,textarea")?.focus();
    const esc = (e: KeyboardEvent) => e.key === "Escape" && tutup();
    document.addEventListener("keydown", esc);
    return () => document.removeEventListener("keydown", esc);
  }, [tutup]);

  return (
    <div className="modal" onClick={(e) => e.target === e.currentTarget && tutup()}>
      <div className="mbox" ref={kotak}>
        <h2>{judul}</h2>
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            if (!kirim || sibuk) return;
            setSibuk(true);
            setGalat("");
            const g = await kirim(e.currentTarget);
            setSibuk(false);
            if (g) setGalat(g);
            else tutup();
          }}
        >
          {children}
          {galat && <div className="err">{galat}</div>}
          <div className="mf">
            <button type="button" className="btn o" onClick={tutup}>
              Batal
            </button>
            {tombol && (
              <button className={"btn" + (bahaya ? " r" : "")} disabled={sibuk}>
                {sibuk ? "Menyimpan..." : tombol}
              </button>
            )}
          </div>
        </form>
      </div>
    </div>
  );
}

export const val = (f: HTMLFormElement, n: string): string => {
  const el = f.elements.namedItem(n) as unknown as { value?: string } | null;
  return typeof el?.value === "string" ? el.value.trim() : "";
};
