import { createContext, useContext } from "react";
import type { Halaman, Rute } from "./rute";
import type { Data, Me, Peserta, Program } from "../lib/types";
import { kelasSaya } from "../lib/logika";

export interface Konteks {
  data: Data;
  me: Me;
  pid: string;
  user: Peserta;
  hari: string;
  rute: Rute;
  ke: (h: Halaman, a?: string, b?: string, ganti?: boolean) => void;
  muatUlang: () => Promise<void>;
  toast: (t: string) => void;
  /** Program yang sedang dipilih (bawaan: kelas pertama). */
  prog: Program | undefined;
  pilihProg: (id: string) => void;
  tutupMenu: () => void;
  bukaInfo: (k: string) => void;
  keluar: () => void;
}

export const Ctx = createContext<Konteks | null>(null);

export function usePeserta(): Konteks {
  const k = useContext(Ctx);
  if (!k) throw new Error("usePeserta harus dipakai di dalam <Ctx.Provider>");
  return k;
}

export const useKelas = (): Program[] => {
  const { data, pid } = usePeserta();
  return kelasSaya(data, pid);
};
