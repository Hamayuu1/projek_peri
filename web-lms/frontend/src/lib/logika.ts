import type { Data, Program, Sesi, Tugas, Kumpulan } from "./types";

/* Aturan tampilan peserta (kemajuan, status tugas, jadwal). Murni: tanpa DOM, mudah diuji. */
export const WARNA = ["c1", "c2", "c3", "c4"] as const;

export const kelasSaya = (d: Data, pid: string): Program[] => d.programs.filter((p) => p.peserta.includes(pid));
export const cariProgram = (d: Data, id: string | undefined): Program | undefined => d.programs.find((p) => p.id === id);
export const warna = (d: Data, p: Program): string => WARNA[Math.max(0, d.programs.indexOf(p)) % 4] ?? "c1";

export const hadirN = (p: Program, pid: string): number => p.sesi.filter((s) => s.hadir.includes(pid)).length;
export const pct = (p: Program, pid: string): number => (p.sesi.length ? Math.round((hadirN(p, pid) / p.sesi.length) * 100) : 0);
export const selesai = (p: Program, pid: string): boolean => p.selesai.includes(pid);
export const nextSes = (p: Program, hari: string): Sesi | undefined => p.sesi.find((s) => s.tanggal >= hari);
export const sesiNo = (p: Program, no: number): Sesi | undefined => p.sesi.find((s) => s.no === no);
export const kumpulan = (p: Program, t: Tugas, pid: string): Kumpulan | undefined => p.kumpul?.[t.id]?.[pid];

export type StatusTugas = "kumpul" | "kunci" | "belum";
export function statusTugas(p: Program, t: Tugas, pid: string, hari: string): StatusTugas {
  if (kumpulan(p, t, pid)) return "kumpul";
  const s = sesiNo(p, t.sesi);
  return s && s.tanggal > hari ? "kunci" : "belum";
}
export const tugasBelum = (p: Program, pid: string, hari: string): Tugas[] =>
  (p.tugas ?? []).filter((t) => statusTugas(p, t, pid, hari) === "belum");

export interface Acara {
  p: Program;
  s: Sesi;
}
export function acaraPada(d: Data, pid: string, tanggal: string): Acara[] {
  const r: Acara[] = [];
  kelasSaya(d, pid).forEach((p) => p.sesi.forEach((s) => s.tanggal === tanggal && r.push({ p, s })));
  return r;
}
