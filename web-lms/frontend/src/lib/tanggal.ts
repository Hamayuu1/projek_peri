export const BULAN = ["Jan", "Feb", "Mar", "Apr", "Mei", "Jun", "Jul", "Agu", "Sep", "Okt", "Nov", "Des"];
export const HARI = ["Min", "Sen", "Sel", "Rab", "Kam", "Jum", "Sab"];
export const HARIF = ["Minggu", "Senin", "Selasa", "Rabu", "Kamis", "Jumat", "Sabtu"];

const z = (n: number): string => (n < 10 ? "0" + n : "" + n);

/** Date -> "YYYY-MM-DD" (waktu lokal). */
export function iso(d: Date): string {
  return `${d.getFullYear()}-${z(d.getMonth() + 1)}-${z(d.getDate())}`;
}

/** "YYYY-MM-DD" -> Date (waktu lokal). */
export function dt(s: string): Date {
  const [y = 0, m = 1, d = 1] = s.split("-").map(Number);
  return new Date(y, m - 1, d);
}

export function hariIni(): string {
  return iso(new Date());
}

/** "Sen, 5 Jan" (panjang=1) atau "Sen, 5 Jan 2026" (panjang=2); tanpa nama hari bila panjang=0. */
export function tgl(s: string | undefined, panjang: 0 | 1 | 2 = 0): string {
  if (!s) return "-";
  const d = dt(s);
  return (panjang ? HARIF[d.getDay()] + ", " : "") + d.getDate() + " " + BULAN[d.getMonth()] + (panjang === 2 ? " " + d.getFullYear() : "");
}

/** Tujuh hari (Senin-Minggu) pada pekan ke-`geser` dari hari ini. */
export function pekan(acuan: string, geser = 0): string[] {
  const d = dt(acuan);
  const o = (d.getDay() + 6) % 7;
  return Array.from({ length: 7 }, (_, i) => iso(new Date(d.getFullYear(), d.getMonth(), d.getDate() - o + i + geser * 7)));
}

export const jamLabel = (jam: string): string => jam.replace(/\./g, ":");
export const ukuranBerkas = (kb: number): string => (!kb ? "" : kb < 1024 ? kb + " KB" : (kb / 1024).toFixed(1) + " MB");
