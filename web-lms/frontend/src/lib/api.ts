import type { Data, Me } from "./types";

/* Klien API LMS. Alamat relatif (/api): saat pengembangan diteruskan Vite ke Flask, saat produksi
   dilayani server yang sama. Token CSRF disimpan di memori (bukan localStorage). */
let csrf = "";

export interface Hasil<T = Record<string, unknown>> {
  ok: boolean;
  status: number;
  data: T & { pesan?: string };
  pesan: string;
}

const PESAN_SERVER = "Server LMS tidak dapat dihubungi. Jalankan backend (python app.py).";

function bungkus<T>(status: number, data: Record<string, unknown>): Hasil<T> {
  const pesan = typeof data.pesan === "string" && data.pesan ? data.pesan : `Server mengembalikan kode ${status}.`;
  return { ok: status >= 200 && status < 300 && data.ok !== false, status, data: data as Hasil<T>["data"], pesan };
}

export async function minta<T = Record<string, unknown>>(
  path: string,
  metode: "GET" | "POST" = "GET",
  body?: unknown,
): Promise<Hasil<T>> {
  try {
    const res = await fetch("/api" + path, {
      method: metode,
      credentials: "same-origin",
      headers: {
        ...(body === undefined ? {} : { "Content-Type": "application/json" }),
        ...(metode === "POST" && csrf ? { "X-CSRF-Token": csrf } : {}),
      },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
    let data: Record<string, unknown> = {};
    try {
      data = (await res.json()) as Record<string, unknown>;
    } catch {
      /* isi bukan JSON */
    }
    return bungkus<T>(res.status, data);
  } catch {
    return { ok: false, status: 0, data: {} as Hasil<T>["data"], pesan: PESAN_SERVER };
  }
}

/** Kirim multipart dengan kemajuan unggah (fetch belum bisa melaporkan kemajuan unggah). */
export function kirimForm<T = Record<string, unknown>>(
  path: string,
  form: FormData,
  kemajuan?: (bagian: number) => void,
): Promise<Hasil<T>> {
  return new Promise((selesai) => {
    const x = new XMLHttpRequest();
    x.open("POST", "/api" + path, true);
    if (csrf) x.setRequestHeader("X-CSRF-Token", csrf);
    if (kemajuan) x.upload.onprogress = (e) => e.lengthComputable && kemajuan(e.loaded / e.total);
    x.onload = () => {
      let data: Record<string, unknown> = {};
      try {
        data = JSON.parse(x.responseText) as Record<string, unknown>;
      } catch {
        /* bukan JSON */
      }
      selesai(bungkus<T>(x.status, data));
    };
    x.onerror = () => selesai({ ok: false, status: 0, data: {} as Hasil<T>["data"], pesan: "Tidak dapat menghubungi server." });
    x.send(form);
  });
}

/** Muat seluruh data. null = belum login (401). */
export async function muat(): Promise<{ data: Data; me: Me } | null | "galat"> {
  const r = await minta<Data & { me: Me }>("/muat");
  if (r.status === 401) {
    csrf = "";
    return null;
  }
  if (!r.ok || !r.data.programs) return "galat";
  csrf = r.data.me.csrf;
  const { me, ...data } = r.data;
  return { data: data as Data, me };
}

async function ambilToken(): Promise<string> {
  const t = await minta<{ csrf: string }>("/token");
  return t.ok ? t.data.csrf : "";
}

export async function login(peran: "admin" | "peserta", email: string, pw: string): Promise<Hasil<{ id: string }>> {
  const token = await ambilToken();
  if (!token) return { ok: false, status: 0, data: {} as Hasil<{ id: string }>["data"], pesan: PESAN_SERVER };
  return minta<{ id: string }>(peran === "admin" ? "/admin/login" : "/peserta/login", "POST", { email, pw, csrf: token });
}

export async function keluar(): Promise<void> {
  await minta("/logout", "POST", {});
  csrf = "";
}

/** Alamat unduh/buka berkas (diatur server; hanya untuk yang berhak). */
export const urlMateri = (sesiId: string): string => `/api/unduh?jenis=materi&id=${encodeURIComponent(sesiId)}&inline=1`;
export const urlTugas = (prog: string, tugas: string, pid: string, n: number): string =>
  `/api/unduh?jenis=tugas&prog=${encodeURIComponent(prog)}&id=${encodeURIComponent(tugas)}&pid=${encodeURIComponent(pid)}&n=${n}&inline=1`;

/* ---------- khusus admin ---------- */

/** Simpan seluruh data kelola (jadwal, program, tugas, kehadiran, dll.) ke server. */
export async function simpan(data: Data): Promise<Hasil> {
  return minta("/simpan", "POST", data);
}

export interface ProgramLembaga {
  id: number;
  nama: string;
}

/** Daftar program di situs lembaga, untuk dihubungkan ke kelas. null bila server lembaga tidak terjangkau. */
export async function programLembaga(): Promise<ProgramLembaga[] | null> {
  const r = await minta<{ program: ProgramLembaga[] }>("/program-lembaga");
  return r.ok && Array.isArray(r.data.program) ? r.data.program : null;
}
