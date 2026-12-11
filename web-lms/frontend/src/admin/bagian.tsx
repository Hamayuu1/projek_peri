import type { Program } from "../lib/types";
import { useAdmin } from "./Konteks";
import type { ReactNode } from "react";

export function StatusChip({ st }: { st: Program["status"] }) {
  if (st === "buka") return <span className="chip">Dibuka</span>;
  if (st === "segera") return <span className="chip g">Segera dibuka</span>;
  return <span className="chip r">Ditutup</span>;
}

/** Pemilih program di atas halaman; `ekstra` tampil di sebelah kanan. */
export function PilihProgram({ ekstra, tengah }: { ekstra?: ReactNode; tengah?: ReactNode }) {
  const { data, prog, setProgId } = useAdmin();
  return (
    <div className="sel">
      <label>Program</label>
      <select value={prog?.id ?? ""} onChange={(e) => setProgId(e.target.value)}>
        {data.programs.map((p) => (
          <option key={p.id} value={p.id}>
            {p.nama}
          </option>
        ))}
      </select>
      {tengah}
      {ekstra}
    </div>
  );
}

export const KosongProgram = ({ teks = "Belum ada program." }: { teks?: string }) => <div className="card empty">{teks}</div>;
