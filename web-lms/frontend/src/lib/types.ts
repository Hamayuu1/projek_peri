/* Bentuk data dari GET /api/muat (sama dengan yang dibentuk backend). */
export interface Materi {
  nama: string;
  kb: number;
  tipe: "berkas" | "link" | null;
  url: string | null;
  ref: string;
}

export interface Sesi {
  id: string;
  no: number;
  judul: string;
  tanggal: string; // YYYY-MM-DD
  jam: string; // "09.00-11.30"
  mode: "Luring" | "Daring";
  tempat: string;
  materi: Materi | null;
  hadir: string[];
}

export interface Tugas {
  id: string;
  sesi: number;
  judul: string;
  due: string;
  desc: string;
}

export interface Isian {
  nama: string;
  tipe: "berkas" | "link";
  url: string | null;
  ref: string;
  kb: number;
}

export interface Kumpulan {
  file: string;
  at: string;
  catatan: string;
  items: Isian[];
}

export interface Sertif {
  img: string;
  w: number;
  h: number;
  x: number;
  y: number;
  size: number;
  color: string;
  weight: number;
  caps: boolean;
}

export interface Program {
  id: string;
  nama: string;
  kategori: string;
  tujuan: string;
  periode: string;
  angkatan: string;
  kuota: number;
  status: "segera" | "buka" | "tutup";
  kode: string;
  fas: string;
  desc: string;
  ann: string;
  idLembaga: number | null;
  peserta: string[];
  selesai: string[];
  sesi: Sesi[];
  tugas: Tugas[];
  kumpul: Record<string, Record<string, Kumpulan>>;
  sertif?: Sertif;
  nPeserta?: number;
}

export interface Peserta {
  id: string;
  nama: string;
  email: string;
}

export interface Undangan {
  id: string;
  kode: string;
  pid: string;
  dari: string;
  status: string;
}

export interface Pendaftaran {
  id: string;
  pid: string;
  prog: string;
  tgl: string;
  status: string;
  alasan: string;
}

export interface PendaftaranLembaga {
  pid: string;
  prog: string | null;
  program: string;
  status: string; // baru | diterima
}

export interface Data {
  peserta: Peserta[];
  programs: Program[];
  undangan: Undangan[];
  pendaftaran: Pendaftaran[];
  pendaftaranLembaga: PendaftaranLembaga[];
}

export interface Me {
  peran: "admin" | "peserta";
  id: string;
  csrf: string;
}
