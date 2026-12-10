import { useCallback, useEffect, useState } from "react";

/* Router hash sederhana: #/halaman/a/b  (a dan b = parameter, mis. id program dan id sesi). */
export type Halaman = "beranda" | "kelas" | "kdetail" | "program" | "jadwal" | "sesi" | "materi" | "progres" | "sertifikat";
export const HALAMAN: Halaman[] = ["beranda", "kelas", "kdetail", "program", "jadwal", "sesi", "materi", "progres", "sertifikat"];

export interface Rute {
  h: Halaman;
  a?: string;
  b?: string;
}

function baca(): Rute {
  const [h = "", a, b] = location.hash.replace(/^#\/?/, "").split("/");
  const halaman = (HALAMAN as string[]).includes(h) ? (h as Halaman) : "beranda";
  return { h: halaman, a: a ? decodeURIComponent(a) : undefined, b: b ? decodeURIComponent(b) : undefined };
}

export function useRute(): [Rute, (h: Halaman, a?: string, b?: string, ganti?: boolean) => void] {
  const [rute, setRute] = useState<Rute>(baca);
  useEffect(() => {
    const f = () => {
      setRute(baca());
      window.scrollTo(0, 0);
    };
    window.addEventListener("hashchange", f);
    window.addEventListener("popstate", f);
    return () => {
      window.removeEventListener("hashchange", f);
      window.removeEventListener("popstate", f);
    };
  }, []);
  const ke = useCallback((h: Halaman, a?: string, b?: string, ganti = false) => {
    const url = "#/" + h + (a ? "/" + encodeURIComponent(a) : "") + (b ? "/" + encodeURIComponent(b) : "");
    if (ganti) history.replaceState(null, "", url);
    else history.pushState(null, "", url);
    setRute(baca());
    window.scrollTo(0, 0);
  }, []);
  return [rute, ke];
}
