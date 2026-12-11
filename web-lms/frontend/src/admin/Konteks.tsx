import { createContext, useContext } from "react";
import type { Data, Program, Sesi } from "../lib/types";

export interface KonteksAdmin {
  data: Data;
  hari: string;
  /**
   * Ubah data lalu simpan ke server. `mut` boleh mengubah salinan data secara langsung;
   * mengembalikan teks = batal dan tampilkan teks itu sebagai pesan. Hasil true bila tersimpan.
   */
  ubah: (mut: (d: Data) => string | void, pesanOk?: string) => Promise<boolean>;
  toast: (t: string) => void;
  progId: string | null;
  setProgId: (id: string) => void;
  prog: Program | undefined;
  ke: (h: string) => void;
}

export const AdminCtx = createContext<KonteksAdmin | null>(null);

export function useAdmin(): KonteksAdmin {
  const k = useContext(AdminCtx);
  if (!k) throw new Error("useAdmin harus dipakai di dalam <AdminCtx.Provider>");
  return k;
}

export const cariPeserta = (d: Data, id: string) => d.peserta.find((p) => p.id === id);
export const uid = (pre: string): string => pre + Date.now().toString(36) + Math.floor(Math.random() * 1000).toString(36);

/** Urutkan sesi menurut tanggal dan beri nomor ulang. */
export function urutkan(p: Program): void {
  p.sesi.sort((a: Sesi, b: Sesi) => (a.tanggal < b.tanggal ? -1 : a.tanggal > b.tanggal ? 1 : 0));
  p.sesi.forEach((s, i) => {
    s.no = i + 1;
  });
}
