export type TrancheCons = "0-11m" | "12-23m" | "2-4a" | "5-15a" | "hors";
export type TrancheNouv = "0-5a" | "5-15a" | "hors";

export const TRANCHES_CONS: { key: TrancheCons; label: string }[] = [
  { key: "0-11m", label: "0-11 m" },
  { key: "12-23m", label: "12-23 m" },
  { key: "2-4a", label: "2-4 ans" },
  { key: "5-15a", label: "5-15 ans" },
];

export const TRANCHES_NOUV: { key: TrancheNouv; label: string }[] = [
  { key: "0-5a", label: "0-5 ans" },
  { key: "5-15a", label: "5-15 ans" },
];

export function trancheAtDate(dateNaissance: string | null | undefined, ref: string | Date): TrancheCons {
  if (!dateNaissance) return "hors";
  const dob = new Date(dateNaissance);
  const r = new Date(ref);
  if (isNaN(dob.getTime()) || isNaN(r.getTime())) return "hors";
  const mois = (r.getFullYear() - dob.getFullYear()) * 12 + (r.getMonth() - dob.getMonth()) - (r.getDate() < dob.getDate() ? 1 : 0);
  if (mois < 0) return "hors";
  if (mois < 12) return "0-11m";
  if (mois < 24) return "12-23m";
  const ans = Math.floor(mois / 12);
  if (ans < 5) return "2-4a";
  if (ans <= 15) return "5-15a";
  return "hors";
}

export function trancheNouvAtDate(dateNaissance: string | null | undefined, ref: string | Date): TrancheNouv {
  if (!dateNaissance) return "hors";
  const dob = new Date(dateNaissance);
  const r = new Date(ref);
  if (isNaN(dob.getTime()) || isNaN(r.getTime())) return "hors";
  const ans = (r.getTime() - dob.getTime()) / (1000 * 60 * 60 * 24 * 365.25);
  if (ans < 0) return "hors";
  if (ans < 5) return "0-5a";
  if (ans <= 15) return "5-15a";
  return "hors";
}

export function normalizeDiag(s: string | null | undefined): string {
  return (s ?? "").trim().toUpperCase().replace(/\s+/g, " ") || "(non précisé)";
}

export function joursEntre(d1: string, d2: string | null): number {
  const a = new Date(d1);
  const b = d2 ? new Date(d2) : new Date();
  return Math.max(0, Math.round((b.getTime() - a.getTime()) / (1000 * 60 * 60 * 24)));
}

export function downloadCSV(filename: string, rows: (string | number)[][]) {
  const csv = rows
    .map((r) => r.map((c) => {
      const s = String(c ?? "");
      return /[",;\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
    }).join(";"))
    .join("\n");
  const blob = new Blob(["\uFEFF" + csv], { type: "text/csv;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}
